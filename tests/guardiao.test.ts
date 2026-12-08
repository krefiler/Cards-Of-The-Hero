// Guardião Silvestre (7ª classe): dados, cartas, poderes, talentos e o robô.
import { describe, expect, it } from "vitest";
import { createCombat, endTurn, playCard, type CombatState, type Modifier } from "../src/engine";
import { content as C } from "../src/data";
import { runBotCombat } from "../src/tools/bot";
import { withHand, withStatus } from "./helpers";

const GD = "guardiao";
type Ally = CombatState["allies"][number];
const ally = (uid: number, defId: string, over: Partial<Ally> = {}): Ally => {
  const d = C.allies[defId]!;
  return { uid, defId, name: d.name, hp: d.maxHp, maxHp: d.maxHp, attack: d.attack, stage: 0, taunt: d.taunt === true, thorns: d.thorns ?? 0, statuses: {}, ...over };
};
function fresh(opts: { allies?: Ally[]; modifiers?: Modifier[]; relics?: string[]; encounter?: string } = {}): CombatState {
  const s = createCombat(C, { seed: 5, character: GD, encounter: opts.encounter ?? "dupla-de-goblins", relics: opts.relics ?? [], modifiers: opts.modifiers ?? [] }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = "defender"; });
  s.allies.push(...(opts.allies ?? []));
  return s;
}
const play = (s: CombatState, ids: string[], energy = 10, target?: number) => playCard(C, withHand(s, ids, energy), 0, target);

describe("o Guardião Silvestre (dados)", () => {
  it("72 PV, 3 de energia, 5 cartas, baralho inicial e Semente Ancestral", () => {
    expect(C.characters[GD]).toMatchObject({ maxHp: 72, maxEnergy: 3, handSize: 5, startingRelic: "semente-ancestral", funcao: "Defesa, suporte e invocação", dificuldade: 2 });
    const deck = C.characters[GD]!.starterDeck;
    const n = (id: string) => deck.filter((c) => c === id).length;
    expect([deck.length, n("golpe-de-cajado"), n("casca"), n("lancas-de-raiz"), n("esporos-aliados")]).toEqual([10, 4, 4, 1, 1]);
  });

  it("30 cartas, todas com versão melhorada, descrição e raridades 4 iniciais", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === GD && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    expect(cards.filter((c) => c.rarity === "basic")).toHaveLength(4);
    for (const c of cards) {
      expect(C.cards[`${c.id}+`], c.id).toBeDefined();
      expect(c.description, c.id).toBeTruthy();
      expect(C.cards[`${c.id}+`]!.description, c.id).toBeTruthy();
    }
  });

  it("tem árvore nova: tronco com 2 talentos e 3 ramos de 7 andares", () => {
    const t = C.progression.talents.filter((x) => x.character === GD);
    expect(t.filter((x) => x.branch === "tronco").map((x) => x.id)).toEqual(["pele-de-casca", "heranca-silvestre"]);
    expect(C.progression.talents.find((x) => x.id === "pele-de-casca")!.costs).toEqual([1, 1, 1]);
    for (const b of ["bosque", "casca", "raizes"]) {
      for (let f = 1; f <= 7; f++) expect(t.filter((x) => x.branch === b && x.floor === f).length, `${b} ${f}`).toBe(f === 1 || f === 7 ? 1 : 2);
    }
  });
});

