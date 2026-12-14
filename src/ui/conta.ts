// Controlador das telas de conta (Entrar, Criar conta, Esqueci a senha, Nova senha, Conta e Conflito de save) e do save na nuvem.
// Não desenha nada: o Renderer lê o estado daqui. Fala com a nuvem só pelas interfaces ServicoDeConta e RepositorioDeSaves.
import {
  APELIDO_MAX, SENHA_MIN, apelidoValido, emailValido,
} from "../nuvem/conta";
import { ErroDeNuvem, type RepositorioDeSaves, type ServicoDeConta, type Usuario } from "../nuvem/tipos";
import { ArmazenamentoLocalDoNavegador } from "../nuvem/local";
import { Sincronizador, type Conflito, type EstadoDaNuvem, type ResultadoDeSincronia } from "../nuvem/sincronia";
import { traduzirErro } from "../nuvem/erros";
import { restoreProfile, serializeProfile, createProfile, type Content } from "../engine";
import { contaLayout, inside, type LayoutDeConta } from "./layout";
import type { KeyValueStore } from "./storage";

export type TelaDeConta = "entrar" | "criar" | "esqueci" | "novaSenha" | "conta" | "conflito" | "apelido" | "carregando" | "indisponivel" | "primeiroLogin";

export interface CampoDeForm {
  id: "apelido" | "email" | "senha" | "senha2";
  rotulo: string;
  senha: boolean;
  max: number;
  valor: string;
  /** Posição do cursor de texto (0 = antes do primeiro caractere, valor.length = no fim). */
  cursor: number;
}

export interface BotaoDeForm {
  id: string;
  label: string;
}

export interface Mensagem {
  texto: string;
  tipo: "erro" | "info";
}

/** Texto curto de privacidade da tela Criar conta. */
export const TEXTO_DE_PRIVACIDADE = [
  "Guardamos seu e-mail, apelido e saves",
  "só para a sua conta e o save na nuvem.",
  "Você apaga tudo no menu Conta.",
];

/** Aviso discreto do canto da tela. */
export interface AvisoDaNuvem {
  texto: string;
  /** Até quando mostrar (no relógio da tela, em ms). */
  ate: number;
}

export interface DepsDaConta {
  conta: ServicoDeConta;
  saves: RepositorioDeSaves;
  store: KeyValueStore;
  content: Content;
  /** Relógio da tela (ms), para os avisos. */
  relogio: () => number;
  /** Data e hora agora (ISO). */
  agora?: () => string;
  /** A tela de conta quer voltar para a tela inicial. */
  aoVoltar: () => void;
  /** Alguma coisa pede a tela de conta (ex.: link de recuperação, conflito de save). */
  aoPedirTela: (tela: TelaDeConta) => void;
  /** O save local foi trocado pelo da nuvem. */
  aoBaixar: () => void;
  /** Mensagem curta para a tela inicial. */
  aviso: (texto: string) => void;
  /** Login obrigatório: o jogo só abre depois de entrar (a tela de login é o portão). */
  exigir?: boolean;
  /** Mostra o botão "Entrar com o Google" (padrão: sim). */
  googleAtivo?: boolean;
  /** Abre um endereço (os Termos e a Política de Privacidade) numa aba nova. */
  abrirLink?: (url: string) => void;
  /** A sessão acabou no meio do jogo: a tela guarda onde o jogador estava para voltar depois de entrar de novo. */
  aoPerderSessao?: () => void;
}

export const ENDERECO_DOS_TERMOS = "/termos.html";
export const ENDERECO_DA_PRIVACIDADE = "/privacidade.html";

