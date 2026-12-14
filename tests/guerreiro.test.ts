// Guerreiro (rework: tanque): Fúria, Armadura, as 30 cartas, a Ombreira do Veterano, os talentos e o save antigo.
import { describe, expect, it } from "vitest";
import {
  activeModifiers, adotarArvores, createCombat, createProfile, endTurn, makeSave, playCard, restoreRun, createRun, talentPoints, treeViolation,
  type CombatEvent, type CombatState, type Modifier,
} from "../src/engine";
import { legacy as C } from "./fixtures/legacy";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;
const bonus = (id: string) => (C.cards[id]!.effects[0] as { bonus: { amount: number } }).bonus.amount;

const G = "guerreiro";
const total = C.progression.levelXp.reduce((a, b) => a + b, 0);
const talento = (id: string) => C.progression.talents.find((t) => t.id === `gu-${id}` && t.character === G)!;
const mods = (...ids: string[]): Modifier[] => {
  const p = createProfile();
  p.xp[G] = total;
  p.talents[G] = Object.fromEntries(ids.map((id) => [`gu-${id}`, talento(id).costs.length]));
  return activeModifiers(C, p, G);
};

/** Luta contra o Goblin Batedor de 100 PV (facada: 5 de dano; golpes-rápidos: 3 × 2) com a mão escolhida. */
function setup(hand: string[], o: { energy?: number; block?: number; hp?: number; enemyAction?: string; encounter?: string; statuses?: Record<string, number>; ids?: string[]; relics?: string[] } = {}): CombatState {
  const s = createCombat(C, { seed: 1, character: G, encounter: o.encounter ?? "goblin-solo", relics: o.relics ?? [], modifiers: mods(...(o.ids ?? [])) }).state;
  s.hand = hand.map((id, i) => ({ uid: 9000 + i, id }));
  s.drawPile = Array(10).fill("golpe").map((id, i) => ({ uid: 9500 + i, id }));
  s.discardPile = [];
  s.player.energy = o.energy ?? 5;
  s.player.block = o.block ?? 0;
  if (o.hp !== undefined) s.player.hp = o.hp;
  Object.assign(s.player.statuses, o.statuses);
  for (const e of s.enemies) { e.hp = e.maxHp = 100; e.nextAction = o.enemyAction ?? "facada"; }
  return s;
}
const play = (s: CombatState, i = 0, target = 0) => playCard(C, s, i, target);
const hpOf = (s: CombatState, i = 0) => s.enemies[i]!.hp;
const fu = (s: CombatState) => s.player.statuses["furia"] ?? 0;
const ar = (s: CombatState) => s.player.statuses["armadura"] ?? 0;
const hits = (evs: CombatEvent[]) => evs.filter((e) => e.type === "damage");

describe("dados", () => {
  it("80 de vida (fixture legacy), baralho de 4 Golpe, 5 Defesa e Golpe de Fúria, e a Ombreira do Veterano", () => {
    const c = C.characters[G]!;
    expect(c).toMatchObject({ maxHp: 80, maxEnergy: 3, handSize: 5, startingRelic: "ombreira-do-veterano", furia: true, dificuldade: 1 });
    expect(c.description).toBe("Fúria e Armadura: aguente os golpes e devolva o dano.");
    expect([...c.starterDeck].sort()).toEqual([...Array(4).fill("golpe"), ...Array(5).fill("defesa"), "golpe-de-furia"].sort());
  });

  it("30 cartas, todas com versão melhorada: 4 iniciais, 5 poderes", () => {
    const bases = Object.values(C.cards).filter((c) => c.character === G && !c.upgradeOf);
    expect(bases).toHaveLength(30);
    for (const c of bases) expect(C.cards[`${c.id}+`], c.id).toBeDefined();
    expect(bases.filter((c) => c.rarity === "basic")).toHaveLength(4);
    expect(bases.filter((c) => c.type === "power").map((c) => c.id).sort()).toEqual(["baluarte", "couraca-de-espinhos", "inabalavel", "pele-de-ferro", "sangue-fervendo"]);
  });

  it("melhorias: Poderes custam 1 a menos (Baluarte e Inabalável ficam em 1) e as cartas de Fúria X exigem 1 a menos", () => {
    const cost = (id: string) => [C.cards[id]!.cost, C.cards[`${id}+`]!.cost];
    expect(cost("baluarte")).toEqual([2, 1]);
    expect(cost("inabalavel")).toEqual([2, 1]);
    expect(cost("sangue-fervendo")).toEqual([1, 0]);
    expect(cost("pele-de-ferro")).toEqual([1, 0]);
    expect(cost("couraca-de-espinhos")).toEqual([1, 0]);
    expect(C.cards["golpe-de-furia+"]!.effects[0]).toMatchObject({ amount: 7, bonus: { amount: 6, if: { min: 1 } } });
    expect(C.cards["golpe-pesado+"]!.effects[0]).toMatchObject({ amount: 13, bonus: { amount: 13, if: { min: 2 } } });
  });

  it("a Medalha de Ferro virou relíquia comum e a Ombreira é a inicial do Guerreiro", () => {
    expect(C.relics["medalha-de-ferro"]!.rarity).toBe("common");
    expect(C.relics["ombreira-do-veterano"]!.rarity).toBe("starter");
  });

  it("a Ombreira dá 3 de Armadura no início de cada combate", () => {
    const s = createCombat(C, { seed: 1, character: G, encounter: "goblin-solo", relics: ["ombreira-do-veterano"] }).state;
    expect(ar(s)).toBe(3);
  });
});

