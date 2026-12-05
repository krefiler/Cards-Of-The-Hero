// Conta e saves "de mentira" para quando o Supabase não está configurado ou não responde: toda chamada falha como falta de rede,
// então o portão de login mostra "Servidor indisponível" com o botão de tentar de novo, em vez de deixar o jogo abrir sem login.
import { ErroDeNuvem, type DadosGuardados, type RepositorioDeSaves, type SaveNaNuvem, type ServicoDeConta } from "./tipos";

const falha = (): never => {
  throw new ErroDeNuvem("rede", "Servidor indisponível, tente novamente em instantes");
};

export class ContaIndisponivel implements ServicoDeConta {
  criarConta(): never { return falha(); }
  entrar(): never { return falha(); }
  entrarComGoogle(): never { return falha(); }
  definirApelido(): never { return falha(); }
  sair(): Promise<void> { return Promise.resolve(); }
  recuperarSenha(): never { return falha(); }
  definirNovaSenha(): never { return falha(); }
  usuarioAtual(): Promise<never> { return Promise.reject(new ErroDeNuvem("rede", "Servidor indisponível, tente novamente em instantes")); }
  apagarConta(): never { return falha(); }
  aoMudarSessao(): () => void { return () => undefined; }
}

export class SavesIndisponivel implements RepositorioDeSaves {
  carregar(): Promise<SaveNaNuvem | null> { return Promise.reject(new ErroDeNuvem("rede", "Servidor indisponível")); }
  salvar(_perfil: DadosGuardados, _run: DadosGuardados | null): Promise<string> { return Promise.reject(new ErroDeNuvem("rede", "Servidor indisponível")); }
}
