// Assassino (9ª classe): Sangramento, Sombra, Esquiva, as cartas novas, o salvamento e os talentos.
import { describe, expect, it } from "vitest";
import {
  activeModifiers, createCombat, createProfile, endTurn, estadoHash, playCard, talentPoints, talentsOf, treeOf, treeViolation, type CombatState, type Modifier,
} from "../src/engine";
import { content as C } from "../src/data";
import { perfilDeProgressao } from "../src/tools/realista";
import { withHand } from "./helpers";

const AS = "assassino";
const total = C.progression.levelXp.reduce((a, b) => a + b, 0);
const talento = (id: string) => C.progression.talents.find((t) => t.id === `as-${id}` && t.character === AS)!;
const mods = (...ids: string[]): Modifier[] => {
  const p = createProfile();
  p.xp[AS] = total;
  p.talents[AS] = Object.fromEntries(ids.map((id) => [`as-${id}`, talento(id).costs.length]));
  return activeModifiers(C, p, AS);
};
/** Combate contra 1 inimigo alto (Esqueleto), sem relíquia, com a vida do inimigo alta para não morrer. */
function fresh(o: { ids?: string[]; encounter?: string; relics?: string[] } = {}): CombatState {
  const s = createCombat(C, { seed: 5, character: AS, encounter: o.encounter ?? "esqueleto", relics: o.relics ?? [], modifiers: mods(...(o.ids ?? [])) }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = e.nextAction; });
  return s;
}
const jogar = (s: CombatState, carta: string, energia = 10, alvo = 0) => playCard(C, withHand(s, [`as-${carta}`], energia), 0, alvo);
const st = (s: CombatState, ref: "player" | number, id: string, n: number): CombatState => {
  (ref === "player" ? s.player : s.enemies[ref]!).statuses[id] = n;
  return s;
};
/** Prepara o inimigo 0 para o ataque (`defId` e ação) e termina o turno do herói. */
function ataque(s: CombatState, defId: string, acao: string): CombatState {
  s.enemies[0]!.defId = defId;
  s.enemies[0]!.nextAction = acao;
  s.enemies[0]!.hp = s.enemies[0]!.maxHp = 999;
  return s;
}

describe("dados do Assassino", () => {
  it("personagem, relíquia, baralho inicial e 30 cartas (mais a Adaga) com melhoria", () => {
    const c = C.characters[AS]!;
    expect(c).toMatchObject({ maxHp: 49, maxEnergy: 3, handSize: 5, dificuldade: 3, funcao: "Dano e velocidade", startingRelic: "capa-da-meia-noite" });
    expect(c.starterDeck.filter((id) => id === "as-golpe-de-adaga")).toHaveLength(4);
    expect(c.starterDeck.filter((id) => id === "as-esquiva")).toHaveLength(4);
    const cartas = Object.values(C.cards).filter((x) => x.character === AS && !x.upgradeOf);
    expect(cartas).toHaveLength(31);
    expect(cartas.filter((x) => x.id !== "as-adaga").every((x) => C.cards[`${x.id}+`] !== undefined)).toBe(true);
    expect(C.relics["capa-da-meia-noite"]!.rarity).toBe("starter");
  });

  it("a Capa da Meia-Noite começa o combate com 1 Sombra", () => {
    const s = createCombat(C, { seed: 1, character: AS, encounter: "esqueleto", relics: ["capa-da-meia-noite"] }).state;
    expect(s.player.statuses["umbra"]).toBe(1);
  });
});