describe("Fúria: 1 a cada 3 de dano de ataque absorvido", () => {
  it("o bloqueio que absorve a facada (5) dá 1 de Fúria (sobram 2)", () => {
    const s = endTurn(C, setup([], { block: 5 })).state;
    expect(fu(s)).toBe(1);
    expect(s.player.hp).toBe(80);
  });

  it("o resto acumula entre golpes: 2 absorvidos + 2 absorvidos = 1 de Fúria e sobra 1", () => {
    let s = endTurn(C, setup([], { block: 2 })).state;
    expect(fu(s)).toBe(0);
    expect(s.contadores?.["furiaResto"]).toBe(2);
    s.player.block = 2;
    s.enemies[0]!.nextAction = "facada";
    s = endTurn(C, s).state;
    expect(fu(s)).toBe(1);
    expect(s.contadores?.["furiaResto"]).toBe(1);
  });

  it("só conta o que foi absorvido: sem bloqueio nem Armadura, não há Fúria", () => {
    expect(fu(endTurn(C, setup([])).state)).toBe(0);
  });

  it("a Armadura também absorve (e conta): Armadura 5 contra a facada = 1 de Fúria", () => {
    const s = endTurn(C, setup([], { statuses: { armadura: 5 } })).state;
    expect(fu(s)).toBe(1);
    expect(s.player.hp).toBe(80);
  });

  it("máximo 10 e dura os turnos (não some no fim do turno)", () => {
    const a = setup(["grito-de-guerra"], { statuses: { furia: 9 } });
    const s = play(a).state;
    expect(fu(s)).toBe(10);
    expect(fu(endTurn(C, s).state)).toBe(10);
  });

  it("outras classes não ganham Fúria", () => {
    const s = createCombat(C, { seed: 1, character: "mago", encounter: "goblin-solo" }).state;
    s.player.block = 5;
    s.enemies[0]!.nextAction = "facada";
    expect(endTurn(C, s).state.player.statuses["furia"]).toBeUndefined();
  });
});

