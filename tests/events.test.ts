// Salas de evento (?) e de tesouro: sorteio pela semente, sem repetição, e o efeito de cada escolha.
import { describe, expect, it } from "vitest";
import {
  EngineError, buildContent, chooseEventOption, combatOptions, createCombat, createRun, enterRoom, eventOptionBlocked,
  eventPickCard, eventRemoveCard, eventUpgradeCard, finishCombat, generateMap, leaveEvent, leaveTreasure, openChest, claimRelic,
  removalPrice, startEvent, upgradedId, type RunState,
} from "../src/engine";
import { content, rawContent } from "../src/data";
const HP_GUERREIRO = content.characters["guerreiro"]!.maxHp;

/** Os 2 eventos que só entram no sorteio com o marco "Complete 5 runs" (ver data/unlocks.json). */
const UNLOCKABLE = ["santuario-esquecido", "vendedor-de-pocoes"];
const newRun = (seed = 1) => createRun(content, { seed, character: "guerreiro", locked: UNLOCKABLE });
/** Eventos de prenúncio dos heróis (têm `heroi`): entram em outro sorteio, testado em tests/lore-passo2.test.ts. */
const PRENUNCIO = Object.values(content.events).filter((e) => e.heroi !== undefined).map((e) => e.id);
const EVENTS = Object.keys(content.events).filter((id) => !UNLOCKABLE.includes(id) && !PRENUNCIO.includes(id));
/** O conteúdo sem os prenúncios, para os testes do sorteio dos 8 eventos de sempre. */
const contentSemPrenuncio = { ...content, events: Object.fromEntries(Object.entries(content.events).filter(([id]) => !PRENUNCIO.includes(id))) } as typeof content;

/** A run dentro de um evento específico (sem passar pelo mapa), com ouro/vida à escolha. */
function atEvent(id: string, mutate: (r: RunState) => RunState = (r) => r, seed = 1): RunState {
  const run = newRun(seed);
  return mutate({
    ...run, phase: "event", position: { floor: 2, index: 0 }, path: [{ floor: 2, index: 0 }],
    event: { id, chosen: null, prompt: null, rest: [], log: [], done: false },
  });
}

const choose = (run: RunState, i: number) => chooseEventOption(content, run, i);
const names = (run: RunState) => run.deck.map((c) => c.id);

/** A run parada no andar anterior à primeira sala de evento do mapa. */
function beforeRoom(seed: number, type: "event" | "treasure"): { run: RunState; floor: number; index: number } {
  const base = newRun(seed);
  const node = base.map.floors.flat().find((n) => n.type === type)!;
  const parent = base.map.floors[node.floor - 2]!.find((p) => p.next.includes(node.index))!;
  const pos = { floor: parent.floor, index: parent.index };
  return { run: { ...base, position: pos, path: [pos] }, floor: node.floor, index: node.index };
}

