// Revisão da Maga: reações proporcionais, Congelado, Ressonância, "aplica" por golpe, talentos da árvore e migração dos saves.
import { describe, expect, it } from "vitest";
import {
  adotarArvores, createCombat, createProfile, endTurn, getIntent, migrarCartasRenomeadas, playCard, activeModifiers,
  type CombatEvent, type CombatState, type Profile,
} from "../src/engine";
import { content as C } from "../src/data";
import { intentInfo } from "../src/ui/text";
import { withHand } from "./helpers";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;
const REACAO = (id: string) => (C.reactions[id]!.effects[0] as { amount: number }).amount;

function open(opts: { encounter?: string; kind?: "normal" | "elite" | "boss"; mods?: ReturnType<typeof activeModifiers>; seed?: number } = {}): CombatState {
  const s = createCombat(C, { seed: opts.seed ?? 3, character: "mago", encounter: opts.encounter ?? "ogro", kind: opts.kind, relics: [], modifiers: opts.mods }).state;
  for (const e of s.enemies) e.hp = e.maxHp = 100;
  return s;
}
const play = (s: CombatState, id: string, target = 0) => {
  const st = withHand(s, [id], 9);
  return playCard(C, st, 0, C.cards[id]!.target === "enemy" ? target : undefined);
};
const st = (s: CombatState, who: "player" | number, id: string) => (who === "player" ? s.player : s.enemies[who]!).statuses[id] ?? 0;
const kinds = (ev: CombatEvent[], type: string) => ev.filter((e) => e.type === type);
const comTalentos = (t: Record<string, number>): ReturnType<typeof activeModifiers> => {
  const p: Profile = { ...createProfile(), xp: { mago: 1e6 }, talents: { mago: t }, arvores: ["mago"] };
  return activeModifiers(C, p, "mago");
};

describe("Maga: reações proporcionais", () => {
  it("o dano é a base mais os contadores consumidos (e mais Brasa/Gelo/Choque, mais dano)", () => {
    let s = open();
    s.enemies[0]!.statuses = { burn: 9 };
    const a = play(s, "brisa-gelida"); // Gelado 4 reage com Brasa 9: 8 + 9 + 4 = 21 (e o golpe de 5)
    expect(a.state.enemies[0]!.hp).toBe(100 - amt("brisa-gelida") - (REACAO("vapor") + 9 + amt("brisa-gelida", 1)));
    s = open();
    s.enemies[0]!.statuses = { burn: 1 };
    expect(play(s, "brisa-gelida").state.enemies[0]!.hp).toBe(100 - amt("brisa-gelida") - (REACAO("vapor") + 1 + amt("brisa-gelida", 1)));
  });

  it("Explosão atinge todos com 4 + contadores; Estilhaço 8 + contadores e 2 de Vulnerável", () => {
    const s = open({ encounter: "slime-e-morcego" });
    s.enemies[0]!.statuses = { burn: 6 };
    const e = play(s, "carga-estatica"); // Choque 4 + Brasa 6
    expect(e.state.enemies.map((x) => x.hp)).toEqual([100 - (REACAO("explosao") + 6 + amt("carga-estatica")), 100 - (REACAO("explosao") + 6 + amt("carga-estatica"))]);
    const t = open();
    t.enemies[0]!.statuses = { shock: 5 };
    const r = play(t, "brisa-gelida"); // golpe 5 + 5 do Choque, depois 8 + 5 + 4
    expect(r.state.enemies[0]!.hp).toBe(100 - (amt("brisa-gelida") + 5) - (REACAO("estilhaco") + 5 + amt("brisa-gelida", 1)));
    expect(st(r.state, 0, "vulnerable")).toBe(2);
  });
});

