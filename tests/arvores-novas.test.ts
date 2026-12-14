// Árvores novas da Bruxa Astral, do Alquimista e do Espadachim: estrutura, migração, modificadores genéricos, cada gancho e as travas contra ciclo sem fim.
import { describe, expect, it } from "vitest";
import { activeModifiers, adotarArvores, createCombat, createProfile, endTurn, playCard, talentPoints, talentsOf, treeOf, treeViolation, type CombatState, type Modifier, type Profile } from "../src/engine";
import { CHEIA, CRESCENTE, MINGUANTE } from "../src/engine/lua";
import { content as C } from "../src/data";
import { perfilDeProgressao } from "../src/tools/realista";
import { withHand } from "./helpers";

const AQ = "alquimista", ES = "espadachim", BA = "bruxa_astral";
const total = C.progression.levelXp.reduce((a, b) => a + b, 0);
const tal = (id: string) => C.progression.talents.find((t) => t.id === id)!;
const mods = (ch: string, ids: string[]): Modifier[] => {
  const p: Profile = createProfile();
  p.xp[ch] = total;
  p.talents[ch] = Object.fromEntries(ids.map((id) => [id, tal(id).costs.length]));
  return activeModifiers(C, p, ch);
};
function fresh(ch: string, ids: string[] = [], relics: string[] = []): CombatState {
  const s = createCombat(C, { seed: 5, character: ch, encounter: "dupla-de-goblins", relics, modifiers: mods(ch, ids) }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = "defender"; });
  return s;
}
const alvo = (carta: string) => (C.cards[carta]!.target === "enemy" ? 0 : undefined);
const jogar = (s: CombatState, carta: string, energia = 10) => playCard(C, withHand(s, [carta], energia), 0, alvo(carta));
const blocoEm = (r: { events: { type: string; target?: unknown; amount?: number }[] }) =>
  r.events.filter((e) => e.type === "block" && e.target === "player").reduce((a, e) => a + (e.amount ?? 0), 0);
const dano = (s: CombatState, i = 0) => 999 - s.enemies[i]!.hp;
/** Só o inimigo 0 age, com um golpe. */
const golpe = (s: CombatState) => { s.enemies[0]!.nextAction = "golpe"; s.enemies[1]!.hp = 0; return s; };
const danoNoHeroi = (r: { events: { type: string; target?: unknown; amount?: number }[] }) =>
  r.events.filter((e) => e.type === "damage" && e.target === "player").reduce((a, e) => a + (e.amount ?? 0), 0);

describe("estrutura das 3 árvores novas", () => {
  for (const ch of [AQ, ES, BA]) {
    it(ch + ": 38 talentos, 97 pontos, 1/2/2/2/2/2/1 nós por andar, custos [1,2,2,3,3,3,4]", () => {
      const lista = talentsOf(C, ch);
      expect(lista).toHaveLength(38);
      expect(lista.reduce((n, t) => n + t.costs.reduce((a, b) => a + b, 0), 0)).toBe(97);
      const arvore = treeOf(C, ch)!;
      expect(arvore.floorCosts).toEqual([1, 2, 2, 3, 3, 3, 4]);
      for (const b of arvore.branches) {
        const nos = [1, 2, 3, 4, 5, 6, 7].map((f) => lista.filter((t) => t.branch === b.id && t.floor === f));
        expect(nos.map((x) => x.length)).toEqual([1, 2, 2, 2, 2, 2, 1]);
        nos.forEach((x, i) => x.forEach((t) => expect(t.costs).toEqual([arvore.floorCosts[i]]))); 
      }
      expect(lista.filter((t) => t.branch === "tronco").map((t) => t.costs.length).sort()).toEqual([1, 3]);
    });
    it(ch + ": os perfis 'quarto' (6 pontos), 'metade' (12 pontos) e 'máximo' (25 pontos) obedecem à árvore", () => {
      for (const [perfil, pontos] of [["quarto", 6], ["metade", 12], ["maximo", 25]] as const) {
        const p = perfilDeProgressao(C, ch, perfil, "especialista");
        expect(talentPoints(C, p, ch).spent).toBeGreaterThanOrEqual(pontos - 2);
        expect(talentPoints(C, p, ch).earned).toBe(pontos);
        expect(treeViolation(C, p, ch)).toBeNull();
      }
    });
  }
  it("um perfil com os 6 talentos antigos ganha os pontos de volta e a árvore fica adotada", () => {
    const p = createProfile();
    p.xp[AQ] = 2000;
    p.talents[AQ] = { "pele-curtida": 2, "cinto-extra": 1, "mira-firme": 1 };
    const novo = adotarArvores(C, p);
    expect(novo.talents[AQ]).toBeUndefined();
    expect(novo.xp[AQ]).toBe(2000);
    expect(novo.arvores).toContain(AQ);
    expect(talentPoints(C, novo, AQ).spent).toBe(0);
    expect(adotarArvores(C, novo)).toBe(novo); // rodar de novo não faz nada
  });
});