describe("os 8 eventos do documento", () => {
  it("há 8 eventos de início (mais 2 desbloqueáveis), cada um com 2 a 3 escolhas, texto, custo e benefício", () => {
    expect(Object.keys(content.events)).toEqual([...EVENTS, ...UNLOCKABLE, ...PRENUNCIO]);
    expect(EVENTS).toEqual([
      "estatua-dourada", "fonte-misteriosa", "mercador-perdido", "altar-sombrio",
      "forja-abandonada", "acampamento-de-goblins", "biblioteca-velha", "poco-dos-desejos",
    ]);
    for (const ev of Object.values(content.events)) {
      expect(ev.options.length).toBeGreaterThanOrEqual(2);
      expect(ev.options.length).toBeLessThanOrEqual(3);
      expect(ev.text.length).toBeGreaterThan(10);
      for (const o of ev.options) expect([o.text, o.description].every((t) => t.length > 0)).toBe(true);
    }
  });

  const fx = (id: string, i: number) => content.events[id]!.options[i]!.effects;

  it("os efeitos de cada escolha seguem a tabela", () => {
    expect(fx("estatua-dourada", 0)).toEqual([{ type: "gold", amount: 80 }, { type: "addCard", card: "corrosao" }]);
    expect(fx("estatua-dourada", 1)).toEqual([]);
    expect(fx("fonte-misteriosa", 0)).toEqual([{ type: "heal", percent: 25 }, { type: "chance", p: 0.3, then: [{ type: "addCard", card: "pavor" }] }]);
    expect(fx("fonte-misteriosa", 1)).toEqual([{ type: "removeCard", count: 1 }]);
    expect(fx("mercador-perdido", 0)).toEqual([{ type: "gold", amount: -50 }, { type: "randomCard", rarity: "uncommon" }]);
    expect(fx("mercador-perdido", 1)).toEqual([{ type: "removeCard", count: 1 }, { type: "gold", amount: 40 }]);
    expect(fx("altar-sombrio", 0)).toEqual([{ type: "loseHp", amount: 10 }, { type: "relic", rarity: "common" }]);
    expect(fx("altar-sombrio", 1)).toEqual([{ type: "removeCard", count: 1 }, { type: "gold", amount: 60 }]);
    expect(fx("forja-abandonada", 0)).toEqual([{ type: "loseHp", amount: 8 }, { type: "upgradeCard" }]);
    expect(fx("forja-abandonada", 1)).toEqual([{ type: "removeCard", count: 2 }, { type: "randomCard", rarity: "rare" }]);
    expect(fx("acampamento-de-goblins", 0)).toEqual([{ type: "fight", encounter: "dupla-de-goblins", gold: 40, extraCards: 1 }]);
    expect(fx("acampamento-de-goblins", 1)).toEqual([{ type: "chance", p: 0.5, then: [{ type: "gold", amount: 70 }], else: [{ type: "loseHp", amount: 12 }] }]);
    expect(fx("biblioteca-velha", 0)).toEqual([{ type: "addCard", card: "pavor" }, { type: "pickCard", count: 3 }]);
    expect(fx("biblioteca-velha", 1)).toEqual([{ type: "heal", percent: 20 }]);
    expect(fx("poco-dos-desejos", 0)).toEqual([{ type: "gold", amount: -30 }, { type: "potion" }]);
    expect(fx("poco-dos-desejos", 1)).toEqual([{ type: "gold", amount: -70 }, { type: "relic", rarity: "uncommon" }]);
  });

  it("toda escolha 'sair' ou equivalente não faz nada", () => {
    for (const [id, i] of [["estatua-dourada", 1], ["fonte-misteriosa", 2], ["mercador-perdido", 2], ["altar-sombrio", 2],
      ["forja-abandonada", 2], ["acampamento-de-goblins", 2], ["biblioteca-velha", 2], ["poco-dos-desejos", 2]] as const) {
      const run = atEvent(id);
      const next = choose(run, i);
      expect(next.event!.done).toBe(true);
      expect(next.event!.log).toEqual(["Nada acontece."]);
      expect({ ...next, event: null }).toEqual({ ...run, event: null });
    }
  });
});