const CAMPOS: Partial<Record<TelaDeConta, CampoDeForm[]>> = {
  apelido: [{ id: "apelido", rotulo: "Escolha seu apelido (3 a 16: letras, dígitos, _)", senha: false, max: APELIDO_MAX, valor: "", cursor: 0 }],
  entrar: [
    { id: "email", rotulo: "E-mail", senha: false, max: 64, valor: "", cursor: 0 },
    { id: "senha", rotulo: "Senha", senha: true, max: 72, valor: "", cursor: 0 },
  ],
  criar: [
    { id: "apelido", rotulo: "Apelido (3 a 16: letras, dígitos, _)", senha: false, max: APELIDO_MAX, valor: "", cursor: 0 },
    { id: "email", rotulo: "E-mail", senha: false, max: 64, valor: "", cursor: 0 },
    { id: "senha", rotulo: "Senha (mínimo 8)", senha: true, max: 72, valor: "", cursor: 0 },
    { id: "senha2", rotulo: "Repita a senha", senha: true, max: 72, valor: "", cursor: 0 },
  ],
  esqueci: [{ id: "email", rotulo: "E-mail da conta", senha: false, max: 64, valor: "", cursor: 0 }],
  novaSenha: [
    { id: "senha", rotulo: "Senha nova (mínimo 8)", senha: true, max: 72, valor: "", cursor: 0 },
    { id: "senha2", rotulo: "Repita a senha", senha: true, max: 72, valor: "", cursor: 0 },
  ],
};

export class ControladorDeConta {
  usuario: Usuario | null = null;
  tela: TelaDeConta = "entrar";
  campos: CampoDeForm[] = [];
  foco = 0;
  /**
   * Foco do Tab na tela: 0..campos-1 = campos; depois a caixa de aceite (se houver) e os botões, na ordem visual.
   * `foco` continua sendo o campo que recebe o texto.
   */
  focoTab = 0;
  aceite = false;
  mensagem: Mensagem | null = null;
  ocupado = false;
  /** O servidor não respondeu ao abrir o jogo (só com login obrigatório). */
  private saindo = false;
  confirmarApagar = false;
  conflito: Conflito | null = null;
  estadoNuvem: EstadoDaNuvem = "inativo";
  aviso: AvisoDaNuvem | null = null;
  /**
   * Mede a largura de um texto como a tela desenha os campos (unidades de tela), para achar o cursor pelo clique.
   * O Renderer liga a medição real; sem ela (testes), cada caractere vale ~6 unidades.
   */
  medirTexto: (texto: string) => number = (texto) => texto.length * 6;
  /** Botão e campo sob o mouse (-1: nenhum). */
  hoverBotao = -1;
  /** A última ação assíncrona (testes esperam por ela). */
  pendente: Promise<void> = Promise.resolve();

  readonly sincronizador: Sincronizador;
  private desligarSessao: () => void = () => undefined;

  constructor(private d: DepsDaConta) {
    this.sincronizador = new Sincronizador(d.saves, new ArmazenamentoLocalDoNavegador(d.store), {
      agora: d.agora,
      nivelOficina: (texto) => {
        const r = restoreProfile(texto, d.content);
        return r.ok ? Object.values(r.profile.workshop).reduce((t, n) => t + n, 0) : null;
      },
      perfilVazio: () => serializeProfile(createProfile()),
      aoMudarEstado: (e) => this.aoMudarEstado(e),
      aoBaixar: () => d.aoBaixar(),
    });
    this.irPara(d.exigir ? "carregando" : "entrar");
    this.local = new ArmazenamentoLocalDoNavegador(d.store);
  }

  private local: ArmazenamentoLocalDoNavegador;

  /** Com login obrigatório e ninguém logado, o jogo não passa da tela de login. */
  get bloqueado(): boolean {
    return !!this.d.exigir && !this.usuario;
  }

  get googleAtivo(): boolean {
    return this.d.googleAtivo ?? true;
  }

  // ---------- Estado e avisos ----------

  private aoMudarEstado(e: EstadoDaNuvem): void {
    this.estadoNuvem = e;
    const agora = this.d.relogio();
    if (e === "salvo") this.aviso = { texto: "Salvo na nuvem", ate: agora + 2500 };
    else if (e === "sem-conexao") this.aviso = { texto: "Sem conexão", ate: agora + 4000 };
    else if (e === "erro") this.aviso = { texto: "Erro ao salvar na nuvem", ate: agora + 4000 };
  }

