// ServicoDeConta sobre o Supabase Auth. Login só por e-mail e senha. O apelido mora na tabela `perfis`.
import type { ClienteDeNuvem, UsuarioBruto } from "./cliente";
import { traduzirErro } from "./erros";
import {
  ErroDeNuvem, type AoMudarSessao, type DadosDeCriarConta, type ResultadoDeCriarConta, type ServicoDeConta, type Usuario,
} from "./tipos";

export const APELIDO_MIN = 3;
export const APELIDO_MAX = 16;
export const SENHA_MIN = 8;

/** Apelido: 3 a 16 caracteres, só letras, dígitos e _ (a mesma regra do banco). */
export function apelidoValido(apelido: string): boolean {
  return apelido.length >= APELIDO_MIN && apelido.length <= APELIDO_MAX && /^[A-Za-z0-9_]+$/.test(apelido);
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export class ContaSupabase implements ServicoDeConta {
  constructor(private cliente: ClienteDeNuvem, private urlDeRetorno: () => string = () => "") {}

  async criarConta(d: DadosDeCriarConta): Promise<ResultadoDeCriarConta> {
    if (!apelidoValido(d.apelido)) throw new ErroDeNuvem("outro", `O apelido deve ter ${APELIDO_MIN} a ${APELIDO_MAX} letras, dígitos ou _`);
    try {
      // O apelido é conferido antes (RPC), para não criar uma conta que depois não consegue o apelido.
      const livre = await this.cliente.rpc("apelido_disponivel", { p_apelido: d.apelido });
      if (!livre.error && livre.data === false) throw new ErroDeNuvem("apelido-em-uso", "Esse apelido já está em uso");
      const retorno = this.urlDeRetorno();
      const { data, error } = await this.cliente.auth.signUp({
        email: d.email, password: d.senha,
        options: { data: { apelido: d.apelido }, ...(retorno ? { emailRedirectTo: retorno } : {}) },
      });
      if (error) throw error;
      if (!data.user) throw new ErroDeNuvem("outro", "Não foi possível criar a conta");
      // Sem sessão: o projeto exige confirmar o e-mail. O perfil é criado no primeiro login (garantirPerfil).
      if (!data.session) return { usuario: null, precisaConfirmarEmail: true };
      await this.garantirPerfil(data.user);
      return { usuario: await this.comApelido(data.user), precisaConfirmarEmail: false };
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async entrar(email: string, senha: string): Promise<Usuario> {
    try {
      const { data, error } = await this.cliente.auth.signInWithPassword({ email, password: senha });
      if (error) throw error;
      if (!data.user) throw new ErroDeNuvem("credenciais", "E-mail ou senha incorretos");
      await this.garantirPerfil(data.user);
      return await this.comApelido(data.user);
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async entrarComGoogle(): Promise<void> {
    try {
      const retorno = this.urlDeRetorno();
      const { error } = await this.cliente.auth.signInWithOAuth({ provider: "google", options: retorno ? { redirectTo: retorno } : undefined });
      if (error) throw error;
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async definirApelido(apelido: string): Promise<Usuario> {
    if (!apelidoValido(apelido)) throw new ErroDeNuvem("outro", `O apelido deve ter ${APELIDO_MIN} a ${APELIDO_MAX} letras, dígitos ou _`);
    try {
      const { data: sessao, error: e0 } = await this.cliente.auth.getSession();
      if (e0) throw e0;
      if (!sessao.session) throw new ErroDeNuvem("sem-sessao", "Entre na conta primeiro");
      const user = sessao.session.user;
      const livre = await this.cliente.rpc("apelido_disponivel", { p_apelido: apelido });
      if (!livre.error && livre.data === false) throw new ErroDeNuvem("apelido-em-uso", "Esse apelido já está em uso");
      const { error } = await this.cliente.from("perfis").insert({ user_id: user.id, apelido });
      if (error) throw error;
      return { id: user.id, email: user.email ?? "", apelido };
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async sair(): Promise<void> {
    const { error } = await this.cliente.auth.signOut();
    if (error) throw traduzirErro(error);
  }

  async recuperarSenha(email: string): Promise<void> {
    try {
      const retorno = this.urlDeRetorno();
      const { error } = await this.cliente.auth.resetPasswordForEmail(email, retorno ? { redirectTo: retorno } : undefined);
      if (error) throw error;
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async definirNovaSenha(senha: string): Promise<void> {
    try {
      const { error } = await this.cliente.auth.updateUser({ password: senha });
      if (error) throw error;
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async usuarioAtual(): Promise<Usuario | null> {
    try {
      const { data, error } = await this.cliente.auth.getSession();
      if (error) throw error;
      if (!data.session) return null;
      // Quem confirmou o e-mail pelo link volta já com sessão, sem passar por `entrar`: o perfil (apelido do cadastro) nasce aqui.
      try {
        await this.garantirPerfil(data.session.user);
      } catch (e) {
        if (traduzirErro(e).codigo === "rede") throw e; // outro erro (ex.: apelido tomado nesse meio tempo): o jogo pede um apelido novo
      }
      return await this.comApelido(data.session.user);
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async apagarConta(): Promise<void> {
    try {
      // Apagar o usuário em auth.users leva o perfil e os saves junto (on delete cascade). O banco expõe isso numa função
      // que só apaga o usuário da própria sessão (supabase/migrations/001_conta.sql).
      const { error } = await this.cliente.rpc("apagar_minha_conta");
      if (error) throw error;
      await this.cliente.auth.signOut().catch(() => undefined); // a sessão local some de qualquer jeito
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  aoMudarSessao(callback: AoMudarSessao): () => void {
    const { data } = this.cliente.auth.onAuthStateChange((evento, sessao) => {
      const usuario = sessao ? { id: sessao.user.id, email: sessao.user.email ?? "", apelido: apelidoDosMetadados(sessao.user) } : null;
      if (evento === "PASSWORD_RECOVERY") callback("recuperacao-de-senha", usuario);
      else if (evento === "SIGNED_OUT") callback("saiu", null);
      else if (evento === "SIGNED_IN") callback("entrou", usuario);
    });
    return () => data.subscription.unsubscribe();
  }

  /** Cria a linha do perfil (apelido) se ainda não existe: vem do cadastro, guardado nos metadados do usuário. */
  private async garantirPerfil(user: UsuarioBruto): Promise<void> {
    const existente = await this.cliente.from("perfis").select("apelido").eq("user_id", user.id).maybeSingle();
    if (existente.error) throw existente.error;
    if (existente.data) return;
    const apelido = apelidoDosMetadados(user);
    if (!apelido || !apelidoValido(apelido)) return; // sem apelido válido: a conta existe, o perfil fica para depois
    const { error } = await this.cliente.from("perfis").insert({ user_id: user.id, apelido });
    if (error) throw error;
  }

  private async comApelido(user: UsuarioBruto): Promise<Usuario> {
    const r = await this.cliente.from("perfis").select("apelido").eq("user_id", user.id).maybeSingle();
    if (r.error) throw r.error;
    const apelido = typeof r.data?.["apelido"] === "string" ? (r.data["apelido"] as string) : null;
    return { id: user.id, email: user.email ?? "", apelido };
  }
}

function apelidoDosMetadados(user: UsuarioBruto): string | null {
  const a = user.user_metadata?.["apelido"];
  return typeof a === "string" ? a : null;
}
