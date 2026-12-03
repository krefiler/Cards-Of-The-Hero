// ServicoDeConta e RepositorioDeSaves sobre um Supabase de mentira.
import { afterEach, describe, expect, it } from "vitest";
import { clienteCompartilhado, esquecerClienteCompartilhado, lerConfiguracao } from "../src/nuvem/cliente";
import { ContaSupabase, apelidoValido, emailValido } from "../src/nuvem/conta";
import { traduzirErro } from "../src/nuvem/erros";
import { SavesSupabase } from "../src/nuvem/saves";
import { ErroDeNuvem } from "../src/nuvem/tipos";
import { SupabaseDeMentira } from "./nuvem-helpers";

const dados = { apelido: "Heroi_1", email: "heroi@exemplo.com", senha: "senha-forte-1" };
const falha = async (p: Promise<unknown>): Promise<ErroDeNuvem> => {
  try { await p; } catch (e) { return e as ErroDeNuvem; }
  throw new Error("era para falhar");
};

afterEach(() => esquecerClienteCompartilhado());

describe("configuração do cliente", () => {
  it("falha com mensagem clara quando faltam as variáveis (sem nunca citar valores)", () => {
    expect(() => lerConfiguracao({})).toThrow(/VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY/);
    expect(() => lerConfiguracao({ VITE_SUPABASE_URL: "https://x.supabase.co" })).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/);
    expect(() => lerConfiguracao({ VITE_SUPABASE_PUBLISHABLE_KEY: "chave" })).toThrow(/VITE_SUPABASE_URL/);
    expect(() => lerConfiguracao({ VITE_SUPABASE_URL: " ", VITE_SUPABASE_PUBLISHABLE_KEY: "" })).toThrow(/\.env/);
    expect(lerConfiguracao({ VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "k" })).toEqual({ url: "https://x.supabase.co", chave: "k" });
  });

  it("o cliente compartilhado é um só (ou lança se o .env não foi configurado)", () => {
    let a: unknown;
    try { a = clienteCompartilhado(); } catch (e) { expect((e as Error).message).toMatch(/\.env/); return; }
    expect(clienteCompartilhado()).toBe(a);
  });
});

describe("validação", () => {
  it("apelido de 3 a 16 caracteres: só letras, dígitos e _", () => {
    expect(apelidoValido("abc")).toBe(true);
    expect(apelidoValido("Heroi_99")).toBe(true);
    expect(apelidoValido("a".repeat(16))).toBe(true);
    for (const ruim of ["ab", "a".repeat(17), "com espaço", "acentuação", "a-b", "a.b", ""]) expect(apelidoValido(ruim), ruim).toBe(false);
  });
  it("e-mail", () => {
    expect(emailValido("a@b.co")).toBe(true);
    for (const ruim of ["", "a", "a@b", "a b@c.d", "@b.c"]) expect(emailValido(ruim), ruim).toBe(false);
  });
});