  /** O aviso do canto da tela agora (null depois que passa o tempo). */
  avisoAgora(): string | null {
    return this.aviso && this.d.relogio() < this.aviso.ate ? this.aviso.texto : null;
  }

  /** O save local mudou (combate, fim de run, Santuário do Herói): sobe para a nuvem se há conta ligada. */
  aoMudarLocal(): void {
    this.sincronizador.aoMudarLocal();
  }

  // ---------- Entrada e saída da tela ----------

  /** A conta tem sessão aberta e a tela inicial mostra o apelido. */
  get rotuloDoBotao(): string {
    return this.usuario ? (this.usuario.apelido ?? "Conta") : "Entrar / Conta";
  }

  /** Abre a tela certa: o conflito pendente, a Conta (logado) ou Entrar. */
  abrir(): void {
    this.mensagem = null;
    this.confirmarApagar = false;
    if (this.conflito) this.irPara("conflito");
    else this.irPara(this.usuario ? "conta" : "entrar");
  }

  irPara(tela: TelaDeConta): void {
    this.tela = tela;
    this.foco = 0;
    this.focoTab = 0;
    this.aceite = false;
    this.hoverBotao = -1;
    this.confirmarApagar = false;
    this.mensagem = null;
    this.campos = tela in CAMPOS ? CAMPOS[tela]!.map((c) => ({ ...c, valor: "" })) : [];
  }

  /** Botões da tela atual, de cima para baixo. */
  get botoes(): BotaoDeForm[] {
    switch (this.tela) {
      case "entrar": {
        const google = this.googleAtivo ? [{ id: "google", label: "Entrar com o Google" }] : [];
        if (this.d.exigir) return [{ id: "entrar", label: "Entrar" }, ...google, { id: "criar", label: "Criar conta" }, { id: "esqueci", label: "Esqueci minha senha" }];
        return [{ id: "entrar", label: "Entrar" }, ...google, { id: "criar", label: "Criar conta" }, { id: "esqueci", label: "Esqueci a senha" }, { id: "voltar", label: "Voltar (Esc)" }];
      }
      case "carregando":
        return [];
      case "indisponivel":
        return [{ id: "tentar", label: "Tentar de novo" }];
      case "primeiroLogin":
        return [{ id: "enviarLocal", label: "Enviar para a conta" }, { id: "agoraNao", label: "Agora não" }];
      case "criar":
        return [{ id: "criar", label: "Criar conta" }, { id: "voltar", label: "Voltar (Esc)" }];
      case "esqueci":
        return [{ id: "enviar", label: "Enviar link por e-mail" }, { id: "voltar", label: "Voltar (Esc)" }];
      case "apelido":
        return [{ id: "apelido", label: "Salvar apelido" }, { id: "pular", label: "Pular por enquanto" }];
      case "novaSenha":
        return [{ id: "salvar", label: "Salvar senha nova" }];
      case "conta":
        return [
          { id: "sincronizar", label: "Sincronizar agora" }, { id: "sair", label: "Sair da conta" },
          { id: "apagar", label: this.confirmarApagar ? "Confirmar: apagar a conta" : "Apagar conta" }, { id: "voltar", label: "Voltar (Esc)" },
        ];
      case "conflito":
        return [{ id: "nuvem", label: "Usar o save da nuvem" }, { id: "local", label: "Usar o save deste aparelho" }];
    }
  }

  get layout(): LayoutDeConta {
    return contaLayout(this.campos.length, this.tela === "criar", this.botoes.length, this.tela === "conta" ? 4 : this.tela === "conflito" ? 7 : this.tela === "primeiroLogin" ? 5 : this.tela === "indisponivel" ? 8 : 0);
  }

  // ---------- Mouse e teclado ----------

  mover(x: number, y: number): void {
    const l = this.layout;
    this.hoverBotao = l.botoes.findIndex((r) => inside(r, x, y));
  }

