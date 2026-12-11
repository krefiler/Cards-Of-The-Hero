// Telas de conta no jogo: teclado, validação, fluxos e o aviso "Salvo na nuvem" (com o Supabase de mentira).
import { fillTextJuntando } from "./helpers";
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { createProfile, serializeProfile } from "../src/engine";
import { ContaSupabase } from "../src/nuvem/conta";
import { SavesSupabase } from "../src/nuvem/saves";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore, PROFILE_KEY } from "../src/ui/storage";
import { SupabaseDeMentira } from "./nuvem-helpers";

function montar(pre?: (s: SupabaseDeMentira) => void) {
  const supa = new SupabaseDeMentira();
  pre?.(supa);
  const store = new MemoryStore();
  const repo = new SavesSupabase(supa);
  const salvou: number[] = [];
  const original = repo.salvar.bind(repo);
  repo.salvar = async (p, r) => { salvou.push(1); return original(p, r); };
  const app = new App(C, { seed: 3, character: "guerreiro", chooseCharacter: true, title: true, storage: store, nuvem: { conta: new ContaSupabase(supa, () => "http://x/"), saves: repo } }, () => 1);
  return { supa, store, app, conta: app.conta!, salvou };
}

const digitar = (app: App, t: string) => { for (const ch of t) app.keyDown(ch); };
const esperar = async (c: { pendente: Promise<void> }) => { await c.pendente; await c.pendente; };

function ctxFalso(textos: string[]): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return fillTextJuntando(textos);
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

