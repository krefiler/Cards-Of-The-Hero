// Loja (estoque sorteado com a semente, compras, remoção), relíquia de elite e lojas no mapa.
import { describe, expect, it } from "vitest";
import {
  EngineError, buyCard, buyPotion, buyRelic, buyRemoval, claimPotion, claimRelic, relicPending, serializeRun, restoreRun, estadoHash, createCombat, createRun, enterRoom, finishCombat,
  availableRooms, generateMap, leaveShop, removalPrice, skipCard, type CombatState, type RunState,
} from "../src/engine";
import { content, rawContent } from "../src/data";
import { buildContent } from "../src/engine";

const cfg = content.run.shop;
const newRun = (seed = 1) => createRun(content, { seed, character: "guerreiro" });

/** A run parada no andar anterior à primeira loja do mapa, pronta para entrar nela. */
function beforeShop(seed: number, mutate: (r: RunState) => RunState = (r) => r): { run: RunState; index: number; floor: number } {
  const base = newRun(seed);
  for (const floors of base.map.floors) {
    for (const node of floors) {
      if (node.type !== "shop") continue;
      const parent = base.map.floors[node.floor - 2]!.find((p) => p.next.includes(node.index))!;
      const pos = { floor: parent.floor, index: parent.index };
      return { run: mutate({ ...base, position: pos, path: [pos] }), index: node.index, floor: node.floor };
    }
  }
  throw new Error("mapa sem loja");
}

const shopAt = (seed: number, mutate?: (r: RunState) => RunState) => {
  const { run, index } = beforeShop(seed, mutate);
  return enterRoom(content, run, index);
};

const rich = (r: RunState): RunState => ({ ...r, gold: 9999 });

describe("lojas no mapa", () => {
  const maps = Array.from({ length: 300 }, (_, i) => generateMap(content, 1, i + 1));
  const shops = (m: (typeof maps)[number]) => m.floors.flat().filter((n) => n.type === "shop");

  it("de 1 a 2 lojas por mapa, a partir do andar 3, nunca no andar da fogueira nem no chefe", () => {
    for (const m of maps) {
      expect(shops(m).length).toBeGreaterThanOrEqual(1);
      expect(shops(m).length).toBeLessThanOrEqual(2);
      for (const n of shops(m)) {
        expect(n.floor).toBeGreaterThanOrEqual(3);
        expect(n.floor).toBeLessThan(11);
        expect(n.encounter).toBeNull();
      }
    }
  });

  it("aparecem lojas em vários andares ao longo das sementes, e há mapas com 2", () => {
    expect(new Set(maps.flatMap((m) => shops(m).map((n) => n.floor))).size).toBeGreaterThanOrEqual(5);
    expect(maps.some((m) => shops(m).length === 2)).toBe(true);
    expect(maps.some((m) => shops(m).length === 1)).toBe(true);
  });

  it("o resto das regras segue valendo com as lojas (andar 1 combate, 11 fogueira, elites do andar 5)", () => {
    for (const m of maps) {
      expect(m.floors[0]!.every((n) => n.type === "combat")).toBe(true);
      expect(m.floors[10]!.every((n) => n.type === "rest")).toBe(true);
      expect(m.floors.flat().filter((n) => n.type === "elite").every((n) => n.floor >= 5)).toBe(true);
    }
  });

  it("o mapa continua igual para a mesma semente", () => {
    expect(generateMap(content, 1, 77)).toEqual(generateMap(content, 1, 77));
  });
});

