// Login obrigatório: o portão, a sessão lembrada, a sessão que expira, sair da conta, o primeiro login com save local e o servidor fora do ar.
import { fillTextJuntando } from "./helpers";
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { fullProfile, serializeProfile } from "../src/engine";
import { ContaSupabase } from "../src/nuvem/conta";
import { ContaIndisponivel, SavesIndisponivel } from "../src/nuvem/indisponivel";
import { SavesSupabase } from "../src/nuvem/saves";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore, PROFILE_KEY, SAVE_KEY } from "../src/ui/storage";
import { SupabaseDeMentira } from "./nuvem-helpers";

interface Opcoes { pre?: (s: SupabaseDeMentira, store: MemoryStore) => Promise<void> | void; exigir?: boolean; links?: string[] }

async function montar(o: Opcoes = {}) {
  const supa = new SupabaseDeMentira();
  const store = new MemoryStore();
  await o.pre?.(supa, store);
  const links: string[] = o.links ?? [];
  const app = new App(C, {
    seed: 3, character: "guerreiro", chooseCharacter: true, title: true, storage: store, exigirLogin: o.exigir ?? true,
    nuvem: { conta: new ContaSupabase(supa, () => "http://x/"), saves: new SavesSupabase(supa) },
    abrirLink: (u) => links.push(u),
  }, () => 1);
  await app.iniciarNuvem();
  return { supa, store, app, conta: app.conta!, links };
}
const cadastrado = async (supa: SupabaseDeMentira) => {
  await new ContaSupabase(supa, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" });
};
const esperar = async (c: { pendente: Promise<void> }) => { await c.pendente; await c.pendente; };
const digitar = (app: App, t: string) => { for (const ch of t) app.keyDown(ch); };
const entrarComo = async (app: App, email: string, senha: string) => {
  digitar(app, email); app.keyDown("Tab"); digitar(app, senha); app.keyDown("Enter");
  await esperar(app.conta!);
};

describe("o portão", () => {
  it("sem sessão: só a tela de login abre; menu, nova run e atalhos não passam", async () => {
    const { app, conta } = await montar();
    expect(app.screen).toBe("conta");
    expect(conta.tela).toBe("entrar");
    expect(conta.botoes.map((b) => b.id)).not.toContain("voltar");
    for (const k of ["Escape", "c", "Enter"]) app.keyDown(k);
    app.pointerDown(240, 100);
    expect(app.screen).toBe("conta");
    expect(app.mode).toBe("conta");
  });

  it("enquanto verifica a sessão, mostra 'carregando' e nada mais", () => {
    const supa = new SupabaseDeMentira();
    const app = new App(C, { seed: 3, character: "guerreiro", title: true, storage: new MemoryStore(), exigirLogin: true, nuvem: { conta: new ContaSupabase(supa), saves: new SavesSupabase(supa) } }, () => 1);
    expect(app.screen).toBe("conta");
    expect(app.conta!.tela).toBe("carregando");
  });

  it("sessão lembrada de uma visita anterior: vai direto ao menu", async () => {
    const { app } = await montar({ pre: (s) => cadastrado(s) });
    expect(app.screen).toBe("title");
  });

  it("senha errada diz 'E-mail ou senha incorretos'; senha certa abre o menu", async () => {
    const { app, conta, supa } = await montar({ pre: async (s) => { await cadastrado(s); s.sessao = null; } });
    await entrarComo(app, "a@b.co", "errada-123");
    expect(conta.mensagem?.texto).toBe("E-mail ou senha incorretos");
    expect(app.screen).toBe("conta");
    // limpa o campo da senha e tenta de novo
    conta.irPara("entrar");
    await entrarComo(app, "a@b.co", "senha-forte-1");
    expect(supa.chamadas.filter((c) => c === "signIn")).toHaveLength(2);
    expect(app.screen).toBe("title");
    expect(app.titleButtons.map((b) => b.id)).toContain("logout");
  });

  it("e-mail não confirmado e sem conexão têm mensagens claras", async () => {
    const { app, conta, supa } = await montar({ pre: async (s) => { s.exigirConfirmacao = true; await new ContaSupabase(s, () => "x").criarConta({ apelido: "Heroi_1", email: "a@b.co", senha: "senha-forte-1" }); } });
    await entrarComo(app, "a@b.co", "senha-forte-1");
    expect(conta.mensagem?.texto).toMatch(/Confirme o e-mail/);
    conta.irPara("entrar");
    supa.semRede = true;
    await entrarComo(app, "a@b.co", "senha-forte-1");
    expect(conta.mensagem?.texto).toMatch(/Sem conexão/);
    expect(app.screen).toBe("conta");
  });
});

describe("servidor fora do ar", () => {
  it("ao abrir sem resposta mostra 'indisponível'; 'Tentar de novo' funciona quando volta", async () => {
    const { app, conta, supa } = await montar({ pre: (s) => {
      s.auth.getSession = async () => ({ data: { session: null }, error: { message: "Failed to fetch", name: "TypeError" } });
    } });
    expect(conta.tela).toBe("indisponivel");
    expect(conta.botoes.map((b) => b.label)).toEqual(["Tentar de novo"]);
    supa.auth.getSession = async () => ({ data: { session: supa.sessao }, error: null });
    conta.pressionar("tentar");
    await esperar(conta);
    expect(conta.tela).toBe("entrar");
    expect(app.screen).toBe("conta");
  });

  it("sem o Supabase configurado, o portão fica fechado com 'indisponível'", async () => {
    const app = new App(C, { seed: 3, character: "guerreiro", title: true, storage: new MemoryStore(), exigirLogin: true, nuvem: { conta: new ContaIndisponivel(), saves: new SavesIndisponivel() } }, () => 1);
    await app.iniciarNuvem();
    expect(app.conta!.tela).toBe("indisponivel");
    expect(app.screen).toBe("conta");
  });

  it("a tela mostra a mensagem em português", async () => {
    const app = new App(C, { seed: 3, character: "guerreiro", title: true, storage: new MemoryStore(), exigirLogin: true, nuvem: { conta: new ContaIndisponivel(), saves: new SavesIndisponivel() } }, () => 1);
    await app.iniciarNuvem();
    const textos: string[] = [];
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); if (p === "fillText") return fillTextJuntando(textos); return () => undefined; },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    new Renderer(ctx, app, 1).frame();
    expect(textos).toContain("Servidor indisponível, tente novamente em instantes");
    expect(textos).toContain("Tentar de novo");
  });
});