describe("telas de conta", () => {
  it("a tecla C na tela inicial abre Entrar; Esc volta", () => {
    const { app } = montar();
    expect(app.screen).toBe("title");
    app.keyDown("c");
    expect(app.screen).toBe("conta");
    expect(app.conta!.tela).toBe("entrar");
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
  });

  it("sem a opção nuvem o jogo funciona como antes (sem Conta)", () => {
    const app = new App(C, { seed: 3, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore() }, () => 1);
    app.keyDown("c");
    expect(app.screen).toBe("title");
    expect(app.conta).toBeNull();
  });

  it("entrar: campos vazios dão erro de validação, sem chamar a rede", async () => {
    const { app, conta, supa } = montar();
    app.keyDown("c");
    app.keyDown("Enter"); app.keyDown("Enter"); // e-mail → senha → entrar
    await esperar(conta);
    expect(conta.mensagem?.tipo).toBe("erro");
    expect(supa.chamadas).not.toContain("signIn");
  });

  it("entrar com conta existente: volta para a tela inicial e a nuvem fica ativa", async () => {
    const { app, conta, supa } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await supa.auth.signOut();
    app.keyDown("c");
    digitar(app, "a@b.co"); app.keyDown("Tab"); digitar(app, "senha-forte-1"); app.keyDown("Enter");
    await esperar(conta);
    expect(conta.usuario?.email).toBe("a@b.co");
    expect(app.screen).toBe("title");
  });

  it("senha errada mostra mensagem traduzida (sem texto do servidor)", async () => {
    const { app, conta, supa } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await supa.auth.signOut();
    app.keyDown("c");
    digitar(app, "a@b.co"); app.keyDown("Tab"); digitar(app, "errada-errada"); app.keyDown("Enter");
    await esperar(conta);
    expect(conta.usuario).toBeNull();
    expect(conta.mensagem?.texto).not.toMatch(/Invalid login/);
    expect(conta.mensagem?.tipo).toBe("erro");
  });

  it("criar conta exige o aceite de privacidade; com ele, cria e entra", async () => {
    const { app, conta, supa } = montar();
    app.keyDown("c");
    conta.pressionar("criar");
    expect(conta.tela).toBe("criar");
    digitar(app, "Heroi_1"); app.keyDown("Tab"); digitar(app, "novo@b.co"); app.keyDown("Tab"); digitar(app, "senha-forte-1"); app.keyDown("Tab"); digitar(app, "senha-forte-1");
    conta.pressionar("criar");
    await esperar(conta);
    expect(conta.mensagem?.texto).toMatch(/privacidade|aceit/i);
    expect(supa.chamadas).not.toContain("signUp");
    conta.aceite = true;
    conta.pressionar("criar");
    await esperar(conta);
    expect(supa.chamadas).toContain("signUp");
    expect(conta.usuario?.email).toBe("novo@b.co");
  });

  it("criar conta com confirmação de e-mail pendente avisa e não entra", async () => {
    const { app, conta } = montar((s) => { s.exigirConfirmacao = true; });
    app.keyDown("c");
    conta.pressionar("criar");
    digitar(app, "Heroi_1"); app.keyDown("Tab"); digitar(app, "novo@b.co"); app.keyDown("Tab"); digitar(app, "senha-forte-1"); app.keyDown("Tab"); digitar(app, "senha-forte-1");
    conta.aceite = true;
    conta.pressionar("criar");
    await esperar(conta);
    expect(conta.usuario).toBeNull();
    expect(conta.mensagem?.texto).toMatch(/e-mail/i);
  });

  it("esqueci a senha: a resposta é a mesma exista a conta ou não", async () => {
    const { app, conta, supa } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    const msgs: (string | undefined)[] = [];
    for (const email of ["a@b.co", "naoexiste@b.co"]) {
      conta.irPara("esqueci");
      conta.campos[0]!.valor = email;
      conta.pressionar("enviar");
      await esperar(conta);
      msgs.push(conta.mensagem?.texto);
    }
    expect(msgs[0]).toBeTruthy();
    expect(msgs[0]).toBe(msgs[1]);
    void app;
  });

  it("o link de recuperação abre a tela de senha nova", async () => {
    const { app, conta, supa } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await app.iniciarNuvem();
    supa.abrirLinkDeRecuperacao("a@b.co");
    await esperar(conta);
    expect(conta.tela).toBe("novaSenha");
    expect(app.screen).toBe("conta");
  });

  it("menu Conta: sair volta a mostrar Entrar; apagar exige dois cliques", async () => {
    const { app, conta, supa } = montar();
    const c = new ContaSupabase(supa, () => "x");
    await c.criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await app.iniciarNuvem();
    app.keyDown("c");
    expect(conta.tela).toBe("conta");
    conta.pressionar("apagar");
    expect(conta.confirmarApagar).toBe(true);
    expect(supa.chamadas).not.toContain("rpc:apagar_minha_conta");
    conta.pressionar("sair");
    await esperar(conta);
    expect(conta.usuario).toBeNull();
    expect(conta.confirmarApagar).toBe(false);
    // entra de novo e apaga de verdade
    await supa.auth.signInWithPassword({ email: "a@b.co", password: "senha-forte-1" });
    await app.iniciarNuvem();
    conta.irPara("conta");
    conta.pressionar("apagar");
    conta.pressionar("apagar");
    await esperar(conta);
    expect(supa.chamadas).toContain("rpc:apagar_minha_conta");
    expect(conta.usuario).toBeNull();
  });

  it("autosave: mudar o perfil (Santuário do Herói) sobe para a nuvem e mostra \"Salvo na nuvem\"", async () => {
    const { app, conta, supa, store, salvou } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await app.iniciarNuvem();
    await esperar(conta);
    const antes = salvou.length;
    store.setItem(PROFILE_KEY, serializeProfile({ ...createProfile(), gold: 0 } as ReturnType<typeof createProfile>));
    (app as unknown as { persistence: { saveProfile(p: unknown): void } }).persistence.saveProfile(app.profile);
    await esperar(conta);
    await new Promise((r) => setTimeout(r, 0));
    await esperar(conta);
    expect(salvou.length).toBeGreaterThan(antes);
    expect(conta.avisoAgora()).toBe("Salvo na nuvem");
  });

  it("sem rede: o jogo segue local e mostra \"Sem conexão\"", async () => {
    const { app, conta, supa } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await app.iniciarNuvem();
    await esperar(conta);
    supa.semRede = true;
    (app as unknown as { persistence: { saveProfile(p: unknown): void } }).persistence.saveProfile(app.profile);
    await new Promise((r) => setTimeout(r, 0));
    await esperar(conta);
    expect(conta.avisoAgora()).toBe("Sem conexão");
    expect(app.screen).toBe("title");
  });
});

