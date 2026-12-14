// Árvore do Guardião Silvestre (sistema novo): dados, regras e cada talento com efeito.
import { describe, expect, it } from "vitest";
import {
  EngineError, activeModifiers, adotarArvores, buyTalent, createCombat, createProfile, createRun, endTurn, levelFromXp, playCard, talentPoints, talentsOf, treeOf, treeViolation,
  type CombatState, type Modifier, type Profile,
} from "../src/engine";
import { content as C } from "../src/data";
import { perfilDeProgressao } from "../src/tools/realista";
import { withHand } from "./helpers";

const GD = "guardiao";
const total = C.progression.levelXp.reduce((a, b) => a + b, 0);
const talento = (id: string) => C.progression.talents.find((t) => t.id === id && t.character === GD)!;

describe("árvore do Guardião: dados, regras e perfis", () => {
  it("tronco + Bosque, Casca e Raízes com 7 andares e os custos do andar", () => {
    const tree = treeOf(C, GD)!;
    expect(tree.branches.map((b) => b.id)).toEqual(["bosque", "casca", "raizes"]);
    for (const b of tree.branches) {
      for (let f = 1; f <= 7; f++) {
        const nos = talentsOf(C, GD).filter((t) => t.branch === b.id && t.floor === f);
        expect(nos.length, `${b.id} ${f}`).toBe(f === 1 || f === 7 ? 1 : 2);
        for (const n of nos) expect(n.costs, n.id).toEqual([tree.floorCosts[f - 1]]);
      }
    }
    expect(talentsOf(C, GD)).toHaveLength(38);
  });

  it("os 6 talentos antigos saem do perfil salvo e os pontos voltam; nível e XP ficam", () => {
    const p = createProfile();
    p.xp[GD] = 1000;
    p.talents[GD] = { "pele-de-casca": 2, "cajado-firme": 1, "casca-grossa": 1, "semente-forte": 1 };
    const novo = adotarArvores(C, p);
    expect(novo.talents[GD]).toBeUndefined();
    expect(novo.xp[GD]).toBe(1000);
    expect(talentPoints(C, novo, GD).free).toBe(talentPoints(C, novo, GD).earned);
    expect(novo.arvores).toContain(GD);
  });

  it("os robôs: máximo com 29 pontos (quase todos gastos) e médio com 11, sempre dentro das regras", () => {
    for (const robo of ["generico", "especialista"] as const) {
      const m = perfilDeProgressao(C, GD, "maximo", robo);
      expect(talentPoints(C, m, GD)).toMatchObject({ earned: 25 });
      expect(talentPoints(C, m, GD).spent).toBeGreaterThanOrEqual(23);
      expect(treeViolation(C, m, GD)).toBeNull();
      expect(talentPoints(C, perfilDeProgressao(C, GD, "medio", robo), GD)).toMatchObject({ earned: 9, spent: 9 });
    }
    const esp = perfilDeProgressao(C, GD, "maximo", "especialista");
    const ger = perfilDeProgressao(C, GD, "maximo", "generico");
    expect(esp.talents[GD]?.["floresta-plena"]).toBe(1); // especialista: Bosque (aliados)
    expect(ger.talents[GD]?.["coracao-de-carvalho"]).toBe(1); // genérico: ramo do meio (Casca)
  });

  it("as regras da árvore valem para ele (andar anterior, 1 opção por andar)", () => {
    const p = createProfile();
    p.xp[GD] = total;
    expect(() => buyTalent(C, p, GD, "musgo-denso")).toThrow(/andar 1/);
    const a = buyTalent(C, buyTalent(C, p, GD, "casca-grossa"), GD, "musgo-denso");
    expect(() => buyTalent(C, a, GD, "espinhos-afiados")).toThrow(EngineError);
  });
});

// ---------------------------------------------------------------- Cada talento