describe("modificadores genéricos", () => {
  it("cardCost: Toxina Paciente deixa a Toxina Lenta de graça; Receita Guardada só na 1ª Poção do combate", () => {
    expect(() => jogar(fresh(AQ), "toxina-lenta", 0)).toThrow();
    expect(() => jogar(fresh(AQ, ["aq-toxina-paciente"]), "toxina-lenta", 0)).not.toThrow();
    const a = jogar(fresh(AQ, ["aq-receita-guardada"]), "frasco-arremessado", 0).state;
    expect(() => jogar({ ...a, hand: [] }, "frasco-arremessado", 0)).toThrow();
  });
  it("cardCost com fase: Supernova Pronta só na Lua Cheia", () => {
    const s = fresh(BA, ["ba-supernova-pronta"]);
    s.fase = CHEIA;
    expect(() => jogar(s, "supernova", 1)).not.toThrow();
    const t = fresh(BA, ["ba-supernova-pronta"]);
    t.fase = CRESCENTE;
    expect(() => jogar(t, "supernova", 1)).toThrow();
  });
  it("conditionShift: Volátil Precoce, Reflexo Atento, Dança Afiada e Fenda Afiada", () => {
    const faisca = (ids: string[]) => { const s = fresh(AQ, ids); s.instabilidade = 2; return dano(jogar(s, "po-de-faisca").state, 1); };
    expect(faisca([])).toBe(0);
    expect(faisca(["aq-volatil-precoce"])).toBeGreaterThan(0);
    const reflexo = (ids: string[]) => { const s = fresh(ES, ids); s.combo = 2; return jogar(s, "reflexo").state.hand.length; };
    expect(reflexo(["es-reflexo-atento"])).toBe(reflexo([]) + 1);
    const danca = (ids: string[]) => { const s = fresh(ES, ids); s.combo = 2; return dano(jogar(s, "danca-das-laminas").state); };
    expect(danca(["es-danca-afiada"])).toBe(2 * danca([]));
    const corte = (ids: string[]) => { const s = fresh(ES, ids); s.player.statuses["arcaneCharge"] = 2; return s; };
    expect(() => jogar(corte([]), "corte-dimensional", 1)).toThrow();
    expect(() => jogar(corte(["es-fenda-afiada"]), "corte-dimensional", 1)).not.toThrow();
  });
  it("cardPerPoint: Finalizador Afiado (4 por Combo), Estabilizar Seguro (5 por ponto), Detonador Afiado (4 por ponto)", () => {
    const fin = (ids: string[]) => { const s = fresh(ES, ids); s.combo = 3; return dano(jogar(s, "finalizador").state); };
    expect(fin(["es-finalizador-afiado"])).toBe(fin([]) + 3);
    const est = (ids: string[]) => { const s = fresh(AQ, ids); s.instabilidade = 3; return blocoEm(jogar(s, "estabilizar")); };
    expect(est(["aq-estabilizar-seguro"])).toBe(est([]) + 3);
    const det = (ids: string[]) => { const s = fresh(AQ, ids); s.instabilidade = 2; return dano(jogar(s, "detonador").state, 1); };
    expect(det(["aq-detonador-afiado"])).toBe(det([]) + 2);
  });
  it("combatStatus: Faísca Inicial começa o combate com 1 de Carga Arcana", () => {
    expect(fresh(ES).player.statuses["arcaneCharge"] ?? 0).toBe(0);
    expect(fresh(ES, ["es-faisca-inicial"]).player.statuses["arcaneCharge"]).toBe(1);
  });
});