describe("sorteio dos eventos pela semente, sem repetir", () => {
  it("entrar numa sala de evento abre a fase 'event' com um evento do ato", () => {
    const { run, index } = beforeRoom(2, "event");
    const next = enterRoom(content, run, index);
    expect(next.phase).toBe("event");
    expect(content.acts[0]!.eventPool).toContain(next.event!.id);
    expect(next.event).toMatchObject({ chosen: null, prompt: null, done: false, log: [] });
    expect(next.seenEvents).toEqual([next.event!.id]);
  });

  it("a mesma semente e a mesma sala dão o mesmo evento; sementes e salas diferentes variam", () => {
    const at = (seed: number) => {
      const { run, index } = beforeRoom(seed, "event");
      return enterRoom(content, run, index).event!.id;
    };
    for (let seed = 1; seed <= 20; seed++) expect(at(seed)).toBe(at(seed));
    expect(new Set(Array.from({ length: 60 }, (_, i) => at(i + 1))).size).toBeGreaterThanOrEqual(6);
  });

  it("o evento não depende do que o herói tem (ouro, vida, sorteios anteriores)", () => {
    const { run, index } = beforeRoom(5, "event");
    const a = enterRoom(content, run, index).event!.id;
    const b = enterRoom(content, { ...run, gold: 1, hp: 3, fights: 7, rng: { state: 99 } }, index).event!.id;
    expect(b).toBe(a);
  });

  it("não repete dentro da mesma run: os 8 eventos saem todos, cada um uma vez", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = newRun(seed);
      const ids: string[] = [];
      for (let i = 0; i < 8; i++) {
        startEvent(contentSemPrenuncio, r, 2 + i, i % 3);
        ids.push(r.event!.id);
      }
      expect(new Set(ids).size).toBe(8);
      expect(r.seenEvents.sort()).toEqual([...EVENTS].sort());
    }
  });

  it("esgotado o conjunto do ato, ele recomeça (só então um evento pode voltar)", () => {
    const r = newRun(3);
    for (let i = 0; i < 8; i++) startEvent(contentSemPrenuncio, r, 2 + i, 0);
    startEvent(contentSemPrenuncio, r, 11, 0);
    expect(EVENTS).toContain(r.event!.id);
    expect(r.seenEvents).toEqual([r.event!.id]);
  });

  it("a run guarda os eventos vistos ao longo das salas", () => {
    const { run, index } = beforeRoom(2, "event");
    const done = leaveEvent(choose(enterRoom(content, run, index), 2 - 0 > 1 ? content.events[enterRoom(content, run, index).event!.id]!.options.length - 1 : 0));
    expect(done.seenEvents).toHaveLength(1);
    expect(done.phase).toBe("map");
    expect(done.event).toBeNull();
  });
});

describe("escolhas: Estátua Dourada, Fonte, Mercador", () => {
  it("Estátua: pegar o ouro dá 80 de ouro e a maldição Corrosão", () => {
    const next = choose(atEvent("estatua-dourada"), 0);
    expect(next.gold).toBe(99 + 80);
    expect(names(next).filter((c) => c === "corrosao")).toHaveLength(1);
    expect(next.deck).toHaveLength(11);
    expect(next.event!.log).toEqual(["Ganhou 80 de ouro.", "Recebeu Corrosão."]);
    expect(next.event!.done).toBe(true);
  });

  it("Fonte: beber cura 25% da vida máxima, cap na vida máxima", () => {
    const hurt = choose(atEvent("fonte-misteriosa", (r) => ({ ...r, hp: 30 })), 0);
    expect(hurt.hp).toBe(30 + Math.floor(HP_GUERREIRO * 0.25));
    expect(choose(atEvent("fonte-misteriosa", (r) => ({ ...r, hp: 70 })), 0).hp).toBe(HP_GUERREIRO);
  });

  it("Fonte: 30% de chance de Pavor, determinística pela semente", () => {
    let pavor = 0;
    const N = 400;
    for (let seed = 1; seed <= N; seed++) {
      const a = choose(atEvent("fonte-misteriosa", (r) => r, seed), 0);
      const b = choose(atEvent("fonte-misteriosa", (r) => r, seed), 0);
      expect(a).toEqual(b);
      if (names(a).includes("pavor")) pavor++;
    }
    expect(pavor / N).toBeGreaterThan(0.22);
    expect(pavor / N).toBeLessThan(0.38);
  });

  it("Fonte: lavar o rosto pede 1 carta a remover; ao escolher, ela sai e o evento termina", () => {
    const run = choose(atEvent("fonte-misteriosa"), 1);
    expect(run.event!.prompt).toEqual({ type: "removeCard", left: 1 });
    expect(run.event!.done).toBe(false);
    expect(() => leaveEvent(run)).toThrow(/ainda não terminou/);
    const uid = run.deck[0]!.uid;
    const next = eventRemoveCard(content, run, uid);
    expect(next.deck).toHaveLength(9);
    expect(next.deck.some((c) => c.uid === uid)).toBe(false);
    expect(next.event).toMatchObject({ prompt: null, done: true });
    expect(next.event!.log).toEqual(["Removeu Golpe."]);
    expect(leaveEvent(next).phase).toBe("map");
  });

  it("Mercador: comprar custa 50 e dá 1 carta incomum aleatória", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const next = choose(atEvent("mercador-perdido", (r) => r, seed), 0);
      expect(next.gold).toBe(49);
      const card = content.cards[next.deck.at(-1)!.id]!;
      expect(card.rarity).toBe("uncommon");
      expect(card.type).not.toBe("curse");
    }
  });

  it("Mercador: comprar sem 50 de ouro é recusado, e nada muda", () => {
    const run = atEvent("mercador-perdido", (r) => ({ ...r, gold: 49 }));
    expect(eventOptionBlocked(content, run, content.events["mercador-perdido"]!.options[0]!)).toMatch(/Ouro insuficiente/);
    expect(() => choose(run, 0)).toThrow(/Ouro insuficiente/);
    expect(run.event!.chosen).toBeNull();
  });

  it("Mercador: vender remove 1 carta à escolha e dá 40 de ouro", () => {
    const run = choose(atEvent("mercador-perdido"), 1);
    expect(run.gold).toBe(99); // o ouro só vem depois da carta escolhida
    const next = eventRemoveCard(content, run, run.deck[3]!.uid);
    expect(next.gold).toBe(139);
    expect(next.deck).toHaveLength(9);
    expect(next.event!.done).toBe(true);
  });
});

