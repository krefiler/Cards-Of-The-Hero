// Tela de talentos com vários personagens: grade 3x3 à esquerda, árvore à direita com rolagem; e as outras listas (desbloqueios, Santuário).
import { afterEach, describe, expect, it } from "vitest";
import { createProfile, fullProfile, talentsOf, type Content, type Profile } from "../src/engine";
import { content as C0 } from "../src/data";
import { App } from "../src/ui/app";
import {
  LIST_ROW_H, LIST_VIEW, SELECT_DETAIL, TALENT_ROW_H, TALENT_VIEW, W, H, barraDeRolagem, characterTileRect, listRowIndexAt, maxScrollPx,
  talentRowIndexAt, talentRowRect, unlockRowRect, type Rect,
} from "../src/ui/layout";
import { liberacao } from "../src/ui/liberacao";
import { DESCRICAO_TALENTO_LINHAS, Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";
import { wrapLines } from "../src/ui/typography";
import { unlockRewardText } from "../src/ui/text";

afterEach(() => { liberacao.personagens = true; });

/** Conteúdo com 9 personagens (os 7 de verdade e 2 inventados só aqui), cada um com 6 talentos. */
function conteudoCom9(): Content {
  const chars = { ...C0.characters };
  const talents = [...C0.progression.talents];
  for (const id of ["extra_um", "extra_dois"]) {
    chars[id] = { ...structuredClone(C0.characters["guerreiro"]!), id, name: id === "extra_um" ? "Extra Um" : "Extra Dois" };
    for (const t of C0.progression.talents.filter((x) => x.character === "guerreiro")) talents.push({ ...structuredClone(t), id: `${t.id}-${id}`, character: id });
  }
  return { ...C0, characters: chars, progression: { ...C0.progression, talents } };
}
const C9 = conteudoCom9();

function fakeCtx() {
  const texts: { s: string; x: number; y: number; align: string }[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return (s: string, x: number, y: number) => { texts.push({ s, x, y, align: String(store["textAlign"] ?? "left") }); };
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

function abre(content: Content = C9, profile: Profile = fullProfile(content), over: Record<string, unknown> = {}) {
  const app = new App(content, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile, ...over }, () => 9);
  app.pressTitle(app.titleButtons.findIndex((b) => b.id === "characters"));
  return app;
}
const centro = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const dentro = (r: Rect) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;

describe("grade de personagens (nove retratos, a mesma da escolha de herói)", () => {
  it("a tela mostra os 9 do conteúdo simulado, dentro da tela e sem tocar o painel da direita", () => {
    expect(Object.keys(C9.characters)).toHaveLength(9);
    for (let i = 0; i < 9; i++) {
      const r = characterTileRect(i);
      expect(dentro(r)).toBe(true);
      expect(r.x + r.w).toBeLessThan(SELECT_DETAIL.x);
    }
  });

  it("clicar no retrato abre o personagem; nos nove", () => {
    const app = abre();
    app.keyDown("t");
    for (let i = 0; i < 9; i++) {
      const c = centro(characterTileRect(i));
      app.pointerDown(c.x, c.y);
      expect(app.viewed.id).toBe(app.characters[i]!.id);
    }
  });

  it("teclas 1 a 9 abrem o personagem da posição", () => {
    const app = abre();
    for (let i = 1; i <= 9; i++) {
      app.keyDown(String(i));
      expect(app.viewIndex).toBe(i - 1);
    }
    expect(app.screen).toBe("character");
  });

  it("setas andam pela grade (3 colunas) e param nas bordas; Q/E e PageUp/PageDown dão a volta", () => {
    const app = abre();
    app.keyDown("1");
    app.keyDown("ArrowLeft");
    expect(app.viewIndex).toBe(0);
    app.keyDown("ArrowRight");
    expect(app.viewIndex).toBe(1);
    app.keyDown("ArrowDown");
    expect(app.viewIndex).toBe(4);
    app.keyDown("ArrowDown");
    expect(app.viewIndex).toBe(7);
    app.keyDown("ArrowDown");
    expect(app.viewIndex).toBe(8); // não passa do último
    app.keyDown("ArrowUp");
    expect(app.viewIndex).toBe(5);
    app.keyDown("9");
    app.keyDown("e");
    expect(app.viewIndex).toBe(0);
    app.keyDown("q");
    expect(app.viewIndex).toBe(8);
    app.keyDown("PageDown");
    expect(app.viewIndex).toBe(0);
    app.keyDown("PageUp");
    expect(app.viewIndex).toBe(8);
  });

  it("os mesmos controles valem na árvore de talentos", () => {
    const app = abre();
    app.keyDown("t");
    expect(app.screen).toBe("talents");
    app.keyDown("5");
    expect(app.viewIndex).toBe(4);
    app.keyDown("e");
    expect(app.viewIndex).toBe(5);
    app.keyDown("ArrowRight");
    expect(app.viewIndex).toBe(6);
    const c = centro(characterTileRect(2));
    app.pointerDown(c.x, c.y);
    expect(app.viewIndex).toBe(2);
    expect(app.screen).toBe("talents");
  });

  it("abre já no último personagem jogado", () => {
    const store = new MemoryStore();
    const app = abre(C9, fullProfile(C9), { storage: store });
    app.keyDown("Escape");
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    app.keyDown("4");
    app.keyDown("Enter");
    expect(app.profile.preferencias?.ultimoPersonagem).toBe(app.characters[3]!.id);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "abandon"));
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "abandon"));
    app.pointerDown(5, 5); // fecha o resumo
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "characters"));
    expect(app.viewIndex).toBe(3);
  });

  it("sem run jogada, abre no personagem inicial", () => {
    const app = abre(C9, fullProfile(C9), { character: "mago" });
    expect(app.viewed.id).toBe("mago");
  });

  it("um personagem bloqueado fica na grade, mostra o requisito e não deixa comprar nem resetar", () => {
    liberacao.personagens = false;
    const p = { ...createProfile(), xp: { guerreiro: 5000 } };
    const app = abre(C9, p);
    app.keyDown("t");
    expect(app.viewedLiberado).toBe(true);
    const bloqueado = app.characters.findIndex((c) => !app.viewable.includes(c));
    expect(bloqueado).toBeGreaterThanOrEqual(0);
    app.keyDown(String(bloqueado + 1));
    expect(app.viewedLiberado).toBe(false);
    const antes = JSON.stringify(app.profile);
    app.buyTalentAt(0);
    app.keyDown("r");
    app.keyDown("r");
    expect(JSON.stringify(app.profile)).toBe(antes);
    expect(app.infoLines()[0]).toMatch(/bloqueado/);
  });
});