describe("cartas iniciais e de ataque", () => {
  it("Golpe de Cajado (6), Casca (5)", () => {
    expect(play(fresh(), ["golpe-de-cajado"], 3, 0).state.enemies[0]!.hp).toBe(993);
    expect(play(fresh(), ["casca"], 3).state.player.block).toBe(5);
  });

  it("Lanças de Raiz: 6 de dano e 1 Enraizamento; Raízes Presas: 2", () => {
    const r = play(fresh(), ["lancas-de-raiz"], 3, 0).state;
    expect([r.enemies[0]!.hp, r.enemies[0]!.statuses["rooted"]]).toEqual([993, 1]);
    expect(play(fresh(), ["raizes-presas"], 3, 1).state.enemies[1]!.statuses["rooted"]).toBe(2);
  });

  it("Esporos Aliados invoca um Cogumelo; Brotar uma Raiz Espinhosa; Guardião de Musgo um Guardião", () => {
    expect(play(fresh(), ["esporos-aliados"]).state.allies.map((a) => a.defId)).toEqual(["cogumelo-aliado"]);
    expect(play(fresh(), ["brotar"]).state.allies.map((a) => a.defId)).toEqual(["raiz-espinhosa"]);
    expect(play(fresh(), ["guardiao-de-musgo"]).state.allies[0]).toMatchObject({ defId: "guardiao-de-musgo", taunt: true, hp: 14 });
  });

  it("Chicote de Vinha e Fúria da Floresta: dano por aliado em campo", () => {
    const tres = [ally(50, "cogumelo-aliado"), ally(51, "cogumelo-aliado"), ally(52, "cogumelo-aliado")];
    expect(play(fresh({ allies: tres }), ["chicote-de-vinha"], 3, 0).state.enemies[0]!.hp).toBe(999 - (5 + 2 * 3));
    expect(play(fresh({ allies: tres }), ["furia-da-floresta"], 3, 0).state.enemies[0]!.hp).toBe(999 - (8 + 4 * 3));
    expect(play(fresh(), ["chicote-de-vinha"], 3, 0).state.enemies[0]!.hp).toBe(999 - 5);
  });

  it("Chuva de Folhas: 4 a todos; Esporos Paralisantes: Fraco e Enraizamento em todos", () => {
    const r = play(fresh(), ["chuva-de-folhas"], 3).state;
    expect(r.enemies.map((e) => e.hp)).toEqual([995, 995]);
    const p = play(fresh(), ["esporos-paralisantes"], 3).state;
    expect(p.enemies.map((e) => [e.statuses["weak"], e.statuses["rooted"]])).toEqual([[1, 1], [1, 1]]);
  });

  it("Ira do Guardião: o dobro da soma do ataque dos aliados, a todos; Exaurir", () => {
    const s = fresh({ allies: [ally(50, "cogumelo-aliado"), ally(51, "raiz-espinhosa")] }); // 3 + 4
    const r = play(s, ["ira-do-guardiao"], 3);
    expect(r.state.enemies.map((e) => e.hp)).toEqual([999 - 14, 999 - 14]);
    expect(r.state.exhaustPile).toHaveLength(1);
  });
});

describe("cartas de apoio", () => {
  it("Seiva Fortalecedora: +4 de vida e +1 de ataque para todos", () => {
    const r = play(fresh({ allies: [ally(50, "cogumelo-aliado"), ally(51, "raiz-espinhosa")] }), ["seiva-fortalecedora"]).state;
    expect(r.allies.map((a) => [a.hp, a.maxHp, a.attack])).toEqual([[12, 12, 4], [10, 10, 5]]);
  });

  it("Adubo: um aliado cresce agora e compra 1 carta; Crescimento Rápido: todos crescem", () => {
    const s = fresh({ allies: [ally(50, "cogumelo-aliado"), ally(51, "cogumelo-aliado")] });
    const a = play(s, ["adubo"], 3).state;
    expect(a.allies.map((x) => x.stage)).toEqual([1, 0]);
    expect(a.hand).toHaveLength(1);
    const b = play(s, ["crescimento-rapido"]).state;
    expect(b.allies.map((x) => x.stage)).toEqual([1, 1]);
    expect(b.exhaustPile).toHaveLength(1);
  });

  it("Orvalho da Manhã: compra 2 e cura 3 de cada aliado", () => {
    const r = play(fresh({ allies: [ally(50, "cogumelo-aliado", { hp: 2 }), ally(51, "cogumelo-aliado", { hp: 7 })] }), ["orvalho-da-manha"]).state;
    expect(r.allies.map((a) => a.hp)).toEqual([5, 8]);
    expect(r.hand).toHaveLength(2);
  });

  it("Ciclo Natural: cura 10 de vida dele e dos aliados, remove 1 efeito negativo, Exaurir", () => {
    let s = fresh({ allies: [ally(50, "cogumelo-aliado", { hp: 1 })] });
    s.player.hp = 40;
    s = withStatus(s, "player", "weak", 2);
    const r = play(s, ["ciclo-natural"]).state;
    expect([r.player.hp, r.allies[0]!.hp, r.player.statuses["weak"]]).toEqual([50, 8, undefined]);
    expect(r.exhaustPile).toHaveLength(1);
  });

  it("Raízes Profundas: 6 de bloqueio por aliado, no mínimo 6", () => {
    expect(play(fresh(), ["raizes-profundas"]).state.player.block).toBe(6);
    const tres = [ally(50, "cogumelo-aliado"), ally(51, "cogumelo-aliado"), ally(52, "cogumelo-aliado")];
    expect(play(fresh({ allies: tres }), ["raizes-profundas"]).state.player.block).toBe(18);
  });

  it("Escudo de Espinhos, Barreira Viva e Pele de Musgo", () => {
    const e = play(fresh(), ["escudo-de-espinhos"]).state.player;
    expect([e.block, e.statuses["thorns"]]).toEqual([4, 3]);
    expect(play(fresh(), ["barreira-viva"]).state.player.block).toBe(12);
    expect(play(fresh(), ["pele-de-musgo"]).state.player.block).toBe(8);
  });

  it("Despertar da Floresta: um aliado de cada tipo, Exaurir", () => {
    const r = play(fresh(), ["despertar-da-floresta"]).state;
    expect(r.allies.map((a) => a.defId)).toEqual(["cogumelo-aliado", "guardiao-de-musgo", "raiz-espinhosa"]);
  });

  it("Raízes Eternas: 12 de bloqueio que não some no próximo turno (só nesse)", () => {
    const s = playCard(C, withHand(fresh(), ["raizes-eternas"], 3), 0).state;
    expect(s.player.block).toBe(12);
    const t2 = endTurn(C, s).state;
    expect(t2.player.block).toBe(12);
    expect(t2.player.statuses["eternalRoots"]).toBeUndefined();
    expect(endTurn(C, t2).state.player.block).toBe(0);
  });
});

