// Supabase de mentira para os testes: Auth, tabelas (com a RLS "só a própria linha" e o apelido único) e as duas funções do banco.
import type { ClienteDeNuvem, ConsultaBruta, ErroBruto, UsuarioBruto } from "../src/nuvem/cliente";

interface Linha { [k: string]: unknown }

export class SupabaseDeMentira implements ClienteDeNuvem {
  usuarios = new Map<string, { id: string; email: string; senha: string; meta: Record<string, unknown>; confirmado: boolean }>();
  sessao: { user: UsuarioBruto } | null = null;
  tabelas: Record<string, Map<string, Linha>> = { perfis: new Map(), saves: new Map() };
  /** Sem rede: toda chamada falha como o navegador falha. */
  semRede = false;
  /** O projeto exige confirmar o e-mail (signUp não abre sessão). */
  exigirConfirmacao = false;
  chamadas: string[] = [];
  redirecionouPara: string | null = null;
  /** Simula a volta do login do Google: cria (ou acha) o usuário, sem apelido, e abre a sessão. */
  voltarDoGoogle(email: string): void {
    let u = this.usuarios.get(email);
    if (!u) { u = { id: `u${this.usuarios.size + 100}`, email, senha: "", meta: { full_name: "Fulano" }, confirmado: true }; this.usuarios.set(email, u); }
    this.sessao = { user: this.usuarioDe(u) };
    for (const cb of this.eventos) cb("SIGNED_IN", this.sessao);
  }
  eventos: ((evento: string, sessao: { user: UsuarioBruto } | null) => void)[] = [];
  private relogio = 0;
  private proximoId = 1;

  /** Cada gravação ganha um `atualizado_em` crescente (o relógio do banco). */
  private agoraDoBanco(): string {
    return new Date(Date.UTC(2026, 0, 1, 12, 0, this.relogio++)).toISOString();
  }

  private rede(): ErroBruto | null {
    return this.semRede ? { message: "Failed to fetch", name: "TypeError" } : null;
  }

  private usuarioDe(u: { id: string; email: string; meta: Record<string, unknown> }): UsuarioBruto {
    return { id: u.id, email: u.email, user_metadata: u.meta };
  }

  auth: ClienteDeNuvem["auth"] = {
    signUp: async ({ email, password, options }) => {
      this.chamadas.push("signUp");
      const e = this.rede();
      if (e) return { data: { user: null, session: null }, error: e };
      if (this.usuarios.has(email)) return { data: { user: null, session: null }, error: { message: "User already registered", code: "user_already_exists" } };
      if (password.length < 8) return { data: { user: null, session: null }, error: { message: "Password should be at least 8 characters", code: "weak_password" } };
      const u = { id: `u${this.proximoId++}`, email, senha: password, meta: options?.data ?? {}, confirmado: !this.exigirConfirmacao };
      this.usuarios.set(email, u);
      if (this.exigirConfirmacao) return { data: { user: this.usuarioDe(u), session: null }, error: null };
      this.sessao = { user: this.usuarioDe(u) };
      return { data: { user: this.usuarioDe(u), session: {} }, error: null };
    },
    signInWithPassword: async ({ email, password }) => {
      this.chamadas.push("signIn");
      const e = this.rede();
      if (e) return { data: { user: null }, error: e };
      const u = this.usuarios.get(email);
      if (!u || u.senha !== password) return { data: { user: null }, error: { message: "Invalid login credentials", code: "invalid_credentials" } };
      if (!u.confirmado) return { data: { user: null }, error: { message: "Email not confirmed", code: "email_not_confirmed" } };
      this.sessao = { user: this.usuarioDe(u) };
      return { data: { user: this.usuarioDe(u) }, error: null };
    },
    signInWithOAuth: async ({ provider, options }) => {
      this.chamadas.push(`oauth:${provider}`);
      this.redirecionouPara = options?.redirectTo ?? null;
      const e = this.rede();
      return e ? { data: { url: null }, error: e } : { data: { url: "https://accounts.google.com/x" }, error: null };
    },
    signOut: async () => {
      this.chamadas.push("signOut");
      this.sessao = null;
      for (const cb of this.eventos) cb("SIGNED_OUT", null);
      return { error: null };
    },
    resetPasswordForEmail: async (email) => {
      this.chamadas.push(`reset:${email}`);
      const e = this.rede();
      return { error: e };
    },
    updateUser: async ({ password }) => {
      this.chamadas.push("updateUser");
      if (!this.sessao) return { error: { message: "Auth session missing", status: 401 } };
      if (password && password.length < 8) return { error: { message: "Password should be at least 8 characters", code: "weak_password" } };
      for (const u of this.usuarios.values()) if (u.id === this.sessao.user.id && password) u.senha = password;
      return { error: null };
    },
    getSession: async () => ({ data: { session: this.sessao }, error: null }),
    onAuthStateChange: (cb) => {
      this.eventos.push(cb);
      return { data: { subscription: { unsubscribe: () => { this.eventos = this.eventos.filter((x) => x !== cb); } } } };
    },
  };

  /** O jogador abriu o link de recuperação de senha: abre a sessão e avisa. */
  abrirLinkDeRecuperacao(email: string): void {
    const u = this.usuarios.get(email)!;
    this.sessao = { user: this.usuarioDe(u) };
    for (const cb of this.eventos) cb("PASSWORD_RECOVERY", this.sessao);
  }

