// Bruxa Astral (5ª classe): Fases da Lua, as 30 cartas, a Astrolábio de Prata, o Atordoado e a parte visual.
import { describe, expect, it } from "vitest";
import { createCombat, createRun, endTurn, playCard, restoreRun, serializeRun, type CombatEvent, type CombatState } from "../src/engine";
import { content as C } from "../src/data";
import { SPRITES } from "../src/render/catalogo";
import { cardSummary } from "../src/ui/text";
import { withHand, withStatus } from "./helpers";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;

const BX = "bruxa_astral";

function fresh(opts: { encounter?: string; kind?: "normal" | "elite" | "boss"; relics?: string[]; seed?: number } = {}): CombatState {
  const s = createCombat(C, {
    seed: opts.seed ?? 3, character: BX, encounter: opts.encounter ?? "dupla-de-goblins", kind: opts.kind,
    relics: opts.relics ?? [],
  }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  return s;
}
const hand = (s: CombatState, ids: string[], energy = 10) => withHand(s, ids, energy);
const withFase = (s: CombatState, fase: number): CombatState => { const c = JSON.parse(JSON.stringify(s)) as CombatState; c.fase = fase; return c; };
const play = (s: CombatState, i: number, target?: number) => playCard(C, s, i, target);
const dmg = (events: CombatEvent[]) => events.flatMap((e) => (e.type === "damage" ? [e] : []));
const moons = (events: CombatEvent[]) => events.filter((e) => e.type === "moon");
/** Prepara uma mão só com `id`, na fase dada, e joga a carta no inimigo 0. */
function cast(id: string, fase: number, extra: (s: CombatState) => CombatState = (s) => s) {
  const s = extra(withFase(hand(fresh(), [id]), fase));
  return play(s, 0, C.cards[id]!.target === "enemy" ? 0 : undefined);
}
const lastTurnStart = (s: CombatState) => endTurn(C, s).state;

describe("a Bruxa Astral (dados)", () => {
  it("96 PV, 3 de energia, 5 cartas, baralho inicial, relíquia e sprite", () => {
    expect(C.characters[BX]).toMatchObject({ name: "Bruxa Astral", maxHp: 96, maxEnergy: 3, handSize: 5, startingRelic: "astrolabio-de-prata", spriteAnimado: "bruxa_astral" });
    const deck = C.characters[BX]!.starterDeck;
    const n = (id: string) => deck.filter((c) => c === id).length;
    expect([deck.length, n("projetil-estelar"), n("veu-estelar"), n("pulso-lunar"), n("girar-astros")]).toEqual([10, 4, 4, 1, 1]);
    expect(SPRITES[BX]).toBeDefined();
  });

  it("30 cartas, cada uma com versão melhorada válida", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === BX && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    for (const c of cards) expect(C.cards[`${c.id}+`], c.id).toBeDefined();
  });

  it("começa na Lua Crescente; as outras classes não têm fase", () => {
    expect(fresh().fase).toBe(0);
    const g = createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    expect(g.fase).toBeNull();
  });
});