describe("estoque da loja", () => {
  const stock = (seed: number) => shopAt(seed).shop!;

  it("entrar na loja abre a fase 'shop' com o estoque", () => {
    const run = shopAt(3);
    expect(run.phase).toBe("shop");
    expect(run.shop).not.toBeNull();
    expect(run.fights).toBe(0);
  });

  it("5 cartas (2 comuns, 2 incomuns, 1 rara), 2 relíquias e 2 poções, tudo distinto", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = stock(seed);
      expect(s.cards.map((c) => content.cards[c.id]!.rarity)).toEqual(["common", "common", "uncommon", "uncommon", "rare"]);
      expect(new Set(s.cards.map((c) => c.id)).size).toBe(5);
      expect(s.relics).toHaveLength(2);
      expect(new Set(s.relics.map((r) => r.id)).size).toBe(2);
      expect(s.potions).toHaveLength(2);
      expect(new Set(s.potions.map((p) => p.id)).size).toBe(2);
      for (const item of [...s.cards, ...s.relics, ...s.potions]) expect(item.sold).toBe(false);
    }
  });

  it("as cartas vêm do conjunto do personagem: nada básico, nada de estado, nada melhorado", () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const c of stock(seed).cards) {
        const def = content.cards[c.id]!;
        expect(def.rarity).not.toBe("basic");
        expect(def.type).not.toBe("status");
        expect(def.upgradeOf).toBeUndefined();
        expect(!def.character || def.character === "guerreiro").toBe(true);
      }
    }
  });

  it("os preços ficam nas faixas do documento", () => {
    const within = (price: number, [lo, hi]: [number, number]) => price >= lo && price <= hi;
    for (let seed = 1; seed <= 100; seed++) {
      const s = stock(seed);
      for (const c of s.cards) expect(within(c.price, cfg.cardPrice[content.cards[c.id]!.rarity as "common"])).toBe(true);
      for (const r of s.relics) expect(within(r.price, cfg.relicPrice[content.relics[r.id]!.rarity as "common"])).toBe(true);
      for (const p of s.potions) expect(within(p.price, [50, 75])).toBe(true);
    }
    expect(cfg.cardPrice).toEqual({ common: [45, 55], uncommon: [70, 85], rare: [140, 170] });
    expect(cfg.relicPrice).toEqual({ common: [140, 160], uncommon: [190, 220], rare: [260, 300] });
    expect(cfg.potionPrice).toEqual([50, 75]);
  });

  it("os preços variam entre lojas (não são fixos)", () => {
    const prices = new Set(Array.from({ length: 40 }, (_, i) => stock(i + 1).cards[0]!.price));
    expect(prices.size).toBeGreaterThan(5);
  });

  it("não oferece relíquia que o herói já tem, nem a inicial", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const owned = ["ombreira-do-veterano", "pedra-de-amolar", "amuleto-de-bronze"];
      const s = shopAt(seed, (r) => ({ ...r, relics: owned })).shop!;
      for (const r of s.relics) expect(owned).not.toContain(r.id);
    }
  });

  it("sem relíquias sobrando, a loja simplesmente não as oferece", () => {
    const all = Object.keys(content.relics);
    expect(shopAt(2, (r) => ({ ...r, relics: all })).shop!.relics).toEqual([]);
    const vendaveis = all.filter((id) => !["starter", "boss"].includes(content.relics[id]!.rarity) && [undefined, "guerreiro"].includes(content.relics[id]!.character));
    const sobra = vendaveis[vendaveis.length - 1]!;
    expect(shopAt(2, (r) => ({ ...r, relics: all.filter((id) => id !== sobra) })).shop!.relics).toHaveLength(1);
  });

  describe("sorteio determinístico, com a semente da run", () => {
    it("a mesma semente dá o mesmo estoque", () => {
      for (let seed = 1; seed <= 30; seed++) expect(stock(seed)).toEqual(stock(seed));
    });

    it("sementes diferentes dão estoques diferentes", () => {
      const keys = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(stock(i + 1))));
      expect(keys.size).toBeGreaterThan(25);
    });

    it("não depende do que o herói fez antes: ouro, poções e recompensas já sorteadas não mudam o estoque", () => {
      const a = shopAt(9);
      const b = shopAt(9, (r) => ({ ...r, gold: 5, fights: 4, potions: ["pocao-de-cura"], rng: { state: 12345 } }));
      expect(b.shop).toEqual(a.shop);
    });

    it("duas lojas do mesmo mapa têm estoques diferentes", () => {
      for (let seed = 1; seed <= 300; seed++) {
        const run = newRun(seed);
        const shops = run.map.floors.flat().filter((n) => n.type === "shop");
        if (shops.length < 2) continue;
        const open = (n: (typeof shops)[number]) => {
          const parent = run.map.floors[n.floor - 2]!.find((p) => p.next.includes(n.index))!;
          const pos = { floor: parent.floor, index: parent.index };
          return enterRoom(content, { ...run, position: pos, path: [pos] }, n.index).shop;
        };
        expect(open(shops[0]!)).not.toEqual(open(shops[1]!));
        return;
      }
      throw new Error("nenhum mapa com duas lojas");
    });

    it("entrar na loja não gasta o sorteio das recompensas", () => {
      const { run, index } = beforeShop(5);
      expect(enterRoom(content, run, index).rng).toEqual(run.rng);
    });

    it("o estado da loja é JSON puro", () => {
      const run = shopAt(4);
      expect(JSON.parse(JSON.stringify(run))).toEqual(run);
    });
  });
});