describe("árvore de talentos: rolagem", () => {
  it("os 6 talentos não cabem de uma vez na área da árvore: há rolagem e barra", () => {
    expect(TALENT_ROW_H * 6).toBeGreaterThan(TALENT_VIEW.h);
    expect(barraDeRolagem(TALENT_VIEW, 6 * TALENT_ROW_H, 0)).not.toBeNull();
    expect(barraDeRolagem(TALENT_VIEW, TALENT_VIEW.h, 0)).toBeNull();
  });

  it("a barra anda do topo ao fim da trilha, sempre dentro dela", () => {
    const h = 6 * TALENT_ROW_H;
    const topo = barraDeRolagem(TALENT_VIEW, h, 0)!;
    const fim = barraDeRolagem(TALENT_VIEW, h, h - TALENT_VIEW.h)!;
    expect(topo.polegar.y).toBe(topo.trilha.y);
    expect(fim.polegar.y + fim.polegar.h).toBe(fim.trilha.y + fim.trilha.h);
  });

  it("a roda rola a árvore sem passar do começo nem do fim, e trocar de personagem volta ao topo", () => {
    const app = abre();
    app.keyDown("t");
    const max = maxScrollPx(6, TALENT_ROW_H, TALENT_VIEW.h);
    expect(max).toBeGreaterThan(0);
    app.wheel(-1);
    expect(app.talentScroll).toBe(0);
    for (let i = 0; i < 50; i++) app.wheel(1);
    expect(app.talentScroll).toBe(max);
    app.keyDown("e");
    expect(app.talentScroll).toBe(0);
  });

  it("o último talento é alcançável: com a árvore rolada ao fim, ele fica inteiro na área e o clique compra o certo", () => {
    const p = { ...fullProfile(C9), xp: { guerreiro: 100000 } };
    const app = abre(C9, p);
    app.keyDown("1");
    app.keyDown("t");
    for (let i = 0; i < 50; i++) app.wheel(1);
    const r = talentRowRect(5, app.talentScroll);
    expect(r.y + r.h).toBeLessThanOrEqual(TALENT_VIEW.y + TALENT_VIEW.h);
    const c = centro(r);
    expect(talentRowIndexAt(6, c.x, c.y, app.talentScroll)).toBe(5);
    const alvo = talentsOf(C9, "guerreiro")[5]!;
    app.pointerDown(c.x, c.y);
    expect(app.profile.talents["guerreiro"]?.[alvo.id]).toBe(1);
  });

  it("linhas rolada para fora da área não recebem clique", () => {
    expect(talentRowIndexAt(6, 300, TALENT_VIEW.y - 3, 0)).toBe(-1);
    expect(talentRowIndexAt(6, 300, TALENT_VIEW.y + TALENT_VIEW.h + 3, 0)).toBe(-1);
  });

  it("Tab leva o foco ao talento seguinte e rola até ele aparecer; Enter compra o focado", () => {
    const p = { ...fullProfile(C9), xp: { guerreiro: 100000 } };
    const app = abre(C9, p);
    app.keyDown("1");
    app.keyDown("t");
    for (let i = 0; i < 5; i++) app.keyDown("Tab");
    expect(app.talentFocus).toBe(5);
    const r = talentRowRect(5, app.talentScroll);
    expect(r.y).toBeGreaterThanOrEqual(TALENT_VIEW.y);
    expect(r.y + r.h).toBeLessThanOrEqual(TALENT_VIEW.y + TALENT_VIEW.h);
    app.keyDown("Enter");
    expect(app.profile.talents["guerreiro"]?.[talentsOf(C9, "guerreiro")[5]!.id]).toBe(1);
    app.keyDown("Tab");
    expect(app.talentFocus).toBe(0);
    expect(app.talentScroll).toBe(0);
  });
});