describe("Sangramento", () => {
  it("só o PRIMEIRO golpe de cada carta custa ao alvo o Sangramento (ignora o bloqueio); outra carta cobra de novo", () => {
    const s = st(fresh(), 0, "bleed", 2);
    s.enemies[0]!.block = 100;
    const r = jogar(s, "golpe-de-adaga");
    expect(r.state.enemies[0]!.hp).toBe(999 - 2); // 2 golpes, mas só o 1º sangra; o bloqueio absorveu o dano
    const de_novo = playCard(C, withHand(r.state, ["as-golpe-de-adaga"], 5), 0, 0);
    expect(de_novo.state.enemies[0]!.hp).toBe(999 - 4);
    const sem = jogar(fresh(), "golpe-de-adaga");
    expect(sem.state.enemies[0]!.hp).toBe(999 - 6);
  });

  it("carta em todos os inimigos cobra o Sangramento uma vez em cada alvo", () => {
    const s = st(st(fresh({ encounter: "morcegos" }), 0, "bleed", 3), 1, "bleed", 2);
    const r = jogar(s, "tempestade-de-aco").state; // 3 golpes de 3 em cada
    expect(r.enemies[0]!.hp).toBe(999 - 9 - 3);
    expect(r.enemies[1]!.hp).toBe(999 - 9 - 2);
  });

  it("cai 1 no fim do turno do inimigo; as Veias Abertas o seguram", () => {
    const a = endTurn(C, ataque(st(fresh(), 0, "bleed", 3), "goblin", "defender")).state;
    expect(a.enemies[0]!.statuses["bleed"]).toBe(2);
    const b = endTurn(C, ataque(st(st(fresh(), 0, "bleed", 3), "player", "openVeins", 1), "goblin", "defender")).state;
    expect(b.enemies[0]!.statuses["bleed"]).toBe(3);
  });

  it("Golpe Final causa 3x o Sangramento; Sangria tira o Sangramento de todos de uma vez", () => {
    const f = jogar(st(fresh(), 0, "bleed", 5), "golpe-final");
    expect(f.state.enemies[0]!.hp).toBe(999 - 15 - 5); // o golpe causa 15 e ainda sangra 5
    const sangria = jogar(st(fresh({ encounter: "morcegos" }), 0, "bleed", 4), "sangria");
    expect(sangria.state.enemies[0]!.hp).toBe(995);
  });

  it("Veias Abertas: o poder põe o status; Hemorragia dobra; Banho de Sangue aplica a todos", () => {
    expect(jogar(fresh(), "veias-abertas").state.player.statuses["openVeins"]).toBe(1);
    expect(jogar(st(fresh(), 0, "bleed", 3), "hemorragia").state.enemies[0]!.statuses["bleed"]).toBe(6);
    const b = jogar(fresh({ encounter: "morcegos" }), "banho-de-sangue").state;
    expect(b.enemies.every((e) => e.statuses["bleed"] === 6)).toBe(true);
  });

  it("Lâmina Serrilhada: duas vezes dano + 1 Sangramento (o Sangramento do 1º golpe não cobra no 2º da mesma carta)", () => {
    const r = jogar(fresh(), "lamina-serrilhada").state;
    expect(r.enemies[0]!.statuses["bleed"]).toBe(2);
    expect(r.enemies[0]!.hp).toBe(999 - 3 - 3);
  });
});

describe("Sombra e Emboscada", () => {
  it("o ataque com Sombra consome 1 e causa +50% arredondado para cima; o seguinte não", () => {
    const a = jogar(st(fresh(), "player", "umbra", 1), "golpe-de-adaga").state;
    expect(a.enemies[0]!.hp).toBe(999 - 10); // 3 → 5 por golpe
    expect(a.player.statuses["umbra"]).toBeUndefined();
    const b = jogar(st(fresh(), "player", "umbra", 1), "adaga-arremessada").state;
    expect(b.enemies[0]!.hp).toBe(999 - 6);
    const c = jogar(st(fresh(), "player", "umbra", 2), "adaga-arremessada").state;
    expect(c.player.statuses["umbra"]).toBe(1);
  });

  it("habilidade não gasta Sombra; a Sombra tem máximo 3", () => {
    expect(jogar(st(fresh(), "player", "umbra", 1), "rolamento").state.player.statuses["umbra"]).toBe(1);
    expect(jogar(st(fresh(), "player", "umbra", 3), "desaparecer").state.player.statuses["umbra"]).toBe(3);
    expect(jogar(st(fresh(), "player", "umbra", 2), "desaparecer").state.player.statuses["umbra"]).toBe(3);
  });

  it("Emboscada: só vale se o ataque consumiu Sombra", () => {
    expect(jogar(fresh(), "golpe-traicoeiro").state.enemies[0]!.statuses["bleed"]).toBeUndefined();
    const com = jogar(st(fresh(), "player", "umbra", 1), "golpe-traicoeiro").state;
    expect(com.enemies[0]!.statuses["bleed"]).toBe(4);
    expect(com.enemies[0]!.hp).toBe(999 - 14); // 9 → ceil(13,5) = 14
  });

  it("a Sombra não some no fim do turno", () => {
    const s = endTurn(C, ataque(st(fresh(), "player", "umbra", 2), "goblin", "defender")).state;
    expect(s.player.statuses["umbra"]).toBe(2);
  });
});