describe("sair da conta e sessão que expira", () => {
  it("'Sair da conta' no menu volta ao login e fecha a sessão", async () => {
    const { app, conta, supa } = await montar({ pre: (s) => cadastrado(s) });
    expect(app.screen).toBe("title");
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "logout"));
    await esperar(conta);
    expect(supa.sessao).toBeNull();
    expect(conta.usuario).toBeNull();
    expect(app.screen).toBe("conta");
    expect(conta.tela).toBe("entrar");
    app.keyDown("Escape");
    expect(app.screen).toBe("conta");
  });

  it("sessão perdida no meio da run: avisa, guarda o progresso e, depois de entrar de novo, volta de onde estava", async () => {
    const { app, conta, supa, store } = await montar({ pre: (s) => cadastrado(s) });
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    app.keyDown("1"); app.keyDown("Enter");
    expect(app.screen).toBe("map");
    const run = app.run;
    supa.sessao = null;
    for (const cb of supa.eventos) cb("SIGNED_OUT", null);
    expect(app.screen).toBe("conta");
    expect(conta.mensagem?.texto).toMatch(/Sessão expirada/);
    expect(store.getItem(SAVE_KEY)).not.toBeNull();
    expect(app.run).toBe(run);
    await entrarComo(app, "a@b.co", "senha-forte-1");
    expect(app.screen).toBe("map");
    expect(app.run).toBe(run);
  });
});

describe("primeiro login com progresso só neste navegador", () => {
  const comProgresso = (_s: SupabaseDeMentira, store: MemoryStore) => { store.setItem(PROFILE_KEY, serializeProfile({ ...fullProfile(C), xp: { guerreiro: 77 } })); };

  it("pergunta antes de enviar; 'Agora não' não envia nem apaga", async () => {
    const { app, conta, supa, store } = await montar({ pre: async (s, st) => { comProgresso(s, st); await cadastrado(s); } });
    expect(conta.tela).toBe("primeiroLogin");
    expect(app.screen).toBe("conta");
    expect(supa.tabelas["saves"]!.size).toBe(0);
    const antes = store.getItem(PROFILE_KEY);
    conta.pressionar("agoraNao");
    await esperar(conta);
    expect(app.screen).toBe("title");
    expect(supa.tabelas["saves"]!.size).toBe(0);
    expect(store.getItem(PROFILE_KEY)).toBe(antes);
  });

  it("'Enviar para a conta' sobe o progresso e abre o menu", async () => {
    const { app, conta, supa } = await montar({ pre: async (s, st) => { comProgresso(s, st); await cadastrado(s); } });
    conta.pressionar("enviarLocal");
    await esperar(conta);
    expect(app.screen).toBe("title");
    expect(supa.tabelas["saves"]!.size).toBe(1);
  });
});

describe("criar conta no portão", () => {
  it("pede a confirmação da senha e o aceite; os links abrem os Termos e a Privacidade", async () => {
    const links: string[] = [];
    const { app, conta, supa } = await montar({ links });
    conta.pressionar("criar");
    expect(conta.tela).toBe("criar");
    expect(conta.campos.map((c) => c.id)).toEqual(["apelido", "email", "senha", "senha2"]);
    digitar(app, "Heroi_2"); app.keyDown("Tab"); digitar(app, "novo@b.co"); app.keyDown("Tab"); digitar(app, "senha-forte-1"); app.keyDown("Tab"); digitar(app, "outra-senha-1");
    conta.aceite = true;
    conta.pressionar("criar");
    await esperar(conta);
    expect(conta.mensagem?.texto).toBe("As senhas não são iguais");
    const l = conta.layout.links!;
    app.pointerDown(l.termos.x + 2, l.termos.y + 2);
    app.pointerDown(l.privacidade.x + 2, l.privacidade.y + 2);
    expect(links).toEqual(["/termos.html", "/privacidade.html"]);
    expect(supa.chamadas).not.toContain("signUp");
    // corrige e cria
    conta.campos[3]!.valor = "senha-forte-1";
    conta.pressionar("criar");
    await esperar(conta);
    expect(supa.chamadas).toContain("signUp");
    expect(app.screen).toBe("title");
  });

  it("tudo cabe na tela de 480x270", async () => {
    const { conta } = await montar();
    conta.pressionar("criar");
    const l = conta.layout;
    for (const r of [...l.campos, ...l.botoes, l.aceite!, l.links!.termos, l.links!.privacidade]) expect(r.y + r.h).toBeLessThanOrEqual(270);
    expect(l.linhasY).toBeLessThan(250);
  });

  it("colar funciona no campo em foco", async () => {
    const { app, conta } = await montar();
    app.colar("a@b.co");
    expect(conta.campos[0]!.valor).toBe("a@b.co");
  });
});