describe("poderes", () => {
  it("Simbiose: ganha 2 de bloqueio quando um aliado leva dano", () => {
    let s = fresh({ allies: [ally(50, "guardiao-de-musgo")] });
    s = playCard(C, withHand(s, ["simbiose"], 3), 0).state;
    expect(s.player.statuses["symbiosis"]).toBe(1);
    s.enemies[0]!.nextAction = "golpe";
    const r = endTurn(C, s);
    expect(r.events.some((e) => e.type === "block" && e.target === "player" && e.amount === 2)).toBe(true);
  });

  it("Floresta Raivosa: aliados em campo e os novos ganham +1 de ataque", () => {
    let s = fresh({ allies: [ally(50, "cogumelo-aliado")] });
    s = playCard(C, withHand(s, ["floresta-raivosa", "esporos-aliados"], 10), 0).state;
    expect(s.allies[0]!.attack).toBe(4);
    s = playCard(C, s, 0).state;
    expect(s.allies[1]).toMatchObject({ defId: "cogumelo-aliado", attack: 4 });
  });

  it("Semeadura Eterna: no início do turno invoca um Cogumelo se houver espaço; sem espaço, nada", () => {
    let s = withStatus(fresh(), "player", "eternalSeeding", 1);
    s = endTurn(C, s).state;
    expect(s.allies.map((a) => a.defId)).toEqual(["cogumelo-aliado"]);
    for (let i = 0; i < 4; i++) s = endTurn(C, s).state;
    expect(s.allies).toHaveLength(3);
    const maxHp = s.allies.map((a) => a.maxHp);
    s = endTurn(C, s).state;
    expect(s.allies).toHaveLength(3); // cheio: não fortalece, só cresce
    expect(s.allies.every((a, i) => a.maxHp >= maxHp[i]!)).toBe(true);
  });

  it("Árvore-Mãe: os aliados já surgem Adultos", () => {
    let s = withStatus(fresh(), "player", "motherTree", 1);
    s = playCard(C, withHand(s, ["esporos-aliados"], 3), 0).state;
    expect(s.allies[0]).toMatchObject({ stage: 3, maxHp: 14, attack: 6 });
  });

  it("Floresta Antiga: até 4 aliados", () => {
    const quatro = [0, 1, 2].map((i) => ally(50 + i, "cogumelo-aliado"));
    const s = playCard(C, withHand(withStatus(fresh({ allies: quatro }), "player", "ancientForest", 1), ["esporos-aliados"], 3), 0).state;
    expect(s.allies).toHaveLength(4);
  });

  it("Coração da Floresta: no fim do turno cura 2 de cada aliado e ganha 1 de bloqueio por aliado", () => {
    const s = withStatus(fresh({ allies: [ally(50, "cogumelo-aliado", { hp: 3 }), ally(51, "cogumelo-aliado", { hp: 3 })] }), "player", "heartForest", 1);
    const r = endTurn(C, s);
    expect(r.events.some((e) => e.type === "allyChange" && e.cause === "heal")).toBe(true);
    expect(r.events.some((e) => e.type === "block" && e.target === "player" && e.amount === 2)).toBe(true);
    // 3 + 2 de cura, +2 do crescimento do turno seguinte
    expect(r.state.allies.map((a) => a.hp)).toEqual([7, 7]);
  });
});