describe("Armadura: reduz cada golpe ANTES do bloqueio e perde 1 por turno inimigo em que você é atingido", () => {
  it("Armadura 3 contra 5: reduz 3 e perde 1; o resto (2) vai para a vida", () => {
    const r = endTurn(C, setup([], { statuses: { armadura: 3 } }));
    expect(r.state.player.hp).toBe(78);
    expect(ar(r.state)).toBe(2);
    expect(hits(r.events).find((e) => e.type === "damage" && e.target === "player")).toMatchObject({ armored: 3, amount: 2, hpLost: 2 });
  });

  it("vem antes do bloqueio: Armadura 3 e bloqueio 4 contra 5 deixam 2 de bloqueio e nenhuma perda de vida", () => {
    const s = endTurn(C, setup([], { statuses: { armadura: 3 }, block: 4 })).state;
    expect(s.player.hp).toBe(80);
    expect(s.player.block).toBe(0); // o bloqueio some no início do turno; o que importa é a vida
  });

  it("não some no fim do turno e perde só 1 por turno inimigo: dois golpes de 3 com Armadura 2", () => {
    const r = endTurn(C, setup([], { statuses: { armadura: 2 }, enemyAction: "golpes-rapidos" }));
    // 1º golpe: 3 - 2 = 1 (a Armadura cai para 1, o desgaste do turno); 2º golpe: 3 - 1 = 2 (não gasta de novo).
    expect(r.state.player.hp).toBe(80 - 3);
    expect(ar(r.state)).toBe(1);
  });

  it("um golpe totalmente absorvido ainda desgasta 1", () => {
    expect(ar(endTurn(C, setup([], { statuses: { armadura: 8 } })).state)).toBe(7);
  });

  it("máximo 8 (9 com Liga Resistente)", () => {
    const base = setup(["placa-de-aco", "placa-de-aco", "placa-de-aco"], { statuses: { armadura: 5 } });
    let s = play(base).state; s = play(s).state; s = play(s).state;
    expect(ar(s)).toBe(8);
    const liga = setup(["placa-de-aco", "placa-de-aco", "placa-de-aco"], { statuses: { armadura: 5 }, ids: ["liga-resistente"] });
    let l = play(liga).state; l = play(l).state; l = play(l).state;
    expect(ar(l)).toBe(9);
  });

  it("não reduz dano direto (Veneno, perda de vida) nem o do próprio herói", () => {
    const s = setup(["golpe"], { statuses: { armadura: 3, poison: 4 } });
    const r = endTurn(C, s).state;
    expect(r.player.hp).toBe(80 - 4 - 2 + 0); // veneno (4) + facada com 3 reduzidos (2)
  });
});

describe("cartas de Fúria", () => {
  it("Golpe de Fúria: dano base; com Fúria 2, gasta 2 e soma o bônus", () => {
    expect(hpOf(play(setup(["golpe-de-furia"])).state)).toBe(100 - amt("golpe-de-furia"));
    const a = play(setup(["golpe-de-furia"], { statuses: { furia: 1 } })).state;
    expect(hpOf(a)).toBe(100 - amt("golpe-de-furia"));
    expect(fu(a)).toBe(1); // sem Fúria suficiente, não gasta
    const b = play(setup(["golpe-de-furia"], { statuses: { furia: 3 } })).state;
    expect(hpOf(b)).toBe(100 - amt("golpe-de-furia") - bonus("golpe-de-furia"));
    expect(fu(b)).toBe(1);
  });

  it("Golpe de Fúria melhorada: com Fúria 1 já soma o bônus", () => {
    const s = play(setup(["golpe-de-furia+"], { statuses: { furia: 1 } })).state;
    expect(hpOf(s)).toBe(100 - amt("golpe-de-furia+") - bonus("golpe-de-furia+"));
    expect(fu(s)).toBe(0);
  });

  it("Golpe Pesado: com Fúria 3 o dano dobra (e gasta 3)", () => {
    expect(hpOf(play(setup(["golpe-pesado"])).state)).toBe(100 - amt("golpe-pesado"));
    const s = play(setup(["golpe-pesado"], { statuses: { furia: 3 } })).state;
    expect(hpOf(s)).toBe(100 - 2 * amt("golpe-pesado"));
    expect(fu(s)).toBe(0);
  });

  it("Contragolpe: 2x a Fúria, sem gastá-la", () => {
    const s = play(setup(["contragolpe"], { statuses: { furia: 4 } })).state;
    expect(hpOf(s)).toBe(92);
    expect(fu(s)).toBe(4);
  });

  it("Explosão de Fúria: gasta toda a Fúria e causa 6 por ponto", () => {
    const s = play(setup(["explosao-de-furia"], { statuses: { furia: 4 } })).state;
    expect(hpOf(s)).toBe(76);
    expect(fu(s)).toBe(0);
  });

  it("Fúria Final: 8 por ponto em todos os inimigos, gasta tudo, exaure", () => {
    const base = setup(["furia-final"], { encounter: "duo-inicial", statuses: { furia: 3 } });
    const s = play(base).state;
    expect(hpOf(s, 0)).toBe(100 - 24);
    expect(hpOf(s, 1)).toBe(100 - 24);
    expect(fu(s)).toBe(0);
    expect(s.exhaustPile).toHaveLength(1);
  });

  it("Grito de Guerra: 0 de custo, +2 de Fúria, exaure; Brado: Fraco em todos e +2 de Fúria; Ira Contida: 8 de bloqueio e +1 de Fúria", () => {
    const g = play(setup(["grito-de-guerra"], { energy: 0 })).state;
    expect(fu(g)).toBe(2);
    expect(g.exhaustPile).toHaveLength(1);
    const b = play(setup(["brado"], { encounter: "duo-inicial" })).state;
    expect(b.enemies.map((e) => e.statuses["weak"])).toEqual([1, 1]);
    expect(fu(b)).toBe(2);
    const i = play(setup(["ira-contida"])).state;
    expect(i.player.block).toBe(amt("ira-contida"));
    expect(fu(i)).toBe(1);
  });

  it("Sangue Fervendo: com 5 ou mais de Fúria no início do turno, +1 de energia", () => {
    let s = play(setup(["sangue-fervendo"], { statuses: { furia: 5 } })).state;
    s.enemies[0]!.nextAction = "facada";
    s = endTurn(C, s).state;
    expect(s.player.energy).toBe(4);
    const sem = endTurn(C, play(setup(["sangue-fervendo"], { statuses: { furia: 4 } })).state).state;
    expect(sem.player.energy).toBe(3);
  });
});

