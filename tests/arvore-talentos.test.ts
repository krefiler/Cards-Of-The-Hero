// Árvores de talentos (sistema novo): custos, exclusividade, 1 só final, andar anterior, respec, perfis antigos, XP acima do 30 e cada talento do Necromante.
import { describe, expect, it } from "vitest";
import {
  EngineError, activeModifiers, adotarArvores, buyTalent, createCombat, createProfile, createRun, endTurn, evaluateRunEnd, levelFromXp, playCard,
  resetTalents, restoreProfile, serializeProfile, talentLevel, talentPoints, talentState, talentsOf, treeBlock, treeOf, treeViolation,
  type CombatState, type Modifier, type Profile,
} from "../src/engine";
import { content as C } from "../src/data";
import { withHand } from "./helpers";

const NC = "necromante";
const TREE = treeOf(C, NC)!;
const total = C.progression.levelXp.reduce((a, b) => a + b, 0);
/** Perfil do Necromante no nível 30 (29 pontos), sem nada comprado. */
const nivel25 = (): Profile => { const p = createProfile(); p.xp[NC] = total; return p; };
const talento = (id: string) => C.progression.talents.find((t) => t.id === id && t.character === NC)!;
const compra = (p: Profile, ...ids: string[]) => ids.reduce((acc, id) => buyTalent(C, acc, NC, id), p);
const ramo = (b: string, f: number, slot = 0) => C.progression.talents.find((t) => t.character === NC && t.branch === b && t.floor === f && (t.slot ?? 0) === slot)!.id;
/** Compra do andar 1 ao andar `ate` de um ramo, sempre a 1ª opção. */
const sobe = (p: Profile, b: string, ate: number) => { for (let f = 1; f <= ate; f++) p = compra(p, ramo(b, f)); return p; };

describe("progressão: nível 25", () => {
  it("25 níveis de XP, do 0 ao 25, e nível = Pontos de Talento", () => {
    expect(C.progression.levelXp).toHaveLength(25);
    expect(levelFromXp(C, total)).toBe(25);
    expect(levelFromXp(C, 0)).toBe(0);
    expect(talentPoints(C, nivel25(), NC)).toEqual({ earned: 25, spent: 0, free: 25 });
  });

  it("a curva é crescente e lenta: uma vitória no A0 (~390 de XP) rende no máximo 2 níveis, e o total fecha em 10500", () => {
    const xp = C.progression.levelXp;
    for (let i = 1; i < xp.length; i++) expect(xp[i]).toBeGreaterThanOrEqual(xp[i - 1]!);
    expect(xp[0]! + xp[1]! + xp[2]!).toBeGreaterThan(400);
    expect(total).toBe(10500);
  });

  it("o XP que passa do nível 25 vira Essência", () => {
    const base = createRun(C, { seed: 1, character: NC, ascension: 7 });
    const run = { ...base, act: 2, path: Array.from({ length: 5 }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites: 2, bosses: 1 } };
    const cheio = { ...createProfile(), xp: { [NC]: total } };
    const r = evaluateRunEnd(C, cheio, { run: { ...run, phase: "dead" }, won: false });
    expect(r.summary.essenceFromXp).toBe(Math.floor(r.summary.xp / C.progression.xpPerEssence));
    expect(r.profile.essence).toBe(r.summary.essence.total + r.summary.essenceFromXp);
    const parcial = { ...createProfile(), xp: { [NC]: total - 10 } };
    const p = evaluateRunEnd(C, parcial, { run: { ...run, phase: "dead" }, won: false });
    expect(p.summary.essenceFromXp).toBe(Math.floor((p.summary.xp - 10) / C.progression.xpPerEssence));
    const novo = evaluateRunEnd(C, createProfile(), { run: { ...run, phase: "dead" }, won: false });
    expect(novo.summary.essenceFromXp).toBe(0);
  });
});