describe("Alquimista", () => {
  it("Miasma: a 1ª carta de Veneno do turno aplica +1 (só a 1ª)", () => {
    const a = jogar(fresh(AQ, ["aq-miasma"]), "gota-acida").state;
    const base = jogar(fresh(AQ), "gota-acida").state.enemies[0]!.statuses["poison"]!;
    expect(a.enemies[0]!.statuses["poison"]).toBe(base + 1);
    const b = jogar({ ...a, hand: [] }, "gota-acida").state;
    expect(b.enemies[0]!.statuses["poison"]).toBe(base + 1 + base);
  });
  it("Detonação Forte (+3), Laboratório Seguro (6 de bloqueio, 1 vez por combate) e Resíduo Instável", () => {
    const det = (ids: string[]) => { const s = fresh(AQ, ids); s.instabilidade = 4; return jogar(s, "frasco-arremessado"); };
    expect(dano(det(["aq-detonacao-forte"]).state, 1)).toBe(dano(det([]).state, 1) + 3);
    const lab = det(["aq-laboratorio-seguro"]);
    expect(blocoEm(lab)).toBe(6);
    const s2 = { ...lab.state, hand: [] }; s2.instabilidade = 4;
    expect(blocoEm(jogar(s2, "frasco-arremessado"))).toBe(0);
    expect(det([]).state.instabilidade).toBe(0);
    expect(det(["aq-residuo-instavel"]).state.instabilidade).toBe(1);
  });
  it("Fórmula Mestra: a 1ª Detonação do turno compra 1; só a 1ª do combate dá energia", () => {
    const s = fresh(AQ, ["aq-formula-mestra"]); s.instabilidade = 4;
    const a = jogar(s, "frasco-arremessado", 3).state;
    expect(a.player.energy).toBe(3);
    const b0 = { ...a, hand: [] }; b0.instabilidade = 4; b0.player.energy = 3;
    const b = playCard(C, withHand(b0, ["frasco-arremessado"], 3), 0, 0).state;
    expect(b.player.energy).toBe(2);
  });
  it("Reação Controlada: ao Detonar cura 2 (1 vez por combate)", () => {
    const s = fresh(AQ, ["aq-reacao-controlada"]); s.instabilidade = 4; s.player.hp = 50;
    expect(jogar(s, "frasco-arremessado").state.player.hp).toBe(52);
  });
  it("Antídoto: no fim do turno, 1 de bloqueio se algum inimigo tem Veneno", () => {
    const fim = (ids: string[]) => { const s = fresh(AQ, ids); s.enemies.forEach((e) => { e.statuses["poison"] = 5; }); return blocoEm(endTurn(C, s)); };
    expect(fim(["aq-antidoto"])).toBe(fim([]) + 1);
  });
  it("Febre: o inimigo com 8+ de Veneno causa 1 a menos por golpe", () => {
    const perda = (ids: string[]) => { const s = golpe(fresh(AQ, ids)); s.enemies[0]!.statuses["poison"] = 9; return danoNoHeroi(endTurn(C, s)); };
    expect(perda(["aq-febre"])).toBe(perda([]) - 1);
  });
  it("Contágio Tóxico: ao morrer com Veneno passa metade dele, até 10", () => {
    const s = fresh(AQ, ["aq-contagio-toxico"]);
    s.enemies[0]!.hp = 1; s.enemies[0]!.statuses["poison"] = 40;
    expect(jogar(s, "frasco-arremessado").state.enemies[1]!.statuses["poison"]).toBe(10);
  });
  it("Ferida Química: +1 de dano contra inimigo com Veneno", () => {
    const d = (ids: string[]) => { const s = fresh(AQ, ids); s.enemies[0]!.statuses["poison"] = 3; return dano(jogar(s, "frasco-arremessado").state); };
    expect(d(["aq-ferida-quimica"])).toBe(d([]) + 1);
  });
  it("Mão Leve: a 1ª Poção do turno dá 2 de bloqueio (só a 1ª)", () => {
    const a = jogar(fresh(AQ, ["aq-mao-leve"]), "frasco-arremessado");
    expect(blocoEm(a)).toBe(2);
    expect(blocoEm(jogar({ ...a.state, hand: [] }, "frasco-arremessado"))).toBe(0);
  });
  it("Mestre Boticário: +3 uma vez só, mesmo com o Catalisador dobrando a Poção", () => {
    const d = (ids: string[]) => { const s = fresh(AQ, ids); s.player.statuses["catalyst"] = 1; return dano(jogar(s, "frasco-arremessado").state); };
    expect(d(["aq-mestre-boticario"])).toBe(d([]) + 2);
  });
  it("Bolsa de Ervas: cura 3 ao vencer o combate", () => {
    const fim = (ids: string[]) => { const s = fresh(AQ, ids); s.enemies.forEach((e) => { e.hp = 1; }); s.player.hp = 50; return jogar(s, "garrafa-incendiaria").state.player.hp; };
    expect(fim(["aq-bolsa-de-ervas"])).toBe(fim([]) + 2);
  });
  it("trava: Destilação Rápida soma Instabilidade, mas Destilar continua comprando só 1", () => {
    const a = jogar(fresh(AQ, ["aq-destilacao-rapida"]), "destilar");
    const b = jogar(fresh(AQ), "destilar");
    expect(a.state.instabilidade).toBe((b.state.instabilidade ?? 0) + 1);
    expect(a.state.hand.length).toBe(b.state.hand.length);
  });
});