  clicar(x: number, y: number): void {
    if (this.ocupado) return;
    const l = this.layout;
    const campo = l.campos.findIndex((r) => inside(r, x, y));
    if (campo >= 0) {
      this.foco = campo;
      this.focoTab = campo;
      const c = this.campos[campo];
      if (c) c.cursor = this.cursorNoClique(c, x - l.campos[campo]!.x - 4, l.campos[campo]!.w);
      return;
    }
    if (l.links && inside(l.links.termos, x, y)) { this.d.abrirLink?.(ENDERECO_DOS_TERMOS); return; }
    if (l.links && inside(l.links.privacidade, x, y)) { this.d.abrirLink?.(ENDERECO_DA_PRIVACIDADE); return; }
    if (l.aceite && inside({ x: l.aceite.x, y: l.aceite.y, w: 150, h: l.aceite.h }, x, y)) { this.aceite = !this.aceite; this.focoTab = this.campos.length; return; }
    const b = l.botoes.findIndex((r) => inside(r, x, y));
    if (b >= 0) { this.focoTab = this.campos.length + (l.aceite ? 1 : 0) + b; this.pressionar(this.botoes[b]!.id); }
  }

  /** Quantos alvos o Tab percorre: campos, a caixa de aceite (se houver) e os botões. */
  private get totalDoTab(): number {
    return this.campos.length + (this.layout.aceite ? 1 : 0) + this.botoes.length;
  }

  /** O foco do Tab está na caixa de aceite da privacidade? */
  get aceiteFocado(): boolean {
    return !!this.layout.aceite && this.focoTab === this.campos.length;
  }

  /** Botão com o foco do Tab, ou -1. */
  get botaoFocado(): number {
    const i = this.focoTab - this.campos.length - (this.layout.aceite ? 1 : 0);
    return i >= 0 && i < this.botoes.length ? i : -1;
  }

  /** O campo `i` mostra o cursor (é o campo do texto e o Tab não está num botão ou na caixa de aceite). */
  campoFocado(i: number): boolean {
    return this.foco === i && this.focoTab < this.campos.length;
  }

  private moverTab(paraTras: boolean): void {
    const n = this.totalDoTab;
    if (n === 0) return;
    if (this.focoTab >= n) this.focoTab = 0;
    this.focoTab = (this.focoTab + (paraTras ? -1 : 1) + n) % n;
    if (this.focoTab < this.campos.length) this.foco = this.focoTab;
  }

  tecla(key: string, shift = false): void {
    if (this.ocupado) return;
    if (key === "Escape") {
      if (this.tela === "criar" || this.tela === "esqueci") this.irPara("entrar");
      else if (this.bloqueado) return; // o portão não tem "voltar"
      else if (this.tela === "entrar" || this.tela === "conta") this.d.aoVoltar();
      else if (this.tela === "apelido") this.pressionar("pular");
      return;
    }
    if (key === "Tab") { this.moverTab(shift); return; }
    const botao = this.botaoFocado;
    if (botao >= 0 || this.aceiteFocado) {
      // Foco num botão ou na caixa de aceite: Enter e Espaço ativam.
      if (key === "Enter" || key === " ") {
        if (botao >= 0) this.pressionar(this.botoes[botao]!.id);
        else this.aceite = !this.aceite;
      } else if (key === "ArrowDown" && botao >= 0) this.focoTab = Math.min(this.totalDoTab - 1, this.focoTab + 1);
      else if (key === "ArrowUp") {
        this.focoTab = Math.max(0, this.focoTab - 1);
        if (this.focoTab < this.campos.length) this.foco = this.focoTab;
      }
      return;
    }
    if (this.campos.length > 0) {
      if (key === "ArrowDown") {
        this.focoTab = Math.min(this.totalDoTab - 1, this.focoTab + 1);
        if (this.focoTab < this.campos.length) this.foco = this.focoTab;
        return;
      }
      if (key === "ArrowUp") { this.focoTab = Math.max(0, this.focoTab - 1); this.foco = this.focoTab; return; }
      const campo = this.campos[this.foco]!;
      campo.cursor = Math.max(0, Math.min(campo.cursor ?? campo.valor.length, campo.valor.length));
      if (key === "ArrowLeft") { campo.cursor = Math.max(0, campo.cursor - 1); return; }
      if (key === "ArrowRight") { campo.cursor = Math.min(campo.valor.length, campo.cursor + 1); return; }
      if (key === "Home") { campo.cursor = 0; return; }
      if (key === "End") { campo.cursor = campo.valor.length; return; }
      if (key === "Backspace") {
        if (campo.cursor > 0) { campo.valor = campo.valor.slice(0, campo.cursor - 1) + campo.valor.slice(campo.cursor); campo.cursor--; }
        return;
      }
      if (key === "Delete") { campo.valor = campo.valor.slice(0, campo.cursor) + campo.valor.slice(campo.cursor + 1); return; }
      if (key === "Enter") {
        if (this.foco < this.campos.length - 1) { this.foco++; this.focoTab = this.foco; }
        else this.pressionar(this.botoes[0]!.id);
        return;
      }
      if (key.length === 1) this.digitar(campo, key);
      return;
    }
    if (key === "Enter" && this.tela === "conta") this.pressionar("sincronizar");
  }