describe("compra: cartas", () => {
  it("paga o preço, põe a carta no baralho (com uid novo) e marca como vendida", () => {
    const run = shopAt(1, (r) => ({ ...r, gold: 500 }));
    const item = run.shop!.cards[0]!;
    const next = buyCard(run, 0);
    expect(next.gold).toBe(500 - item.price);
    expect(next.deck).toHaveLength(11);
    expect(next.deck.at(-1)).toEqual({ uid: run.nextUid, id: item.id });
    expect(next.nextUid).toBe(run.nextUid + 1);
    expect(next.shop!.cards[0]!.sold).toBe(true);
    expect(run.deck).toHaveLength(10); // a run anterior não muda
  });

  it("ouro insuficiente: erro, e nada muda", () => {
    const run = shopAt(1, (r) => ({ ...r, gold: 10 }));
    const price = run.shop!.cards[4]!.price;
    expect(() => buyCard(run, 4)).toThrow(new RegExp(`Ouro insuficiente \\(custa ${price}, você tem 10\\)`));
    expect(run.gold).toBe(10);
    expect(run.deck).toHaveLength(10);
    expect(run.shop!.cards[4]!.sold).toBe(false);
  });

  it("com exatamente o preço, compra e fica com 0", () => {
    const base = shopAt(1);
    const price = base.shop!.cards[0]!.price;
    const run = { ...base, gold: price };
    expect(buyCard(run, 0).gold).toBe(0);
  });

  it("não compra duas vezes o mesmo item nem um item que não existe", () => {
    const run = buyCard(rich(shopAt(1)), 0);
    expect(() => buyCard(run, 0)).toThrow(/já foi vendido/);
    expect(() => buyCard(run, 9)).toThrow(/Não há item/);
    expect(() => buyCard(run, -1)).toThrow(EngineError);
  });
});

describe("compra: relíquias", () => {
  it("paga, guarda a relíquia na run e marca como vendida", () => {
    const run = rich(shopAt(2));
    const item = run.shop!.relics[1]!;
    const next = buyRelic(run, 1);
    expect(next.gold).toBe(9999 - item.price);
    expect(next.relics).toEqual(["ombreira-do-veterano", item.id]);
    expect(next.shop!.relics[1]!.sold).toBe(true);
    expect(() => buyRelic(next, 1)).toThrow(/já foi vendido/);
  });

  it("ouro insuficiente", () => {
    const run = shopAt(2, (r) => ({ ...r, gold: 99 })); // a relíquia mais barata custa 140
    expect(() => buyRelic(run, 0)).toThrow(/Ouro insuficiente/);
    expect(run.relics).toEqual(["ombreira-do-veterano"]);
  });

  it("a relíquia comprada passa a valer no combate seguinte", () => {
    const run = buyRelic(rich(shopAt(2)), 0);
    const id = run.relics[1]!;
    const { state } = createCombat(content, { seed: 1, character: "guerreiro", encounter: "slime-verde", relics: run.relics });
    expect(state.relics).toEqual(["ombreira-do-veterano", id]);
  });
});