describe("Espadachim", () => {
  it("Embalo: começa cada turno com 1 de Combo", () => {
    const t2 = endTurn(C, fresh(ES, ["es-embalo"])).state;
    expect(t2.combo).toBe(1); // turno 2
    expect(endTurn(C, { ...t2, combo: 0 }).state.combo).toBe(1); // turno 3
    expect(endTurn(C, fresh(ES)).state.combo).toBe(0);
  });
  it("Corrente de Golpes: ao chegar a 7 de Combo compra 1 (1 vez por turno)", () => {
    const mao = (ids: string[]) => { const s = fresh(ES, ids); s.combo = 6; return jogar(s, "estocada-rapida").state.hand.length; };
    expect(mao(["es-corrente-de-golpes"])).toBe(mao([]) + 1);
  });
  it("Guarda Fluida: no fim do turno, bloqueio igual ao Combo (até 2); Vigília: 4 sem atacar", () => {
    const fim = (ids: string[], combo: number) => { const s = fresh(ES, ids); s.combo = combo; return blocoEm(endTurn(C, s)); };
    expect(fim(["es-guarda-fluida"], 1)).toBe(fim([], 1) + 1);
    expect(fim(["es-guarda-fluida"], 9)).toBe(fim([], 9) + 2);
    expect(fim(["es-vigilia"], 0)).toBe(fim([], 0) + 3);
  });
  it("Golpe de Mestre: com Combo 5 (contando esta carta) cada golpe causa +6", () => {
    const d = (ids: string[], combo: number) => { const s = fresh(ES, ids); s.combo = combo; return dano(jogar(s, "estocada-rapida").state); };
    expect(d(["es-golpe-de-mestre"], 4)).toBe(d([], 4) + 6);
    expect(d(["es-golpe-de-mestre"], 2)).toBe(d([], 2));
  });
  it("Postura de Duelo (+2 com 15 de bloqueio) e Lâmina Defensiva (1 de bloqueio por ataque, até 3)", () => {
    const d = (ids: string[]) => { const s = fresh(ES, ids); s.player.block = 15; return dano(jogar(s, "estocada-rapida").state); };
    expect(d(["es-postura-de-duelo"])).toBe(d([]) + 2);
    let s = withHand(fresh(ES, ["es-lamina-defensiva"]), Array(5).fill("estocada-rapida"), 0);
    for (let i = 0; i < 5; i++) s = playCard(C, s, 0, 0).state;
    expect(s.player.block).toBe(3);
  });
  it("Fluxo Arcano: o 1º ataque do turno dá 1 de Carga (só o 1º)", () => {
    let s = withHand(fresh(ES, ["es-fluxo-arcano"]), ["estocada-rapida", "estocada-rapida"], 0);
    s = playCard(C, s, 0, 0).state;
    s = playCard(C, s, 0, 0).state;
    expect(s.player.statuses["arcaneCharge"]).toBe(1);
  });
  it("Descarga Segura (bloqueio pela Carga gasta) e Reserva Arcana (3 de bloqueio com 5+ de Carga)", () => {
    const s = fresh(ES, ["es-descarga-segura"]); s.player.statuses["arcaneCharge"] = 5;
    expect(blocoEm(jogar(s, "descarga-arcana"))).toBe(5);
    const r = fresh(ES, ["es-reserva-arcana"]); r.player.statuses["arcaneCharge"] = 5;
    expect(endTurn(C, r).state.player.block).toBe(3);
  });
  it("Aparar, Riposta, Guarda Ativa, Guarda Eterna e Contra-Ataque Duro", () => {
    const perda = (ids: string[]) => danoNoHeroi(endTurn(C, golpe(fresh(ES, ids))));
    expect(perda(["es-aparar"])).toBe(perda([]) - 1);
    const rip = golpe(fresh(ES, ["es-riposta"])); rip.player.block = 10;
    expect(dano(endTurn(C, rip).state)).toBe(2);
    const a = jogar(fresh(ES, ["es-guarda-ativa"]), "guarda");
    expect(blocoEm(a)).toBe(blocoEm(jogar(fresh(ES), "guarda")) + 2);
    expect(blocoEm(jogar({ ...a.state, hand: [] }, "guarda"))).toBe(blocoEm(jogar(fresh(ES), "guarda")));
    const g = fresh(ES, ["es-guarda-eterna"]); g.player.block = 12;
    expect(endTurn(C, g).state.player.block).toBe(2);
    const ret = (ids: string[]) => jogar(fresh(ES, ids), "contra-ataque").state.player.statuses["retaliate"];
    expect(ret(["es-contra-ataque-duro"])).toBe(ret([])! + 3);
  });
});