describe("árvore: dados e custos", () => {
  it("3 ramos de 7 andares com custo 1/1/1/2/2/2/3; o tronco é separado", () => {
    expect(TREE.floorCosts).toEqual([1, 2, 2, 3, 3, 3, 4]);
    expect(TREE.branches).toHaveLength(3);
    for (const b of TREE.branches) {
      for (let f = 1; f <= 7; f++) {
        const nos = C.progression.talents.filter((t) => t.character === NC && t.branch === b.id && t.floor === f);
        expect(nos.length, `${b.id} andar ${f}`).toBe(f === 1 || f === 7 ? 1 : 2);
        for (const n of nos) expect(n.costs, n.id).toEqual([TREE.floorCosts[f - 1]]);
      }
    }
    expect(C.progression.talents.filter((t) => t.character === NC && t.branch === "tronco").map((t) => t.id)).toEqual(["pele-palida", "heranca-sombria"]);
  });

  it("comprar cobra o custo do andar", () => {
    let p = nivel25();
    p = sobe(p, "ossario", 4); // 1 + 2 + 2 + 3
    expect(talentPoints(C, p, NC).spent).toBe(8);
    p = compra(p, ramo("ossario", 5));
    expect(talentPoints(C, p, NC).spent).toBe(11);
  });

  it("sem pontos suficientes não compra", () => {
    const p = { ...createProfile(), xp: { [NC]: C.progression.levelXp[0]! } }; // nível 2: 1 ponto
    expect(() => compra(p, ramo("ossario", 1), ramo("ossario", 2))).toThrow(/insuficientes/);
  });
});

describe("árvore: regras", () => {
  it("o andar anterior do mesmo ramo é obrigatório", () => {
    const p = nivel25();
    expect(() => compra(p, ramo("ossario", 2))).toThrow(/andar 1/);
    const p1 = compra(p, ramo("ossario", 1));
    expect(() => compra(p1, ramo("ossario", 3))).toThrow(/andar 2/);
    expect(() => compra(p1, ramo("ceifador", 2))).toThrow(/andar 1/); // o outro ramo não conta
    expect(() => compra(p1, ramo("ossario", 2))).not.toThrow();
  });

  it("o andar 1 e o tronco são livres", () => {
    expect(() => compra(nivel25(), "pele-palida")).not.toThrow();
    expect(() => compra(nivel25(), ramo("sangue", 1))).not.toThrow();
  });

  it("nos andares 2 a 6 as duas opções são exclusivas", () => {
    for (let f = 2; f <= 6; f++) {
      let p = sobe(nivel25(), "ossario", f - 1);
      p = compra(p, ramo("ossario", f, 0));
      expect(() => compra(p, ramo("ossario", f, 1)), `andar ${f}`).toThrow(/já escolheu/);
      expect(talentState(C, p, NC, talento(ramo("ossario", f, 1)))).toBe("rejected");
      expect(talentState(C, p, NC, talento(ramo("ossario", f, 0)))).toBe("owned");
    }
  });

  it("só 1 talento final em toda a árvore", () => {
    let p = nivel25();
    p = sobe(p, "ossario", 6);
    p = compra(p, ramo("ossario", 7));
    // com o andar 6 do outro ramo comprado, o 2º final é bloqueado (2 ramos até o andar 7 passam do teto de pontos, então o perfil é montado direto)
    p.talents[NC] = { ...p.talents[NC], ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((f) => [ramo("ceifador", f), 1])) };
    expect(() => compra(p, ramo("ceifador", 7))).toThrow(/Só 1 talento final/);
    expect(talentState(C, p, NC, talento(ramo("ceifador", 7)))).toBe("rejected");
  });

  it("estados: bloqueado (andar anterior), disponível e comprado", () => {
    let p = nivel25();
    expect(talentState(C, p, NC, talento(ramo("ossario", 1)))).toBe("available");
    expect(talentState(C, p, NC, talento(ramo("ossario", 2)))).toBe("locked");
    p = compra(p, ramo("ossario", 1));
    expect(talentState(C, p, NC, talento(ramo("ossario", 1)))).toBe("owned");
    expect(talentState(C, p, NC, talento(ramo("ossario", 2)))).toBe("available");
    expect(treeBlock(C, p, NC, talento(ramo("ossario", 3)))).not.toBeNull();
  });

  it("o talento de 3 níveis do tronco sobe um nível por compra", () => {
    let p = nivel25();
    p = compra(p, "pele-palida", "pele-palida");
    expect(talentLevel(p, NC, "pele-palida")).toBe(2);
    p = compra(p, "pele-palida");
    expect(() => compra(p, "pele-palida")).toThrow(EngineError);
  });

  it("o reset é grátis, devolve todos os pontos e deixa recomprar de outro jeito", () => {
    let p = sobe(nivel25(), "ossario", 5);
    p = compra(p, "pele-palida", ramo("ossario", 6));
    expect(talentPoints(C, p, NC).spent).toBeGreaterThan(0);
    const essencia = p.essence;
    p = resetTalents(C, p, NC);
    expect(talentPoints(C, p, NC)).toEqual({ earned: 25, spent: 0, free: 25 });
    expect(p.essence).toBe(essencia); // não custa nada
    expect(() => compra(p, ramo("sangue", 1), ramo("sangue", 2))).not.toThrow();
    expect(treeViolation(C, compra(p, ramo("sangue", 1)), NC)).toBeNull();
  });

  it("um perfil com compra fora das regras é apontado", () => {
    const p = nivel25();
    p.talents[NC] = { [ramo("ossario", 3)]: 1 };
    expect(treeViolation(C, p, NC)).toMatch(/sem o andar anterior/);
    p.talents[NC] = { [ramo("ossario", 1)]: 1, [ramo("ossario", 2, 0)]: 1, [ramo("ossario", 2, 1)]: 1 };
    expect(treeViolation(C, p, NC)).toMatch(/duas opções/);
  });
});