describe("ContaSupabase", () => {
  it("criar conta sem confirmação de e-mail: abre a sessão e cria o perfil com o apelido", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    const r = await conta.criarConta(dados);
    expect(r.precisaConfirmarEmail).toBe(false);
    expect(r.usuario).toMatchObject({ email: dados.email, apelido: "Heroi_1" });
    expect(s.tabelas["perfis"]!.size).toBe(1);
    expect((await conta.usuarioAtual())?.apelido).toBe("Heroi_1");
  });

  it("criar conta com confirmação de e-mail: a conta existe, sem sessão; o perfil nasce no primeiro login", async () => {
    const s = new SupabaseDeMentira();
    s.exigirConfirmacao = true;
    const conta = new ContaSupabase(s);
    const r = await conta.criarConta(dados);
    expect(r).toEqual({ usuario: null, precisaConfirmarEmail: true });
    expect(s.tabelas["perfis"]!.size).toBe(0);
    expect((await falha(conta.entrar(dados.email, dados.senha))).codigo).toBe("email-nao-confirmado");
    s.usuarios.get(dados.email)!.confirmado = true;
    const u = await conta.entrar(dados.email, dados.senha);
    expect(u.apelido).toBe("Heroi_1");
    expect(s.tabelas["perfis"]!.size).toBe(1);
  });

  it("apelido em uso (sem diferenciar maiúsculas): recusa antes de criar a conta", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    await conta.criarConta(dados);
    await conta.sair();
    const e = await falha(conta.criarConta({ apelido: "HEROI_1", email: "outro@exemplo.com", senha: "outra-senha-1" }));
    expect(e.codigo).toBe("apelido-em-uso");
    expect(s.usuarios.has("outro@exemplo.com")).toBe(false); // nenhuma conta ficou pela metade
  });

  it("apelido que escapa da conferência prévia: a unicidade do banco ainda barra (e a mensagem é a mesma)", () => {
    expect(traduzirErro({ message: 'duplicate key value violates unique constraint "perfis_apelido_key"', code: "23505" }).codigo).toBe("apelido-em-uso");
  });

  it("e-mail já cadastrado, senha fraca e apelido inválido", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    await conta.criarConta(dados);
    expect((await falha(conta.criarConta({ ...dados, apelido: "Novo_Apelido" }))).codigo).toBe("email-em-uso");
    expect((await falha(conta.criarConta({ apelido: "Outro_1", email: "x@y.com", senha: "123" }))).codigo).toBe("senha-fraca");
    expect((await falha(conta.criarConta({ ...dados, apelido: "a b" }))).message).toMatch(/apelido/i);
  });

  it("entrar: credenciais erradas, sessão aberta, sair", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    await conta.criarConta(dados);
    await conta.sair();
    expect(await conta.usuarioAtual()).toBeNull();
    expect((await falha(conta.entrar(dados.email, "errada"))).codigo).toBe("credenciais");
    expect((await falha(conta.entrar("nao@existe.com", "qualquer-coisa"))).codigo).toBe("credenciais");
    const u = await conta.entrar(dados.email, dados.senha);
    expect(u.email).toBe(dados.email);
    expect((await conta.usuarioAtual())?.id).toBe(u.id);
  });

  it("sem rede: o erro é 'rede', com mensagem em português (e o texto do servidor não vaza)", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    s.semRede = true;
    const e = await falha(conta.entrar(dados.email, dados.senha));
    expect(e.codigo).toBe("rede");
    expect(e.message).toBe("Sem conexão com o servidor");
    expect((await falha(conta.recuperarSenha(dados.email))).codigo).toBe("rede");
  });

  it("recuperar senha, ouvir o link e definir a senha nova", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s, () => "https://jogo.exemplo/");
    await conta.criarConta(dados);
    await conta.sair();
    await conta.recuperarSenha(dados.email);
    expect(s.chamadas).toContain(`reset:${dados.email}`);
    const vistos: string[] = [];
    const desligar = conta.aoMudarSessao((ev) => vistos.push(ev));
    s.abrirLinkDeRecuperacao(dados.email);
    expect(vistos).toEqual(["recuperacao-de-senha"]);
    expect((await falha(conta.definirNovaSenha("curta"))).codigo).toBe("senha-fraca");
    await conta.definirNovaSenha("senha-nova-123");
    await conta.sair();
    expect((await conta.entrar(dados.email, "senha-nova-123")).email).toBe(dados.email);
    desligar();
    const antes = vistos.length;
    s.abrirLinkDeRecuperacao(dados.email);
    expect(vistos.length).toBe(antes); // desligado: nada novo chega
  });

  it("apagar conta: remove o usuário (perfil e saves vão junto) e encerra a sessão", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    await conta.criarConta(dados);
    await new SavesSupabase(s).salvar({ texto: "p" }, null);
    expect(s.tabelas["saves"]!.size).toBe(1);
    await conta.apagarConta();
    expect(s.usuarios.size).toBe(0);
    expect(s.tabelas["perfis"]!.size).toBe(0);
    expect(s.tabelas["saves"]!.size).toBe(0);
    expect(await conta.usuarioAtual()).toBeNull();
    expect((await falha(conta.entrar(dados.email, dados.senha))).codigo).toBe("credenciais");
  });
});

