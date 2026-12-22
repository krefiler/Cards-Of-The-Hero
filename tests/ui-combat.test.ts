// Interface do combate: carta jogada voa até o destino, carta ampliada só no mouse sobre a mão, barra de Poderes,
// ícones de status, dicas com atraso, e nada cobrindo personagens, inimigos e intenções.
import { fillTextJuntando } from "./helpers";
import { describe, expect, it } from "vitest";
import { createProfile, fullProfile, type CardInstance } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import {
  DISCARD_PILE, END_TURN, EXHAUST_PILE, H, HERO, HAND_Y, CHAO_Y, STATUS_DY, enemyPlace, PREVIEW_H, PREVIEW_W, W, enemyRect, handRects, intentRect, placeTooltip, potionSlotRect,
  OPCOES_COMBAT_BUTTON, CHIPS_Y, CHIPS_Y_HEROI, powerRect, previewRect, relicCombatRect, POWER_ICON, CARD_W, CARD_H, type Rect,
} from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import {
  CHIP_H, GLYPHS, PLAY_FLIGHT_MS, TOOLTIP_DELAY_MS, TOOLTIP_LIFE_MS, TooltipTimer, destinationOf, layoutChips, powerCounter, powerIcons, statusStyle,
} from "../src/ui/statusicons";

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const textWidth = (s: string) => s.length * 6.5;

/** Contexto de desenho falso: guarda o texto desenhado e ignora o resto. */
function fakeCtx() {
  const texts: string[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return fillTextJuntando(texts);
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

/** Combate da Elfa (ou do personagem dado) já na tela, com a mão escolhida. */
function setup(hand: string[], character = "elfa") {
  const app = new App(C, { seed: 4, character, profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: CardInstance[]; player: { energy: number; statuses: Record<string, number> }; enemies: { statuses: Record<string, number>; hp: number; maxHp: number }[] };
    view: { hand: CardInstance[]; energy: number; powers: CardInstance[]; enemies: { statuses: Record<string, number> }[]; player: { statuses: Record<string, number> } };
    dispatch(a: unknown): void;
  };
  g.state.hand = hand.map((id, i) => ({ uid: 9000 + i, id }));
  g.view.hand = g.state.hand.map((c) => ({ ...c }));
  g.state.player.energy = 5;
  g.view.energy = 5;
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  const { ctx, texts } = fakeCtx();
  const renderer = new Renderer(ctx, app, 1);
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  return { app, g, renderer, texts, frames };
}
const flyingOf = (r: Renderer) => (r as unknown as { flying: { to: { x: number; y: number }; dur: number; shrink: number; card: CardInstance }[] }).flying;

// ---------------------------------------------------------------- A carta jogada voa até o destino

describe("carta jogada", () => {
  it("o destino vem da carta: Poder, exaustão ou descarte", () => {
    expect(destinationOf(C.cards["flecha"]!)).toBe("discard");
    expect(destinationOf(C.cards["foco"]!)).toBe("exhaust");
    expect(destinationOf(C.cards["olho-treinado"]!)).toBe("power");
    expect(destinationOf(C.cards["tempestade-de-flechas"]!)).toBe("exhaust");
  });

  it("viaja uns 0,4 s até o descarte, sem parar no campo", () => {
    expect(PLAY_FLIGHT_MS).toBeGreaterThanOrEqual(350);
    expect(PLAY_FLIGHT_MS).toBeLessThanOrEqual(450);
    const { g, renderer, frames } = setup(["flecha", "salto-para-tras"]);
    frames(2);
    g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    frames(6);
    const f = flyingOf(renderer);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ dur: PLAY_FLIGHT_MS, shrink: 0 });
    expect(f[0]!.to).toEqual({ x: DISCARD_PILE.x + (DISCARD_PILE.w - CARD_W) / 2, y: DISCARD_PILE.y + (DISCARD_PILE.h - CARD_H) / 2 });
    frames(40);
    expect(flyingOf(renderer)).toHaveLength(0); // chegou e sumiu
  });

  it("carta com Exaurir vai para a pilha de exaustão, e uma só viagem por carta", () => {
    const { g, renderer, frames } = setup(["foco", "flecha"]);
    frames(2);
    g.dispatch({ type: "playCard", handIndex: 0 });
    frames(30); // passa por todos os eventos da carta (inclusive o de exaustão e o fim do lote)
    const all = flyingOf(renderer);
    expect(all.filter((f) => f.card.id === "foco")).toHaveLength(0);
    frames(1);
    const again = setup(["foco"]);
    again.frames(2);
    again.g.dispatch({ type: "playCard", handIndex: 0 });
    again.frames(4);
    const travelling = flyingOf(again.renderer).filter((f) => f.card.id === "foco");
    expect(travelling).toHaveLength(1);
    expect(travelling[0]!.to).toEqual({ x: EXHAUST_PILE.x + (EXHAUST_PILE.w - CARD_W) / 2, y: EXHAUST_PILE.y + (EXHAUST_PILE.h - CARD_H) / 2 });
    again.frames(4);
    expect(flyingOf(again.renderer).filter((f) => f.card.id === "foco").length).toBeLessThanOrEqual(1);
  });

  it("o Poder voa até o ícone dele na barra de Poderes, encolhendo", () => {
    const { g, renderer, frames } = setup(["olho-treinado"]);
    frames(2);
    g.dispatch({ type: "playCard", handIndex: 0 });
    frames(4);
    const f = flyingOf(renderer);
    expect(f).toHaveLength(1);
    const slot = powerRect(0);
    expect(f[0]!.to).toEqual({ x: slot.x + (slot.w - CARD_W) / 2, y: slot.y + (slot.h - CARD_H) / 2 });
    expect(f[0]!.shrink).toBeGreaterThan(0.5);
    frames(40);
    expect(g.view.powers.map((c) => c.id)).toEqual(["olho-treinado"]);
  });

  it("nenhuma carta fica parada no campo depois de jogada (o Poder também não)", () => {
    const { g, renderer, frames } = setup(["olho-treinado", "flecha"]);
    frames(2);
    g.dispatch({ type: "playCard", handIndex: 0 });
    frames(80);
    g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    frames(80);
    expect(flyingOf(renderer)).toHaveLength(0);
    expect((renderer as unknown as { launched: Set<number> }).launched.size).toBeLessThanOrEqual(1); // só o Poder, que não tem cardGone
  });
});