describe("Maga: Congelado", () => {
  it("Gelado 6+ num alvo sem outro elemento congela: o Gelado zera e a próxima ação do inimigo é cancelada", () => {
    let s = open();
    s.enemies[0]!.statuses = { chill: 4 };
    s = play(s, "brisa-gelida").state; // 4 + 3 = 7
    expect([st(s, 0, "chill"), st(s, 0, "frozen")]).toEqual([0, 1]);
    const before = s.player.hp;
    const r = endTurn(C, s);
    expect(r.state.player.hp).toBe(before); // o ogro não agiu
    expect(st(r.state, 0, "frozen")).toBe(0);
    expect(kinds(r.events, "enemyAction")).toHaveLength(0);
  });

  it("4 de Gelado ainda não congela (limite 5); com Brasa no alvo é reação, não congelamento", () => {
    const s = open();
    expect(st(play(s, "brisa-gelida").state, 0, "frozen")).toBe(0);
    s.enemies[0]!.statuses = { chill: 5 - amt("brisa-gelida", 1) };
    expect(st(play(s, "brisa-gelida").state, 0, "frozen")).toBe(1); // completa 5
    const t = open();
    t.enemies[0]!.statuses = { burn: 2, chill: 5 };
    expect(st(play(t, "brisa-gelida").state, 0, "frozen")).toBe(0);
  });

  it("chefes precisam de 9 ou mais", () => {
    const boss = (n: number) => {
      const s = open({ kind: "boss" });
      s.enemies[0]!.statuses = { chill: n };
      return st(play(s, "brisa-gelida").state, 0, "frozen");
    };
    expect(boss(8 - amt("brisa-gelida", 1))).toBe(0); // soma 8
    expect(boss(9 - amt("brisa-gelida", 1))).toBe(1); // soma 9
  });

  it("a intenção mostra que o inimigo está congelado", () => {
    const s = open();
    s.enemies[0]!.statuses = { frozen: 1 };
    expect(intentInfo(C, s, 0)).toMatchObject({ kind: "debuff", label: "Congelado" });
  });
});

describe("Maga: Ressonância", () => {
  it("+2 por reação, no máximo 10, e zera no fim do combate (é um status do herói)", () => {
    let s = open();
    for (let i = 0; i < 6; i++) {
      s.enemies[0]!.statuses = { burn: 1 };
      s = play(s, "brisa-gelida").state;
    }
    expect(st(s, "player", "resonance")).toBe(10);
    const novo = open();
    expect(st(novo, "player", "resonance")).toBe(0);
  });

  it("Canalizar dá 3 de Ressonância (Exaurir)", () => {
    const r = play(open(), "canalizar-ressonancia");
    expect(st(r.state, "player", "resonance")).toBe(3);
    expect(r.state.exhaustPile).toHaveLength(1);
  });

  it("Pulso Arcano: com Ressonância 2+ gasta 2 e causa o dobro, e compra 1; sem, só 7", () => {
    const sem = play(open(), "pulso-arcano");
    expect(sem.state.enemies[0]!.hp).toBe(93);
    const s = open();
    s.player.statuses = { resonance: 5 };
    const com = play(s, "pulso-arcano");
    expect(com.state.enemies[0]!.hp).toBe(100 - 14);
    expect(st(com.state, "player", "resonance")).toBe(3);
    expect(kinds(com.events, "draw").length).toBeGreaterThan(0);
  });

  it("Escudo de Mana e Explosão de Mana: o bônus pede Ressonância 2 e 4", () => {
    const s = open({ encounter: "slime-e-morcego" });
    s.player.statuses = { resonance: 4 };
    expect(play(s, "escudo-de-mana").state.player.block).toBe(18);
    const b = open({ encounter: "slime-e-morcego" });
    b.player.statuses = { resonance: 3 };
    const e = play(b, "explosao-de-mana");
    expect(e.state.enemies.map((x) => x.hp)).toEqual([90, 90]);
    expect(st(e.state, "player", "resonance")).toBe(3);
    b.player.statuses = { resonance: 4 };
    expect(play(b, "explosao-de-mana").state.enemies.map((x) => x.hp)).toEqual([80, 80]);
  });
});

describe("Maga: Cadeia de Raios aplica Choque por golpe", () => {
  it("cada golpe põe 1 Choque em quem foi atingido", () => {
    const s = open({ encounter: "slime-e-morcego" });
    const r = play(s, "cadeia-de-raios");
    const total = st(r.state, 0, "shock") + st(r.state, 1, "shock");
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(2);
  });
});