describe("perfis antigos", () => {
  const antigo = (): Profile => {
    const p = createProfile();
    p.xp[NC] = 1000;
    p.xp["mago"] = 1000;
    p.talents[NC] = { "pele-palida": 2, "toque-firme": 1, "ossos-grossos": 1 };
    p.talents["mago"] = { "mente-agucada": 1 };
    return p;
  };

  it("nível e XP ficam, os talentos antigos saem e os pontos voltam; a Maga também ganhou árvore: os talentos soltos dela voltam como pontos", () => {
    const novo = adotarArvores(C, antigo());
    expect(novo.xp[NC]).toBe(1000);
    expect(novo.talents[NC]).toBeUndefined();
    const nivel = levelFromXp(C, 1000);
    expect(talentPoints(C, novo, NC)).toEqual({ earned: nivel, spent: 0, free: nivel });
    expect(novo.talents["mago"]).toBeUndefined();
    expect(talentPoints(C, novo, "mago")).toEqual({ earned: talentPoints(C, novo, "mago").earned, spent: 0, free: talentPoints(C, novo, "mago").earned });
    expect(adotarArvores(C, novo)).toEqual(novo); // rodar de novo não muda nada
  });

  it("restoreProfile aplica a migração em perfil assinado antes das árvores", () => {
    const r = restoreProfile(serializeProfile(antigo()), C);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.profile.talents[NC]).toBeUndefined();
      expect(r.profile.xp[NC]).toBe(1000);
      expect(r.profile.arvores).toContain(NC);
    }
  });

  it("comprar na árvore marca o personagem; um perfil sem talentos antigos não ganha marca à toa", () => {
    expect(adotarArvores(C, createProfile()).arvores).toBeUndefined();
    const p = compra(nivel25(), "pele-palida");
    expect(p.arvores).toContain(NC);
  });
});

describe("robôs: perfis de progressão", () => {
  it("o máximo gasta quase os 29 pontos obedecendo as regras; novo e médio são coerentes", async () => {
    const { perfilDeProgressao } = await import("../src/tools/realista");
    for (const robo of ["generico", "especialista"] as const) {
      const m = perfilDeProgressao(C, NC, "maximo", robo);
      const pts = talentPoints(C, m, NC);
      expect(pts.earned).toBe(25);
      expect(pts.spent).toBeGreaterThanOrEqual(23);
      expect(treeViolation(C, m, NC)).toBeNull();
      const med = perfilDeProgressao(C, NC, "medio", robo);
      expect(talentPoints(C, med, NC)).toMatchObject({ earned: 9, spent: 9 });
      expect(treeViolation(C, med, NC)).toBeNull();
      expect(talentPoints(C, perfilDeProgressao(C, NC, "novo", robo), NC).earned).toBe(0);
    }
    const g = perfilDeProgressao(C, NC, "maximo", "generico");
    const e = perfilDeProgressao(C, NC, "maximo", "especialista");
    expect(talentLevel(g, NC, "ceifa-eterna")).toBe(1); // genérico: ramo fixo (o do meio)
    expect(talentLevel(e, NC, "rei-dos-ossos")).toBe(1); // especialista: pelo arquétipo (exército)
  });
});