// ---------------------------------------------------------------- A carta ampliada

describe("carta ampliada", () => {
  it("a descrição inteira está na carta pequena; com o mouse em cima, a prévia ampliada repete o texto (e some ao tirar o mouse)", () => {
    const { app, texts, frames } = setup(["tiro-de-misericordia", "flecha"]);
    frames(3);
    const conta = () => (texts.join("|").match(/triplo/gi) ?? []).length;
    const parado = conta();
    expect(parado).toBeGreaterThan(0); // a carta pequena já traz o texto completo
    const r = handRects(2)[0]!;
    app.pointerMove(r.x + 5, HAND_Y + 5);
    texts.length = 0;
    frames(12); // a ampliação leva ~100 ms
    expect(conta()).toBeGreaterThan(parado);
    app.pointerMove(2, 2);
    texts.length = 0;
    frames(2);
    expect(conta()).toBeLessThanOrEqual(parado);
  });

  it("fica na base da tela, por cima de tudo, mas sem cobrir o botão de encerrar o turno nem o do menu", () => {
    for (const n of [1, 3, 5, 8, 10]) {
      for (let i = 0; i < n; i++) {
        const p = previewRect(handRects(n, i)[i]!);
        expect(p.w).toBe(PREVIEW_W);
        expect(p.h).toBe(PREVIEW_H);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y + p.h).toBeLessThanOrEqual(H);
        for (const other of [END_TURN, OPCOES_COMBAT_BUTTON]) expect(overlap(p, other), `mão ${n}, carta ${i}`).toBe(false);
      }
    }
  });

  it("sobe sobre o piso (só enquanto o mouse está na carta): a base fica na borda de baixo e a mão fica por cima do piso", () => {
    const p = previewRect(handRects(5, 2)[2]!);
    expect(p.y + p.h).toBeGreaterThanOrEqual(H - 4); // encostada embaixo (com 2 unidades de folga)
    expect(p.y + p.h).toBeLessThanOrEqual(H);
    expect(p.y).toBeLessThan(HAND_Y);
    expect(HAND_Y).toBeGreaterThanOrEqual(CHAO_Y - 2); // as cartas começam na linha do chão (só tocam nos pés)
  });
});