  from(tabela: string): ConsultaBruta {
    const dados = this.tabelas[tabela]!;
    const self = this;
    let op: "select" | "insert" | "update" | "upsert" = "select";
    let valores: Linha = {};
    let colunas = "*";
    let filtros: [string, unknown][] = [];
    let onConflict = "user_id";
    const executar = (): { data: Linha | Linha[] | null; error: ErroBruto | null } => {
      self.chamadas.push(`${tabela}.${op}`);
      const e = self.rede();
      if (e) return { data: null, error: e };
      if (!self.sessao) return { data: null, error: { message: "permission denied for table " + tabela, code: "42501" } };
      const meu = self.sessao.user.id;
      const casa = (l: Linha) => filtros.every(([c, v]) => l[c] === v);
      const recorta = (l: Linha) => (colunas === "*" ? { ...l } : Object.fromEntries(colunas.split(",").map((c) => c.trim()).map((c) => [c, l[c]])));
      if (op === "select") return { data: [...dados.values()].filter((l) => l["user_id"] === meu && casa(l)).map(recorta), error: null };
      if (op === "insert" || op === "upsert") {
        if (valores["user_id"] !== meu) return { data: null, error: { message: "new row violates row-level security policy", code: "42501" } };
        if (tabela === "perfis") {
          const ap = String(valores["apelido"]);
          const outro = [...dados.values()].find((l) => l["apelido"] === ap && l["user_id"] !== meu);
          if (outro) return { data: null, error: { message: 'duplicate key value violates unique constraint "perfis_apelido_key"', code: "23505" } };
        }
        const existente = dados.get(meu);
        if (existente && op === "insert") return { data: null, error: { message: "duplicate key", code: "23505" } };
        const nova = { ...(existente ?? {}), ...valores, ...(tabela === "saves" ? { atualizado_em: self.agoraDoBanco() } : {}) };
        void onConflict;
        dados.set(meu, nova);
        return { data: recorta(nova), error: null };
      }
      const alvo = dados.get(meu);
      if (!alvo || !casa(alvo)) return { data: null, error: null };
      Object.assign(alvo, valores, tabela === "saves" ? { atualizado_em: self.agoraDoBanco() } : {});
      return { data: recorta(alvo), error: null };
    };
    const q: ConsultaBruta = {
      select(c = "*") { colunas = c; return q; },
      insert(v) { op = "insert"; valores = v; return q; },
      update(v) { op = "update"; valores = v; return q; },
      upsert(v, o) { op = "upsert"; valores = v; if (o?.onConflict) onConflict = o.onConflict; return q; },
      eq(c, v) { filtros.push([c, v]); return q; },
      maybeSingle: async () => { const r = executar(); const d = Array.isArray(r.data) ? (r.data[0] ?? null) : r.data; return { data: d, error: r.error }; },
      single: async () => { const r = executar(); const d = Array.isArray(r.data) ? (r.data[0] ?? null) : r.data; return { data: d, error: r.error ?? (d ? null : { message: "no rows" }) }; },
      then: ((ok: (v: { data: unknown; error: ErroBruto | null }) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(executar()).then(ok, ko)) as ConsultaBruta["then"],
    };
    return q;
  }

  async rpc(nome: string, args?: Record<string, unknown>): Promise<{ data: unknown; error: ErroBruto | null }> {
    this.chamadas.push(`rpc:${nome}`);
    const e = this.rede();
    if (e) return { data: null, error: e };
    if (nome === "apelido_disponivel") {
      const ap = String(args?.["p_apelido"]).toLowerCase();
      return { data: ![...this.tabelas["perfis"]!.values()].some((l) => String(l["apelido"]).toLowerCase() === ap), error: null };
    }
    if (nome === "apagar_minha_conta") {
      if (!this.sessao) return { data: null, error: { message: "sem sessão" } };
      const id = this.sessao.user.id;
      for (const [email, u] of this.usuarios) if (u.id === id) this.usuarios.delete(email);
      this.tabelas["perfis"]!.delete(id); // on delete cascade
      this.tabelas["saves"]!.delete(id);
      return { data: null, error: null };
    }
    return { data: null, error: { message: "function not found", code: "42883" } };
  }
}

/** O armazenamento local de mentira usado nos testes de sincronização. */
export interface LocalDeMentira {
  pacote: { perfil: string | null; run: string | null };
  meta: { usuarioId: string | null; sincronizadoEm: string | null; pendente: boolean; modificadoEm: string | null };
  ler(): { perfil: string | null; run: string | null };
  gravar(p: { perfil: string | null; run: string | null }): void;
  lerMeta(): LocalDeMentira["meta"];
  gravarMeta(m: LocalDeMentira["meta"]): void;
}

export function localDeMentira(inicial: { perfil?: string | null; run?: string | null } = {}): LocalDeMentira {
  const l: LocalDeMentira = {
    pacote: { perfil: inicial.perfil ?? null, run: inicial.run ?? null },
    meta: { usuarioId: null, sincronizadoEm: null, pendente: false, modificadoEm: null },
    ler() { return { ...l.pacote }; },
    gravar(p: { perfil: string | null; run: string | null }) { l.pacote = { ...p }; },
    lerMeta() { return { ...l.meta }; },
    gravarMeta(m) { l.meta = { ...m }; },
  };
  return l;
}