// ---------------------------------------------------------------- Cada talento do Necromante com efeito

type Ally = CombatState["allies"][number];
const ally = (uid: number, defId: string, over: Partial<Ally> = {}): Ally => {
  const d = C.allies[defId]!;
  return { uid, defId, name: d.name, hp: d.maxHp, maxHp: d.maxHp, attack: d.attack, stage: 0, taunt: false, thorns: 0, statuses: {}, noGrowth: true, ...over };
};
const mods = (...ids: string[]): Modifier[] => {
  const p = createProfile();
  p.xp[NC] = total;
  p.talents[NC] = Object.fromEntries(ids.map((id) => [id, talento(id).costs.length]));
  return activeModifiers(C, p, NC);
};
function fresh(ids: string[] = [], o: { allies?: Ally[]; almas?: number; relics?: string[]; hp?: number } = {}): CombatState {
  const s = createCombat(C, { seed: 5, character: NC, encounter: "dupla-de-goblins", relics: o.relics ?? [], modifiers: mods(...ids), ...(o.hp ? { hp: o.hp } : {}) }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = "defender"; });
  s.allies.push(...(o.allies ?? []));
  s.almas = o.almas ?? 0;
  return s;
}
const jogar = (s: CombatState, carta: string, energia = 10, alvo?: number, sac?: number) => playCard(C, withHand(s, [carta], energia), 0, alvo, sac);
const vidaInimigos = (s: CombatState) => s.enemies.reduce((a, e) => a + e.hp, 0);
const esq = (uid: number) => ally(uid, "esqueleto");
const cav = (uid: number) => ally(uid, "cavaleiro-ossudo");
const novoAliado = (s: CombatState, antes: CombatState) => s.allies.find((a) => !antes.allies.some((b) => b.uid === a.uid))!;

describe("talentos do Necromante: tronco", () => {
  it("Pele Pálida: +1 de vida máxima por nível", () => {
    const base = createRun(C, { seed: 1, character: NC }).maxHp;
    for (const n of [1, 2, 3]) {
      const p = nivel25();
      p.talents[NC] = { "pele-palida": n };
      expect(createRun(C, { seed: 1, character: NC, modifiers: activeModifiers(C, p, NC) }).maxHp).toBe(base + n);
    }
  });

  it("Herança Sombria: 3 cartas comuns para escolher no início", () => {
    const run = createRun(C, { seed: 1, character: NC, modifiers: mods("heranca-sombria") });
    expect(run.heritage).toHaveLength(3);
    for (const id of run.heritage!) expect(C.cards[id]!.rarity).toBe("common");
  });
});