  /** Cola texto (Ctrl+V) no campo em foco. */
  colar(texto: string): void {
    if (this.ocupado || this.campos.length === 0) return;
    for (const ch of texto) this.digitar(this.campos[this.foco]!, ch);
  }

  private digitar(campo: CampoDeForm, ch: string): void {
    if (campo.valor.length >= campo.max) return;
    if (campo.id === "apelido" ? !/[A-Za-z0-9_]/.test(ch) : campo.id === "email" ? !/[^\s]/.test(ch) : ch < " " || ch === "\u007f") return;
    const i = Math.max(0, Math.min(campo.cursor ?? campo.valor.length, campo.valor.length));
    campo.valor = campo.valor.slice(0, i) + ch + campo.valor.slice(i);
    campo.cursor = i + 1;
  }

  /** O texto como aparece no campo (a senha vira asteriscos). */
  private mostrado(campo: CampoDeForm): string {
    return campo.senha ? "*".repeat(campo.valor.length) : campo.valor;
  }

  /**
   * Primeiro caractere visível quando o texto não cabe no campo: a janela acompanha o cursor (como num campo comum).
   * `area` é a largura da caixa do campo (o texto começa 4 unidades depois da borda esquerda).
   */
  inicioVisivel(campo: CampoDeForm, area: number, medir = this.medirTexto): number {
    const m = this.mostrado(campo);
    const cursor = Math.max(0, Math.min(campo.cursor ?? m.length, m.length));
    const cabe = area - 8 - medir("|");
    let inicio = 0;
    while (inicio < cursor && medir(m.slice(inicio, cursor)) > cabe) inicio++;
    return inicio;
  }

  /** O trecho do campo que aparece na tela (a partir de `inicioVisivel`), cortado à direita para caber na caixa. */
  trechoVisivel(campo: CampoDeForm, area: number, medir = this.medirTexto): { inicio: number; texto: string } {
    const m = this.mostrado(campo);
    const inicio = this.inicioVisivel(campo, area, medir);
    const cabe = area - 8;
    let fim = m.length;
    while (fim > inicio && medir(m.slice(inicio, fim)) > cabe) fim--;
    return { inicio, texto: m.slice(inicio, fim) };
  }

  /** Posição do cursor ao clicar a `dx` unidades do começo do texto desenhado. */
  private cursorNoClique(campo: CampoDeForm, dx: number, larguraCampo: number): number {
    const m = this.mostrado(campo);
    const inicio = this.inicioVisivel(campo, larguraCampo);
    let melhor = inicio;
    for (let i = inicio; i <= m.length; i++) {
      const meio = this.medirTexto(m.slice(inicio, i));
      if (dx >= meio) melhor = i; else {
        // Mais perto do caractere anterior ou deste?
        const antes = this.medirTexto(m.slice(inicio, i - 1));
        if (i > inicio && dx - antes < meio - dx) melhor = i - 1;
        break;
      }
    }
    return melhor;
  }

