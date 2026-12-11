// Tela de escolha de personagem (grade de retratos + painel do selecionado) e os dados que ela usa.
import { afterEach, describe, expect, it } from "vitest";
import { createProfile, fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { liberacao } from "../src/ui/liberacao";
import { BALANCED_BUTTON, SEED_FIELD, SELECT_PLAY_BUTTON, characterPanelAt, characterTileRect } from "../src/ui/layout";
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
      if (p === "fillText") return (s: string) => { texts.push(s); };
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

describe("grade de retratos", () => {
  it("3 colunas x 3 linhas, e o clique cai no retrato certo", () => {
    for (let i = 0; i < 9; i++) {
      const r = characterTileRect(i);
      expect(characterPanelAt(9, r.x + 3, r.y + 3)).toBe(i);
    }
    expect(characterTileRect(3).y).toBeGreaterThan(characterTileRect(0).y);
    expect(characterTileRect(3).x).toBe(characterTileRect(0).x);
  });

  it("clicar seleciona sem começar; o botão Jogar e o Enter confirmam", () => {
    const app = mk();
    const r = characterTileRect(8);
    app.pointerDown(r.x + 5, r.y + 5);
    expect([app.screen, app.selected]).toEqual(["select", 8]);
    app.pointerDown(SELECT_PLAY_BUTTON.x + 3, SELECT_PLAY_BUTTON.y + 3);
    expect([app.screen, app.run.character]).toEqual(["map", "bruxa_astral"]);
  });

  it("o painel mostra o nome inteiro, função, dificuldade, mecânica e o baralho do selecionado", () => {
    const app = mk();
    app.keyDown("4");
    const t = desenhar(app);
    expect(t).toContain("Alquimista Errante");
    expect(t).toContain("Controle e dano em área");
    expect(t).toContain("Dificuldade");
    expect(t).toContain("Mecânica");
    expect(t.some((x) => /^Baralho \(10\)/.test(x))).toBe(true);
    expect(t.some((x) => /^Nv \d+/.test(x))).toBe(true);
  });

  it("bloqueado: aparece o requisito, o botão fica desligado e Enter não começa a run", () => {
    liberacao.personagens = false;
    const app = mk(createProfile());
    app.keyDown("2"); // Mago: bloqueado no perfil novo
    const t = desenhar(app);
    expect(t).toContain("BLOQUEADO");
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
      expect(t).toContain("Mecânica");
      for (let j = 1; j <= 9; j++) expect(t).toContain(String(j)); // o número de cada retrato
      const r = characterTileRect(i);
      const tela = { w: 480, h: 270 };
      expect(r.x + r.w).toBeLessThanOrEqual(tela.w);
      expect(r.y + r.h).toBeLessThanOrEqual(tela.h);
    }
    app.keyDown("ArrowDown"); app.keyDown("ArrowDown");
    expect(app.selected).toBe(8);
  });

  it("Ascensão, semente e Modo Equilibrado continuam na tela e funcionando", () => {
    const app = mk();
    const t = desenhar(app);
    expect(t).toEqual(expect.arrayContaining(["Ascensão", "Semente", "Equilibrado: não"]));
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