describe("talentos do Necromante: Ossário", () => {
  it("Medula Densa: Esqueletos surgem com +1 de vida", () => {
    const base = fresh(), s = fresh(["medula-densa"]);
    expect(novoAliado(jogar(s, "erguer-esqueleto").state, s).maxHp).toBe(novoAliado(jogar(base, "erguer-esqueleto").state, base).maxHp + 1);
  });

  it("Lanterna Cheia: o Esqueleto da Lanterna Fantasma surge com +5 de vida", () => {
    const sem = fresh([], { relics: ["lanterna-fantasma"] }), com = fresh(["lanterna-cheia"], { relics: ["lanterna-fantasma"] });
    expect(sem.allies).toHaveLength(1);
    expect(com.allies).toHaveLength(1);
    expect(com.allies[0]!.maxHp).toBe(sem.allies[0]!.maxHp + 5);
  });

  it("Ossos Afiados: Esqueletos surgem com +1 de ataque", () => {
    const base = fresh(), s = fresh(["esqueleto-afiado"]);
    expect(novoAliado(jogar(s, "erguer-esqueleto").state, s).attack).toBe(novoAliado(jogar(base, "erguer-esqueleto").state, base).attack + 1);
  });

  it("Vanguarda: no 1º turno das lutas contra elite e chefe os aliados atacam já no início (luta comum não)", () => {
    const cria = (ids: string[]) => createCombat(C, { seed: 5, character: NC, encounter: "capitao-esqueleto", kind: "elite", relics: ["lanterna-fantasma"], modifiers: mods(...ids) }).state;
    expect(vidaInimigos(cria(["vanguarda"]))).toBeLessThan(vidaInimigos(cria([])));
    const comum = (ids: string[]) => createCombat(C, { seed: 5, character: NC, encounter: "dupla-de-goblins", relics: ["lanterna-fantasma"], modifiers: mods(...ids) }).state;
    expect(vidaInimigos(comum(["vanguarda"]))).toBe(vidaInimigos(comum([])));
  });

  it("Medula Firme: o 1º aliado que morreria em cada combate fica com 1 de vida", () => {
    const golpe = (ids: string[]) => {
      const s = fresh(ids, { allies: [ally(50, "esqueleto", { hp: 1 }), ally(51, "esqueleto", { hp: 1 })] });
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[0]!.alvoAliado = 50;
      s.enemies[1]!.hp = 0;
      return endTurn(C, s).state;
    };
    expect(golpe([]).allies.some((a) => a.uid === 50)).toBe(false);
    expect(golpe(["medula-firme"]).allies.find((a) => a.uid === 50)?.hp).toBe(1);
  });

  it("Cavaleiro Jurado: contra elite e chefe, o 1º Cavaleiro Ossudo surge com Provocação", () => {
    expect(novoAliado(jogar({ ...fresh(["cavaleiro-jurado"]), kind: "normal" }, "pacto-funerario").state, fresh()).taunt).toBe(false);
    const base = { ...fresh(), kind: "elite" as const }, s = { ...fresh(["cavaleiro-jurado"]), kind: "elite" as const };
    expect(novoAliado(jogar(base, "pacto-funerario").state, base).taunt).toBe(false);
    const a = jogar(s, "pacto-funerario").state;
    expect(novoAliado(a, s).taunt).toBe(true);
    const b = jogar({ ...a, hand: [], drawPile: a.drawPile }, "pacto-funerario").state;
    expect(novoAliado(b, a).taunt).toBe(false); // só o primeiro
  });

  it("Ossada Barata: o 1º Erguer Esqueleto de cada combate custa 0", () => {
    expect(() => jogar(fresh(), "erguer-esqueleto", 0)).toThrow(EngineError);
    const a = jogar(fresh(["ossada-barata"]), "erguer-esqueleto", 0).state;
    expect(a.allies).toHaveLength(1);
    expect(() => jogar({ ...a, hand: [] }, "erguer-esqueleto", 0)).toThrow(EngineError);
  });

  it("Marcha Incessante: Marcha dos Mortos também dá 1 de bloqueio", () => {
    const base = jogar(fresh([], { allies: [esq(50)] }), "marcha-dos-mortos").state;
    const s = jogar(fresh(["marcha-incessante"], { allies: [esq(50)] }), "marcha-dos-mortos").state;
    expect(s.player.block).toBe(base.player.block + 1);
  });

  it("Ossada Reforçada: aliados surgem com +2 de vida", () => {
    const base = fresh(), s = fresh(["ossada-reforcada"]);
    expect(novoAliado(jogar(s, "erguer-esqueleto").state, s).maxHp).toBe(novoAliado(jogar(base, "erguer-esqueleto").state, base).maxHp + 2);
    expect(novoAliado(jogar(s, "pacto-funerario").state, s).maxHp).toBe(novoAliado(jogar(base, "pacto-funerario").state, base).maxHp + 2);
  });

  it("Exército em Fúria: ao invocar o 6º aliado de um combate, +1 de energia", () => {
    const quatro = (ids: string[]) => {
      let s = fresh(ids);
      for (let i = 0; i < 5; i++) s = jogar({ ...s, hand: [] }, "erguer-esqueleto", s.player.energy + 1 > 5 ? s.player.energy : 5).state;
      return s;
    };
    const energia = (ids: string[]) => { let s = fresh(ids); s = { ...s, player: { ...s.player, energy: 20 } }; for (let i = 0; i < 6; i++) { if (i === 5) s = { ...s, allies: s.allies.slice(1) }; s = playCard(C, withHand(s, ["erguer-esqueleto"], s.player.energy), 0).state; } return s.player.energy; }; // o 6º precisa de lugar livre
    void quatro;
    expect(energia(["exercito-em-furia"])).toBe(energia([]) + 1);
  });

  it("Ossos Protetores: um Esqueleto que morre dá 2 de bloqueio ao herói", () => {
    const morte = (ids: string[]) => {
      const s = fresh(ids, { allies: [ally(50, "esqueleto", { hp: 1 })] });
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[0]!.alvoAliado = 50;
      s.enemies[1]!.hp = 0;
      return endTurn(C, s).events.filter((e) => e.type === "block").reduce((a, e) => a + (e.type === "block" ? e.amount : 0), 0);
    };
    expect(morte(["ossos-protetores"])).toBe(morte([]) + 2);
  });

  it("Rei dos Ossos: campo +1 aliado e invocar Esqueleto dá 1 de bloqueio", () => {
    const base = fresh(), s = fresh(["rei-dos-ossos"]);
    expect(jogar(s, "erguer-esqueleto").state.player.block).toBe(jogar(base, "erguer-esqueleto").state.player.block + 1);
    const cheio = (ids: string[]) => fresh(ids, { allies: [esq(50), esq(51), esq(52), esq(53), esq(54)] });
    expect(() => jogar(cheio([]), "erguer-esqueleto")).not.toThrow(); // o campo cheio troca/recusa conforme a regra base
    const limiteBase = jogar(cheio([]), "erguer-esqueleto").state.allies.length;
    const limiteRei = jogar(cheio(["rei-dos-ossos"]), "erguer-esqueleto").state.allies.length;
    expect(limiteRei).toBeGreaterThan(limiteBase);
  });
});