type Ally = CombatState["allies"][number];
const ally = (uid: number, defId: string, over: Partial<Ally> = {}): Ally => {
  const d = C.allies[defId]!;
  return { uid, defId, name: d.name, hp: d.maxHp, maxHp: d.maxHp, attack: d.attack, stage: 0, taunt: d.taunt === true, thorns: d.thorns ?? 0, statuses: {}, ...over };
};
const mods = (...ids: string[]): Modifier[] => {
  const p: Profile = createProfile();
  p.xp[GD] = total;
  p.talents[GD] = Object.fromEntries(ids.map((id) => [id, talento(id).costs.length]));
  return activeModifiers(C, p, GD);
};
function fresh(ids: string[] = [], o: { allies?: Ally[]; relics?: string[]; hp?: number } = {}): CombatState {
  const s = createCombat(C, { seed: 5, character: GD, encounter: "dupla-de-goblins", relics: o.relics ?? [], modifiers: mods(...ids), ...(o.hp ? { hp: o.hp } : {}) }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = "defender"; });
  s.allies.push(...(o.allies ?? []));
  return s;
}
const jogar = (s: CombatState, carta: string, energia = 10, alvo?: number) => playCard(C, withHand(s, [carta], energia), 0, alvo);
const vidaInimigos = (s: CombatState) => s.enemies.reduce((a, e) => a + e.hp, 0);
const novo = (s: CombatState, antes: CombatState) => s.allies.find((a) => !antes.allies.some((b) => b.uid === a.uid))!;
const cog = (uid: number, over: Partial<Ally> = {}) => ally(uid, "cogumelo-aliado", over);
const blocoEm = (r: { events: { type: string; amount?: number }[] }) => r.events.filter((e) => e.type === "block").reduce((a, e) => a + (e.amount ?? 0), 0);

describe("talentos do Guardião: tronco", () => {
  it("Pele de Casca: +3 de vida máxima por nível", () => {
    const base = createRun(C, { seed: 1, character: GD }).maxHp;
    for (const n of [1, 2, 3]) {
      const p = createProfile();
      p.xp[GD] = total;
      p.talents[GD] = { "pele-de-casca": n };
      expect(createRun(C, { seed: 1, character: GD, modifiers: activeModifiers(C, p, GD) }).maxHp).toBe(base + 3 * n);
    }
  });

  it("Herança Silvestre: 3 cartas incomuns para escolher", () => {
    const run = createRun(C, { seed: 1, character: GD, modifiers: mods("heranca-silvestre") });
    expect(run.heritage).toHaveLength(3);
    for (const id of run.heritage!) expect(C.cards[id]!.rarity).toBe("uncommon");
  });
});

