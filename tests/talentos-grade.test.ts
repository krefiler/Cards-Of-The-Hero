// Tela de talentos com vários personagens: grade 3x3 à esquerda, árvore à direita com rolagem; e as outras listas (desbloqueios, Santuário).
import { afterEach, describe, expect, it } from "vitest";
import { createProfile, fullProfile, talentsOf, type Content, type Profile } from "../src/engine";
import { content as C0 } from "../src/data";
import { App } from "../src/ui/app";
import {
  LIST_ROW_H, LIST_VIEW, SELECT_DETAIL, TALENT_ROW_H, TALENT_VIEW, W, H, talentChipRect, talentLayout, talentMaxScroll, barraDeRolagem, characterTileRect, listRowIndexAt, maxScrollPx,
  unlockRowRect, type Rect,
} from "../src/ui/layout";
import { liberacao } from "../src/ui/liberacao";
import { DESCRICAO_TALENTO_LINHAS, Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";
import { wrapLines } from "../src/ui/typography";
import { unlockRewardText } from "../src/ui/text";

afterEach(() => { liberacao.personagens = true; });

/** Conteúdo com 9 personagens (os 9 de verdade e 1 inventado só aqui), cada um com seus talentos. */
function conteudoCom9(): Content {
  const chars = { ...C0.characters };
  const talents = [...C0.progression.talents];
  for (const id of ["extra_um"]) {
    chars[id] = { ...structuredClone(C0.characters["mago"]!), id, name: id === "extra_um" ? "Extra Um" : "Extra Dois" };
    for (const t of C0.progression.talents.filter((x) => x.character === "mago")) talents.push({ ...structuredClone(t), id: `${t.id}-${id}`, character: id });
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
    expect(Object.keys(C9.characters)).toHaveLength(10);
    for (let i = 0; i < 9; i++) {
      const r = characterTileRect(i);
      expect(dentro(r)).toBe(true);
      expect(r.x + r.w).toBeLessThan(SELECT_DETAIL.x);
    }
  });

  it("clicar no retrato abre o personagem; nos nove", () => {
    const app = abre();
    app.keyDown("t");
    const n = Math.min(9, app.characters.length);
    for (let i = 0; i < n; i++) {
      const c = centro(talentChipRect(i, n));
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
    app.keyDown("ArrowRight"); // na tela de talentos as setas andam pelos nós, não trocam de herói
    expect(app.viewIndex).toBe(5);
    const c = centro(talentChipRect(2, Math.min(9, app.characters.length)));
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
  it("a lista simples de 6 cabe na área; com 20 linhas haveria barra e rolagem", () => {
    const l6 = talentLayout(Array.from({ length: 6 }, () => ({})), null);
    expect(talentMaxScroll(l6)).toBe(0);
    const l20 = talentLayout(Array.from({ length: 20 }, () => ({})), null);
    expect(talentMaxScroll(l20)).toBeGreaterThan(0);
    expect(barraDeRolagem(TALENT_VIEW, l20.height, 0)).not.toBeNull();
    expect(barraDeRolagem(TALENT_VIEW, TALENT_VIEW.h, 0)).toBeNull();
  });

  it("a barra anda do topo ao fim da trilha, sempre dentro dela", () => {
    const h = 20 * TALENT_ROW_H;
    const topo = barraDeRolagem(TALENT_VIEW, h, 0)!;
    const fim = barraDeRolagem(TALENT_VIEW, h, h - TALENT_VIEW.h)!;
    expect(topo.polegar.y).toBe(topo.trilha.y);
    expect(fim.polegar.y + fim.polegar.h).toBe(fim.trilha.y + fim.trilha.h);
  });

  it("a árvore do Necromante (tronco + 7 andares) cabe inteira na área, sem cortar nó nenhum", () => {
    const t = talentsOf(C9, "necromante");
    const l = talentLayout(t, ["ossario", "ceifador", "sangue"]);
    expect(l.nodes.length).toBe(t.length);
    for (const r of l.nodes) {
      expect(r.x).toBeGreaterThanOrEqual(TALENT_VIEW.x);
      expect(r.x + r.w).toBeLessThanOrEqual(TALENT_VIEW.x + TALENT_VIEW.w);
      expect(r.y).toBeGreaterThanOrEqual(TALENT_VIEW.y);
      expect(r.y + r.h).toBeLessThanOrEqual(TALENT_VIEW.y + TALENT_VIEW.h);
    }
    // nenhum nó encosta noutro
    l.nodes.forEach((a, i) => l.nodes.forEach((b, j) => {
      if (i < j) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${t[i]!.id} x ${t[j]!.id}`).toBe(false);
    }));
  });

  it("os andares sobem: o tronco embaixo, o final em cima, e as duas opções ficam lado a lado", () => {
    const t = talentsOf(C9, "necromante");
    const l = talentLayout(t, ["ossario", "ceifador", "sangue"]);
    const r = (id: string) => l.nodes[t.findIndex((x) => x.id === id)]!;
    expect(r("pele-palida").y).toBeGreaterThan(r("medula-densa").y);
    expect(r("medula-densa").y).toBeGreaterThan(r("lanterna-cheia").y);
    expect(r("rei-dos-ossos").y).toBeLessThan(r("exercito-em-furia").y);
    expect(r("lanterna-cheia").y).toBe(r("esqueleto-afiado").y);
    expect(r("lanterna-cheia").x).toBeLessThan(r("esqueleto-afiado").x);
    expect(r("rei-dos-ossos").x).toBeLessThan(r("ceifa-eterna").x); // uma coluna por ramo
    expect(r("ceifa-eterna").x).toBeLessThan(r("coracao-negro").x);
  });

  it("setas andam pelos nós da árvore, Enter compra, e o clique compra o nó sob o ponteiro", () => {
    const p = { ...fullProfile(C9), xp: { necromante: 100000 } };
    const app = abre(C9, p);
    app.keyDown(String(app.characters.findIndex((c) => c.id === "necromante") + 1));
    app.keyDown("t");
    const t = talentsOf(C9, "necromante");
    const foco = () => t[app.talentFocus]!.id;
    app.focarTalento(t.findIndex((x) => x.id === "medula-densa"));
    app.keyDown("ArrowUp");
    expect(["lanterna-cheia", "esqueleto-afiado"]).toContain(foco());
    app.keyDown("ArrowRight");
    expect(foco()).toBe("esqueleto-afiado");
    app.keyDown("ArrowLeft");
    expect(foco()).toBe("lanterna-cheia");
    app.keyDown("ArrowDown");
    expect(foco()).toBe("medula-densa");
    app.keyDown("Enter");
    expect(app.profile.talents["necromante"]?.["medula-densa"]).toBe(1);
    const alvo = app.talentLayout.nodes[t.findIndex((x) => x.id === "lanterna-cheia")]!;
    const c = centro(alvo);
    expect(app.talentAt(c.x, c.y)).toBe(t.findIndex((x) => x.id === "lanterna-cheia"));
    app.pointerDown(c.x, c.y);
    expect(app.profile.talents["necromante"]?.["lanterna-cheia"]).toBe(1);
  });

  it("trocar de personagem na tela de talentos funciona com o mouse e com as teclas, em todos os personagens", () => {
    const app = abre();
    app.keyDown("t");
    const n = Math.min(9, app.characters.length);
    const vistos = new Set<string>();
    for (let i = 0; i < n; i++) {
      const c = centro(talentChipRect(i, n));
      app.pointerMove(c.x, c.y);
      app.pointerDown(c.x, c.y);
      vistos.add(app.viewed.id);
    }
    expect(vistos.size).toBe(n);
    app.keyDown("1");
    app.keyDown("q");
    expect(app.viewIndex).toBe(n - 1);
    expect(app.screen).toBe("talents");
  });

  it("a roda não passa do começo nem do fim da área", () => {
    const app = abre();
    app.keyDown("t");
    for (let i = 0; i < 50; i++) app.wheel(1);
    expect(app.talentScroll).toBeLessThanOrEqual(talentMaxScroll(app.talentLayout));
    for (let i = 0; i < 50; i++) app.wheel(-1);
    expect(app.talentScroll).toBe(0);
  });

  it("Tab leva o foco ao talento seguinte; Enter compra o focado", () => {
    const p = { ...fullProfile(C9), xp: { mago: 100000 } };
    const app = abre(C9, p, { character: "mago" });
    app.keyDown("2"); // o Mago é o 2º da grade
    app.keyDown("t");
    // o foco começa no 1º talento da árvore (tronco, andar 1): Enter o compra; Tab leva ao seguinte
    expect(app.talentFocus).toBe(0);
    app.keyDown("Enter");
    expect(app.profile.talents["mago"]?.[talentsOf(C9, "mago")[0]!.id]).toBe(1);
    app.keyDown("Tab");
    expect(app.talentFocus).toBe(1);
    for (let i = talentsOf(C9, "mago").length - 2; i > 0; i--) app.keyDown("Tab");
    expect(app.talentFocus).toBe(talentsOf(C9, "mago").length - 1);
    app.keyDown("Tab");
    expect(app.talentFocus).toBe(0);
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
    const visivel = Math.floor(app.listScroll / LIST_ROW_H) + 1; // uma linha que está na área rolável
    expect(listRowIndexAt(n, 30, unlockRowRect(visivel, app.listScroll).y + 4, app.listScroll)).toBe(visivel);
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

describe("recompensa de carta nos desbloqueios mostra o personagem", () => {
  it("o texto traz o nome do personagem dono de cada carta", () => {
    const u = C0.unlocks.find((x) => x.id === "tres-elites")!;
    const dono = (id: string) => C0.characters[C0.cards[id]!.character ?? ""]?.name;
    expect(unlockRewardText(C0, u.reward)).toBe(`carta${u.reward.type === "card" && u.reward.ids.length > 1 ? "s" : ""}: Couraça de Espinhos (${dono("couraca-de-espinhos")}), Trovão (${dono("trovao")})`);
    expect(unlockRewardText(C0, u.reward)).toMatch(/Couraça de Espinhos \(Guerreiro\), Trovão \(Maga\)/);
  });
});