// ---------------------------------------------------------------- Barra de Poderes

describe("barra de Poderes ativos", () => {
  it("fica sob o contador de turno, com ícones de 32 pixels internos (16 unidades), sem cobrir ninguém", () => {
    expect(POWER_ICON * 2).toBe(32);
    for (let i = 0; i < 8; i++) {
      const r = powerRect(i);
      expect(r.w).toBe(16);
      expect(r.h).toBe(16);
      expect(r.y).toBeGreaterThan(12); // abaixo do contador de turno (y 4, 8 de altura)
      for (const other of [HERO, ...[0, 1, 2, 3, 4].flatMap((e) => [enemyRect(e, 5), intentRect(e, 5)]), relicCombatRect(0)]) expect(overlap(r, other)).toBe(false);
      if (i > 0) expect(r.x).toBeGreaterThanOrEqual(powerRect(i - 1).x + 16);
    }
    // Na coluna do herói, abaixo das fileiras de status e acima da cabeça: junto da barra de vida, nunca solta na arena.
    expect(powerRect(0).y).toBeGreaterThanOrEqual(CHIPS_Y_HEROI + 12);
    expect(powerRect(0).y + POWER_ICON).toBeLessThanOrEqual(HERO.y);
  });

  it("não choca com as relíquias nem com as poções", () => {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 10; j++) expect(overlap(powerRect(i), relicCombatRect(j))).toBe(false);
      for (let j = 0; j < 3; j++) expect(overlap(powerRect(i), potionSlotRect(j, 3))).toBe(false);
    }
  });

  it("um ícone por Poder em jogo, com símbolo próprio; o contador mostra o status ou as cópias", () => {
    const powers: CardInstance[] = ["instinto-cacador", "olho-treinado", "olho-treinado", "sombra-da-floresta"].map((id, i) => ({ uid: i, id }));
    const icons = powerIcons(C, powers, { hunter: 1, olhoTreinado: 2, shadow: 1 });
    expect(icons.map((i) => i.card)).toEqual(["instinto-cacador", "olho-treinado", "sombra-da-floresta"]);
    expect(icons.map((i) => i.copies)).toEqual([1, 2, 1]);
    expect(icons.map(powerCounter)).toEqual([null, 2, null]);
    expect(new Set(icons.map((i) => `${i.style.glyph}${i.style.color}`)).size).toBe(3); // cada um com o seu símbolo
    expect(icons[1]!.name).toBe("Olho Treinado");
    expect(icons[1]!.description).toMatch(/gastar Mira/);
  });

  it("o modelo de visão guarda os Poderes jogados e o desenho os mostra na tela", () => {
    const { g, texts, frames } = setup(["olho-treinado", "mira-calma"]);
    frames(2);
    g.dispatch({ type: "playCard", handIndex: 0 });
    frames(60);
    g.dispatch({ type: "playCard", handIndex: 0 });
    frames(60);
    expect(g.view.powers.map((c) => c.id)).toEqual(["olho-treinado", "mira-calma"]);
    expect(texts.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------- Ícones de status

describe("ícones de status", () => {
  const NAMED = ["burn", "chill", "shock", "mark", "strength", "weak", "vulnerable", "poison", "thorns"];

  it("cada um dos 9 tipos tem símbolo e cor próprios (símbolos de 7x7)", () => {
    const styles = NAMED.map(statusStyle);
    expect(new Set(styles.map((s) => s.color)).size).toBe(9);
    expect(new Set(styles.map((s) => s.glyph)).size).toBe(9);
    for (const s of styles) {
      const g = GLYPHS[s.glyph]!;
      expect(g, s.glyph).toHaveLength(7);
      expect(g.every((row) => row.length === 7 && /^[01]+$/.test(row))).toBe(true);
      expect(s.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("status sem símbolo próprio ainda ganham um, pela natureza (bônus ou penalidade)", () => {
    expect(GLYPHS[statusStyle("barricade").glyph]).toBeDefined();
    expect(statusStyle("surge").color).not.toBe(statusStyle("burn").color);
  });

  it("o contraste dos ícones sobre o fundo escuro é alto", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ink = lum("#1a1c2c");
    for (const id of NAMED) expect((lum(statusStyle(id).color) + 0.05) / (ink + 0.05), id).toBeGreaterThan(4.5);
  });

  it("os ícones ficam em linhas centradas, dentro da largura da coluna e sem se sobrepor", () => {
    const all = Object.fromEntries(NAMED.map((id, i) => [id, i + 1]));
    const chips = layoutChips(all, 100, 120, textWidth);
    expect(chips).toHaveLength(9);
    for (const c of chips) {
      expect(c.rect.h).toBe(CHIP_H);
      expect(c.rect.x).toBeGreaterThanOrEqual(100 - 31 - 1);
      expect(c.rect.x + c.rect.w).toBeLessThanOrEqual(100 + 31 + 1);
    }
    for (let i = 0; i < chips.length; i++) for (let j = i + 1; j < chips.length; j++) expect(overlap(chips[i]!.rect, chips[j]!.rect)).toBe(false);
    const rows = new Set(chips.map((c) => c.rect.y));
    expect(rows.size).toBeGreaterThan(1);
    expect(layoutChips({}, 100, 120, textWidth)).toEqual([]);
    expect(layoutChips({ burn: 0 }, 100, 120, textWidth)).toEqual([]); // contador zero não aparece
  });

  it("os ícones de status ficam abaixo das barras e do personagem, e ocupam no máximo 2 linhas com os 3 status comuns", () => {
    const e = enemyRect(0);
    const y = e.y + e.h + 4 + 22;
    const chips = layoutChips({ burn: 4, mark: 3, vulnerable: 2 }, e.x + e.w / 2, y, textWidth);
    expect(Math.min(...chips.map((c) => c.rect.y))).toBeGreaterThan(e.y + e.h);
    expect(new Set(chips.map((c) => c.rect.y)).size).toBeLessThanOrEqual(2);
  });

  it("o desenho mostra o número do status e não a sigla antiga", () => {
    const { g, texts, frames } = setup(["flecha"]);
    g.state.enemies[0]!.statuses = { burn: 7, mark: 3 };
    g.view.enemies[0]!.statuses = { burn: 7, mark: 3 };
    frames(3);
    expect(texts).toContain("7");
    expect(texts).toContain("3");
    expect(texts.some((t) => /^(QUE|MAR)\d/i.test(t))).toBe(false);
  });
});

// ---------------------------------------------------------------- Dicas

describe("dicas", () => {
  it("aparecem depois de um pequeno atraso e somem sozinhas", () => {
    expect(TOOLTIP_DELAY_MS).toBeGreaterThan(100);
    expect(TOOLTIP_DELAY_MS).toBeLessThan(600);
    expect(TOOLTIP_LIFE_MS).toBeGreaterThan(1000);
    const t = new TooltipTimer();
    expect(t.update("a", 0)).toBe(false);
    expect(t.update("a", TOOLTIP_DELAY_MS - 1)).toBe(false);
    expect(t.update("a", TOOLTIP_DELAY_MS)).toBe(true);
    expect(t.update("a", TOOLTIP_DELAY_MS + TOOLTIP_LIFE_MS - 1)).toBe(true);
    expect(t.update("a", TOOLTIP_DELAY_MS + TOOLTIP_LIFE_MS)).toBe(false); // sumiu sozinha
    expect(t.update("a", 99_999)).toBe(false); // e não volta com o mouse parado
  });

  it("mudar de elemento recomeça o atraso; sair do elemento esconde", () => {
    const t = new TooltipTimer();
    t.update("a", 0);
    expect(t.update("a", 1000)).toBe(true);
    expect(t.update("b", 1001)).toBe(false);
    expect(t.update("b", 1001 + TOOLTIP_DELAY_MS)).toBe(true);
    expect(t.update(null, 2000)).toBe(false);
    expect(t.update("b", 2001)).toBe(false); // voltou: conta o atraso de novo
  });

  it("a dica do status aparece sobre o ícone depois do atraso, com o nome e o texto completo", () => {
    const { app, g, texts, frames } = setup(["flecha"]);
    g.state.enemies[0]!.statuses = { mark: 3 };
    g.view.enemies[0]!.statuses = { mark: 3 };
    frames(3);
    const lugar = enemyPlace(0, g.state.enemies.length);
    const chips = layoutChips({ mark: 3 }, lugar.cx, CHIPS_Y, textWidth);
    const c = chips[0]!.rect;
    app.pointerMove(c.x + 2, c.y + 2);
    texts.length = 0;
    frames(5, 16); // 80 ms: ainda dentro do atraso
    expect(texts.join("|")).not.toMatch(/Dura até ser detonada/i);
    frames(30, 16); // passou do atraso
    expect(texts.join("|")).toMatch(/Dura até ser detonada/i);
    expect(texts).toContain("Marca 3");
    texts.length = 0;
    frames(Math.ceil(TOOLTIP_LIFE_MS / 16) + 5, 16);
    texts.length = 0;
    frames(2);
    expect(texts.join("|")).not.toMatch(/Dura até ser detonada/i); // sumiu sozinha
  });

  it("a dica do Poder mostra o nome e o texto da carta", () => {
    const { app, g, texts, frames } = setup(["olho-treinado"]);
    frames(2);
    g.dispatch({ type: "playCard", handIndex: 0 });
    frames(60);
    const r = powerRect(0);
    app.pointerMove(r.x + 2, r.y + 2);
    texts.length = 0;
    frames(40, 16);
    expect(texts).toContain("Olho Treinado");
    expect(texts.join("|")).toMatch(/Sempre que/);
  });
});

describe("posição das dicas", () => {
  const avoid = [HERO, ...[0, 1, 2].flatMap((e) => [enemyRect(e), intentRect(e)])];

  it("fica na tela e não cobre personagens, inimigos nem intenções, para qualquer elemento do combate", () => {
    const anchors: Rect[] = [
      ...Array.from({ length: 6 }, (_, i) => powerRect(i)), ...Array.from({ length: 8 }, (_, i) => relicCombatRect(i)),
      ...[0, 1, 2].flatMap((e) => [0, 1, 2, 3].map((k) => ({ x: enemyRect(e).x + k * 14, y: enemyRect(e).y + enemyRect(e).h + 14, w: 13, h: CHIP_H }))),
      { x: HERO.x + 4, y: HERO.y + HERO.h + 14, w: 13, h: CHIP_H },
    ];
    for (const a of anchors) {
      for (const size of [{ w: 140, h: 40 }, { w: 120, h: 58 }]) {
        const box = placeTooltip(a, size, avoid);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w).toBeLessThanOrEqual(W);
        expect(box.y + box.h).toBeLessThanOrEqual(H);
        for (const other of avoid) expect(overlap(box, other), JSON.stringify(a)).toBe(false);
        expect(overlap(box, a)).toBe(false); // nem o próprio elemento
      }
    }
  });

  it("prefere colar no elemento: embaixo dele quando cabe", () => {
    const anchor: Rect = { x: 300, y: CHAO_Y + STATUS_DY, w: 13, h: 11 };
    const box = placeTooltip(anchor, { w: 100, h: 30 }, avoid);
    expect(box.y).toBe(anchor.y + anchor.h + 2);
  });
});

// ---------------------------------------------------------------- Nada cobre os personagens

describe("o que o desenho nunca cobre", () => {
  it("poções, relíquias (até as 9 do jogo) e Poderes não se sobrepõem a personagens, inimigos nem intenções", () => {
    const hud = [
      ...Array.from({ length: 8 }, (_, i) => powerRect(i)), ...Array.from({ length: 9 }, (_, i) => relicCombatRect(i)),
      ...Array.from({ length: 3 }, (_, i) => potionSlotRect(i, 3)),
    ];
    for (const r of hud) {
      for (const other of [HERO, ...[0, 1, 2, 3, 4].flatMap((e) => [enemyRect(e, 5), intentRect(e, 5)])]) expect(overlap(r, other)).toBe(false);
    }
  });

  it("o perfil comum (sem tudo liberado) também joga o combate com os novos elementos", () => {
    const app = new App(C, { seed: 4, character: "guerreiro", profile: createProfile() }, () => 1);
    expect(app.screen).toBe("map");
  });
});