describe("SavesSupabase", () => {
  async function logado() {
    const s = new SupabaseDeMentira();
    await new ContaSupabase(s).criarConta(dados);
    return { s, saves: new SavesSupabase(s) };
  }

  it("sem sessão não lê nem grava", async () => {
    const s = new SupabaseDeMentira();
    const saves = new SavesSupabase(s);
    expect((await falha(saves.carregar())).codigo).toBe("sem-sessao");
    expect((await falha(saves.salvar({ texto: "x" }, null))).codigo).toBe("sem-sessao");
  });

  it("começa vazio; salvar e carregar devolvem o texto exatamente como foi (a assinatura depende da ordem das chaves)", async () => {
    const { saves } = await logado();
    expect(await saves.carregar()).toBeNull();
    const texto = JSON.stringify({ z: 1, a: { y: 2, b: 3 }, sig: "abc" });
    const em = await saves.salvar({ texto }, { texto: '{"run":1}' });
    const lido = await saves.carregar();
    expect(lido?.dadosPerfil.texto).toBe(texto);
    expect(lido?.dadosRun?.texto).toBe('{"run":1}');
    expect(lido?.atualizadoEm).toBe(em);
    expect(lido?.versao).toBe(1);
  });

  it("regravar atualiza a mesma linha (uma por conta), a data avança e a run pode sumir", async () => {
    const { s, saves } = await logado();
    const a = await saves.salvar({ texto: "um" }, { texto: "run" });
    const b = await saves.salvar({ texto: "dois" }, null);
    expect(b > a).toBe(true);
    expect(s.tabelas["saves"]!.size).toBe(1);
    const lido = await saves.carregar();
    expect(lido?.dadosPerfil.texto).toBe("dois");
    expect(lido?.dadosRun).toBeNull();
  });

  it("uma conta nunca enxerga o save de outra (RLS)", async () => {
    const s = new SupabaseDeMentira();
    const conta = new ContaSupabase(s);
    const saves = new SavesSupabase(s);
    await conta.criarConta(dados);
    await saves.salvar({ texto: "da primeira" }, null);
    await conta.sair();
    await conta.criarConta({ apelido: "Segunda", email: "dois@exemplo.com", senha: "senha-forte-2" });
    expect(await saves.carregar()).toBeNull();
    await saves.salvar({ texto: "da segunda" }, null);
    await conta.sair();
    await conta.entrar(dados.email, dados.senha);
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("da primeira");
  });

  it("falha de rede vira erro 'rede'", async () => {
    const { s, saves } = await logado();
    s.semRede = true;
    expect((await falha(saves.carregar())).codigo).toBe("rede");
    expect((await falha(saves.salvar({ texto: "x" }, null))).codigo).toBe("rede");
  });

  it("formato desconhecido na nuvem é recusado", async () => {
    const { s, saves } = await logado();
    s.tabelas["saves"]!.set(s.sessao!.user.id, { user_id: s.sessao!.user.id, dados_perfil: { outro: 1 }, dados_run: null, versao: 1, atualizado_em: "2026-01-01T00:00:00Z" });
    expect((await falha(saves.carregar())).codigo).toBe("outro");
  });
});

describe("traduzirErro", () => {
  it("códigos do Supabase viram códigos do jogo", () => {
    expect(traduzirErro(new TypeError("fetch failed")).codigo).toBe("rede");
    expect(traduzirErro({ message: "x", status: 429 }).codigo).toBe("limite");
    expect(traduzirErro({ message: "algo que ninguém previu" }).codigo).toBe("outro");
    expect(traduzirErro({ message: "algo que ninguém previu" }).message).not.toMatch(/ninguém previu/);
    const e = new ErroDeNuvem("credenciais", "x");
    expect(traduzirErro(e)).toBe(e);
  });
});