describe("compra: poções", () => {
  it("paga e guarda a poção", () => {
    const run = rich(shopAt(3));
    const item = run.shop!.potions[0]!;
    const next = buyPotion(content, run, 0);
    expect(next.potions).toEqual([item.id]);
    expect(next.gold).toBe(9999 - item.price);
    expect(next.shop!.potions[0]!.sold).toBe(true);
  });

  it("espaços cheios: erro, e o ouro não é cobrado", () => {
    const full = rich(shopAt(3, (r) => ({ ...r, potions: ["pocao-de-cura", "pocao-de-escudo", "frasco-de-fogo"] })));
    expect(() => buyPotion(content, full, 0)).toThrow(/Espaços de poção cheios/);
    expect(full.gold).toBe(9999);
    expect(full.shop!.potions[0]!.sold).toBe(false);
  });

  it("depois de descartar uma, volta a caber (no máximo 3 espaços)", () => {
    let run = rich(shopAt(3, (r) => ({ ...r, potions: ["pocao-de-cura", "pocao-de-escudo"] })));
    run = buyPotion(content, run, 0);
    expect(run.potions).toHaveLength(3);
    expect(() => buyPotion(content, run, 1)).toThrow(/cheios/);
    expect(content.run.potionSlots).toBe(3);
  });

  it("ouro insuficiente", () => {
    const run = shopAt(3, (r) => ({ ...r, gold: 20 }));
    expect(() => buyPotion(content, run, 0)).toThrow(/Ouro insuficiente/);
  });
});

describe("remover carta", () => {
  it("custa 75 e cada remoção na run deixa a próxima 25 mais cara", () => {
    let run = rich(shopAt(1));
    expect(removalPrice(content, run)).toBe(75);
    const uid = run.deck[0]!.uid;
    run = buyRemoval(content, run, uid);
    expect(run.gold).toBe(9999 - 75);
    expect(run.deck).toHaveLength(9);
    expect(run.deck.some((c) => c.uid === uid)).toBe(false);
    expect(removalPrice(content, run)).toBe(100);
    run = buyRemoval(content, run, run.deck[0]!.uid);
    expect(run.gold).toBe(9999 - 75 - 100);
    expect(removalPrice(content, run)).toBe(125);
    expect(run.removals).toBe(2);
  });

  it("o preço sobe também nas lojas seguintes (a contagem é da run)", () => {
    const run = buyRemoval(content, rich(shopAt(1)), 1);
    const left = leaveShop(run);
    expect(removalPrice(content, left)).toBe(100);
  });

  it("ouro insuficiente: erro, e a carta continua no baralho", () => {
    const run = shopAt(1, (r) => ({ ...r, gold: 74 }));
    expect(() => buyRemoval(content, run, run.deck[0]!.uid)).toThrow(/Ouro insuficiente \(custa 75, você tem 74\)/);
    expect(run.deck).toHaveLength(10);
  });

  it("carta que não está no baralho é recusada, e o baralho nunca fica vazio", () => {
    const run = rich(shopAt(1));
    expect(() => buyRemoval(content, run, 9999)).toThrow(/não está no baralho/);
    const one = { ...run, deck: [run.deck[0]!] };
    expect(() => buyRemoval(content, one, one.deck[0]!.uid)).toThrow(/vazio/);
    expect(one.gold).toBe(9999);
  });

  it("é sempre oferecida: a loja aceita a remoção mesmo sem nenhuma outra compra possível", () => {
    const run = shopAt(1, (r) => ({ ...r, gold: 75 }));
    expect(buyRemoval(content, run, run.deck[0]!.uid).gold).toBe(0);
  });

  it("os preços do documento estão nos dados", () => {
    expect([cfg.removeBase, cfg.removeStep, content.run.startingGold]).toEqual([75, 25, 99]);
  });
});

describe("sair da loja e fases", () => {
  it("sair volta ao mapa e limpa a loja; a posição fica", () => {
    const run = shopAt(6);
    const left = leaveShop(run);
    expect(left.phase).toBe("map");
    expect(left.shop).toBeNull();
    expect(left.position).toEqual(run.position);
    expect(left.path).toEqual(run.path);
  });

  it("compras só valem dentro da loja", () => {
    const run = rich(newRun());
    expect(() => buyCard(run, 0)).toThrow(/fase/);
    expect(() => buyRelic(run, 0)).toThrow(/fase/);
    expect(() => buyPotion(content, run, 0)).toThrow(/fase/);
    expect(() => buyRemoval(content, run, 1)).toThrow(/fase/);
    expect(() => leaveShop(run)).toThrow(/fase/);
    const shop = shopAt(6);
    expect(() => enterRoom(content, shop, 0)).toThrow(/fase/);
  });

  it("a loja não conta como combate", () => {
    expect(leaveShop(shopAt(6)).fights).toBe(0);
  });
});