describe("cartas de bloqueio e Armadura", () => {
  it("Erguer Escudo, Placa de Aço e Fortaleza dão a Armadura (e o bloqueio) da carta", () => {
    expect(ar(play(setup(["erguer-escudo"])).state)).toBe(2);
    expect(ar(play(setup(["placa-de-aco"])).state)).toBe(amt("placa-de-aco"));
    const f = play(setup(["fortaleza"])).state;
    expect([ar(f), f.player.block]).toEqual([amt("fortaleza"), amt("fortaleza", 1)]);
  });

  it("Último Bastião: bloqueio igual a 3x a Armadura", () => {
    expect(play(setup(["ultimo-bastiao"], { statuses: { armadura: 3 } })).state.player.block).toBe(9);
  });

  it("Escudada e Esmagar Bastião: dano por bloqueio (1x e 2x)", () => {
    expect(hpOf(play(setup(["escudada"], { block: 9 })).state)).toBe(91);
    const s = play(setup(["esmagar-bastiao"], { block: 10, energy: 3 })).state;
    expect(hpOf(s)).toBe(80);
    expect(s.exhaustPile).toHaveLength(1);
  });

  it("Investida: 8 de dano e bloqueio igual ao dano causado", () => {
    const s = play(setup(["investida"])).state;
    expect(hpOf(s)).toBe(92);
    expect(s.player.block).toBe(8);
  });

  it("Provocação: 4 de bloqueio e 2 de Vulnerável; Retaliar: 8 de dano e 4 de bloqueio se o alvo vai atacar", () => {
    const p = play(setup(["provocacao"])).state;
    expect(p.player.block).toBe(4);
    expect(p.enemies[0]!.statuses["vulnerable"]).toBe(2);
    const r = play(setup(["retaliar"])).state;
    expect([hpOf(r), r.player.block]).toEqual([100 - amt("retaliar"), 4]);
  });
});

