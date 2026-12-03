// RepositorioDeSaves sobre a tabela `saves` do Supabase (uma linha por conta; o banco só deixa ler e gravar a própria, via RLS).
import type { ClienteDeNuvem } from "./cliente";
import { traduzirErro } from "./erros";
import { ErroDeNuvem, type DadosGuardados, type RepositorioDeSaves, type SaveNaNuvem } from "./tipos";

function lerDados(v: unknown): DadosGuardados | null {
  if (v && typeof v === "object" && typeof (v as { texto?: unknown }).texto === "string") return { texto: (v as { texto: string }).texto };
  return null;
}

export class SavesSupabase implements RepositorioDeSaves {
  constructor(private cliente: ClienteDeNuvem) {}

  private async idDoUsuario(): Promise<string> {
    const { data, error } = await this.cliente.auth.getSession();
    if (error) throw traduzirErro(error);
    if (!data.session) throw new ErroDeNuvem("sem-sessao", "Entre na sua conta para salvar na nuvem");
    return data.session.user.id;
  }

  async carregar(): Promise<SaveNaNuvem | null> {
    try {
      const id = await this.idDoUsuario();
      const { data, error } = await this.cliente.from("saves").select("dados_perfil, dados_run, versao, atualizado_em").eq("user_id", id).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const dadosPerfil = lerDados(data["dados_perfil"]);
      if (!dadosPerfil) throw new ErroDeNuvem("outro", "O save da nuvem está em um formato desconhecido");
      return {
        dadosPerfil, dadosRun: lerDados(data["dados_run"]),
        versao: typeof data["versao"] === "number" ? data["versao"] : 1,
        atualizadoEm: String(data["atualizado_em"]),
      };
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async salvar(perfil: DadosGuardados, run: DadosGuardados | null): Promise<string> {
    try {
      const id = await this.idDoUsuario();
      const { data, error } = await this.cliente.from("saves")
        .upsert({ user_id: id, dados_perfil: perfil, dados_run: run, versao: 1, atualizado_em: new Date().toISOString() }, { onConflict: "user_id" })
        .select("atualizado_em")
        .single();
      if (error) throw error;
      return String(data?.["atualizado_em"]);
    } catch (e) {
      throw traduzirErro(e);
    }
  }
}