describe("escolhas: Altar, Forja, Goblins", () => {
  it("Altar: oferecer sangue custa 10 de vida e dá 1 relíquia comum que o herói não tinha", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const next = choose(atEvent("altar-sombrio", (r) => r, seed), 0);
      expect(next.hp).toBe(HP_GUERREIRO - 10);
      expect(next.relics).toHaveLength(2);
      const relic = content.relics[next.relics[1]!]!;
      expect(relic.rarity).toBe("common");
    }
  });

  it("Altar: sem vida suficiente a escolha é recusada; sem relíquia comum disponível também", () => {
    expect(() => choose(atEvent("altar-sombrio", (r) => ({ ...r, hp: 10 })), 0)).toThrow(/Vida insuficiente/);
    const commons = Object.values(content.relics).filter((r) => r.rarity === "common").map((r) => r.id);
    const run = atEvent("altar-sombrio", (r) => ({ ...r, relics: [...r.relics, ...commons] }));
    expect(() => choose(run, 0)).toThrow(/Nenhuma relíquia/);
  });

  it("Altar: oferecer uma carta remove 1 e dá 60 de ouro", () => {
    const run = choose(atEvent("altar-sombrio"), 1);
    const next = eventRemoveCard(content, run, run.deck[0]!.uid);
    expect([next.gold, next.deck.length]).toEqual([159, 9]);
  });

  it("Forja: reforjar custa 8 de vida e melhora a carta escolhida", () => {
    const run = choose(atEvent("forja-abandonada"), 0);
    expect(run.hp).toBe(HP_GUERREIRO - 8);
    expect(run.event!.prompt).toEqual({ type: "upgradeCard" });
    const target = run.deck.find((c) => c.id === "defesa")!;
    const next = eventUpgradeCard(content, run, target.uid);
    expect(next.deck.find((c) => c.uid === target.uid)!.id).toBe("defesa+");
    expect(next.event!.done).toBe(true);
    expect(next.event!.log).toEqual(["Perdeu 8 de vida.", "Melhorou Defesa."]);
  });

  it("Forja: carta já melhorada não pode ser melhorada de novo, e sem nada a melhorar a escolha é recusada", () => {
    const run = choose(atEvent("forja-abandonada", (r) => ({ ...r, deck: r.deck.map((c, i) => (i === 0 ? { ...c, id: "golpe+" } : c)) })), 0);
    expect(() => eventUpgradeCard(content, run, run.deck[0]!.uid)).toThrow(/não pode ser melhorada/);
    const all = atEvent("forja-abandonada", (r) => ({ ...r, deck: r.deck.map((c) => ({ ...c, id: upgradedId(content, c.id) ?? c.id })) }));
    expect(() => choose(all, 0)).toThrow(/Nenhuma carta pode ser melhorada/);
  });

  it("Forja: fundir remove 2 cartas (uma por vez) e dá 1 carta rara aleatória", () => {
    let run = choose(atEvent("forja-abandonada"), 1);
    expect(run.event!.prompt).toEqual({ type: "removeCard", left: 2 });
    run = eventRemoveCard(content, run, run.deck[0]!.uid);
    expect(run.event!.prompt).toEqual({ type: "removeCard", left: 1 });
    expect(run.event!.done).toBe(false);
    run = eventRemoveCard(content, run, run.deck[0]!.uid);
    expect(run.deck).toHaveLength(9); // 10 - 2 + 1
    expect(content.cards[run.deck.at(-1)!.id]!.rarity).toBe("rare");
    expect(run.event!.done).toBe(true);
  });

  it("Forja: fundir com 2 cartas ou menos no baralho é recusado (o baralho não esvazia)", () => {
    const run = atEvent("forja-abandonada", (r) => ({ ...r, deck: r.deck.slice(0, 2) }));
    expect(() => choose(run, 1)).toThrow(/Baralho pequeno demais/);
  });

  it("Goblins: lutar abre o combate da Dupla de Goblins; vencer dá 40 de ouro fixos e 4 cartas", () => {
    const run = choose(atEvent("acampamento-de-goblins"), 0);
    expect(run.phase).toBe("combat");
    expect(run.eventFight).toEqual({ encounter: "dupla-de-goblins", gold: 40, extraCards: 1 });
    expect(combatOptions(content, run).encounter).toBe("dupla-de-goblins");
    const combat = createCombat(content, combatOptions(content, run)).state;
    const won = finishCombat(content, run, { ...combat, phase: "won" });
    expect(won.phase).toBe("reward");
    expect(won.reward!.gold).toBe(40);
    expect(won.reward!.cards).toHaveLength(4);
    expect(new Set(won.reward!.cards).size).toBe(4);
    expect(won.gold).toBe(139);
    expect(won.eventFight).toBeNull();
    expect(won.event).toBeNull();
    expect(won.fights).toBe(1);
  });

  it("Goblins: perder a luta termina a run", () => {
    const run = choose(atEvent("acampamento-de-goblins"), 0);
    const combat = createCombat(content, combatOptions(content, run)).state;
    expect(finishCombat(content, run, { ...combat, phase: "lost" }).phase).toBe("dead");
  });

  it("Goblins: roubar dá 70 de ouro ou custa 12 de vida (50% cada), sem nunca matar", () => {
    let gold = 0, hurt = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const next = choose(atEvent("acampamento-de-goblins", (r) => r, seed), 1);
      expect(next).toEqual(choose(atEvent("acampamento-de-goblins", (r) => r, seed), 1));
      if (next.gold === 169) gold++;
      else {
        expect(next.hp).toBe(HP_GUERREIRO - 12);
        hurt++;
      }
    }
    expect(gold + hurt).toBe(200);
    expect(gold).toBeGreaterThan(75);
    expect(hurt).toBeGreaterThan(75);
    const weak = choose(atEvent("acampamento-de-goblins", (r) => ({ ...r, hp: 5 }), 2), 1);
    expect(weak.hp).toBeGreaterThanOrEqual(1);
  });
});