describe("relíquia de elite", () => {
  /** Vence uma elite do mapa (ou o primeiro que achar) com a run já dentro da sala. */
  function winElite(seed: number, relics?: string[]): { before: RunState; after: RunState } {
    const run = newRun(seed);
    const room = run.map.floors.flat().find((n) => n.type === "elite")!;
    const pos = { floor: room.floor, index: room.index };
    const before: RunState = { ...run, position: pos, path: [pos], phase: "combat", ...(relics ? { relics } : {}) };
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: room.encounter! }).state;
    const won: CombatState = { ...s, phase: "won" };
    return { before, after: finishCombat(content, before, won) };
  }

  it("a elite oferece 1 relíquia para pegar: ela não entra na run sozinha", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { before, after } = winElite(seed);
      expect(after.reward!.relic).not.toBeNull();
      expect(after.reward!.relicTaken).toBe(false);
      expect(relicPending(after.reward)).toBe(true);
      expect(after.relics).toEqual(before.relics);
      expect(content.relics[after.reward!.relic!]!.rarity).not.toBe("starter");
    }
  });

  it("nunca repete uma relíquia que o herói já tem", () => {
    const owned = Object.keys(content.relics).filter((id) => id !== "ampulheta" && id !== "nucleo-instavel");
    for (let seed = 1; seed <= 40; seed++) {
      const { after } = winElite(seed, owned);
      expect(["ampulheta", "nucleo-instavel"]).toContain(after.reward!.relic);
    }
  });

  it("com todas as relíquias na mão, a elite não dá nenhuma", () => {
    const { after } = winElite(3, Object.keys(content.relics));
    expect(after.reward!.relic).toBeNull();
    expect(after.relics).toHaveLength(Object.keys(content.relics).length);
  });

  /** Vence a elite do mapa com `anteriores` elites já vencidas no ato (o caminho do ato ganha essas salas antes da atual). */
  function winEliteAfter(seed: number, anteriores: number): RunState {
    const run = newRun(seed);
    const room = run.map.floors.flat().find((n) => n.type === "elite")!;
    const pos = { floor: room.floor, index: room.index };
    const before: RunState = { ...run, position: pos, path: [...Array.from({ length: anteriores }, () => pos), pos], phase: "combat" };
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: room.encounter! }).state;
    return finishCombat(content, before, { ...s, phase: "won" });
  }

  it("os dados: a 1ª elite de cada ato sempre dá relíquia, as seguintes 25%", () => {
    expect(content.run.eliteRelic).toEqual({ guaranteedPerAct: 1, chance: 0.25 });
  });

  it("a 2ª elite do ato (e as seguintes) oferece relíquia só às vezes (cerca de 25%)", () => {
    for (const anteriores of [1, 2]) {
      let com = 0;
      const N = 400;
      for (let seed = 1; seed <= N; seed++) {
        const after = winEliteAfter(seed, anteriores);
        expect(after.reward!.cards.length).toBeGreaterThan(0); // o resto da recompensa continua
        if (after.reward!.relic) { com++; expect(after.reward!.relicTaken).toBe(false); }
        else expect(relicPending(after.reward)).toBe(false);
        expect(winEliteAfter(seed, anteriores).reward).toEqual(after.reward); // a mesma semente dá o mesmo resultado
      }
      expect(com / N).toBeGreaterThan(0.18);
      expect(com / N).toBeLessThan(0.32);
    }
  });

  it("sem a chance, a 2ª elite não dá; a regra vale por ato (o caminho recomeça no ato seguinte)", () => {
    const semChance = buildContent({ ...rawContent, run: { ...rawContent.run, eliteRelic: { guaranteedPerAct: 1, chance: 0 } } });
    const run = createRun(semChance, { seed: 5, character: "guerreiro" });
    const room = run.map.floors.flat().find((n) => n.type === "elite")!;
    const pos = { floor: room.floor, index: room.index };
    const s = createCombat(semChance, { seed: 1, character: "guerreiro", encounter: room.encounter! }).state;
    const won: CombatState = { ...s, phase: "won" };
    expect(finishCombat(semChance, { ...run, position: pos, path: [pos, pos], phase: "combat" }, won).reward!.relic).toBeNull();
    expect(finishCombat(semChance, { ...run, position: pos, path: [pos], phase: "combat" }, won).reward!.relic).not.toBeNull();
  });

  it("combate comum não dá relíquia; chefe oferece uma de chefe (só entra ao pegar)", () => {
    for (const type of ["combat", "boss"] as const) {
      const run = newRun(2);
      const room = run.map.floors.flat().find((n) => n.type === type)!;
      const pos = { floor: room.floor, index: room.index };
      const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: room.encounter! }).state;
      const after = finishCombat(content, { ...run, position: pos, path: [pos], phase: "combat" }, { ...s, phase: "won" });
      if (type === "boss") expect(content.relics[after.reward!.relic!]!.rarity).toBe("boss");
      else expect(after.reward!.relic).toBeNull();
      expect(after.relics).toEqual(["ombreira-do-veterano"]);
    }
  });

  it("o sorteio é determinístico e o ouro, as cartas e a poção são os mesmos de antes da relíquia", () => {
    expect(winElite(8).after).toEqual(winElite(8).after);
    const sameCards = buildContent({ ...rawContent, relics: rawContent.relics });
    const { after } = winElite(8);
    const other = winElite(8, Object.keys(sameCards.relics)).after; // sem relíquia sobrando
    expect(other.reward!.cards).toEqual(after.reward!.cards);
    expect(other.reward!.gold).toBe(after.reward!.gold);
    expect(other.reward!.potion).toBe(after.reward!.potion);
  });

  it("pegar: a relíquia entra na run (na recompensa ou no mapa, depois da carta) e não pode ser pega duas vezes", () => {
    const { before, after } = winElite(5);
    const pegou = claimRelic(after);
    expect(pegou.relics).toEqual([...before.relics, after.reward!.relic]);
    expect(pegou.reward!.relicTaken).toBe(true);
    expect(relicPending(pegou.reward)).toBe(false);
    expect(() => claimRelic(pegou)).toThrow(/já foi pega/);
    // Depois de escolher a carta (já no mapa) ainda dá para pegá-la, como a poção.
    const noMapa = skipCard(after);
    expect(noMapa.phase).toBe("map");
    expect(noMapa.reward!.relic).toBe(after.reward!.relic);
    expect(noMapa.relics).toEqual(before.relics);
    expect(claimRelic(noMapa).relics).toContain(after.reward!.relic);
    if (after.reward!.potion) expect(claimPotion(content, claimRelic(noMapa)).potions).toHaveLength(1);
  });

  it("deixar para trás: seguir para a próxima sala sem pegar perde a relíquia", () => {
    const { before, after } = winElite(5);
    const noMapa = skipCard(after);
    const sala = availableRooms(noMapa)[0]!;
    const seguiu = enterRoom(content, noMapa, sala.index);
    expect(seguiu.reward).toBeNull();
    expect(seguiu.relics).toEqual(before.relics);
    expect(() => claimRelic(seguiu)).toThrow(EngineError);
  });

  it("a recompensa e o sorteio não mudam por pegar ou não a relíquia", () => {
    const { after } = winElite(9);
    const a = skipCard(after), b = skipCard(claimRelic(after));
    expect(b.rng).toEqual(a.rng);
    expect(b.reward!.cards).toEqual(a.reward!.cards);
  });

  it("save/carregar com a relíquia pendente, e save antigo (relíquia já levada) continua valendo", () => {
    const { after } = winElite(5);
    const lido = restoreRun(content, serializeRun(after));
    expect(lido.ok).toBe(true);
    if (!lido.ok) return;
    expect(lido.run.reward!.relic).toBe(after.reward!.relic);
    expect(relicPending(lido.run.reward)).toBe(true);
    expect(claimRelic(lido.run).relics).toContain(after.reward!.relic);
    // Save antigo: a relíquia já estava na run e o campo `relicTaken` não existia.
    const { relicTaken: _, ...semCampo } = after.reward!;
    const antigo: RunState = { ...after, relics: [...after.relics, after.reward!.relic!], reward: semCampo };
    expect(relicPending(antigo.reward)).toBe(false);
    expect(() => claimRelic(antigo)).toThrow(/já foi pega/);
    const antigoLido = restoreRun(content, serializeRun(antigo));
    expect(antigoLido.ok).toBe(true);
  });

  it("hash: sem relíquia pega o combate seguinte começa igual; com ela, o hash muda", () => {
    const { after } = winElite(5);
    const base = { seed: 1, character: "guerreiro", encounter: "slime-verde" } as const;
    const sem = createCombat(content, { ...base, relics: after.relics }).state;
    const com = createCombat(content, { ...base, relics: claimRelic(after).relics }).state;
    expect(estadoHash(sem)).toBe(estadoHash(createCombat(content, { ...base, relics: after.relics }).state));
    expect(estadoHash(sem)).not.toBe(estadoHash(com));
  });
});

