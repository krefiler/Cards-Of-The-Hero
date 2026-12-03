import { ErroDeNuvem } from "./tipos";
import type { ErroBruto } from "./cliente";

/** Converte o erro do Supabase (ou da rede) num `ErroDeNuvem` com mensagem em português. Não vaza o texto original na tela. */
export function traduzirErro(e: unknown): ErroDeNuvem {
  if (e instanceof ErroDeNuvem) return e;
  const bruto = (e ?? {}) as Partial<ErroBruto> & { message?: string };
  const msg = String(bruto.message ?? e ?? "");
  const code = bruto.code ?? "";
  const falhaDeRede = e instanceof TypeError || bruto.name === "AuthRetryableFetchError" || bruto.status === 0
    || /failed to fetch|networkerror|network request failed|load failed|timeout|econn|enotfound|offline/i.test(msg);
  if (falhaDeRede) return new ErroDeNuvem("rede", "Sem conexão com o servidor");
  if (code === "23505" || /duplicate key|perfis_apelido/i.test(msg)) return new ErroDeNuvem("apelido-em-uso", "Esse apelido já está em uso");
  if (code === "user_already_exists" || /already registered|already been registered/i.test(msg)) return new ErroDeNuvem("email-em-uso", "Já existe uma conta com esse e-mail");
  if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) return new ErroDeNuvem("credenciais", "E-mail ou senha incorretos");
  if (code === "email_not_confirmed" || /email not confirmed/i.test(msg)) return new ErroDeNuvem("email-nao-confirmado", "Confirme o e-mail antes de entrar (veja a caixa de entrada)");
  if (code === "weak_password" || /password should be|weak password/i.test(msg)) return new ErroDeNuvem("senha-fraca", "Senha fraca: use pelo menos 8 caracteres");
  if (code === "email_address_invalid" || /invalid format|unable to validate email/i.test(msg)) return new ErroDeNuvem("email-invalido", "E-mail inválido");
  if (bruto.status === 429 || /rate limit|too many requests|over_.*rate/i.test(`${msg} ${code}`)) return new ErroDeNuvem("limite", "Muitas tentativas: espere um pouco e tente de novo");
  return new ErroDeNuvem("outro", "Algo deu errado. Tente de novo");
}