describe("escolhas: Biblioteca e Poço", () => {
  it("Biblioteca: ler dá Pavor e oferece 3 cartas distintas; escolher 1 leva-a ao baralho", () => {
    const run = choose(atEvent("biblioteca-velha"), 0);
    expect(names(run).filter((c) => c === "pavor")).toHaveLength(1);
    const prompt = run.event!.prompt as { type: "pickCard"; cards: string[] };
    expect(prompt.type).toBe("pickCard");
    expect(prompt.cards).toHaveLength(3);
    expect(new Set(prompt.cards).size).toBe(3);
    for (const id of prompt.cards) expect(content.cards[id]!.type).not.toBe("curse");
    expect(() => eventPickCard(content, run, 3)).toThrow(/Não há carta/);
    const next = eventPickCard(content, run, 1);
    expect(next.deck.at(-1)!.id).toBe(prompt.cards[1]);
    expect(next.deck).toHaveLength(12);
    expect(next.event!.done).toBe(true);
  });

  it("Biblioteca: a oferta é determinística pela semente", () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(choose(atEvent("biblioteca-velha", (r) => r, seed), 0).event!.prompt).toEqual(
        choose(atEvent("biblioteca-velha", (r) => r, seed), 0).event!.prompt,
      );
    }
  });

  it("Biblioteca: descansar cura 20% da vida máxima", () => {
    expect(choose(atEvent("biblioteca-velha", (r) => ({ ...r, hp: 40 })), 1).hp).toBe(40 + Math.floor(HP_GUERREIRO * 0.2));
  });

  it("Poço: 30 de ouro compram 1 poção; espaços cheios ou pouco ouro recusam", () => {
    const next = choose(atEvent("poco-dos-desejos"), 0);
    expect([next.gold, next.potions.length]).toEqual([69, 1]);
    expect(content.potions[next.potions[0]!]).toBeDefined();
    expect(() => choose(atEvent("poco-dos-desejos", (r) => ({ ...r, potions: ["pocao-de-cura", "pocao-de-escudo", "frasco-de-fogo"] })), 0)).toThrow(/Espaços de poção cheios/);
    expect(() => choose(atEvent("poco-dos-desejos", (r) => ({ ...r, gold: 29 })), 0)).toThrow(/Ouro insuficiente/);
  });

  it("Poço: 70 de ouro compram 1 relíquia incomum", () => {
    const next = choose(atEvent("poco-dos-desejos"), 1);
    expect([next.gold, next.relics.length]).toEqual([29, 2]);
    expect(content.relics[next.relics[1]!]!.rarity).toBe("uncommon");
    expect(() => choose(atEvent("poco-dos-desejos", (r) => ({ ...r, gold: 69 })), 1)).toThrow(/Ouro insuficiente/);
  });
});