  private valor(id: CampoDeForm["id"]): string {
    return this.campos.find((c) => c.id === id)?.valor.trim() ?? "";
  }

  private erro(texto: string): void {
    this.mensagem = { texto, tipo: "erro" };
  }

  // ---------- Ações ----------

  /** Aperta um botão da tela atual. As ações de rede rodam em segundo plano (`pendente`). */
  pressionar(id: string): void {
    if (this.ocupado) return;
    if (id !== "apagar") this.confirmarApagar = false;
    switch (id) {
      case "voltar":
        if (this.tela === "criar" || this.tela === "esqueci") this.irPara("entrar");
        else if (!this.bloqueado) this.d.aoVoltar();
        return;
      case "tentar":
        this.irPara("carregando");
        void this.iniciar();
        return;
      case "enviarLocal":
        this.rodar(() => this.concluirEntrada(true));
        return;
      case "agoraNao":
        this.rodar(async () => {
          this.sincronizador.desativar(); // o progresso fica só neste aparelho; nada é enviado nem apagado
          this.d.aviso("O progresso deste aparelho não foi enviado para a conta");
          this.d.aoVoltar();
        });
        return;
      case "criar":
        if (this.tela === "entrar") { this.mensagem = null; this.irPara("criar"); return; }
        this.rodar(() => this.criarConta());
        return;
      case "esqueci":
        this.mensagem = null;
        this.irPara("esqueci");
        return;
      case "entrar":
        this.rodar(() => this.entrar());
        return;
      case "google":
        // O navegador sai do jogo para o login do Google; se não sair (erro), a mensagem aparece aqui.
        this.rodar(() => this.d.conta.entrarComGoogle());
        return;
      case "apelido":
        this.rodar(() => this.salvarApelido());
        return;
      case "pular":
        this.rodar(() => this.aposEntrar(true));
        return;
      case "enviar":
        this.rodar(() => this.enviarLink());
        return;
      case "salvar":
        this.rodar(() => this.salvarSenha());
        return;
      case "sincronizar":
        this.rodar(async () => {
          if (!this.usuario) return;
          this.mostrarResultado(await this.sincronizador.sincronizar(this.usuario.id));
        });
        return;
      case "sair":
        this.rodar(() => this.sair());
        return;
      case "apagar":
        if (!this.confirmarApagar) {
          this.confirmarApagar = true;
          this.mensagem = { texto: "Isto apaga a conta e os saves da nuvem. Clique de novo para confirmar", tipo: "erro" };
          return;
        }
        this.rodar(() => this.apagar());
        return;
      case "nuvem":
      case "local":
        this.rodar(async () => {
          await this.sincronizador.resolver(id);
          this.conflito = null;
          this.d.aviso(id === "nuvem" ? "Save da nuvem carregado" : "Save deste aparelho enviado para a nuvem");
          this.d.aoVoltar();
        });
        return;
    }
  }

  /** Roda uma ação assíncrona com a tela "ocupada" e qualquer erro vira mensagem. */
  private rodar(acao: () => Promise<void>): void {
    this.ocupado = true;
    this.mensagem = null;
    this.pendente = acao()
      .catch((e) => this.erro(traduzirErro(e).message))
      .finally(() => { this.ocupado = false; });
  }

  private async entrar(): Promise<void> {
    const email = this.valor("email"), senha = this.campos.find((c) => c.id === "senha")!.valor;
    if (!emailValido(email)) return this.erro("Digite um e-mail válido");
    if (senha.length === 0) return this.erro("Digite a senha");
    this.usuario = await this.d.conta.entrar(email, senha);
    await this.aposEntrar(true);
  }

  private async salvarApelido(): Promise<void> {
    const apelido = this.valor("apelido");
    if (!apelidoValido(apelido)) return this.erro("Apelido: 3 a 16 letras, dígitos ou _");
    this.usuario = await this.d.conta.definirApelido(apelido);
    await this.aposEntrar(true);
  }