describe("nada fica cortado", () => {
  it("toda descrição de talento do jogo cabe em 2 linhas na largura da linha (fonte de 6 por letra, a de pior caso)", () => {
    const medida = (s: string) => s.length * 6;
    for (const t of C0.progression.talents) {
      const linhas = wrapLines(medida, t.description, TALENT_VIEW.w - 10);
      expect(linhas.length, `${t.character}/${t.id}`).toBeLessThanOrEqual(DESCRICAO_TALENTO_LINHAS);
    }
  });

  it("nome do talento e o '0/3' e o custo cabem na primeira linha da linha", () => {
    for (const t of C0.progression.talents) expect(t.name.length * 6, t.id).toBeLessThanOrEqual(130);
  });

  it("com os 9 personagens, a tela de talentos desenha tudo dentro da tela, em cada personagem e em cada rolagem", () => {
    const app = abre();
    app.keyDown("t");
    const { ctx, texts } = fakeCtx();
    const r = new Renderer(ctx, app, 1);
    for (let i = 1; i <= 9; i++) {
      app.keyDown(String(i));
      for (const rolar of [0, 1, 99]) {
        texts.length = 0;
        for (let k = 0; k < 99; k++) app.wheel(-1);
        for (let k = 0; k < rolar; k++) app.wheel(1);
        r.frame();
        expect(texts.length).toBeGreaterThan(20);
        for (const t of texts) {
          const w = t.s.length * 6;
          const x0 = t.align === "center" ? t.x - w / 2 : t.align === "right" ? t.x - w : t.x;
          expect(x0, t.s).toBeGreaterThanOrEqual(0);
          expect(x0 + w, t.s).toBeLessThanOrEqual(W + 1);
          expect(t.y, t.s).toBeLessThan(H);
        }
      }
    }
  });

  it("a tela do personagem e a de talentos desenham o nível de cada um embaixo do retrato", () => {
    const app = abre();
    const { ctx, texts } = fakeCtx();
    const r = new Renderer(ctx, app, 1);
    r.frame();
    expect(texts.filter((t) => /^Nv \d+$/.test(t.s))).toHaveLength(9);
    app.keyDown("t");
    texts.length = 0;
    r.frame();
    expect(texts.filter((t) => /^Nv \d+$/.test(t.s))).toHaveLength(9);
  });
});

describe("outras telas com listas", () => {
  it("desbloqueios: as linhas não cabem na tela, então rolam; a última aparece inteira ao fim", () => {
    const n = C0.unlocks.length;
    expect(24 + n * LIST_ROW_H).toBeGreaterThan(LIST_VIEW.y + LIST_VIEW.h); // sem rolagem a lista invadiria a linha de informação
    const app = abre();
    app.keyDown("Escape");
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "unlocks"));
    expect(app.screen).toBe("unlocks");
    for (let i = 0; i < 20; i++) app.wheel(1);
    const r = unlockRowRect(n - 1, app.listScroll);
    expect(r.y + r.h).toBeLessThanOrEqual(LIST_VIEW.y + LIST_VIEW.h);
    app.wheel(-1);
    app.pointerMove(r.x + 5, r.y + 5);
    expect(listRowIndexAt(n, 30, unlockRowRect(2, app.listScroll).y + 4, app.listScroll)).toBe(2);
  });

  it("Santuário do Herói: as 7 melhorias cabem sem rolar; se vierem mais, rola", () => {
    const n = C0.progression.workshop.length;
    expect(maxScrollPx(n, LIST_ROW_H, LIST_VIEW.h)).toBe(0);
    expect(maxScrollPx(9, LIST_ROW_H, LIST_VIEW.h)).toBeGreaterThan(0);
  });

  it("o texto das linhas de desbloqueios, do Santuário e das Opções cabe na largura (6 por letra)", () => {
    const larg = (s: string) => s.length * 6;
    for (const w of C0.progression.workshop) {
      expect(larg(w.name), w.id).toBeLessThanOrEqual(250);
      expect(larg(w.description), w.id).toBeLessThanOrEqual(448 - 12);
    }
    for (const u of C0.unlocks) {
      expect(larg(u.name), u.id).toBeLessThanOrEqual(290);
      expect(larg(`Recompensa: ${unlockRewardText(C0, u.reward)}`), u.id).toBeLessThanOrEqual(448 - 12);
    }
    for (const l of ["Sem carta jogável, termina o turno em ~0,5 s (clique no botão cancela)", "Sem tremor de tela, recuo dos golpes e barra suave (tecla M)"]) expect(larg(l)).toBeLessThanOrEqual(448 - 12);
  });
});