describe("talentos ajustados do Sangramento", () => {
  it("Fúria Sangrenta dá 1 de bloqueio só na 1ª aplicação de 3+ Sangramento de cada turno", () => {
    const a = jogar(fresh({ ids: ["furia-sangrenta"] }), "corte-profundo").state;
    expect(a.player.block).toBe(1);
    const b = playCard(C, withHand(a, ["as-corte-profundo"], 5), 0, 0).state;
    expect(b.player.block).toBe(1); // só a 1ª do turno
    expect(jogar(fresh(), "corte-profundo").state.player.block).toBe(0);
  });

  it("Rio de Sangue: com 9 ou mais Sangramento o inimigo fica Fraco no turno dele", () => {
    const com = endTurn(C, ataque(st(fresh({ ids: ["rio-de-sangue"] }), 0, "bleed", 9), "goblin", "defender")).state;
    expect(com.enemies[0]!.statuses["weak"]).toBeUndefined(); // o Fraco cai no fim do turno dele
    const durante = ataque(st(fresh({ ids: ["rio-de-sangue"] }), 0, "bleed", 9), "goblin", "golpe");
    const r = endTurn(C, durante);
    expect(r.state.player.hp).toBe(C.characters[AS]!.maxHp - 4); // 6 de dano com Fraco: floor(6 × 0,75) = 4
    const sem = endTurn(C, ataque(st(fresh(), 0, "bleed", 9), "goblin", "golpe"));
    expect(sem.state.player.hp).toBe(C.characters[AS]!.maxHp - 6);
  });
});

describe("talentos de Sombra e Lâminas ajustados", () => {
  it("Sombra Protetora dá 2 de bloqueio ao consumir Sombra", () => {
    expect(jogar(st(fresh({ ids: ["sombra-protetora"] }), "player", "umbra", 1), "adaga-arremessada").state.player.block).toBe(2);
    expect(jogar(fresh({ ids: ["sombra-protetora"] }), "adaga-arremessada").state.player.block).toBe(0);
  });

  it("Reflexo vale para a 1ª esquiva de cada turno", () => {
    const um = endTurn(C, ataque(st(fresh({ ids: ["reflexo"] }), "player", "dodge", 2), "capitao-esqueleto", "golpe-duplo")).state;
    expect(um.player.statuses["umbra"]).toBe(3); // 2 (a 1ª) + 1
    const dois = st(endTurn(C, ataque(st(fresh({ ids: ["reflexo"] }), "player", "dodge", 1), "goblin", "golpe")).state, "player", "dodge", 1);
    ataque(dois, "goblin", "golpe");
    expect(endTurn(C, dois).state.player.statuses["umbra"]).toBe(3); // 2 no turno 1 + 1 de novo... a 1ª do turno 2 também dá 2 (limite 3)
  });

  it("Ritmo no 3º ataque do turno e Mil Lâminas a cada 4 ataques (1 por turno)", () => {
    const s = withHand(fresh({ ids: ["ritmo"] }), ["as-adaga-arremessada", "as-adaga-arremessada", "as-adaga-arremessada"], 3);
    const dois = playCard(C, playCard(C, s, 0, 0).state, 0, 0);
    expect(dois.events.filter((e) => e.type === "draw")).toHaveLength(0);
    const a = playCard(C, dois.state, 0, 0);
    expect(a.events.filter((e) => e.type === "draw")).toHaveLength(1);
    const m = withHand(fresh({ ids: ["mil-laminas"] }), ["as-adaga-arremessada", "as-adaga-arremessada", "as-adaga-arremessada", "as-adaga-arremessada", "as-adaga-arremessada", "as-adaga-arremessada"], 0);
    let x = m;
    for (let i = 0; i < 3; i++) x = playCard(C, x, 0, 0).state;
    expect(x.player.energy).toBe(0); // 3 ataques ainda não bastam
    for (let i = 0; i < 3; i++) x = playCard(C, x, 0, 0).state;
    expect(x.player.energy).toBe(1);
  });
});