describe("talentos do Guardião: Bosque", () => {
  it("Semente Forte: o Cogumelo da Semente Ancestral surge com +4 de vida", () => {
    const vida = (ids: string[]) => fresh(ids, { relics: ["semente-ancestral"] }).allies[0]!.maxHp;
    expect(vida(["semente-forte"])).toBe(vida([]) + 4);
  });

  it("Primeiro Broto: o 1º aliado de cada combate cresce na hora", () => {
    const s = fresh(["primeiro-broto"]);
    expect(novo(jogar(s, "esporos-aliados").state, s).stage).toBe(1);
  });

  it("Raiz Funda: Raiz Espinhosa surge com +1 Espinho", () => {
    const t = (ids: string[]) => { const s = fresh(ids); return novo(jogar(s, "brotar").state, s).thorns; };
    expect(t(["raiz-funda"])).toBe(t([]) + 1);
  });

  it("Adubo Rico: Adubo também cura 3 de vida de cada aliado", () => {
    const hp = (ids: string[]) => jogar(fresh(ids, { allies: [cog(50, { hp: 2 })] }), "adubo").state.allies[0]!.hp;
    expect(hp(["adubo-rico"])).toBe(hp([]) + 3);
  });

  it("Seiva Doce: Seiva Fortalecedora dá +2 de vida a mais", () => {
    const vida = (ids: string[]) => jogar(fresh(ids, { allies: [cog(50)] }), "seiva-fortalecedora").state.allies[0]!.maxHp;
    expect(vida(["seiva-doce"])).toBe(vida([]) + 2);
  });

  it("Musgo Leal: Guardião de Musgo surge com +2 de vida", () => {
    const v = (ids: string[]) => { const s = fresh(ids); return novo(jogar(s, "guardiao-de-musgo").state, s).maxHp; };
    expect(v(["musgo-leal"])).toBe(v([]) + 2);
  });

  it("Esporos Rápidos: o 1º Esporos Aliados de cada combate custa 1 a menos", () => {
    expect(() => jogar(fresh(), "esporos-aliados", 1)).toThrow(EngineError);
    const a = jogar(fresh(["esporos-rapidos"]), "esporos-aliados", 1).state;
    expect(a.allies).toHaveLength(1);
    expect(() => jogar({ ...a, hand: [] }, "esporos-aliados", 1)).toThrow(EngineError);
  });

  it("Raízes Compartilhadas: quando um aliado vira Adulto, 1 de bloqueio", () => {
    const b = (ids: string[]) => jogar(fresh(ids, { allies: [cog(50, { stage: 2 })] }), "adubo").state.player.block;
    expect(b(["raizes-compartilhadas"])).toBe(b([]) + 1);
  });

  it("Polinização: quando um aliado cresce, cura 1 (1 vez por turno)", () => {
    const hp = (ids: string[]) => { const s = fresh(ids, { allies: [cog(50), cog(51), cog(52), cog(53)] }); s.player.hp = 40; return s; };
    const a = jogar(hp(["polinizacao"]), "crescimento-rapido").state;
    expect(a.player.hp).toBe(jogar(hp([]), "crescimento-rapido").state.player.hp + 1);
    const b = jogar({ ...a, hand: [] }, "crescimento-rapido").state;
    expect(b.player.hp).toBe(a.player.hp); // já curou neste turno
  });

  it("Bosque Denso: com o campo cheio, invocar fortalece o mais fraco em +6 de vida", () => {
    const cheio = (ids: string[]) => { const s = fresh(ids, { allies: [cog(50), cog(51), cog(52)] }); return jogar(s, "brotar").state.allies.reduce((a, x) => a + x.maxHp, 0); };
    expect(cheio(["bosque-denso"])).toBe(cheio([]) + 3); // +6 de vida em vez de +3
  });

  it("Renovo: o 1º aliado que morre volta como Cogumelo Aliado no turno seguinte", () => {
    const golpe = (ids: string[]) => {
      const s = fresh(ids, { allies: [cog(50, { hp: 1, maxHp: 1 })] });
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[0]!.alvoAliado = 50;
      s.enemies[1]!.hp = 0;
      return endTurn(C, s).state;
    };
    expect(golpe([]).allies).toHaveLength(0);
    const r = golpe(["renovo"]);
    expect(r.allies).toHaveLength(1);
    expect(r.allies[0]!.defId).toBe("cogumelo-aliado");
  });

  it("Floresta Plena: com a Floresta Antiga, o campo vai a 5 aliados (sem ela, nada muda)", () => {
    const n = (ids: string[]) => jogar(fresh(ids, { allies: [cog(50), cog(51), cog(52)] }), "brotar").state.allies.length;
    expect(n(["floresta-plena"])).toBe(n([]));
    const antiga = (ids: string[]) => {
      const s = fresh(ids, { allies: [cog(50), cog(51), cog(52), cog(53)] });
      s.player.statuses["ancientForest"] = 1;
      return jogar(s, "brotar").state.allies.length;
    };
    expect(antiga([])).toBe(4);
    expect(antiga(["floresta-plena"])).toBe(5);
    const soma4 = (ids: string[]) => jogar(fresh(ids, { allies: [cog(50), cog(51), cog(52), cog(53)] }), "brotar").state.allies.reduce((a, x) => a + x.maxHp, 0);
    expect(soma4(["floresta-plena"])).toBe(soma4([])); // não mexe no fortalecer do campo cheio
  });
});