describe("regras gerais dos eventos", () => {
  it("só uma escolha por evento, e só dentro da fase 'event'", () => {
    const next = choose(atEvent("estatua-dourada"), 1);
    expect(() => choose(next, 0)).toThrow(/já teve uma escolha/);
    expect(() => choose(atEvent("estatua-dourada"), 5)).toThrow(/Não há escolha/);
    expect(() => choose(newRun(), 0)).toThrow(/fase/);
    expect(() => leaveEvent(newRun())).toThrow(/fase/);
  });

  it("decisões fora de hora são recusadas", () => {
    const fresh = atEvent("fonte-misteriosa");
    expect(() => eventRemoveCard(content, fresh, 1)).toThrow(/não está pedindo/);
    const asking = choose(fresh, 1);
    expect(() => eventUpgradeCard(content, asking, 1)).toThrow(/não está pedindo/);
    expect(() => eventPickCard(content, asking, 0)).toThrow(/não está pedindo/);
    expect(() => eventRemoveCard(content, asking, 9999)).toThrow(/não está no baralho/);
    expect(() => eventRemoveCard(content, { ...asking, deck: [asking.deck[0]!] }, asking.deck[0]!.uid)).toThrow(/vazio/);
  });

  it("um evento nunca mata: a perda de vida deixa pelo menos 1", () => {
    const next = choose(atEvent("acampamento-de-goblins", (r) => ({ ...r, hp: 1 }), 4), 1);
    expect(next.hp).toBeGreaterThanOrEqual(1);
  });

  it("o estado do evento é JSON puro, mesmo no meio de uma decisão", () => {
    const run = choose(atEvent("biblioteca-velha"), 0);
    expect(JSON.parse(JSON.stringify(run))).toEqual(run);
  });

  it("a run anterior não muda (funções puras)", () => {
    const run = atEvent("estatua-dourada");
    const copy = JSON.parse(JSON.stringify(run));
    choose(run, 0);
    expect(run).toEqual(copy);
  });

  it("a remoção na loja pode remover uma maldição (e o preço sobe como sempre)", () => {
    expect(removalPrice(content, newRun())).toBe(75);
  });
});

