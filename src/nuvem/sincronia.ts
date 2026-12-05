// Sincronização do save local com o da nuvem. Regras:
//  - Ao entrar: sem save na nuvem, o local sobe; sem save local, o da nuvem desce; iguais, nada; se só um lado mudou desde a última
//    sincronização, o que mudou vence; se os dois divergem (ou nunca sincronizaram), o jogador escolhe numa tela de conflito.
//  - Depois: autosave a cada mudança local (combate, fim de run, Santuário do Herói). Sem conexão o jogo segue com o save local e tenta de novo
//    na próxima mudança, ao reconectar ou no próximo login.
import { traduzirErro } from "./erros";
import type { DadosGuardados, RepositorioDeSaves, SaveNaNuvem } from "./tipos";

export type EstadoDaNuvem = "inativo" | "salvando" | "salvo" | "sem-conexao" | "erro" | "conflito";

/** O save local, como texto (o mesmo que o jogo grava). */
export interface PacoteLocal {
  perfil: string | null;
  run: string | null;
}

export interface MetaDaNuvem {
  /** Conta com a qual este dispositivo sincronizou pela última vez. */
  usuarioId: string | null;
  /** `atualizadoEm` da nuvem na última sincronização (ou null se nunca sincronizou). */
  sincronizadoEm: string | null;
  /** Há mudança local ainda não enviada. */
  pendente: boolean;
  /** Quando o save local mudou pela última vez (relógio do aparelho). */
  modificadoEm: string | null;
}

export const META_VAZIA: MetaDaNuvem = { usuarioId: null, sincronizadoEm: null, pendente: false, modificadoEm: null };

/** Onde o save local mora (o navegador, na prática). */
export interface ArmazenamentoLocal {
  ler(): PacoteLocal;
  gravar(pacote: PacoteLocal): void;
  lerMeta(): MetaDaNuvem;
  gravarMeta(meta: MetaDaNuvem): void;
}

export interface ResumoDoSave {
  /** ISO 8601, ou null se não se sabe. */
  atualizadoEm: string | null;
  /** Soma dos níveis comprados no Santuário do Herói (null se o perfil não pôde ser lido). */
  nivelOficina: number | null;
  temRun: boolean;
}

export interface Conflito {
  local: ResumoDoSave;
  nuvem: ResumoDoSave;
}

export type ResultadoDeSincronia =
  | { tipo: "nada" | "enviado" | "baixado" | "offline" | "erro" | "inativo" }
  | { tipo: "conflito"; conflito: Conflito };

export interface OpcoesDoSincronizador {
  agora?: () => string;
  /** Nível do Santuário do Herói de um texto de perfil (null se ilegível). */
  nivelOficina?: (textoPerfil: string) => number | null;
  /** Texto de um perfil novo, para quando só há run local. */
  perfilVazio?: () => string;
  aoMudarEstado?: (estado: EstadoDaNuvem) => void;
  /** O save local foi trocado pelo da nuvem: quem usa o jogo precisa recarregar o estado dele. */
  aoBaixar?: () => void;
}

export class Sincronizador {
  estado: EstadoDaNuvem = "inativo";
  ultimoErro = "";
  private usuarioId: string | null = null;
  private emVoo: Promise<void> | null = null;
  private sujo = false;
  private daNuvem: SaveNaNuvem | null = null;

  constructor(private repo: RepositorioDeSaves, private local: ArmazenamentoLocal, private opcoes: OpcoesDoSincronizador = {}) {}

  private agora(): string {
    return (this.opcoes.agora ?? (() => new Date().toISOString()))();
  }

  private mudar(estado: EstadoDaNuvem): void {
    if (this.estado === estado) return;
    this.estado = estado;
    this.opcoes.aoMudarEstado?.(estado);
  }

  get ativo(): boolean {
    return this.usuarioId !== null;
  }

  /** Para de sincronizar (o jogador saiu da conta). O save local fica como está. */
  desativar(): void {
    this.usuarioId = null;
    this.daNuvem = null;
    this.mudar("inativo");
  }

  /** O save local mudou: marca como pendente e, com a conta ligada, envia. */
  aoMudarLocal(): void {
    const meta = this.local.lerMeta();
    this.local.gravarMeta({ ...meta, pendente: true, modificadoEm: this.agora() });
    if (this.emVoo) this.sujo = true; // mudou no meio de um envio: o envio repete com o estado novo
    if (this.usuarioId && this.estado !== "conflito") void this.enviar();
  }

