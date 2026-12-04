// O cliente Supabase único do jogo. Usa só a chave publicável (a chave secreta/service_role nunca entra no front-end).
import { createClient } from "@supabase/supabase-js";

/** O pedaço do cliente que o jogo usa: o que os testes precisam simular. */
export interface ClienteDeNuvem {
  auth: {
    signUp(args: { email: string; password: string; options?: { data?: Record<string, unknown>; emailRedirectTo?: string } }): Promise<{ data: { user: UsuarioBruto | null; session: unknown | null }; error: ErroBruto | null }>;
    signInWithPassword(args: { email: string; password: string }): Promise<{ data: { user: UsuarioBruto | null }; error: ErroBruto | null }>;
    /** Abre o login do provedor: o navegador sai do jogo e volta, já com a sessão, para `redirectTo`. */
    signInWithOAuth(args: { provider: "google"; options?: { redirectTo?: string } }): Promise<{ data: { url: string | null }; error: ErroBruto | null }>;
    signOut(): Promise<{ error: ErroBruto | null }>;
    resetPasswordForEmail(email: string, options?: { redirectTo?: string }): Promise<{ error: ErroBruto | null }>;
    updateUser(attrs: { password?: string }): Promise<{ error: ErroBruto | null }>;
    getSession(): Promise<{ data: { session: { user: UsuarioBruto } | null }; error: ErroBruto | null }>;
    onAuthStateChange(callback: (evento: string, sessao: { user: UsuarioBruto } | null) => void): { data: { subscription: { unsubscribe(): void } } };
  };
  from(tabela: string): ConsultaBruta;
  rpc(nome: string, args?: Record<string, unknown>): Promise<{ data: unknown; error: ErroBruto | null }>;
}

export interface UsuarioBruto {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export interface ErroBruto {
  message: string;
  code?: string;
  status?: number;
  name?: string;
}

/** O que usamos do construtor de consultas (select/insert/update/upsert). */
export interface ConsultaBruta {
  select(colunas?: string): ConsultaBruta;
  insert(valores: Record<string, unknown>): ConsultaBruta;
  update(valores: Record<string, unknown>): ConsultaBruta;
  upsert(valores: Record<string, unknown>, opcoes?: { onConflict?: string }): ConsultaBruta;
  eq(coluna: string, valor: unknown): ConsultaBruta;
  maybeSingle(): Promise<{ data: Record<string, unknown> | null; error: ErroBruto | null }>;
  single(): Promise<{ data: Record<string, unknown> | null; error: ErroBruto | null }>;
  then: PromiseLike<{ data: unknown; error: ErroBruto | null }>["then"];
}

export interface VariaveisDoSupabase {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

/** Lê as variáveis e falha com uma mensagem clara se faltarem. */
export function lerConfiguracao(env: VariaveisDoSupabase): { url: string; chave: string } {
  const url = env.VITE_SUPABASE_URL?.trim();
  const chave = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  const faltam = [!url && "VITE_SUPABASE_URL", !chave && "VITE_SUPABASE_PUBLISHABLE_KEY"].filter(Boolean);
  if (faltam.length > 0) {
    throw new Error(`Falta configurar ${faltam.join(" e ")} no arquivo .env (veja o .env.example) e reiniciar o servidor.`);
  }
  return { url: url!, chave: chave! };
}

let compartilhado: ClienteDeNuvem | null = null;

/** O cliente compartilhado (criado na primeira chamada). Lança se as variáveis do .env faltarem. */
export function clienteCompartilhado(): ClienteDeNuvem {
  if (!compartilhado) {
    const { url, chave } = lerConfiguracao({
      VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    });
    compartilhado = createClient(url, chave) as unknown as ClienteDeNuvem;
  }
  return compartilhado;
}

/** Só para testes: esquece o cliente compartilhado. */
export function esquecerClienteCompartilhado(): void {
  compartilhado = null;
}