describe("apelido do cadastro", () => {
  it("confirmou o e-mail pelo link (volta com sessão, sem passar por entrar): o apelido do cadastro é salvo", async () => {
    const { app, conta, supa } = montar((s) => { s.exigirConfirmacao = true; });
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    expect(supa.tabelas["perfis"]!.size).toBe(0);
    supa.usuarios.get("a@b.co")!.confirmado = true;
    supa.voltarDoGoogle("a@b.co"); // abre a sessão como o link do e-mail faz
    await app.iniciarNuvem();
    expect(conta.usuario?.apelido).toBe("Heroi_1");
    expect(conta.tela).not.toBe("apelido");
    expect(supa.tabelas["perfis"]!.size).toBe(1);
  });
});

describe("entrar com o Google", () => {
  it("o botão pede o login do Google com o endereço do jogo como retorno", async () => {
    const { app, conta, supa } = montar();
    app.keyDown("c");
    expect(conta.botoes.map((b) => b.id)).toContain("google");
    conta.pressionar("google");
    await esperar(conta);
    expect(supa.chamadas).toContain("oauth:google");
    expect(supa.redirecionouPara).toBe("http://x/");
  });

  it("sem rede o botão mostra o erro e destrava a tela", async () => {
    const { app, conta, supa } = montar((s) => { s.semRede = true; });
    app.keyDown("c");
    conta.pressionar("google");
    await esperar(conta);
    expect(conta.mensagem?.tipo).toBe("erro");
    expect(conta.ocupado).toBe(false);
    void supa;
  });

  it("na volta, conta nova sem apelido abre a tela de apelido; escolhido, sincroniza e volta", async () => {
    const { app, conta, supa } = montar();
    supa.voltarDoGoogle("g@gmail.com");
    await app.iniciarNuvem();
    expect(conta.tela).toBe("apelido");
    expect(app.screen).toBe("conta");
    conta.campos[0]!.valor = "ab"; // curto
    conta.pressionar("apelido");
    await esperar(conta);
    expect(conta.mensagem?.tipo).toBe("erro");
    conta.campos[0]!.valor = "Fulano_G";
    conta.pressionar("apelido");
    await esperar(conta);
    expect(conta.usuario?.apelido).toBe("Fulano_G");
    expect(supa.tabelas["perfis"]!.size).toBe(1);
    expect(app.screen).toBe("title");
  });

  it("apelido já usado por outra conta é recusado", async () => {
    const { app, conta, supa } = montar();
    await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
    await supa.auth.signOut();
    supa.voltarDoGoogle("g@gmail.com");
    await app.iniciarNuvem();
    conta.campos[0]!.valor = "Heroi_1";
    conta.pressionar("apelido");
    await esperar(conta);
    expect(conta.mensagem?.texto).toMatch(/em uso/);
    expect(conta.usuario?.apelido).toBeNull();
  });

  it("conta que já tem apelido (volta de novo pelo Google) segue direto para a sincronização", async () => {
    const { app, conta, supa } = montar();
    supa.voltarDoGoogle("g@gmail.com");
    await app.iniciarNuvem();
    conta.campos[0]!.valor = "Fulano_G";
    conta.pressionar("apelido");
    await esperar(conta);
    await supa.auth.signOut();
    supa.voltarDoGoogle("g@gmail.com");
    await app.iniciarNuvem();
    expect(conta.usuario?.apelido).toBe("Fulano_G");
    expect(app.screen).toBe("title"); // não pediu o apelido de novo
    app.keyDown("c");
    expect(conta.tela).toBe("conta");
  });
});

describe("desenho das telas", () => {
  it("cada tela de conta desenha textos sem erro; senha aparece mascarada", async () => {
    const { app, conta } = montar();
    const textos: string[] = [];
    const renderer = new Renderer(ctxFalso(textos), app, 1);
    app.keyDown("c");
    digitar(app, "a@b.co"); app.keyDown("Tab"); digitar(app, "segredo123");
    app.update(16); renderer.frame();
    expect(textos.join("|")).toMatch(/Entrar/);
    expect(textos.join("|")).not.toContain("segredo123");
    for (const tela of ["criar", "esqueci", "novaSenha", "conta", "apelido"] as const) {
      conta.irPara(tela);
      textos.length = 0;
      app.update(16); renderer.frame();
      expect(textos.length, tela).toBeGreaterThan(3);
    }
  });
});