  /** Liga a conta `usuarioId` e compara o save local com o da nuvem. */
  async sincronizar(usuarioId: string): Promise<ResultadoDeSincronia> {
    this.usuarioId = usuarioId;
    let meta = this.local.lerMeta();
    if (meta.usuarioId !== usuarioId) {
      // Outra conta (ou a primeira vez) neste aparelho: não há história em comum com a nuvem desta conta.
      meta = { ...meta, usuarioId, sincronizadoEm: null };
      this.local.gravarMeta(meta);
    }
    let nuvem: SaveNaNuvem | null;
    try {
      nuvem = await this.repo.carregar();
    } catch (e) {
      return this.falhou(e);
    }
    const pacote = this.local.ler();
    const temLocal = pacote.perfil !== null || pacote.run !== null;
    if (!nuvem) {
      if (!temLocal) { this.mudar("salvo"); return { tipo: "nada" }; }
      await this.enviar();
      return { tipo: this.estado === "salvo" ? "enviado" : this.estado === "sem-conexao" ? "offline" : "erro" };
    }
    const igual = pacote.perfil === nuvem.dadosPerfil.texto && pacote.run === (nuvem.dadosRun?.texto ?? null);
    if (igual) {
      this.local.gravarMeta({ ...meta, sincronizadoEm: nuvem.atualizadoEm, pendente: false });
      this.mudar("salvo");
      return { tipo: "nada" };
    }
    if (!temLocal) {
      this.baixar(nuvem);
      return { tipo: "baixado" };
    }
    const nuvemInalterada = meta.sincronizadoEm !== null && meta.sincronizadoEm === nuvem.atualizadoEm;
    if (nuvemInalterada) {
      await this.enviar(); // só o local mudou
      return { tipo: this.estado === "salvo" ? "enviado" : this.estado === "sem-conexao" ? "offline" : "erro" };
    }
    if (meta.sincronizadoEm !== null && !meta.pendente) {
      this.baixar(nuvem); // só a nuvem mudou (outro aparelho)
      return { tipo: "baixado" };
    }
    // Os dois mudaram (ou nunca sincronizaram e são diferentes): o jogador decide.
    this.daNuvem = nuvem;
    this.mudar("conflito");
    return { tipo: "conflito", conflito: this.conflito(pacote, meta, nuvem) };
  }

  /** Resolve um conflito: "local" sobe o save deste aparelho para a nuvem; "nuvem" traz o da nuvem para cá. */
  async resolver(escolha: "local" | "nuvem"): Promise<void> {
    if (this.estado !== "conflito" || !this.daNuvem) return;
    if (escolha === "nuvem") {
      this.baixar(this.daNuvem);
      return;
    }
    this.daNuvem = null;
    this.mudar("inativo");
    await this.enviar();
  }

  /** Envia o save local (várias chamadas seguidas viram uma só, mais uma se algo mudou no meio). */
  async enviar(): Promise<void> {
    if (!this.usuarioId || this.estado === "conflito") return;
    if (this.emVoo) return this.emVoo;
    this.emVoo = this.rodarEnvio().finally(() => { this.emVoo = null; });
    return this.emVoo;
  }

  private async rodarEnvio(): Promise<void> {
    const dono = this.usuarioId; // a conta pode sair durante o envio: o registro é da conta que enviou
    do {
      if (this.usuarioId !== dono) return; // saiu (ou trocou de conta): não envia o que mudou depois
      this.sujo = false;
      const pacote = this.local.ler();
      const perfil = pacote.perfil ?? this.opcoes.perfilVazio?.() ?? null;
      if (perfil === null) return;
      this.mudar("salvando");
      try {
        const em = await this.repo.salvar({ texto: perfil }, pacote.run === null ? null : { texto: pacote.run });
        this.local.gravarMeta({ ...this.local.lerMeta(), usuarioId: dono, sincronizadoEm: em, pendente: this.sujo });
        this.mudar("salvo");
      } catch (e) {
        this.falhou(e);
        return;
      }
    } while (this.sujo);
  }

  private falhou(e: unknown): ResultadoDeSincronia {
    const erro = traduzirErro(e);
    this.ultimoErro = erro.message;
    this.mudar(erro.codigo === "rede" ? "sem-conexao" : "erro");
    return { tipo: erro.codigo === "rede" ? "offline" : "erro" };
  }

  private baixar(nuvem: SaveNaNuvem): void {
    this.local.gravar({ perfil: nuvem.dadosPerfil.texto, run: nuvem.dadosRun?.texto ?? null });
    this.local.gravarMeta({ usuarioId: this.usuarioId, sincronizadoEm: nuvem.atualizadoEm, pendente: false, modificadoEm: this.agora() });
    this.daNuvem = null;
    this.mudar("salvo");
    this.opcoes.aoBaixar?.();
  }

  private conflito(pacote: PacoteLocal, meta: MetaDaNuvem, nuvem: SaveNaNuvem): Conflito {
    const nivel = (texto: string | null) => (texto === null ? null : this.opcoes.nivelOficina?.(texto) ?? null);
    return {
      local: { atualizadoEm: meta.modificadoEm, nivelOficina: nivel(pacote.perfil), temRun: pacote.run !== null },
      nuvem: { atualizadoEm: nuvem.atualizadoEm, nivelOficina: nivel(nuvem.dadosPerfil.texto), temRun: nuvem.dadosRun !== null },
    };
  }
}

export type { DadosGuardados };