describe("ouro persistente e poções entre combates", () => {
  it("começa com 99 de ouro e acumula recompensa de combate e de relíquias", () => {
    const run = newRun(1);
    expect(run.gold).toBe(99);
    const pos = { floor: 1, index: 0 };
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "slime-verde" }).state;
    const next = finishCombat(content, { ...run, position: pos, path: [pos], phase: "combat" }, { ...s, phase: "won", goldGained: 10 });
    expect(next.gold).toBe(99 + 10 + next.reward!.gold);
    expect(next.reward!.gold).toBeGreaterThanOrEqual(10);
    expect(next.reward!.gold).toBeLessThanOrEqual(20);
  });

  it("derrota mantém o ouro ganho até ali, mas a run acaba", () => {
    const run = newRun(1);
    const pos = { floor: 1, index: 0 };
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "slime-verde" }).state;
    const dead = finishCombat(content, { ...run, position: pos, path: [pos], phase: "combat" }, { ...s, phase: "lost", goldGained: 5 });
    expect(dead.phase).toBe("dead");
    expect(dead.gold).toBe(104);
  });

  it("comprar na loja e seguir: o ouro gasto persiste no mapa", () => {
    const run = leaveShop(buyCard(shopAt(1, (r) => ({ ...r, gold: 300 })), 0));
    expect(run.gold).toBeLessThan(300);
    expect(run.phase).toBe("map");
  });
});

