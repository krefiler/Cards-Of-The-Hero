import { fillTextJuntando } from "./helpers";
// Tela de escolha de personagem (grade de retratos + painel do selecionado) e os dados que ela usa.
import { afterEach, describe, expect, it } from "vitest";
import { createProfile, fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { liberacao } from "../src/ui/liberacao";
import { BALANCED_BUTTON, SEED_FIELD, SELECT_MECANICA, SELECT_PLAY_BUTTON, SELECT_RELIC, characterPanelAt, characterTileRect, miniCartaRect, selectTabRect } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";

afterEach(() => { liberacao.personagens = true; });

const mk = (profile = fullProfile(C)) => {
  const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile }, () => 9);
  app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
  return app;
};
function desenhar(app: App) {
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return fillTextJuntando(texts);
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  new Renderer(ctx, app, 1).frame();
  return texts;
}

describe("dados da tela de escolha", () => {
  it("todo herói tem função, dificuldade de 1 a 3 e cor", () => {
    for (const ch of Object.values(C.characters)) {
      expect(ch.funcao, ch.id).toBeTruthy();
      expect([1, 2, 3], ch.id).toContain(ch.dificuldade);
      expect(ch.cor, ch.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(ch.description, ch.id).toBeTruthy();
    }
  });
});

describe("faixa de retratos", () => {
  it("uma fileira no alto com os nove, na ordem, e o clique cai no retrato certo", () => {
    for (let i = 0; i < 9; i++) {
      const r = characterTileRect(i);
      expect(characterPanelAt(9, r.x + 3, r.y + 3)).toBe(i);
      expect(r.y).toBe(characterTileRect(0).y);
      if (i > 0) expect(r.x).toBeGreaterThan(characterTileRect(i - 1).x + characterTileRect(i - 1).w - 1);
    }
    expect(characterTileRect(8).x + characterTileRect(8).w).toBeLessThanOrEqual(480);
  });

  it("clicar seleciona sem começar; o botão Jogar e o Enter confirmam", () => {
    const app = mk();
    const r = characterTileRect(8);
    app.pointerDown(r.x + 5, r.y + 5);
    expect([app.screen, app.selected]).toEqual(["select", 8]);
    app.pointerDown(SELECT_PLAY_BUTTON.x + 3, SELECT_PLAY_BUTTON.y + 3);
    expect([app.screen, app.run.character]).toEqual(["map", "bruxa_astral"]);
  });

  it("o painel mostra o nome da classe, \"Nome, título\", as abas, os atributos reais, a mecânica e o baralho inicial em mini-cartas", () => {
    const app = mk();
    app.keyDown("4");
    const t = desenhar(app);
    const ch = C.characters["alquimista"]!;
    expect(t).toContain(ch.name);
    expect(t).toEqual(expect.arrayContaining(["Baralho", "Talentos", "Feitos", "Baralho inicial", `${ch.maxHp}`, `${ch.maxEnergy}`, C.relics[ch.startingRelic!]!.name]));
    expect(t.some((x) => x.startsWith(ch.description!.slice(0, 14)))).toBe(true); // a mecânica, numa linha
    expect(t.some((x) => /, /.test(x) && x.startsWith("Alquimista") === false && /^[A-ZÀ-Ú]/.test(x) && x.includes("o ") || /^[A-Za-zÀ-ú]+, /.test(x))).toBe(true); // "Nome, título"
    const nomesDasCartas = [...new Set(ch.starterDeck)].map((id) => C.cards[id]!.name);
    for (const n of nomesDasCartas) expect(t.some((x) => n.startsWith(x) || x === n || n.includes(x)), n).toBe(true);
    const repetidas = ch.starterDeck.some((id) => ch.starterDeck.filter((x) => x === id).length > 1);
    expect(t.some((x) => /^x\d$/.test(x))).toBe(repetidas);
  });

  it("a mecânica (até 3 linhas) e a relíquia (até 2) saem inteiras, sem \"...\" nem abreviação, em todo herói", () => {
    const app = mk();
    for (let i = 0; i < app.characters.length; i++) {
      app.keyDown(String(i + 1));
      const ch = app.characters[i]!;
      const t = desenhar(app);
      expect(t.filter((x) => x.includes("...")), ch.id).toEqual([]);
      const corpo = t.join(" ").replace(/\s+/g, " ");
      for (const w of ch.description!.split(/\s+/)) expect(corpo, `${ch.id}: ${w}`).toContain(w.replace(/-$/, ""));
      expect(t, `${ch.id}: nome da classe`).toContain(ch.name);
      for (const w of C.relics[ch.startingRelic!]!.name.split(/\s+/)) expect(corpo, `${ch.id} relíquia: ${w}`).toContain(w);
    }
  });

  it("as abas: Talentos abre a árvore do herói (Esc volta à página), Feitos mostra os marcos e Baralho volta ao baralho", () => {
    const app = mk();
    app.keyDown("2");
    app.keyDown("f");
    expect(app.heroTab).toBe(2);
    expect(desenhar(app)).toContain("Feitos");
    app.keyDown("b");
    expect(app.heroTab).toBe(0);
    app.keyDown("t");
    expect([app.screen, app.viewed.id]).toEqual(["talents", "mago"]);
    app.keyDown("Escape");
    expect([app.screen, app.selected]).toEqual(["select", 1]);
    const tab = selectTabRect(1);
    app.pointerDown(tab.x + 3, tab.y + 3);
    expect(app.screen).toBe("talents");
  });

  it("clicar numa mini-carta mostra a carta grande, e qualquer clique ou tecla fecha", () => {
    const app = mk();
    const ch = app.characters[0]!;
    const ids = [...new Set(ch.starterDeck)];
    const r = miniCartaRect(1, ids.length);
    app.pointerDown(r.x + 3, r.y + 3);
    expect(app.cartaAmpliada).toBe(ids[1]);
    expect(desenhar(app)).toContain("Clique para fechar");
    app.pointerDown(5, 250);
    expect(app.cartaAmpliada).toBeNull();
    app.pointerDown(r.x + 3, r.y + 3);
    app.keyDown("Escape");
    expect([app.cartaAmpliada, app.screen]).toEqual([null, "select"]);
  });

  it("a relíquia e a mecânica têm dica com o texto inteiro (mouse ou toque)", () => {
    const app = mk();
    app.pointerMove(SELECT_RELIC.x + 4, SELECT_RELIC.y + 4);
    expect(app.hoverDica).toBe("relic");
    app.pointerMove(SELECT_MECANICA.x + 4, SELECT_MECANICA.y + 4);
    expect(app.hoverDica).toBe("mecanica");
    app.pointerMove(5, 250);
    app.pointerDown(SELECT_MECANICA.x + 4, SELECT_MECANICA.y + 4);
    expect(app.dicaFixa).toBe("mecanica");
    const t = desenhar(app);
    expect(t).toContain("Mecânica");
    expect(t.some((x) => C.characters["guerreiro"]!.description!.startsWith(x) && x.length > 10)).toBe(true);
  });

  it("bloqueado: aparece o requisito, o botão fica desligado e Enter não começa a run", () => {
    liberacao.personagens = false;
    const app = mk(createProfile());
    app.keyDown("2"); // Mago: bloqueado no perfil novo
    const t = desenhar(app);
    expect(t).toContain("BLOQUEADO");
    expect(t).not.toContain("Baralho inicial");
    app.keyDown("Enter");
    expect(app.screen).toBe("select");
    expect(app.notice).toMatch(/bloqueado/);
  });
});

describe("com 9 personagens", () => {
  const base = C.characters["alquimista"]!;
  const extra = (id: string, name: string) => ({ ...base, id, name, description: "Mecânica de teste com um texto um pouco mais longo para ocupar três linhas no painel da direita sem cortar nada." });
  const C9 = {
    ...C,
    characters: {
      ...C.characters,
      guardiao: extra("guardiao", "Guardião Silvestre"), assassino: extra("assassino", "Assassino"), necromante: extra("necromante", "Necromante"),
    },
  };

  it("os nove retratos aparecem, e o nome inteiro de cada um sai no painel quando é selecionado", () => {
    const app = new App(C9, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: createProfile() }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    expect(app.characters).toHaveLength(9);
    const nomes = app.characters.map((c) => c.name);
    for (let i = 0; i < 9; i++) {
      app.keyDown(String(i + 1));
      expect(app.selected).toBe(i);
      const t = desenhar(app);
      expect(t, nomes[i]).toContain(nomes[i]!);
      expect(t).toContain("Baralho inicial");
      const r = characterTileRect(i);
      const tela = { w: 480, h: 270 };
      expect(r.x + r.w).toBeLessThanOrEqual(tela.w);
      expect(r.y + r.h).toBeLessThanOrEqual(tela.h);
    }
    app.keyDown("ArrowDown"); // cima e baixo não trocam de herói
    expect(app.selected).toBe(8);
  });

  it("Ascensão, semente e Modo Equilibrado continuam na tela e funcionando", () => {
    const app = mk();
    const t = desenhar(app);
    expect(t).toEqual(expect.arrayContaining(["Ascensão", "Equilibrado", "aleatória", "Jogar"]));
    app.pointerDown(BALANCED_BUTTON.x + 3, BALANCED_BUTTON.y + 3);
    expect(app.balancedMode).toBe(true);
    app.pointerDown(SEED_FIELD.x + 3, SEED_FIELD.y + 3);
    app.keyDown("4"); app.keyDown("2");
    expect(app.seedText).toBe("42");
    app.keyDown("Enter");
    app.keyDown("Enter");
    expect(app.run.seed).toBe(42);
    expect(app.run.balanced).toBe(true);
  });
});