describe("talentos do Guardião: Casca", () => {
  it("Casca Grossa, Musgo Denso e Espinhos Afiados: +2 e +3 de bloqueio, +2 Espinhos", () => {
    expect(jogar(fresh(["casca-grossa"]), "casca").state.player.block).toBe(jogar(fresh(), "casca").state.player.block + 2);
    expect(jogar(fresh(["musgo-denso"]), "pele-de-musgo").state.player.block).toBe(jogar(fresh(), "pele-de-musgo").state.player.block + 3);
    const e = (ids: string[]) => jogar(fresh(ids), "escudo-de-espinhos").state.player.statuses["thorns"] ?? 0;
    expect(e(["espinhos-afiados"])).toBe(e([]) + 2);
  });

  it("Casca Antiga: começa o combate com 5 de bloqueio", () => {
    expect(fresh(["casca-antiga"]).player.block).toBe(fresh().player.block + 5);
  });

  it("Seiva Protetora: aliado com Provocação recebe 1 de dano a menos por golpe", () => {
    const perda = (ids: string[]) => {
      const s = fresh(ids, { allies: [ally(50, "guardiao-de-musgo")] });
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[1]!.hp = 0;
      const r = endTurn(C, s).state;
      return 14 - r.allies.find((a) => a.uid === 50)!.hp;
    };
    expect(perda(["seiva-protetora"])).toBe(perda([]) - 1);
  });

  it("Barreira Firme: a 1ª Barreira Viva de cada combate custa 1 a menos", () => {
    expect(() => jogar(fresh(), "barreira-viva", 1)).toThrow(EngineError);
    const a = jogar(fresh(["barreira-firme"]), "barreira-viva", 1).state;
    expect(a.player.block).toBeGreaterThan(0);
    expect(() => jogar({ ...a, hand: [] }, "barreira-viva", 1)).toThrow(EngineError);
  });

  it("Espinheiro: Raiz Espinhosa surge com +2 Espinhos", () => {
    const t = (ids: string[]) => { const s = fresh(ids); return novo(jogar(s, "brotar").state, s).thorns; };
    expect(t(["espinheiro"])).toBe(t([]) + 2);
  });

  it("Raízes Seguras: Raízes Profundas dá no mínimo 9 de bloqueio", () => {
    expect(jogar(fresh(), "raizes-profundas").state.player.block).toBe(6);
    expect(jogar(fresh(["raizes-seguras"]), "raizes-profundas").state.player.block).toBe(9);
    expect(jogar(fresh(["raizes-seguras"], { allies: [cog(50), cog(51), cog(52)] }), "raizes-profundas").state.player.block).toBe(18); // o mínimo não corta o que já passa
  });

  it("Simbiose Forte: a Simbiose dá +1 de bloqueio", () => {
    const b = (ids: string[]) => {
      const s = fresh(ids, { allies: [cog(50)] });
      s.player.statuses["symbiosis"] = 1;
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[0]!.alvoAliado = 50;
      s.enemies[1]!.hp = 0;
      return blocoEm(endTurn(C, s));
    };
    expect(b(["simbiose-forte"])).toBe(b([]) + 1);
  });

  it("Tronco Firme: o bloqueio dos 2 primeiros turnos não some no turno seguinte", () => {
    const t = (ids: string[]) => endTurn(C, jogar(fresh(ids), "barreira-viva").state).state.player.block;
    expect(t([])).toBe(0);
    expect(t(["tronco-firme"])).toBe(12);
    const calmo = (s: CombatState) => { s.enemies.forEach((e) => { e.nextAction = "defender"; }); return s; }; // inimigos não atacam, para o bloqueio não ser gasto
    const turno3 = (ids: string[]) => { let s = calmo(endTurn(C, jogar(fresh(ids), "casca").state).state); s = endTurn(C, jogar(s, "barreira-viva").state).state; return s.player.block; };
    expect(turno3(["tronco-firme"])).toBeGreaterThanOrEqual(12); // o do 2º turno também fica
    expect(turno3([])).toBe(0);
    const turno4 = (ids: string[]) => { let s = calmo(endTurn(C, jogar(fresh(ids), "casca").state).state); s = calmo(endTurn(C, jogar(s, "casca").state).state); s = endTurn(C, jogar(s, "barreira-viva").state).state; return s.player.block; };
    expect(turno4(["tronco-firme"])).toBe(0); // do 3º turno em diante, some normalmente
  });

  it("Retribuição: Espinhos que causam dano dão 1 de bloqueio", () => {
    const b = (ids: string[]) => {
      const s = fresh(ids, { allies: [ally(50, "raiz-espinhosa")] });
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[0]!.alvoAliado = 50;
      s.enemies[1]!.hp = 0;
      return blocoEm(endTurn(C, s));
    };
    expect(b(["retribuicao"])).toBe(b([]) + 1);
    const h = (ids: string[]) => {
      const s = fresh(ids);
      s.player.statuses["thorns"] = 2;
      s.enemies[0]!.nextAction = "golpe";
      s.enemies[1]!.hp = 0;
      return blocoEm(endTurn(C, s));
    };
    expect(h(["retribuicao"])).toBe(h([]) + 1);
  });

  it("Coração de Carvalho: até 5 de bloqueio passa para o turno seguinte", () => {
    const t = (ids: string[]) => endTurn(C, jogar(fresh(ids), "barreira-viva").state).state.player.block;
    expect(t([])).toBe(0);
    expect(t(["coracao-de-carvalho"])).toBe(5);
    expect(endTurn(C, jogar(fresh(["coracao-de-carvalho"]), "casca").state).state.player.block).toBe(Math.min(5, jogar(fresh(), "casca").state.player.block));
    expect(endTurn(C, fresh(["coracao-de-carvalho"])).state.player.block).toBe(0); // sem bloqueio, nada passa
  });
});