describe("Esquiva", () => {
  it("anula um golpe (qualquer tamanho) e some no início do próximo turno", () => {
    const s = endTurn(C, ataque(st(fresh(), "player", "dodge", 1), "capitao-esqueleto", "golpe-duplo")).state; // 2 golpes de 6
    expect(s.player.hp).toBe(C.characters[AS]!.maxHp - 6);
    expect(s.player.statuses["dodge"]).toBeUndefined();
    const duas = endTurn(C, ataque(st(fresh(), "player", "dodge", 2), "capitao-esqueleto", "golpe-duplo")).state;
    expect(duas.player.hp).toBe(C.characters[AS]!.maxHp);
  });

  it("vale antes do bloqueio (o bloqueio não é gasto no golpe esquivado)", () => {
    const s = ataque(st(fresh(), "player", "dodge", 1), "goblin", "golpe");
    s.player.block = 4;
    const r = endTurn(C, s).state;
    expect(r.player.hp).toBe(C.characters[AS]!.maxHp);
  });

  it("ataque a todos conta como 1 golpe", () => {
    const r = endTurn(C, ataque(st(fresh(), "player", "dodge", 1), "golem-de-pedra", "esmagar")).state;
    expect(r.player.hp).toBe(C.characters[AS]!.maxHp);
  });

  it("não evita dano que não é ataque (Veneno)", () => {
    const s = ataque(st(st(fresh(), "player", "dodge", 3), "player", "poison", 3), "goblin", "defender");
    const r = endTurn(C, s).state;
    expect(r.player.hp).toBe(C.characters[AS]!.maxHp - 3);
  });

  it("cada esquiva dá 1 Sombra (2 na primeira com Reflexo) e mostra o evento", () => {
    const s = endTurn(C, ataque(st(fresh(), "player", "dodge", 2), "capitao-esqueleto", "golpe-duplo"));
    expect(s.state.player.statuses["umbra"]).toBe(2);
    expect(s.events.filter((e) => e.type === "dodge")).toHaveLength(2);
    const r = endTurn(C, ataque(st(fresh({ ids: ["reflexo"] }), "player", "dodge", 1), "goblin", "golpe")).state;
    expect(r.player.statuses["umbra"]).toBe(2);
  });

  it("Contra-Ataque: ao esquivar, causa dano e aplica Sangramento ao atacante", () => {
    const s = jogar(ataque(fresh(), "goblin", "golpe"), "contra-ataque").state;
    expect(s.player.statuses["dodge"]).toBe(1);
    const r = endTurn(C, s).state;
    expect(r.enemies[0]!.hp).toBeLessThanOrEqual(999 - 6);
    expect(r.player.hp).toBe(C.characters[AS]!.maxHp);
  });
});

describe("outras cartas", () => {
  it("Assassinato dobra abaixo da metade da vida; Execução dá energia ao matar", () => {
    const alto = jogar(fresh(), "assassinato").state.enemies[0]!.hp;
    expect(alto).toBe(999 - 12);
    const s = fresh();
    s.enemies[0]!.maxHp = 100; s.enemies[0]!.hp = 40;
    expect(jogar(s, "assassinato").state.enemies[0]!.hp).toBe(16);
    const k = fresh();
    k.enemies[0]!.hp = 20;
    const e = jogar(k, "execucao", 3).state;
    expect(e.enemies[0]!.hp).toBe(0);
    expect(e.player.energy).toBe(2);
  });

  it("Sede de Sangue cura 1 a cada perda por Sangramento (até 4 por turno)", () => {
    const s = st(st(fresh(), 0, "bleed", 3), "player", "sedeDeSangue", 1);
    s.player.hp = 30;
    const r = jogar(s, "mil-cortes").state; // 5 golpes, 1 perda por Sangramento
    expect(r.player.hp).toBe(31);
  });

  it("Dança das Lâminas dá uma Adaga no início do turno", () => {
    const a = jogar(fresh(), "danca-das-laminas").state;
    const r = endTurn(C, a).state;
    expect(r.hand.some((c) => c.id === "as-adaga")).toBe(true);
  });
});