describe("Maga: árvore de talentos", () => {
  it("talentos de dados: Chama Viva (+1 Brasa) e Frio Cortante (+1 Gelado, que já congela com 5)", () => {
    const m = comTalentos({ "mg-chama-viva": 1, "mg-frio-cortante": 1 });
    const s = open({ mods: m });
    expect(st(play(s, "chama").state, 0, "burn")).toBe(amt("chama", 1) + 1);
    s.enemies[0]!.statuses = { chill: 4 - amt("brisa-gelida", 1) };
    expect(st(play(s, "brisa-gelida").state, 0, "frozen")).toBe(1); // completa 5 com o +1
    expect(st(play(open(), "brisa-gelida").state, 0, "chill")).toBe(amt("brisa-gelida", 1));
  });

  it("Coração de Fogo: a Brasa não cai no turno do inimigo em que foi aplicada", () => {
    const s = open({ mods: comTalentos({ "mg-coracao-de-fogo": 1 }) });
    const a = play(s, "chama").state;
    expect(st(endTurn(C, a).state, 0, "burn")).toBe(amt("chama", 1));
    const sem = play(open(), "chama").state;
    expect(st(endTurn(C, sem).state, 0, "burn")).toBe(amt("chama", 1) - 1);
  });

  it("todos os talentos da Maga têm efeito e vivem num ramo (ou no tronco)", () => {
    const arv = C.progression.trees!.find((t) => t.character === "mago")!;
    expect(arv.branches.map((b) => b.id)).toEqual(["piromante", "criomante", "tempestade"]);
    const ts = C.progression.talents.filter((t) => t.character === "mago");
    expect(ts.length).toBe(38);
    for (const t of ts) expect(t.effects.length, t.id).toBeGreaterThan(0);
  });
});

describe("Maga: saves antigos", () => {
  it("Meditar vira Escudo de Mana, Dissipar vira Canalizar, ressonancia vira convergencia (também melhoradas)", () => {
    const deck = migrarCartasRenomeadas(["meditar", "dissipar+", "ressonancia", "centelha"]);
    expect(deck).toEqual(["escudo-de-mana", "canalizar-ressonancia+", "convergencia", "centelha"]);
    for (const id of deck) expect(C.cards[id], id).toBeDefined();
  });

  it("talentos soltos antigos da Maga saem e os pontos voltam", () => {
    const p: Profile = { ...createProfile(), xp: { mago: 1000 }, talents: { mago: { "mente-agucada": 1, "pele-arcana": 2 } } };
    const novo = adotarArvores(C, p);
    expect(novo.talents["mago"]).toBeUndefined();
    expect(novo.arvores).toContain("mago");
  });
});

describe("morte do herói", () => {
  const abate = (revive: number | null) => {
    const s = open();
    s.player.hp = 1;
    s.revive = revive;
    s.hand = [];
    return endTurn(C, s);
  };
  it("a morte só é anunciada na derrota definitiva (antes do fim do combate)", () => {
    const r = abate(null);
    const tipos = r.events.map((e) => e.type);
    expect(r.state.phase).toBe("lost");
    expect(tipos.filter((t) => t === "death")).toHaveLength(1);
    expect(tipos.indexOf("death")).toBeLessThan(tipos.indexOf("combatEnd"));
  });
  it("com Segunda Chance não há evento de morte do herói e o combate segue", () => {
    const r = abate(0.5);
    expect(r.events.some((e) => e.type === "death" && e.target === "player")).toBe(false);
    expect(r.state.phase).toBe("player");
    expect(r.state.player.hp).toBeGreaterThan(1);
  });
});

describe("Maga: o motor continua sabendo agir sozinho (intenção)", () => {
  it("getIntent funciona com Congelado", () => {
    const s = open();
    s.enemies[0]!.statuses = { frozen: 1 };
    expect(() => getIntent(C, s, 0)).not.toThrow();
  });
});