describe("talentos do Guardião: Raízes", () => {
  it("Cajado Firme: Golpe de Cajado causa +2 de dano", () => {
    const d = (ids: string[]) => 999 - jogar(fresh(ids), "golpe-de-cajado", 3, 0).state.enemies[0]!.hp;
    expect(d(["cajado-firme"])).toBe(d([]) + 2);
  });

  it("Lanças Profundas: Lanças de Raiz causa +2 de dano", () => {
    const d = (ids: string[]) => 999 - jogar(fresh(ids), "lancas-de-raiz", 3, 0).state.enemies[0]!.hp;
    expect(d(["lancas-profundas"])).toBe(d([]) + 2);
  });

  it("Chicote Longo: Chicote de Vinha causa +1 de dano por aliado", () => {
    const d = (ids: string[]) => 999 - jogar(fresh(ids, { allies: [cog(50), cog(51)] }), "chicote-de-vinha", 3, 0).state.enemies[0]!.hp;
    expect(d(["chicote-longo"])).toBe(d([]) + 2);
  });

  it("Terra Viva: a 1ª carta que aplica Enraizamento em cada combate compra 1 carta e dá 3 de bloqueio", () => {
    const n = (ids: string[]) => jogar(fresh(ids), "lancas-de-raiz", 3, 0).state.hand.length;
    expect(n(["terra-viva"])).toBe(n([]) + 1);
    const bl = (ids: string[]) => jogar(fresh(ids), "lancas-de-raiz", 3, 0).state.player.block;
    expect(bl(["terra-viva"])).toBe(bl([]) + 3);
    const a = jogar(fresh(["terra-viva"]), "lancas-de-raiz", 3, 0).state;
    const b = jogar({ ...a, hand: [] }, "lancas-de-raiz", 3, 0).state;
    expect(b.hand.length).toBe(0); // só a primeira
  });

  it("Chuva Densa: Chuva de Folhas causa +3 de dano", () => {
    const d = (ids: string[]) => 1998 - vidaInimigos(jogar(fresh(ids), "chuva-de-folhas").state);
    expect(d(["chuva-densa"])).toBe(d([]) + 6);
  });

  it("Esporos Densos: Esporos Paralisantes aplica +1 Fraco", () => {
    const f = (ids: string[]) => jogar(fresh(ids), "esporos-paralisantes").state.enemies[0]!.statuses["weak"] ?? 0;
    expect(f(["esporos-densos"])).toBe(f([]) + 1);
  });

  it("Ordem Feroz: na Ordem da Floresta os aliados atacam com +2 de ataque", () => {
    const d = (ids: string[]) => 1998 - vidaInimigos(jogar(fresh(ids, { allies: [cog(50), cog(51)] }), "ordem-da-floresta").state);
    expect(d(["ordem-feroz"])).toBe(d([]) + 4);
  });

  it("Raízes Famintas: inimigos enraizados recebem +1 de dano dos aliados", () => {
    const d = (ids: string[], enraizado: boolean) => {
      const s = fresh(ids, { allies: [cog(50), cog(51)] });
      if (enraizado) s.enemies[0]!.statuses["rooted"] = 1;
      return 1998 - vidaInimigos(jogar(s, "ordem-da-floresta").state);
    };
    expect(d(["raizes-famintas"], true)).toBe(d([], true) + 2); // +1 por aliado
    expect(d(["raizes-famintas"], false)).toBe(d([], false));
  });

  it("Vinha Cortante: Fúria da Floresta causa +2 de dano por aliado", () => {
    const d = (ids: string[]) => 999 - jogar(fresh(ids, { allies: [cog(50), cog(51)] }), "furia-da-floresta", 3, 0).state.enemies[0]!.hp;
    expect(d(["vinha-cortante"])).toBe(d([]) + 4);
  });

  it("Prisão Verde: Raízes Presas aplica +1 Enraizamento", () => {
    const r = (ids: string[]) => jogar(fresh(ids), "raizes-presas", 3, 0).state.enemies[0]!.statuses["rooted"] ?? 0;
    expect(r(["prisao-verde"])).toBe(r([]) + 1);
    expect(fresh(["prisao-verde"]).enemies.some((e) => e.statuses["rooted"])).toBe(false); // não enraíza no começo do combate
  });

  it("Grito da Mata: quando um inimigo morre, os aliados ganham +1 de ataque", () => {
    const a = (ids: string[]) => {
      const s = fresh(ids, { allies: [cog(50)] });
      s.enemies[0]!.hp = 1;
      return jogar(s, "golpe-de-cajado", 3, 0).state.allies[0]!.attack;
    };
    expect(a(["grito-da-mata"])).toBe(a([]) + 1);
  });

  it("Raiz do Mundo: sempre que você aplica Enraizamento a um inimigo, causa 3 de dano a ele", () => {
    const hp = (ids: string[]) => jogar(fresh(ids), "lancas-de-raiz", 3, 0).state.enemies[0]!;
    const com = hp(["raiz-do-mundo"]), sem = hp([]);
    expect(sem.hp - com.hp).toBe(3);
    expect(com.statuses["rooted"]).toBe(sem.statuses["rooted"]);
    // Sem Enraizamento aplicado (ou sem o talento), nada de dano extra; nada acontece no início do combate.
    const novo = createCombat(C, { seed: 5, character: GD, encounter: "dupla-de-goblins", modifiers: mods("raiz-do-mundo") }).state;
    expect(novo.enemies.every((e) => (e.statuses["rooted"] ?? 0) === 0)).toBe(true);
  });
});