  private async criarConta(): Promise<void> {
    const apelido = this.valor("apelido"), email = this.valor("email"), senha = this.campos.find((c) => c.id === "senha")!.valor;
    if (!apelidoValido(apelido)) return this.erro("Apelido: 3 a 16 letras, dígitos ou _");
    if (!emailValido(email)) return this.erro("Digite um e-mail válido");
    if (senha.length < SENHA_MIN) return this.erro(`A senha precisa de pelo menos ${SENHA_MIN} caracteres`);
    if (this.campos.find((c) => c.id === "senha2")!.valor !== senha) return this.erro("As senhas não são iguais");
    if (!this.aceite) return this.erro("Aceite os Termos e a Política de Privacidade para criar a conta");
    const r = await this.d.conta.criarConta({ apelido, email, senha });
    if (r.precisaConfirmarEmail || !r.usuario) {
      this.irPara("entrar");
      this.mensagem = { texto: "Conta criada! Confirme o e-mail e entre", tipo: "info" };
      return;
    }
    this.usuario = r.usuario;
    await this.aposEntrar(false);
  }

  private async enviarLink(): Promise<void> {
    const email = this.valor("email");
    if (!emailValido(email)) return this.erro("Digite um e-mail válido");
    await this.d.conta.recuperarSenha(email);
    // Não revelamos se o e-mail tem conta: a resposta é a mesma.
    this.mensagem = { texto: "Se houver uma conta com esse e-mail, enviamos o link", tipo: "info" };
  }

  private async salvarSenha(): Promise<void> {
    const a = this.campos.find((c) => c.id === "senha")!.valor, b = this.campos.find((c) => c.id === "senha2")!.valor;
    if (a.length < SENHA_MIN) return this.erro(`A senha precisa de pelo menos ${SENHA_MIN} caracteres`);
    if (a !== b) return this.erro("As senhas não são iguais");
    await this.d.conta.definirNovaSenha(a);
    this.usuario ??= await this.d.conta.usuarioAtual();
    this.d.aviso("Senha alterada");
    if (this.usuario) await this.aposEntrar(true);
    else this.d.aoVoltar();
  }

  /** Depois de entrar (ou criar): compara os saves; se não há conflito, volta à tela inicial. */
  private async aposEntrar(bemVindo: boolean): Promise<void> {
    if (!this.usuario) return;
    if (this.precisaPerguntar(this.usuario.id)) {
      this.irPara("primeiroLogin");
      this.d.aoPedirTela("primeiroLogin");
      return;
    }
    await this.concluirEntrada(bemVindo);
  }

  /**
   * Primeiro login desta conta neste navegador com progresso guardado só aqui (uma run ou um perfil que não é o de um jogador novo):
   * antes de enviar qualquer coisa, o jogador escolhe. Só vale com login obrigatório.
   */
  private precisaPerguntar(usuarioId: string): boolean {
    if (!this.d.exigir) return false;
    if (this.local.lerMeta().usuarioId === usuarioId) return false;
    const p = this.local.ler();
    const novo = serializeProfile(createProfile());
    return p.run !== null || (p.perfil !== null && p.perfil !== novo);
  }

  private async concluirEntrada(bemVindo: boolean): Promise<void> {
    if (!this.usuario) return;
    const r = await this.sincronizador.sincronizar(this.usuario.id);
    if (r.tipo === "conflito") {
      this.conflito = r.conflito;
      this.irPara("conflito");
      return;
    }
    this.d.aviso(`${bemVindo ? "Bem-vindo" : "Conta criada"}, ${this.usuario.apelido ?? this.usuario.email}!`);
    this.d.aoVoltar();
  }

  private mostrarResultado(r: ResultadoDeSincronia): void {
    if (r.tipo === "conflito") {
      this.conflito = r.conflito;
      this.irPara("conflito");
    } else if (r.tipo === "offline") this.mensagem = { texto: "Sem conexão: tente de novo depois", tipo: "erro" };
    else if (r.tipo === "erro") this.mensagem = { texto: "Não foi possível sincronizar", tipo: "erro" };
    else this.mensagem = { texto: "Tudo sincronizado", tipo: "info" };
  }