describe("melhoradas (regra provisória: +30% arredondado; Poderes custam 1 a menos)", () => {
  it("números ×1,3 e Poderes mais baratos", () => {
    const up = (id: string) => C.cards[`${id}+`]!;
    expect(up("golpe-de-cajado").effects).toEqual([{ type: "damage", amount: 8 }]);
    expect(up("casca").effects).toEqual([{ type: "block", amount: 7 }]);
    expect(up("barreira-viva").effects).toEqual([{ type: "block", amount: 16 }]);
    expect(up("simbiose").cost).toBe(0);
    expect(up("arvore-mae").cost).toBe(2);
    expect(up("semeadura-eterna").cost).toBe(1);
    expect(up("floresta-antiga").cost).toBe(1);
    expect(up("coracao-da-floresta").cost).toBe(1);
    expect(up("ordem-da-floresta").cost).toBe(0);
  });

  it("invocações melhoradas dão +30% de vida; Ira vira triplo", () => {
    expect(playCard(C, withHand(fresh(), ["guardiao-de-musgo+"], 3), 0).state.allies[0]!.maxHp).toBe(18);
    expect(playCard(C, withHand(fresh(), ["esporos-aliados+"], 3), 0).state.allies[0]!.maxHp).toBe(10);
    const r = playCard(C, withHand(fresh({ allies: [ally(50, "cogumelo-aliado")] }), ["ira-do-guardiao+"], 3), 0).state;
    expect(r.enemies[0]!.hp).toBe(999 - 9);
  });
});

describe("talentos e relíquia", () => {
  it("Semente Forte: o Cogumelo da Semente Ancestral surge com +4 de vida", () => {
    const mod: Modifier = { type: "relicAmount", relic: "semente-ancestral", effect: "summonAlly", amount: 4 };
    const s = createCombat(C, { seed: 1, character: GD, encounter: "goblin", relics: ["semente-ancestral"], modifiers: [mod] }).state;
    expect(s.allies[0]).toMatchObject({ hp: 12, maxHp: 12 });
  });

  it("Primeiro Broto: só o primeiro aliado de cada combate cresce na hora", () => {
    const mod: Modifier = { type: "firstAllyGrowth", amount: 1 };
    let s = fresh({ modifiers: [mod] });
    s = playCard(C, withHand(s, ["esporos-aliados", "esporos-aliados"], 10), 0).state;
    expect(s.allies[0]).toMatchObject({ stage: 1, maxHp: 10, attack: 4 });
    s = playCard(C, s, 0).state;
    expect(s.allies[1]).toMatchObject({ stage: 0, maxHp: 8 });
  });

  it("Cajado Firme e Casca Grossa", () => {
    const cajado = play(fresh({ modifiers: [{ type: "cardDamage", card: "golpe-de-cajado", amount: 1 }] }), ["golpe-de-cajado"], 3, 0).state;
    expect(cajado.enemies[0]!.hp).toBe(999 - 7);
    expect(play(fresh({ modifiers: [{ type: "cardBlock", card: "casca", amount: 1 }] }), ["casca"], 3).state.player.block).toBe(6);
  });
});

describe("robôs", () => {
  it("o robô genérico joga uma luta do Guardião inteira com aliados e termina", () => {
    for (const seed of [1, 2, 3]) {
      const r = runBotCombat(C, { seed, character: GD, encounter: "dupla-de-goblins", relics: ["semente-ancestral"], deck: C.characters[GD]!.starterDeck });
      expect(["won", "lost"]).toContain(r.result);
    }
  });
});
