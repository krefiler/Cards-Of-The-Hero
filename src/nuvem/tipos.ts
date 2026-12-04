// Contratos da nuvem: conta (login) e saves. O jogo só conhece estas interfaces; o Supabase fica atrás delas
// (src/nuvem/conta.ts e src/nuvem/saves.ts), então os testes trocam o cliente por um de mentira.

export interface Usuario {
  id: string;
  email: string;
  /** Apelido público; null enquanto o perfil ainda não foi criado. */
  apelido: string | null;
}

export type CodigoDeErro =
  | "credenciais" | "email-nao-confirmado" | "email-em-uso" | "apelido-em-uso" | "senha-fraca" | "email-invalido" | "sem-sessao" | "rede" | "limite" | "outro";

/** Erro de conta ou de save, com um código para a tela e uma mensagem em português. */
export class ErroDeNuvem extends Error {
  constructor(readonly codigo: CodigoDeErro, mensagem: string) {
    super(mensagem);
    this.name = "ErroDeNuvem";
  }
}

export interface DadosDeCriarConta {
  apelido: string;
  email: string;
  senha: string;
}

export interface ResultadoDeCriarConta {
  usuario: Usuario | null;
  /** O projeto exige confirmar o e-mail: a conta existe, mas ainda não há sessão. */
  precisaConfirmarEmail: boolean;
}

export type AoMudarSessao = (evento: "entrou" | "saiu" | "recuperacao-de-senha", usuario: Usuario | null) => void;

export interface ServicoDeConta {
  criarConta(dados: DadosDeCriarConta): Promise<ResultadoDeCriarConta>;
  entrar(email: string, senha: string): Promise<Usuario>;
  /** Entra com a conta Google. O navegador sai do jogo e volta para o mesmo endereço já com a sessão (veja `usuarioAtual`). */
  entrarComGoogle(): Promise<void>;
  /** Escolhe o apelido de uma conta que ainda não tem (quem entrou pelo Google). */
  definirApelido(apelido: string): Promise<Usuario>;
  sair(): Promise<void>;
  recuperarSenha(email: string): Promise<void>;
  /** Depois do link de recuperação: define a senha nova da sessão aberta pelo link. */
  definirNovaSenha(senha: string): Promise<void>;
  usuarioAtual(): Promise<Usuario | null>;
  /** Apaga a conta e tudo o que ela guarda (os saves vão junto, em cascata no banco). */
  apagarConta(): Promise<void>;
  /** Avisa quando a sessão muda (ex.: o jogador abriu o link de recuperação de senha). Devolve a função que desliga o aviso. */
  aoMudarSessao(callback: AoMudarSessao): () => void;
}

/**
 * Dados guardados na nuvem. `texto` é o save exatamente como o jogo o escreve (já assinado): o banco guarda JSON e reordena
 * as chaves, o que quebraria a assinatura se guardássemos o objeto, então o texto vai inteiro dentro de `{ texto }`.
 */
export interface DadosGuardados {
  texto: string;
}

export interface SaveNaNuvem {
  dadosPerfil: DadosGuardados;
  dadosRun: DadosGuardados | null;
  versao: number;
  /** ISO 8601, do relógio do banco. */
  atualizadoEm: string;
}

export interface RepositorioDeSaves {
  /** O save da conta, ou null se ainda não há. */
  carregar(): Promise<SaveNaNuvem | null>;
  /** Grava o perfil e a run (null: sem run em andamento). Devolve o `atualizadoEm` novo. */
  salvar(perfil: DadosGuardados, run: DadosGuardados | null): Promise<string>;
}