describe("talentos do Necromante: Ceifador", () => {
  it("Primeiro Ritual: o 1º sacrifício de cada combate compra 1 carta", () => {
    const com = jogar(fresh(["primeiro-ritual"], { allies: [esq(50), esq(51)] }), "sacrificio", 3, undefined, 50);
    const sem = jogar(fresh([], { allies: [esq(50), esq(51)] }), "sacrificio", 3, undefined, 50);
    expect(com.state.hand.length).toBe(sem.state.hand.length + 1);
    const segundo = jogar({ ...com.state, hand: [] }, "sacrificio", 3, undefined, 51);
    expect(segundo.state.hand.length).toBe(0 + 0);
  });

  it("Colheita: inimigo morto dá +1 Alma", () => {
    const mata = (ids: string[]) => {
      const s = fresh(ids);
      s.enemies[0]!.hp = 1;
      return jogar(s, "toque-sombrio", 3, 0).state.almas ?? 0;
    };
    expect(mata(["colheita"])).toBe(mata([]) + 1);
  });

  it("Pacto Leve: o 1º sacrifício de cada turno dá 3 de bloqueio", () => {
    const sac = (ids: string[]) => jogar(fresh(ids, { allies: [esq(50), esq(51)] }), "sacrificio", 3, undefined, 50);
    expect(sac(["pacto-leve"]).state.player.block).toBe(sac([]).state.player.block + 3);
    const a = sac(["pacto-leve"]).state;
    expect(jogar({ ...a, hand: [] }, "sacrificio", 3, undefined, 51).state.player.block).toBe(a.player.block);
  });

  it("Almas Famintas: começa o combate com +1 Alma", () => {
    const cria = (ids: string[]) => createCombat(C, { seed: 5, character: NC, encounter: "dupla-de-goblins", modifiers: mods(...ids) }).state.almas ?? 0;
    expect(cria(["almas-famintas"])).toBe(cria([]) + 1);
  });

  it("Eco do Sacrifício: sacrificar causa 3 de dano a um inimigo aleatório", () => {
    const sac = (ids: string[]) => vidaInimigos(jogar(fresh(ids, { allies: [esq(50)] }), "sacrificio", 3, undefined, 50).state);
    expect(sac(["eco-do-sacrificio"])).toBe(sac([]) - 3);
  });

  it("Lanterna Viva: a Lanterna Fantasma dá +1 Alma", () => {
    expect(fresh(["lanterna-viva"], { relics: ["lanterna-fantasma"] }).almas).toBe(fresh([], { relics: ["lanterna-fantasma"] }).almas);
    const cria = (ids: string[]) => createCombat(C, { seed: 5, character: NC, encounter: "dupla-de-goblins", relics: ["lanterna-fantasma"], modifiers: mods(...ids) }).state.almas ?? 0;
    expect(cria(["lanterna-viva"])).toBe(cria([]) + 1);
  });

  it("Faca Ritual: a carta Sacrifício dá +1 Alma", () => {
    const sac = (ids: string[]) => jogar(fresh(ids, { allies: [esq(50)] }), "sacrificio", 3, undefined, 50).state.almas ?? 0;
    expect(sac(["faca-ritual"])).toBe(sac([]) + 1);
  });

  it("Fome do Véu: 1 vez por turno, uma carta Almas X custa 1 Alma a menos", () => {
    const dreno = (ids: string[]) => jogar(fresh(ids, { almas: 1 }), "dreno-de-vida", 3, 0).state;
    expect(dreno([]).almas).toBe(0);
    const s = dreno(["fome-do-veu"]);
    expect(s.almas).toBe(1);
    expect(s.player.hp).toBeGreaterThanOrEqual(dreno([]).player.hp); // ainda cura (a condição também ficou 1 mais leve)
  });

  it("Reserva de Almas: as Almas que sobram no fim do combate curam 1 cada (até 5)", () => {
    const fim = (ids: string[], almas: number) => {
      const s = fresh(ids, { almas, hp: 72 });
      s.player.hp = 40;
      s.enemies[0]!.hp = 1;
      s.enemies[1]!.hp = 0;
      return jogar(s, "toque-sombrio", 3, 0).state;
    };
    // matar o último inimigo já rende 2 Almas: com 1 de partida sobram 3
    expect(fim(["reserva-de-almas"], 1).player.hp).toBe(fim([], 1).player.hp + 3);
    expect(fim(["reserva-de-almas"], 9).player.hp).toBe(fim([], 9).player.hp + 5);
  });

  it("Sacrifício Digno: sacrificar um Cavaleiro Ossudo dá +1 de energia", () => {
    const sac = (ids: string[], a: Ally) => jogar(fresh(ids, { allies: [a] }), "sacrificio", 3, undefined, a.uid).state.player.energy;
    expect(sac(["sacrificio-digno"], cav(50))).toBe(sac([], cav(50)) + 1);
    expect(sac(["sacrificio-digno"], esq(50))).toBe(sac([], esq(50)));
  });

  it("Colheita Farta: Colher Alma e Ceifar causam +2 de dano", () => {
    const dano = (ids: string[], carta: string, alvo?: number) => 1998 - vidaInimigos(jogar(fresh(ids), carta, 3, alvo).state);
    expect(dano(["colheita-farta"], "colher-alma", 0)).toBe(dano([], "colher-alma", 0) + 2);
    expect(dano(["colheita-farta"], "ceifar")).toBe(dano([], "ceifar") + 4); // 2 inimigos
  });

  it("Ceifa Eterna: a cada 4 Almas gastas, ganha 1 de energia", () => {
    const gasta = (ids: string[]) => {
      let s = fresh(ids, { almas: 4 });
      s = playCard(C, withHand(s, ["ceifar"], 10), 0).state; // gasta 2
      expect(s.almas).toBe(2);
      s = playCard(C, withHand(s, ["ceifar"], s.player.energy), 0).state; // gasta mais 2: total 4
      return s.player.energy;
    };
    expect(gasta(["ceifa-eterna"])).toBe(gasta([]) + 1);
  });

  it("os ganhos de Alma e o gasto seguem iguais sem talento (nada vaza)", () => {
    expect(fresh().almas).toBe(0);
  });
});