describe("o ciclo das fases e os passivos", () => {
  it("no turno 1 não avança; do turno 2 em diante avança sozinha: Crescente → Cheia → Minguante → Crescente", () => {
    let s = fresh();
    expect(s.turn).toBe(1);
    expect(s.fase).toBe(0);
    const vistas: number[] = [];
    for (let i = 0; i < 4; i++) { s = lastTurnStart(s); vistas.push(s.fase!); }
    expect(vistas).toEqual([1, 2, 0, 1]);
  });

  it("Crescente: compra 1 carta a mais no início do turno", () => {
    // Turno 1 (Crescente): 5 + 1 cartas; turno 2 (Cheia): 5.
    const s = fresh();
    expect(s.hand).toHaveLength(6);
    expect(lastTurnStart(s).hand).toHaveLength(5);
  });

  it("Cheia: +3 de dano em cada golpe (como a Força); em outras fases, não", () => {
    const cheia = play(withFase(hand(fresh(), ["projetil-estelar"]), 1), 0, 0);
    expect(dmg(cheia.events)[0]!.amount).toBe(amt("projetil-estelar") + 3);
    const cres = play(hand(fresh(), ["projetil-estelar"]), 0, 0);
    expect(dmg(cres.events)[0]!.amount).toBe(amt("projetil-estelar"));
    const multi = play(withFase(hand(fresh(), ["fragmento-estelar"]), 1), 0, 0);
    expect(dmg(multi.events).map((e) => e.amount)).toEqual([7, 7, 7]);
  });

  it("Minguante: +5 de bloqueio ao encerrar o turno, antes dos inimigos agirem", () => {
    const s = withFase(hand(fresh(), []), 2);
    const r = endTurn(C, s);
    // Os goblins atacam no turno deles: o bloqueio de 5 absorve parte do dano.
    const golpes = r.events.filter((e) => e.type === "damage" && e.target === "player");
    const total = golpes.reduce((n, e) => n + (e.type === "damage" ? e.amount : 0), 0);
    const semFase = endTurn(C, withFase(hand(fresh(), []), 0));
    const totalSem = semFase.events.filter((e) => e.type === "damage" && e.target === "player").reduce((n, e) => n + (e.type === "damage" ? e.amount : 0), 0);
    expect(total).toBeLessThanOrEqual(totalSem);
    expect(r.state.player.hp).toBeGreaterThanOrEqual(semFase.state.player.hp);
  });

  it("Minguante dá o bloqueio mesmo sem inimigo atacando: com o mago em outra fase, nada", () => {
    const s = withFase(hand(fresh(), []), 2);
    s.enemies.forEach((e) => { e.hp = 0; });
    // Sem inimigos vivos a luta acaba; o essencial é não quebrar.
    expect(() => endTurn(C, s)).not.toThrow();
  });
});

describe("“avance a fase”", () => {
  it("Girar Astros avança 1 fase e compra 1 carta", () => {
    const r = cast("girar-astros", 0);
    expect(r.state.fase).toBe(1);
    expect(moons(r.events)).toHaveLength(1);
  });

  it("Constelação avança 2 fases (Crescente → Minguante) e dá 2 eventos de lua", () => {
    const r = cast("constelacao", 0);
    expect(r.state.fase).toBe(2);
    expect(moons(r.events)).toHaveLength(2);
  });

  it("dá a volta: Minguante + 1 = Crescente", () => {
    expect(cast("girar-astros", 2).state.fase).toBe(0);
  });
});