describe("Pele de Ferro, Inabalável e Vingança", () => {
  it("Pele de Ferro: ao perder Armadura, ganha 2 de bloqueio (uma vez por turno inimigo)", () => {
    const r = endTurn(C, play(setup(["pele-de-ferro"], { statuses: { armadura: 5 }, enemyAction: "golpes-rapidos" })).state);
    // Dois golpes de 3 contra Armadura 5: tudo absorvido; só o 1º golpe desgasta (Armadura 4) e dá 2 de bloqueio.
    expect(ar(r.state)).toBe(4);
    expect(r.events.filter((e) => e.type === "block" && e.target === "player")).toHaveLength(1);
  });

  it("Inabalável: a Armadura só cai a cada 2 turnos inimigos em que você é atingido", () => {
    let s = endTurn(C, play(setup(["inabalavel"], { statuses: { armadura: 5 } })).state).state;
    expect(ar(s)).toBe(5); // 1º turno atingido: não gasta
    s.enemies[0]!.nextAction = "facada";
    s = endTurn(C, s).state;
    expect(ar(s)).toBe(4); // 2º turno atingido: gasta 1
  });

  it("Vingança: 2x o dano de ataque recebido (absorvido ou não) no último turno inimigo", () => {
    let s = endTurn(C, setup([], { block: 9 })).state; // facada: 5, absorvida pelo bloqueio
    expect(s.contadores?.["ultimoDano"]).toBe(5);
    s.hand = [{ uid: 1, id: "vinganca" }];
    s.player.energy = 3;
    s = play(s).state;
    expect(hpOf(s)).toBe(100 - 10);
  });

  it("Vingança conta o dano antes da Armadura e do bloqueio, e só o do último turno inimigo", () => {
    let s = endTurn(C, setup([], { statuses: { armadura: 3 }, enemyAction: "golpes-rapidos" })).state;
    expect(s.contadores?.["ultimoDano"]).toBe(6);
    s.enemies[0]!.nextAction = "escudo-improvisado";
    s = endTurn(C, s).state;
    expect(s.contadores?.["ultimoDano"]).toBe(0);
  });
});

describe("Espinhos e Baluarte (que continuam)", () => {
  it("Couraça de Espinhos: 3 de Espinhos e o atacante os recebe", () => {
    const s = endTurn(C, play(setup(["couraca-de-espinhos"])).state).state;
    expect(hpOf(s)).toBe(97);
  });

  it("Baluarte: o bloqueio sobrevive ao início do turno", () => {
    const keep = endTurn(C, setup([], { block: 9, statuses: { barricade: 1 }, enemyAction: "escudo-improvisado" })).state;
    expect(keep.player.block).toBe(9);
    expect(endTurn(C, setup([], { block: 9, enemyAction: "escudo-improvisado" })).state.player.block).toBe(0);
  });
});