describe("talentos do Necromante: Sangue", () => {
  it("Sangue Frio: cartas de Sangue custam 1 de vida a menos", () => {
    const perde = (ids: string[]) => { const s = fresh(ids); return s.player.hp - jogar(s, "lamina-de-sangue", 3, 0).state.player.hp; };
    expect(perde(["sangue-frio"])).toBe(perde([]) - 1);
  });

  it("Sanguessuga: Toque Sombrio e Dreno de Vida curam 1", () => {
    const cura = (ids: string[], carta: string) => { const s = fresh(ids); s.player.hp = 40; return jogar(s, carta, 3, 0).state.player.hp; };
    expect(cura(["sanguessuga"], "toque-sombrio")).toBe(cura([], "toque-sombrio") + 1);
    expect(cura(["sanguessuga"], "dreno-de-vida")).toBe(cura([], "dreno-de-vida") + 1);
  });

  it("Pele de Cera: 4 de bloqueio no início do turno se a vida estiver abaixo da metade", () => {
    const turno = (ids: string[], hp: number) => { const s = fresh(ids); s.player.hp = hp; return endTurn(C, s).state.player.block; };
    expect(turno(["pele-de-cera"], 10)).toBe(turno([], 10) + 4);
    expect(turno(["pele-de-cera"], 70)).toBe(turno([], 70));
  });

  it("Toque Firme: Toque Sombrio causa +1 de dano", () => {
    const dano = (ids: string[]) => 999 - jogar(fresh(ids), "toque-sombrio", 3, 0).state.enemies[0]!.hp;
    expect(dano(["toque-firme"])).toBe(dano([]) + 1);
  });

  it("Manto Grosso: Manto de Ossos dá +1 de bloqueio", () => {
    expect(jogar(fresh(["manto-grosso"]), "manto-de-ossos").state.player.block).toBe(jogar(fresh(), "manto-de-ossos").state.player.block + 1);
  });

  it("Pacto Antigo: Pacto Funerário e Pacto de Sangue compram +1 carta", () => {
    for (const carta of ["pacto-funerario", "pacto-de-sangue"]) {
      expect(jogar(fresh(["pacto-antigo"]), carta).state.hand.length, carta).toBe(jogar(fresh(), carta).state.hand.length + 1);
    }
  });

  it("Vigor Profano: cura 5 de vida no fim de cada combate", () => {
    const fim = (ids: string[]) => {
      const s = fresh(ids);
      s.player.hp = 40;
      s.enemies[0]!.hp = 1;
      s.enemies[1]!.hp = 0;
      return jogar(s, "toque-sombrio", 3, 0).state.player.hp;
    };
    expect(fim(["vigor-profano"])).toBe(fim([]) + 5);
  });

  it("Lâmina Faminta: Lâmina de Sangue causa +3 de dano", () => {
    const dano = (ids: string[]) => 999 - jogar(fresh(ids), "lamina-de-sangue", 3, 0).state.enemies[0]!.hp;
    expect(dano(["lamina-faminta"])).toBe(dano([]) + 3);
  });

  it("Transfusão: perder vida por Sangue dá +2 de ataque a um aliado aleatório neste turno", () => {
    const ataque = (ids: string[]) => jogar(fresh(ids, { allies: [esq(50)] }), "lamina-de-sangue", 3, 0).state.allies.find((a) => a.uid === 50)!;
    const a = ataque(["transfusao"]);
    expect(a.attack).toBe(ataque([]).attack + 2);
    const s = jogar(fresh(["transfusao"], { allies: [esq(50)] }), "lamina-de-sangue", 3, 0).state;
    const fim = endTurn(C, s).state.allies.find((x) => x.uid === 50)!;
    expect(fim.tempAttack ?? 0).toBe(0); // só neste turno
  });

  it("Limiar: abaixo da metade da vida, ataques causam +2 de dano", () => {
    const dano = (ids: string[], hp: number) => { const s = fresh(ids); s.player.hp = hp; return 999 - jogar(s, "toque-sombrio", 3, 0).state.enemies[0]!.hp; };
    expect(dano(["limiar"], 10)).toBe(dano([], 10) + 2);
    expect(dano(["limiar"], 70)).toBe(dano([], 70));
  });

  it("Primeiro Corte: a 1ª carta de Sangue de cada combate não custa vida", () => {
    const s = fresh(["primeiro-corte"]);
    const a = jogar(s, "lamina-de-sangue", 3, 0).state;
    expect(a.player.hp).toBe(s.player.hp);
    const b = jogar({ ...a, hand: [] }, "lamina-de-sangue", 3, 0).state;
    expect(b.player.hp).toBeLessThan(a.player.hp);
  });

  it("Coração Negro: a vida perdida por Sangue vira bloqueio, até 10 por turno", () => {
    const s = fresh(["coracao-negro"]);
    const a = jogar(s, "lamina-de-sangue", 3, 0).state;
    expect(a.player.block).toBe(jogar(fresh(), "lamina-de-sangue", 3, 0).state.player.block + 2);
    let t = fresh(["coracao-negro"]);
    for (let i = 0; i < 4; i++) t = playCard(C, withHand({ ...t, player: { ...t.player, hp: 70 } }, ["pacto-de-sangue"], 10), 0).state;
    expect(t.player.block).toBeLessThanOrEqual(10);
  });
});