describe("Bruxa Astral", () => {
  it("Maré Lunar: vários avanços no mesmo turno dão o bloqueio da Maré em cada um (sem teto)", () => {
    const tres = (ids: string[]) => {
      let s = withHand(fresh(BA, ids), ["fulgor", "fulgor", "fulgor", "fulgor"], 0);
      s.player.statuses["lunarTide"] = 1;
      const blocos: number[] = [];
      for (let i = 0; i < 4; i++) { const r = playCard(C, s, 0); blocos.push(blocoEm(r)); s = r.state; }
      return blocos;
    };
    const fulgor = blocoEm(jogar(fresh(BA), "fulgor"));
    expect(tres([])).toEqual([fulgor + 2, fulgor + 2, fulgor + 2, fulgor + 2]);
    expect(tres(["ba-mare-lunar-forte"])).toEqual([fulgor + 3, fulgor + 3, fulgor + 3, fulgor + 3]);
  });
  it("Lua Nascente: ao entrar na Crescente ganha 1 de energia, no máximo 1 vez por turno mesmo dando a volta", () => {
    let s = withHand(fresh(BA, ["ba-lua-nascente"]), ["fulgor", "fulgor", "fulgor", "fulgor"], 0);
    s.fase = MINGUANTE;
    s = playCard(C, s, 0).state;
    expect(s.fase).toBe(CRESCENTE);
    expect(s.player.energy).toBe(1);
    for (let i = 0; i < 3; i++) s = playCard(C, s, 0).state;
    expect(s.fase).toBe(CRESCENTE);
    expect(s.player.energy).toBe(1);
  });
  it("Plenilúnio: contra elite e chefe, na Lua Cheia cada golpe soma 4 (em vez de 3)", () => {
    const d = (ids: string[], kind: "normal" | "elite") => { const s = fresh(BA, ids); s.fase = CHEIA; s.kind = kind; return dano(jogar(s, "projetil-estelar").state); };
    expect(d(["ba-plenilunio"], "elite")).toBe(d([], "elite") + 1);
    expect(d(["ba-plenilunio"], "normal")).toBe(d([], "normal"));
  });
  it("Maré Cheia, Lua de Sangue e Mestra Pronta: ao entrar na Lua Cheia", () => {
    const entra = (ids: string[], mestra = false) => { const s = fresh(BA, ids); s.fase = CRESCENTE; if (mestra) s.player.statuses["cosmosMaster"] = 1; return jogar(s, "fulgor"); };
    expect(blocoEm(entra(["ba-mare-cheia"]))).toBe(blocoEm(entra([])) + 4);
    expect(dano(entra(["ba-lua-de-sangue"]).state, 1)).toBe(3);
    expect(dano(entra(["ba-mestra-pronta"], true).state, 1)).toBe(dano(entra([], true).state, 1) + 3);
  });
  it("Brilho Persistente: contra elite e chefe, a 1ª vez que sairia sozinha da Lua Cheia, a fase fica", () => {
    const n = fresh(BA, ["ba-brilho-persistente"]); n.fase = CHEIA; n.kind = "normal";
    expect(endTurn(C, n).state.fase).toBe(MINGUANTE); // luta comum: sai normalmente
    const s = fresh(BA, ["ba-brilho-persistente"]); s.fase = CHEIA; s.kind = "elite";
    const a = endTurn(C, s).state;
    expect(a.fase).toBe(CHEIA);
    expect(endTurn(C, a).state.fase).toBe(MINGUANTE);
  });
  it("Minguante Firme (8 de bloqueio) e Noite Eterna (o bônus também na Crescente)", () => {
    const fim = (ids: string[], fase: number) => { const s = fresh(BA, ids); s.fase = fase; return blocoEm(endTurn(C, s)); };
    expect(fim(["ba-minguante-firme"], MINGUANTE)).toBe(fim([], MINGUANTE) + 3);
    expect(fim(["ba-noite-eterna"], CRESCENTE)).toBe(fim([], CRESCENTE) + 5);
  });
  it("Sombra Lunar: na Minguante o 1º golpe do turno inimigo causa 3 a menos", () => {
    const perda = (ids: string[]) => { const s = golpe(fresh(BA, ids)); s.fase = MINGUANTE; return danoNoHeroi(endTurn(C, s)); };
    expect(perda(["ba-sombra-lunar"])).toBe(perda([]) - 3);
  });
  it("Véu da Noite: na Minguante até 6 de bloqueio passa para o turno seguinte", () => {
    const s = fresh(BA, ["ba-veu-da-noite"]); s.fase = MINGUANTE; s.player.block = 20;
    expect(endTurn(C, s).state.player.block).toBe(6);
  });
  it("Primeira Luz (+1 carta no turno 1) e Céu Limpo (na Crescente, 1ª carta de custo 0 dá 3 de bloqueio)", () => {
    expect(fresh(BA, ["ba-primeira-luz"]).hand.length).toBe(fresh(BA).hand.length + 1);
    const ceu = (ids: string[]) => { const s = fresh(BA, ids); s.fase = CRESCENTE; return blocoEm(jogar(s, "fulgor")); };
    expect(ceu(["ba-ceu-limpo"])).toBe(ceu([]) + 3);
  });
});