describe("validação dos dados da loja", () => {
  const raw = () => JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;

  it("recusa configuração de loja inválida", () => {
    let r = raw();
    r.acts[0]!.shops = { fromFloor: 3, min: 3, max: 2 };
    expect(() => buildContent(r)).toThrow(/shops.min\/max/);
    r = raw();
    r.acts[0]!.shops = { fromFloor: 11, min: 1, max: 2 };
    expect(() => buildContent(r)).toThrow(/shops.fromFloor/);
    r = raw();
    r.run.shop.cardPrice.rare = [170, 140];
    expect(() => buildContent(r)).toThrow(/faixa de preço/);
    r = raw();
    r.run.shop.removeStep = -1;
    expect(() => buildContent(r)).toThrow(/preço de remoção/);
    r = raw();
    r.run.relicRarityWeights.shop = { common: 0, uncommon: 0, rare: 0 };
    expect(() => buildContent(r)).toThrow(/pesos de relíquia/);
  });

  it("sem lojas configuradas (max 0) o mapa não as tem", () => {
    const r = raw();
    r.acts[0]!.shops = { fromFloor: 3, min: 0, max: 0 };
    const c = buildContent(r);
    for (let seed = 1; seed <= 50; seed++) {
      expect(generateMap(c, 1, seed).floors.flat().some((n) => n.type === "shop")).toBe(false);
    }
  });
});