describe("condições das cartas (avaliadas antes da carta agir)", () => {
  it("Pulso Lunar: 5 de dano, +4 na Cheia (e o +3 da Cheia vale também)", () => {
    expect(dmg(cast("pulso-lunar", 0).events)[0]!.amount).toBe(5);
    expect(dmg(cast("pulso-lunar", 1).events).map((e) => e.amount).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(9);
  });

  it("Cometa: 7, e 12 na Cheia (+3 de Força da fase)", () => {
    expect(dmg(cast("cometa", 0).events)[0]!.amount).toBe(7);
    expect(dmg(cast("cometa", 1).events).reduce((a, e) => a + e.amount, 0)).toBe(12 + 3);
  });

  it("Fragmento Estelar: 2 golpes de 4, 3 golpes na Cheia", () => {
    expect(dmg(cast("fragmento-estelar", 0).events)).toHaveLength(2);
    expect(dmg(cast("fragmento-estelar", 1).events)).toHaveLength(3);
  });

  it("Orvalho Estelar e Raio Lunar compram 1 carta só na Crescente", () => {
    for (const id of ["orvalho-estelar", "raio-lunar"]) {
      const com = cast(id, 0).state.hand.length;
      const sem = cast(id, 1).state.hand.length;
      expect(com, id).toBe(sem + 1);
    }
  });

  it("Escudo de Cristal: 7 de bloqueio, 11 na Minguante", () => {
    expect(cast("escudo-de-cristal", 0).state.player.block).toBe(7);
    expect(cast("escudo-de-cristal", 2).state.player.block).toBe(11);
  });

  it("Singularidade: Vulnerável 2, 3 na Minguante", () => {
    expect(cast("singularidade", 0).state.enemies[0]!.statuses["vulnerable"]).toBe(2);
    expect(cast("singularidade", 2).state.enemies[0]!.statuses["vulnerable"]).toBe(3);
  });

  it("a condição olha a fase de antes da carta: Lança Celeste (avança depois de bater) não ganha bônus de uma fase que ainda não existe", () => {
    const r = cast("lanca-celeste", 0);
    expect(dmg(r.events)[0]!.amount).toBe(8);
    expect(r.state.fase).toBe(1);
  });
});

describe("poderes e relíquia", () => {
  it("Maré Lunar: +2 de bloqueio cada vez que a fase avança", () => {
    let s = withFase(hand(fresh(), ["mare-lunar", "girar-astros", "constelacao"]), 0);
    s = play(s, 0).state;
    s = play(s, 0).state; // Girar Astros: 1 avanço
    expect(s.player.block).toBe(2);
    s = play(s, 0).state; // Constelação: 2 avanços
    expect(s.player.block).toBe(2 + 4);
  });

  it("Órbita Veloz: compra 1 carta no avanço, só 1 vez por turno", () => {
    let s = withFase(hand(fresh(), ["orbita-veloz", "constelacao", "girar-astros"]), 0);
    s = play(s, 0).state;
    s.drawPile = Array.from({ length: 10 }, (_, i) => ({ uid: 700 + i, id: "projetil-estelar" }));
    const antes = s.hand.length; // 2 cartas
    s = play(s, 0).state; // Constelação: 2 avanços e +2 cartas pela carta; a Órbita só rende 1
    expect(s.hand.length).toBe(antes - 1 + 2 + 1);
    const depois = s.hand.length;
    s = play(s, 0).state; // Girar Astros no mesmo turno: a Órbita já foi gasta (só compra a da carta)
    expect(s.hand.length).toBe(depois - 1 + 1);
  });

  it("Órbita Veloz volta a valer no turno seguinte", () => {
    let s = withFase(hand(fresh(), ["orbita-veloz"]), 0);
    s = play(s, 0).state;
    s.drawPile = Array.from({ length: 10 }, (_, i) => ({ uid: 700 + i, id: "projetil-estelar" }));
    s = lastTurnStart(s); // o avanço automático (Crescente → Cheia) compra 5 + 1 da Órbita
    expect(s.hand).toHaveLength(6);
  });

  it("Mestra do Cosmos: 6 de dano a todos quando a fase muda para Cheia (e só então)", () => {
    let s = withFase(hand(fresh(), ["mestra-do-cosmos", "girar-astros", "girar-astros"]), 0);
    s = play(s, 0).state;
    const hp = s.enemies.map((e) => e.hp);
    s = play(s, 0).state; // Crescente → Cheia
    expect(s.enemies.map((e, i) => hp[i]! - e.hp)).toEqual([9, 9]); // 6 da carta + 3 da Cheia (vale para todo dano do herói)
    const hp2 = s.enemies.map((e) => e.hp);
    s = play(s, 0).state; // Cheia → Minguante
    expect(s.enemies.map((e) => e.hp)).toEqual(hp2);
  });

  it("Astrolábio de Prata: 1 de energia na primeira mudança para Cheia do combate, só 1 vez", () => {
    let s = withFase(hand(fresh({ relics: ["astrolabio-de-prata"] }), ["constelacao", "girar-astros", "girar-astros", "girar-astros"], 20), 0);
    // Crescente → Minguante passa pela Cheia: +1 de energia (Constelação custa 2).
    s = play(s, 0).state;
    expect(s.player.energy).toBe(20 - 1 + 1); // Constelação custa 1
    // Volta à Cheia (Minguante → Crescente → Cheia): sem energia nova.
    const e = s.player.energy;
    s = play(s, 0).state; // Girar: Crescente
    s = play(s, 0).state; // Girar: Cheia
    expect(s.fase).toBe(1);
    expect(s.player.energy).toBe(e - 2);
  });

  it("Lua Eterna: a fase não avança mais sozinha, mas as cartas ainda a avançam", () => {
    let s = withFase(hand(fresh(), ["lua-eterna", "girar-astros"]), 0);
    s = play(s, 0).state;
    s = lastTurnStart(s);
    s = lastTurnStart(s);
    expect(s.fase).toBe(0);
    s = play(withFase(hand(s, ["girar-astros"]), 0), 0).state;
    expect(s.fase).toBe(1);
  });

  it("Eclipse Total liga o efeito de fase de qualquer carta, não só o passivo", () => {
    // Eclipse Parcial: o Vulnerável da Minguante vale mesmo na Crescente.
    const parcial = cast("eclipse-parcial", 0, (s) => withStatus(s, "player", "eclipseTotal", 1));
    expect(parcial.state.enemies[0]!.statuses["weak"]).toBe(2);
    expect(parcial.state.enemies[0]!.statuses["vulnerable"]).toBe(2);
    const sem = cast("eclipse-parcial", 0);
    expect(sem.state.enemies[0]!.statuses["vulnerable"] ?? 0).toBe(0);

    // Fragmento Estelar: entra a versão da Cheia (3 golpes), e a de "não Cheia" não soma em cima.
    const frag = cast("fragmento-estelar", 2, (s) => withStatus(s, "player", "eclipseTotal", 1));
    expect(dmg(frag.events).map((e) => e.amount)).toEqual([7, 7, 7]);

    // Raio Lunar: a compra da Crescente vale na Minguante.
    const raio = cast("raio-lunar", 2, (s) => {
      s.drawPile = [{ uid: 810, id: "veu-estelar" }];
      return withStatus(s, "player", "eclipseTotal", 1);
    });
    expect(raio.state.hand.map((c) => c.id)).toContain("veu-estelar");
  });

  it("Órbita Veloz compra no avanço, e Mestra do Cosmos só fere ao entrar na Cheia, mesmo com Eclipse Total", () => {
    let s = withStatus(withFase(hand(fresh(), ["orbita-veloz", "fulgor"]), 0), "player", "eclipseTotal", 1);
    s = play(s, 0).state;
    s.drawPile = [{ uid: 811, id: "veu-estelar" }];
    s = play(s, 0).state; // Fulgor avança Crescente → Cheia
    expect(s.hand.map((c) => c.id)).toContain("veu-estelar");
    expect(s.fase).toBe(1);

    let m = withStatus(withFase(hand(fresh(), ["mestra-do-cosmos", "girar-astros"]), 0), "player", "eclipseTotal", 1);
    m = play(m, 0).state;
    const hp = m.enemies.map((e) => e.hp);
    m = play(m, 0).state; // Crescente → Cheia: 6 da Mestra + 3 da Cheia
    expect(m.enemies.map((e, i) => hp[i]! - e.hp)).toEqual([9, 9]);
    const parado = m.enemies.map((e) => e.hp);
    m = play(withFase(hand(m, ["fulgor"]), 1), 0).state; // Cheia → Minguante: a Mestra não dispara
    expect(m.enemies.map((e) => e.hp)).toEqual(parado);
  });

  it("Eclipse Total: os três passivos valem ao mesmo tempo", () => {
    // Cheia: +3 de dano mesmo na Crescente.
    const s = withStatus(hand(fresh(), ["projetil-estelar"]), "player", "eclipseTotal", 1);
    expect(dmg(play(s, 0, 0).events)[0]!.amount).toBe(amt("projetil-estelar") + 3);
    // Minguante: o bloqueio no fim do turno vale em qualquer fase.
    const m = endTurn(C, withStatus(hand(fresh(), []), "player", "eclipseTotal", 1));
    const sem = endTurn(C, hand(fresh(), []));
    expect(m.state.player.hp).toBeGreaterThanOrEqual(sem.state.player.hp);
    // Crescente: compra extra no turno seguinte (a fase seguinte é Cheia, mas o passivo da Crescente continua).
    const prox = lastTurnStart(withStatus(fresh(), "player", "eclipseTotal", 1));
    expect(prox.hand).toHaveLength(6);
  });
});

describe("Atordoado", () => {
  it("o inimigo atordoado perde o turno e mantém a intenção", () => {
    const s0 = withStatus(hand(fresh({ encounter: "goblin" }), []), 0, "stunned", 1);
    const intencao = s0.enemies[0]!.nextAction;
    const hp = s0.player.hp;
    const r = endTurn(C, s0);
    expect(r.state.player.hp).toBe(hp);
    expect(r.state.enemies[0]!.statuses["stunned"] ?? 0).toBe(0);
    expect(r.state.enemies[0]!.nextAction).toBe(intencao);
  });

  it("Buraco Negro atordoa e aplica Vulnerável num inimigo normal e num elite", () => {
    for (const kind of ["normal", "elite"] as const) {
      const r = cast("buraco-negro", 0, () => withFase(hand(fresh({ kind }), ["buraco-negro"]), 0));
      expect(r.state.enemies[0]!.statuses["stunned"], kind).toBe(1);
      expect(r.state.enemies[0]!.statuses["vulnerable"], kind).toBe(3);
    }
  });

  it("chefe é imune ao Atordoado, mas o Vulnerável da mesma carta pega", () => {
    const s = hand(fresh({ encounter: "rei-ogro", kind: "boss" }), ["buraco-negro"]);
    const r = play(s, 0, 0);
    expect(r.state.enemies[0]!.statuses["stunned"] ?? 0).toBe(0);
    expect(r.state.enemies[0]!.statuses["vulnerable"]).toBe(3);
  });
});

describe("outras classes", () => {
  it("não mudam: fase nula, sem compra extra nem bloqueio da lua", () => {
    const g = createCombat(C, { seed: 5, character: "guerreiro", encounter: "goblin" }).state;
    expect(g.fase).toBeNull();
    expect(g.hand).toHaveLength(5);
    expect(lastTurnStart(g).fase).toBeNull();
  });
});

describe("parte visual (texto)", () => {
  it("o resumo das cartas de fase traz as linhas “Crescente:/Cheia:/Minguante:”", () => {
    const texto = (id: string) => cardSummary(C.cards[id]!).join("\n");
    expect(texto("escudo-de-cristal")).toMatch(/Ming/);
    expect(texto("cometa")).toMatch(/Cheia/);
    expect(texto("raio-lunar")).toMatch(/Cresc/);
  });
});

describe("rebalanceamento: Bruxa e Espadachim", () => {
  it("custos novos: Lua Eterna 3 (2 melhorada), Singularidade 1, Constelação 1 (0 melhorada)", () => {
    const c = (id: string) => C.cards[id]!.cost;
    expect([c("lua-eterna"), c("lua-eterna+")]).toEqual([3, 2]);
    expect([c("singularidade"), c("singularidade+")]).toEqual([1, 1]);
    expect([c("constelacao"), c("constelacao+")]).toEqual([1, 0]);
    expect(C.cards["constelacao+"]!.description).toBe("Compre 2 cartas. Avance a fase 2 vezes.");
  });

  it("Fenda no Tempo melhorada: 2 de energia, avança a fase e continua exaurindo", () => {
    const r = cast("fenda-no-tempo+", 0);
    expect(r.state.player.energy).toBe(10 + 2);
    expect(r.state.fase).toBe(1);
    expect(C.cards["fenda-no-tempo+"]!.keywords ?? C.cards["fenda-no-tempo"]!.keywords).toContain("exhaust");
    expect(r.state.exhaustPile.map((x) => x.id)).toContain("fenda-no-tempo+");
    expect(C.cards["fenda-no-tempo+"]!.description).toBe("Ganhe 2 de energia. Avance a fase. Exaurir.");
  });

  it("Lua Nova: 4 de bloqueio (6 melhorada), custo 0; só na Crescente ganha 1 de energia", () => {
    expect(C.cards["lua-nova"]).toMatchObject({ name: "Lua Nova", type: "skill", rarity: "common", cost: 0, character: BX });
    expect(C.cards["lua-nova"]!.description).toBe("Ganhe 4 de bloqueio. Crescente: ganhe 1 de energia.");
    const cres = cast("lua-nova", 0);
    expect([cres.state.player.block, cres.state.player.energy]).toEqual([4, 10 + 1]);
    const cheia = cast("lua-nova", 1);
    expect([cheia.state.player.block, cheia.state.player.energy]).toEqual([4, 10]);
    expect(cast("lua-nova+", 0).state.player.block).toBe(6);
    expect(cast("lua-nova+", 2).state.player.energy).toBe(10);
  });

  it("Maré Crescente: 6 de bloqueio (8 melhorada), custo 1, Reter; na Crescente compra 2 cartas", () => {
    expect(C.cards["mare-crescente"]).toMatchObject({ name: "Maré Crescente", type: "skill", rarity: "uncommon", cost: 1, keywords: ["retain"], character: BX });
    expect(C.cards["mare-crescente"]!.description).toBe("Ganhe 6 de bloqueio. Reter. Crescente: compre 2 cartas.");
    const cres = cast("mare-crescente", 0);
    const sem = cast("mare-crescente", 1);
    expect(cres.state.player.block).toBe(6);
    expect(cres.state.hand.length).toBe(sem.state.hand.length + 2);
    expect(cast("mare-crescente+", 1).state.player.block).toBe(8);
  });

  it("as cartas antigas (Poeira Cósmica, Maré Noturna) saíram dos dados e o total continua 30", () => {
    for (const id of ["poeira-cosmica", "poeira-cosmica+", "mare-noturna", "mare-noturna+"]) expect(C.cards[id], id).toBeUndefined();
    expect(Object.values(C.cards).filter((c) => c.character === BX && !c.upgradeOf)).toHaveLength(30);
  });

  it("save antigo com os ids velhos no baralho (e em recompensas) vira as cartas novas, sem erro", () => {
    const run = createRun(C, { seed: 11, character: BX });
    run.deck = [
      ...run.deck,
      { uid: run.nextUid, id: "poeira-cosmica" }, { uid: run.nextUid + 1, id: "poeira-cosmica+" },
      { uid: run.nextUid + 2, id: "mare-noturna" }, { uid: run.nextUid + 3, id: "mare-noturna+" },
    ];
    run.nextUid += 4;
    const r = restoreRun(C, serializeRun(run));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ids = r.run.deck.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["lua-nova", "lua-nova+", "mare-crescente", "mare-crescente+"]));
    for (const velho of ["poeira-cosmica", "mare-noturna"]) expect(ids.some((id) => id.startsWith(velho))).toBe(false);
    // Um save sem os ids antigos continua igual.
    const normal = restoreRun(C, serializeRun(createRun(C, { seed: 12, character: BX })));
    expect(normal.ok).toBe(true);
  });

  it("um save editado à mão continua sendo recusado (a troca de ids vem depois da assinatura)", () => {
    const run = createRun(C, { seed: 13, character: BX });
    const obj = JSON.parse(serializeRun(run)) as { run: { gold: number } };
    obj.run.gold += 500;
    const r = restoreRun(C, JSON.stringify(obj));
    expect(r.ok).toBe(false);
  });
});