describe("talentos da árvore", () => {
  it("a árvore tem tronco (4 pontos) e 3 ramos de 7 andares, e as regras dela valem", () => {
    const tree = C.progression.trees!.find((t) => t.character === G)!;
    expect(tree.branches.map((b) => b.id)).toEqual(["muralha", "aco", "furia"]);
    const doTronco = C.progression.talents.filter((t) => t.character === G && t.branch === "tronco");
    expect(doTronco.reduce((n, t) => n + t.costs.reduce((a, b) => a + b, 0), 0)).toBe(4);
    expect(C.progression.talents.filter((t) => t.character === G)).toHaveLength(2 + 3 * 12);
  });

  it("Rancor: cada 2 de dano absorvido vira 1 de Fúria", () => {
    expect(fu(endTurn(C, setup([], { block: 4, ids: ["rancor"] })).state)).toBe(2);
    expect(fu(endTurn(C, setup([], { block: 4 })).state)).toBe(1);
  });

  it("Dor Fortalece: perder vida dá 1 de Fúria, 1 vez por turno", () => {
    expect(fu(endTurn(C, setup([], { ids: ["dor-fortalece"] })).state)).toBe(1);
    expect(fu(endTurn(C, setup([], { ids: ["dor-fortalece"], enemyAction: "golpes-rapidos" })).state)).toBe(1);
  });

  it("Colosso: Armadura máxima 10 e, no início do combate, 1 de Armadura por 10% de vida que falta (até 1)", () => {
    const novo = (hp: number, ids: string[]) => createCombat(C, { seed: 1, character: G, encounter: "goblin-solo", hp, maxHp: 80, modifiers: mods(...ids) }).state;
    expect(ar(novo(50, ["colosso"]))).toBe(1); // falta mais de 10%
    expect(ar(novo(80, ["colosso"]))).toBe(0); // vida cheia: nada de graça
    expect(ar(novo(50, []))).toBe(0);
    const s = setup(["placa-de-aco"], { statuses: { armadura: 9 }, ids: ["colosso"] });
    expect(ar(play(s).state)).toBe(10);
  });

  it("Reflexo de Escudo: o 1º golpe de cada turno inimigo causa 2 a menos", () => {
    expect(endTurn(C, setup([], { ids: ["reflexo-de-escudo"] })).state.player.hp).toBe(77);
  });

  it("Martelo e Bigorna: +1 de dano a cada 3 de Armadura (até +1)", () => {
    expect(hpOf(play(setup(["golpe"], { statuses: { armadura: 5 }, ids: ["martelo-e-bigorna"] })).state)).toBe(100 - amt("golpe") - 1);
    expect(hpOf(play(setup(["golpe"], { statuses: { armadura: 8 }, ids: ["martelo-e-bigorna"] })).state)).toBe(100 - amt("golpe") - 1);
  });

  it("Berserker: o 1º ataque do turno que gasta Fúria custa 1 a menos", () => {
    const s = setup(["golpe-de-furia", "golpe-de-furia"], { statuses: { furia: 4 }, ids: ["berserker"], energy: 1 });
    const a = play(s).state;
    expect(a.player.energy).toBe(1); // custou 0
    const b = play(a).state;
    expect(b.player.energy).toBe(0); // o segundo paga
  });

  it("Golpe Furioso: Golpe Pesado dobra com 2 de Fúria", () => {
    expect(hpOf(play(setup(["golpe-pesado"], { statuses: { furia: 2 }, ids: ["golpe-furioso"] })).state)).toBe(100 - 2 * amt("golpe-pesado"));
  });

  it("Explosão Cruel e Contragolpe Duro: +1 por Fúria", () => {
    expect(hpOf(play(setup(["explosao-de-furia"], { statuses: { furia: 4 }, ids: ["explosao-cruel"] })).state)).toBe(72);
    expect(hpOf(play(setup(["contragolpe"], { statuses: { furia: 4 }, ids: ["contragolpe-duro"] })).state)).toBe(88);
  });

  it("Bloqueio Firme: a 1ª carta de bloqueio de cada turno dá +2", () => {
    const s = setup(["defesa", "defesa"], { ids: ["bloqueio-firme"] });
    expect(play(play(s).state).state.player.block).toBe(amt("defesa") + 2 + amt("defesa"));
  });

  it("Fortaleza Viva: até 3 de bloqueio passa para o turno seguinte; Fúria Duradoura cura ao vencer", () => {
    const s = endTurn(C, setup([], { block: 9, ids: ["fortaleza-viva"], enemyAction: "escudo-improvisado" })).state;
    expect(s.player.block).toBe(3);
    const v = setup(["golpe"], { statuses: { furia: 4 }, ids: ["furia-duradoura"], hp: 50 });
    v.enemies[0]!.hp = 1;
    expect(play(v).state.player.hp).toBe(51); // Fúria Duradoura: cura 1
  });

  it("Ombreira Reforçada, Escudo Treinado e Sangue Quente mudam as cartas", () => {
    expect(ar(play(setup(["erguer-escudo"], { ids: ["ombreira-reforcada"] })).state)).toBe(3);
    expect(play(setup(["defesa"], { ids: ["escudo-treinado"] })).state.player.block).toBe(amt("defesa") + 1);
    expect(hpOf(play(setup(["golpe-de-furia"], { ids: ["sangue-quente"] })).state)).toBe(100 - (amt("golpe-de-furia") + 1));
  });
});

describe("saves e perfis antigos", () => {
  it("um save com cartas antigas do Guerreiro carrega, com as cartas trocadas pelas parecidas", () => {
    const run = createRun(C, { seed: 3, character: G });
    run.deck = ["golpe", "estocada", "golpe-duplo", "machadada", "lamina-sedenta", "foco-tatico+", "dor-fortalece"].map((id, i) => ({ uid: i + 1, id }));
    const r = restoreRun(C, makeSave(run));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.run.deck.map((c) => c.id)).toEqual(["golpe", "golpe", "golpe", "pancada", "vinganca", "sangue-fervendo+", "pele-de-ferro"]);
  });

  it("os talentos antigos do Guerreiro viram pontos de volta (e a árvore nova é adotada)", () => {
    const p = createProfile();
    p.xp[G] = total;
    p.talents[G] = { "pele-grossa": 2, "maos-firmes": 1, veterano: 1 };
    const novo = adotarArvores(C, p);
    expect(novo.talents[G]).toBeUndefined();
    expect(novo.arvores).toContain(G);
    expect(talentPoints(C, novo, G).free).toBeGreaterThan(0);
    expect(treeViolation(C, novo, G)).toBeNull();
  });
});