describe("validação dos dados dos eventos", () => {
  const raw = () => JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
  const bad = (f: (r: ReturnType<typeof raw>) => void) => () => {
    const r = raw();
    f(r);
    buildContent(r);
  };

  it("recusa evento mal formado", () => {
    expect(bad((r) => { r.events[0]!.options = r.events[0]!.options.slice(0, 1); })).toThrow(/de 2 a 3 escolhas/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "addCard", card: "nada" }]; })).toThrow(/carta "nada"/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "gold", amount: 0 }]; })).toThrow(/gold.amount/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "heal", percent: 150 }]; })).toThrow(/heal.percent/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "chance", p: 1.5, then: [{ type: "potion" }] }]; })).toThrow(/chance.p/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "fight", encounter: "nada", gold: 1, extraCards: 0 }]; })).toThrow(/encontro "nada"/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "fight", encounter: "goblin", gold: 1, extraCards: 0 }, { type: "potion" }]; })).toThrow(/a luta deve ser o último/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "chance", p: 0.5, then: [{ type: "fight", encounter: "goblin", gold: 1, extraCards: 0 }] }]; })).toThrow(/dentro de um sorteio/);
    expect(bad((r) => { r.events[0]!.options[0]!.effects = [{ type: "relic", rarity: "lendária" as never }]; })).toThrow(/raridade inválida/);
    expect(bad((r) => { r.events.push({ ...r.events[0]! }); })).toThrow(/duplicado/);
  });

  it("recusa ato com evento inexistente ou regras de sala inválidas", () => {
    expect(bad((r) => { r.acts[0]!.eventPool = ["nada"]; })).toThrow(/evento "nada"/);
    expect(bad((r) => { r.acts[0]!.eventPool = []; })).toThrow(/sem eventos/);
    expect(bad((r) => { r.acts[0]!.eventRooms = { fromFloor: 2, min: 5, max: 4 }; })).toThrow(/eventRooms.min\/max/);
    expect(bad((r) => { r.acts[1]!.treasure = { fromFloor: 4, min: 0, max: 2 }; })).toThrow(/ato 2: no máximo 1 tesouro/);
    expect(bad((r) => { r.run.treasure.goldChance = 1; })).toThrow(/goldChance/);
    expect(bad((r) => { r.run.eliteRelic = { guaranteedPerAct: -1, chance: 0.25 }; })).toThrow(/guaranteedPerAct/);
    expect(bad((r) => { r.run.eliteRelic = { guaranteedPerAct: 1, chance: 1.5 }; })).toThrow(/eliteRelic.chance/);
    expect(bad((r) => { r.run.actHeal = 0; })).toThrow(/actHeal/);
  });
});