  private async sair(): Promise<void> {
    this.saindo = true;
    try {
      await this.d.conta.sair();
    } finally {
      this.saindo = false;
    }
    this.usuario = null;
    this.conflito = null;
    this.sincronizador.desativar();
    this.d.aviso(this.d.exigir ? "Você saiu da conta" : "Você saiu da conta. O jogo continua com o save deste aparelho");
    this.irPara("entrar");
    this.d.aoVoltar();
  }

  private async apagar(): Promise<void> {
    await this.d.conta.apagarConta();
    this.usuario = null;
    this.conflito = null;
    this.sincronizador.desativar();
    this.d.aviso("Conta apagada. O save deste aparelho continua aqui");
    this.irPara("entrar");
    this.d.aoVoltar();
  }

  // ---------- Início do jogo e eventos de fora ----------

  /** Ao abrir o jogo: retoma a sessão (se há), compara os saves e passa a ouvir o link de recuperação de senha. */
  iniciar(): Promise<void> {
    this.desligarSessao();
    this.desligarSessao = this.d.conta.aoMudarSessao((evento, usuario) => {
      if (evento === "recuperacao-de-senha") {
        this.usuario = usuario ?? this.usuario;
        this.irPara("novaSenha");
        this.d.aoPedirTela("novaSenha");
      } else if (evento === "saiu" && this.d.exigir && this.usuario && !this.saindo) this.sessaoPerdida();
    });
    this.pendente = (async () => {
      try {
        this.usuario = await this.d.conta.usuarioAtual();
      } catch (e) {
        const erro = traduzirErro(e);
        if (this.d.exigir) {
          // Sem resposta do servidor não dá para saber se há sessão: o portão pede para tentar de novo.
          if (erro.codigo === "rede") this.irPara("indisponivel");
          else { this.irPara("entrar"); this.mensagem = { texto: erro.message, tipo: "erro" }; }
          return;
        }
        if (erro.codigo !== "rede") this.mensagem = { texto: erro.message, tipo: "erro" };
        return;
      }
      if (!this.usuario) {
        if (this.d.exigir && this.tela === "carregando") this.irPara("entrar");
        return;
      }
      if (!this.usuario.apelido) {
        // Voltou do login do Google: a conta ainda não tem apelido. Ele é escolhido antes de sincronizar.
        this.irPara("apelido");
        this.d.aoPedirTela("apelido");
        return;
      }
      if (this.precisaPerguntar(this.usuario.id)) {
        this.irPara("primeiroLogin");
        this.d.aoPedirTela("primeiroLogin");
        return;
      }
      const r = await this.sincronizador.sincronizar(this.usuario.id);
      if (r.tipo === "conflito") {
        this.conflito = r.conflito;
        this.irPara("conflito");
        this.d.aoPedirTela("conflito");
      } else if (this.d.exigir && this.tela === "carregando") this.d.aoVoltar(); // sessão válida (inclusive a lembrada): direto ao menu
    })().catch(() => undefined);
    return this.pendente;
  }

  /** A sessão acabou no meio do jogo e não deu para renovar: o progresso já está no save local; volta ao login com um aviso. */
  private sessaoPerdida(): void {
    this.usuario = null;
    this.conflito = null;
    this.sincronizador.desativar();
    this.irPara("entrar");
    this.mensagem = { texto: "Sessão expirada. Seu progresso foi salvo neste aparelho: entre de novo", tipo: "erro" };
    this.d.aoPerderSessao?.();
  }

  /** O navegador voltou a ter rede: sincroniza o que ficou pendente. */
  reconectar(): Promise<void> {
    if (!this.usuario || this.conflito) return Promise.resolve();
    const id = this.usuario.id;
    this.pendente = this.sincronizador.sincronizar(id).then((r) => {
      if (r.tipo === "conflito") {
        this.conflito = r.conflito;
        this.irPara("conflito");
        this.d.aoPedirTela("conflito");
      }
    }).catch(() => undefined);
    return this.pendente;
  }
}