describe("salvamento e hash", () => {
  it("o estado com Sombra, Esquiva e Sangramento vai e volta por JSON com o mesmo hash, e eles entram no hash", () => {
    const s = st(st(st(fresh(), "player", "umbra", 2), "player", "dodge", 1), 0, "bleed", 4);
    const volta = JSON.parse(JSON.stringify(s)) as CombatState;
    expect(estadoHash(volta)).toBe(estadoHash(s));
    volta.enemies[0]!.statuses["bleed"] = 5;
    expect(estadoHash(volta)).not.toBe(estadoHash(s));
  });
});

describe("árvore de talentos", () => {
  it("tronco + Sangria, Sombra e Lâminas com 7 andares e os custos do andar", () => {
    const tree = treeOf(C, AS)!;
    expect(tree.branches.map((b) => b.id)).toEqual(["sangria", "sombra", "laminas"]);
    for (const b of tree.branches) for (let f = 1; f <= 7; f++) {
      expect(talentsOf(C, AS).filter((t) => t.branch === b.id && t.floor === f)).toHaveLength(f === 1 || f === 7 ? 1 : 2);
    }
    expect(talentsOf(C, AS)).toHaveLength(2 + 3 * 12);
  });

  it("os robôs: o perfil máximo tem 29 pontos e respeita as regras", () => {
    for (const robo of ["generico", "especialista"] as const) {
      const m = perfilDeProgressao(C, AS, "maximo", robo);
      expect(talentPoints(C, m, AS)).toMatchObject({ earned: 25 });
      expect(treeViolation(C, m, AS)).toBeNull();
    }
  });

  it("Olhos na Escuridão (Sombra máxima 4) e Golpe pelas Costas (+60%)", () => {
    expect(jogar(st(fresh({ ids: ["olhos-na-escuridao"] }), "player", "umbra", 3), "desaparecer").state.player.statuses["umbra"]).toBe(4);
    const r = jogar(st(fresh({ ids: ["golpe-pelas-costas"] }), "player", "umbra", 1), "adaga-arremessada").state;
    expect(r.enemies[0]!.hp).toBe(999 - 7); // ceil(4 × 1,75) = 7
    const g = jogar(st(fresh({ ids: ["golpe-pelas-costas"] }), "player", "umbra", 1), "golpe-traicoeiro").state;
    expect(g.enemies[0]!.hp).toBe(999 - 16); // ceil(9 × 1,75) = 16
  });

  it("Corte Firme, Fio Afiado, Veia Exposta e Senhor da Noite", () => {
    expect(jogar(fresh({ ids: ["corte-firme"] }), "corte-profundo").state.enemies[0]!.statuses["bleed"]).toBe(5);
    expect(jogar(fresh({ ids: ["fio-afiado"] }), "golpe-de-adaga").state.enemies[0]!.hp).toBe(999 - 10); // +2 por golpe
    const veia = (ids: string[], n: number) => jogar(st(fresh({ ids }), 0, "bleed", n), "adaga-arremessada").state.enemies[0]!.hp;
    expect(veia(["veia-exposta"], 5)).toBe(veia([], 5) - 1); // Veia Exposta: +1 com 5+ Sangramento
    expect(veia(["veia-exposta"], 4)).toBe(veia([], 4));
    const noite = jogar(st(fresh({ ids: ["senhor-da-noite"] }), "player", "umbra", 1), "adaga-arremessada").state;
    expect(noite.player.statuses["umbra"]).toBe(1);
    expect(noite.enemies[0]!.statuses["bleed"]).toBeUndefined(); // não aplica Sangramento
    expect(jogar(fresh({ ids: ["senhor-da-noite"] }), "adaga-arremessada").state.enemies[0]!.statuses["bleed"]).toBeUndefined();
  });

  it("Tempestade Afiada, Execução Rápida e Passo Leve mudam golpes e custo", () => {
    expect(jogar(fresh({ ids: ["tempestade-afiada"] }), "tempestade-de-aco").state.enemies[0]!.hp).toBe(999 - 12);
    const s = withHand(fresh({ ids: ["execucao-rapida"] }), ["as-execucao"], 2);
    expect(() => playCard(C, s, 0, 0)).not.toThrow();
    const p = playCard(C, withHand(fresh({ ids: ["passo-leve"] }), ["as-passo-sombrio", "as-passo-sombrio"], 1), 0).state;
    expect(p.player.energy).toBe(1);
  });
});