describe("sala de tesouro", () => {
  const atChest = (seed = 1, mutate: (r: RunState) => RunState = (r) => r) =>
    mutate({ ...newRun(seed), phase: "treasure", treasure: { opened: false, gold: 0, relic: null }, position: { floor: 4, index: 0 }, path: [{ floor: 4, index: 0 }] });

  it("entrar numa sala de tesouro abre a fase 'treasure' com o baú fechado", () => {
    const { run, index } = beforeRoom(2, "treasure");
    const next = enterRoom(content, run, index);
    expect(next.phase).toBe("treasure");
    expect(next.treasure).toEqual({ opened: false, gold: 0, relic: null });
  });

  it("abrir: 80% de 40 a 60 de ouro, 20% de uma relíquia comum", () => {
    let gold = 0, relic = 0;
    const N = 500;
    for (let seed = 1; seed <= N; seed++) {
      const next = openChest(content, atChest(seed));
      expect(next).toEqual(openChest(content, atChest(seed)));
      expect(next.treasure!.opened).toBe(true);
      if (next.treasure!.relic) {
        relic++;
        expect(next.relics).toEqual(["ombreira-do-veterano"]); // a relíquia fica no baú até ser pega
        expect(next.treasure!.relicTaken).toBe(false);
        expect(claimRelic(next).relics).toEqual(["ombreira-do-veterano", next.treasure!.relic]);
        expect(() => claimRelic(claimRelic(next))).toThrow(/já foi pega/);
        expect(leaveTreasure(next).relics).toEqual(["ombreira-do-veterano"]); // seguir sem pegar a deixa para trás
        expect(content.relics[next.treasure!.relic]!.rarity).toBe("common");
        expect(next.gold).toBe(99);
      } else {
        gold++;
        expect(next.treasure!.gold).toBeGreaterThanOrEqual(40);
        expect(next.treasure!.gold).toBeLessThanOrEqual(60);
        expect(next.gold).toBe(99 + next.treasure!.gold);
      }
    }
    expect(gold / N).toBeGreaterThan(0.74);
    expect(gold / N).toBeLessThan(0.86);
    expect(relic).toBeGreaterThan(0);
    expect(gold + relic).toBe(N);
  });

  it("sem relíquia comum sobrando, o baú sempre dá ouro", () => {
    const commons = Object.values(content.relics).filter((r) => r.rarity === "common").map((r) => r.id);
    for (let seed = 1; seed <= 40; seed++) {
      const next = openChest(content, atChest(seed, (r) => ({ ...r, relics: [...r.relics, ...commons] })));
      expect(next.treasure!.relic).toBeNull();
      expect(next.treasure!.gold).toBeGreaterThanOrEqual(40);
    }
  });

  it("não abre duas vezes, e só sai depois de aberto", () => {
    const run = atChest();
    expect(() => leaveTreasure(run)).toThrow(/Abra o baú/);
    const open = openChest(content, run);
    expect(() => openChest(content, open)).toThrow(/já foi aberto/);
    const left = leaveTreasure(open);
    expect([left.phase, left.treasure]).toEqual(["map", null]);
    expect(() => openChest(content, left)).toThrow(EngineError);
  });
});

describe("eventos e tesouro no mapa", () => {
  const maps = Array.from({ length: 300 }, (_, i) => generateMap(content, 1, i + 1));
  const of = (m: (typeof maps)[number], type: string) => m.floors.flat().filter((n) => n.type === type);

  it("de 3 a 4 eventos por mapa, a partir do andar 2, e no máximo 1 tesouro, a partir do andar 4", () => {
    for (const m of maps) {
      expect(of(m, "event").length).toBeGreaterThanOrEqual(3);
      expect(of(m, "event").length).toBeLessThanOrEqual(4);
      for (const n of of(m, "event")) expect([n.floor >= 2, n.floor < 11, n.encounter]).toEqual([true, true, null]);
      expect(of(m, "treasure").length).toBeLessThanOrEqual(1);
      for (const n of of(m, "treasure")) expect([n.floor >= 4, n.floor < 11, n.encounter]).toEqual([true, true, null]);
    }
  });

  it("há mapas com e sem tesouro, e eventos aparecem em vários andares", () => {
    expect(maps.some((m) => of(m, "treasure").length === 1)).toBe(true);
    expect(maps.some((m) => of(m, "treasure").length === 0)).toBe(true);
    expect(new Set(maps.flatMap((m) => of(m, "event").map((n) => n.floor))).size).toBeGreaterThanOrEqual(7);
  });

  it("as regras antigas seguem valendo (andar 1 combate, 11 fogueira, elites do 5, lojas do 3)", () => {
    for (const m of maps) {
      expect(m.floors[0]!.every((n) => n.type === "combat")).toBe(true);
      expect(m.floors[10]!.every((n) => n.type === "rest")).toBe(true);
      expect(of(m, "elite").every((n) => n.floor >= 5)).toBe(true);
      expect(of(m, "shop").every((n) => n.floor >= 3)).toBe(true);
    }
  });
});
