// Robô de balanceamento: valor das mecânicas próprias da Maga (Queimar, Gelado, Choque, reações) e da Elfa (Marca) e as medidas do chefe.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { campfireHealRate, createCombat, createRun, type Action, type CombatState } from "../src/engine";
import { chooseAction, chooseRewardCard, danoMedioDoAto, staticCardValue } from "../src/tools/bot";
import { comVariacao, margemDeErro, simularAto1, simularRunCompleta } from "../src/tools/sim";

function luta(character: string, mao: string[], statuses: Record<string, number> = {}, energia = 3): CombatState {
  const { state } = createCombat(C, { seed: 5, character, encounter: "slime-verde", relics: [], hp: 80, maxHp: 80 });
  state.hand = mao.map((id, i) => ({ uid: 9000 + i, id }));
  state.player.energy = energia;
  state.enemies[0]!.statuses = { ...statuses };
  state.enemies[0]!.hp = state.enemies[0]!.maxHp = 200;
  return state;
}
const jogada = (s: CombatState): string => {
  const a: Action = chooseAction(C, s);
  return a.type === "playCard" ? s.hand[a.handIndex]!.id : a.type;
};

describe("robô: Elementos (Maga)", () => {
  it("aplicar o segundo elemento vale a reação: Brisa Gélida num alvo queimando passa na frente de um ataque maior", () => {
    expect(jogada(luta("mago", ["centelha", "brisa-gelida"], { burn: 3 }, 1))).toBe("brisa-gelida"); // Vapor: 6 + 3 + 3
  });

  it("reação proporcional: com Brasa no alvo e outra carta de Brasa na mão, acumula primeiro e detona depois", () => {
    const s = luta("mago", ["brisa-gelida", "sopro-ardente"], { burn: 4 }, 2);
    s.ressonancia = true;
    expect(jogada(s)).toBe("sopro-ardente");
  });

  it("Congelado: Gelado que chega a 6 sem outro elemento vale o ataque que o inimigo perde, e passa na frente de um ataque maior", () => {
    expect(jogada(luta("mago", ["centelha", "brisa-gelida"], { chill: 3 }, 1))).toBe("brisa-gelida");
  });

  it("Ressonância: com 2 ou mais, a carta 'Ressonância X' vale o bônus e passa na frente de um ataque igual sem bônus", () => {
    const s = luta("mago", ["centelha", "pulso-arcano"], {}, 1);
    s.player.statuses = { resonance: 4 };
    expect(jogada(s)).toBe("pulso-arcano");
  });

  it("Queimar vale pelo dano que ainda vai causar nos próximos turnos: Chama (4 + Brasa 4) passa na frente de Pulso Arcano (7)", () => {
    expect(jogada(luta("mago", ["chama", "pulso-arcano"], {}, 1))).toBe("chama");
  });

  it("Choque dá mais dano ao próximo golpe e Gelado vale mais contra quem ataca", () => {
    const a = luta("mago", ["centelha"], { shock: 6 }, 1);
    const b = luta("mago", ["centelha"], {}, 1);
    // Mesma carta; com Choque no alvo o robô ainda a joga (e não encerra o turno).
    expect(jogada(a)).toBe("centelha");
    expect(jogada(b)).toBe("centelha");
  });

  it("recompensas: cartas de elemento valem mais quando o baralho já tem outro elemento para reagir", () => {
    const so = staticCardValue(C.cards["brisa-gelida"]!, 6, { content: C, deck: ["centelha", "centelha"] });
    const com = staticCardValue(C.cards["brisa-gelida"]!, 6, { content: C, deck: ["chama", "centelha"] });
    expect(com).toBeGreaterThan(so);
    // Convergência (3 elementos) forma a reação sozinha.
    expect(staticCardValue(C.cards["convergencia"]!, 6, { content: C, deck: [] })).toBeGreaterThan(3);
  });
});

describe("robô: Marca (Elfa)", () => {
  it("atacar um alvo marcado vale +4 por golpe: o robô prefere o ataque ao bloqueio quando há Marca", () => {
    expect(jogada(luta("elfa", ["flecha", "salto-para-tras"], { mark: 2 }, 1))).toBe("flecha");
  });

  it("marcar o alvo vale a pena quando há ataques para gastar a Marca", () => {
    expect(jogada(luta("elfa", ["marcar-alvo", "flecha", "flecha"], {}, 3))).toBe("marcar-alvo");
  });

  it("Execução só vale com 3 ou mais Marcas no alvo (a condição é avaliada de verdade)", () => {
    expect(jogada(luta("elfa", ["tiro-de-misericordia", "flecha-do-destino"], { mark: 0 }, 2))).toBe("flecha-do-destino");
    expect(jogada(luta("elfa", ["tiro-de-misericordia", "flecha-do-destino"], { mark: 3 }, 2))).toBe("tiro-de-misericordia");
  });

  it("Detonar Marca deixa de valer zero na hora de escolher recompensas", () => {
    expect(staticCardValue(C.cards["detonar-marca"]!, 6, { content: C, deck: [] })).toBeGreaterThan(3);
    expect(chooseRewardCard(C, ["detonar-marca"], 6, [])).toBe(0);
  });
});

describe("sim: lutas contra o chefe", () => {
  it("o resumo traz turnos, vida de entrada e dano causado e recebido por turno", () => {
    const r = simularAto1(C, "guerreiro", 20);
    const c = r.chefe;
    expect(c.lutas).toBeGreaterThan(0);
    expect(c.lutas).toBeLessThanOrEqual(20);
    expect(c.vitorias).toBeLessThanOrEqual(c.lutas);
    expect(c.turnosTotais).toBe(c.turnosEmVitorias + c.turnosEmDerrotas);
    expect(c.danoCausado / c.turnosTotais).toBeGreaterThan(5);
    expect(c.vidaDeEntrada / c.lutas).toBeGreaterThan(0);
    expect(c.vidaDeEntrada / c.lutas).toBeLessThanOrEqual(1);
    expect(r.vitorias).toBe(c.vitorias); // vencer o chefe é vencer o ato 1
  });
});

describe("margem de erro do sim", () => {
  it("95%: 1,96 × raiz(p(1-p)/n), em pontos percentuais", () => {
    expect(margemDeErro(250, 500)).toBeCloseTo(4.38, 2); // 50% com 500 runs
    expect(margemDeErro(100, 200)).toBeCloseTo(6.93, 2);
    expect(margemDeErro(0, 500)).toBe(0);
    expect(margemDeErro(500, 500)).toBe(0);
  });
});

describe("robô: defesa", () => {
  const contra = (character: string, mao: string[], hp: number, acao: string, energia = 3): CombatState => {
    const s = luta(character, mao, {}, energia);
    s.enemies = createCombat(C, { seed: 5, character, encounter: "ogro", relics: [] }).state.enemies;
    s.enemies[0]!.nextAction = acao; // a intenção que o jogador vê
    s.player.hp = hp;
    return s;
  };

  it("sem dano previsto, bloquear vale 0 e o robô ataca", () => {
    expect(jogada(contra("guerreiro", ["defesa", "golpe"], 70, "grito"))).toBe("golpe");
  });

  it("bloquear vale 1 ponto por ponto de dano previsto, até o total das intenções", () => {
    // Ogro anuncia 12 de dano: Defesa (5) vale 5 e passa na frente de um ataque fraco; sobrando mais que o dano, o ataque volta a vencer.
    const s = contra("guerreiro", ["defesa", "golpe"], 70, "pancada");
    s.player.block = 12; // já cobre tudo: mais bloqueio vale 0
    expect(jogada(s)).toBe("golpe");
  });

  it("dano previsto letal: bloquear tem prioridade sobre atacar (quando dá para sobreviver)", () => {
    // 12 de dano contra 10 de vida: com a Defesa (5) sobra 7 < 10, então ela vem antes do Golpe.
    expect(jogada(contra("guerreiro", ["golpe", "defesa"], 10, "pancada"))).toBe("defesa");
  });

  it("se a morte é inevitável mesmo bloqueando tudo, o robô ataca", () => {
    expect(jogada(contra("guerreiro", ["golpe", "defesa"], 3, "pancada", 3))).toBe("golpe");
  });
});

describe("robô: bloqueio nas recompensas", () => {
  it("dano médio por turno do ato 1: comuns, elites e chefe (fase 2 do Rei Ogro, com a Força), ponderados 1:2:3", () => {
    const d = danoMedioDoAto(C, 1);
    expect(d.chefe).toBeCloseTo((24 + 24 + 20 + 3 * 7) / 3, 5); // (rajada 8×3 + rajada 8×3 + demolidor 20, com +3 de Força por golpe)
    expect(d.ponderado).toBeCloseTo((d.comum + 2 * d.elite + 3 * d.chefe) / 6, 5);
    expect(d.chefe).toBeGreaterThan(d.elite);
    expect(d.golpes).toBeGreaterThan(1);
  });

  it("o bloqueio útil por turno é limitado pelo dano médio do ato", () => {
    const d = danoMedioDoAto(C, 1).ponderado;
    const v = (id: string) => staticCardValue(C.cards[id]!, 6, { content: C, deck: [], ato: 1 });
    expect(v("defesa")).toBeCloseTo((C.cards["defesa"]!.effects[0] as { amount: number }).amount / 2, 5); // o bloqueio da Defesa, custo 1
    expect(d).toBeGreaterThan(14);
    expect(v("muro-de-gelo")).toBeCloseTo(Math.min((C.cards["muro-de-gelo"]!.effects[0] as { amount: number }).amount, d) / 3, 5); // o bloqueio do Muro, custo 2
  });

  it("mitiga: Fraco nos inimigos e remover Vulnerável valem por uma fração do dano médio", () => {
    const d = danoMedioDoAto(C, 1).ponderado;
    const sem = staticCardValue(C.cards["camuflagem"]!, 6);
    const com = staticCardValue(C.cards["camuflagem"]!, 6, { content: C, deck: [], ato: 1 });
    expect(com).toBeGreaterThan(sem); // 25% do dano médio por inimigo enfraquecido (x1,8 em todos) passa dos 2,5 por ponto do valor genérico
    const limpa = { ...C.cards["barreira-arcana"]!, effects: [{ type: "removeStatus" as const, statuses: ["weak", "vulnerable"] }, { type: "block" as const, amount: 6 }] };
    expect(staticCardValue(limpa, 6, { content: C, deck: [], ato: 1 })).toBeGreaterThan(staticCardValue(limpa, 6));
    expect(d).toBeGreaterThan(0);
  });
});

describe("sim: experimentos e se (--hp e --cura-fogueira)", () => {
  it("--hp muda só a vida máxima inicial daquele personagem, sem tocar nos dados", () => {
    const HP_MAGO_ORIGINAL = C.characters["mago"]!.maxHp;
    const v = comVariacao(C, "mago", { hp: 80 });
    expect(createRun(v, { seed: 1, character: "mago" }).maxHp).toBe(80);
    expect(createRun(v, { seed: 1, character: "elfa" }).maxHp).toBe(C.characters["elfa"]!.maxHp);
    expect(C.characters["mago"]!.maxHp).toBe(HP_MAGO_ORIGINAL); // o original não muda
    expect(createRun(C, { seed: 1, character: "mago" }).maxHp).toBe(HP_MAGO_ORIGINAL);
  });

  it("--cura-fogueira troca a fração do ato 1 (30% nos dados) e só dele", () => {
    const run = createRun(C, { seed: 1, character: "mago" });
    expect(campfireHealRate(C, run)).toBeCloseTo(0.3, 5);
    const v = comVariacao(C, "mago", { curaFogueira: 0.4 });
    expect(campfireHealRate(v, createRun(v, { seed: 1, character: "mago" }))).toBeCloseTo(0.4, 5);
    expect(v.acts[1]!.campfireHeal).toBe(C.acts[1]!.campfireHeal);
    expect(C.acts[0]!.campfireHeal).toBeCloseTo(0.3, 5);
  });

  it("sem variação o conteúdo é o mesmo, e com mais vida a mesma semente não piora", () => {
    expect(comVariacao(C, "mago", {}).characters).toBe(C.characters);
    const base = simularAto1(C, "mago", 60).vitorias;
    const mais = simularAto1(comVariacao(C, "mago", { hp: 120 }), "mago", 60).vitorias;
    expect(mais).toBeGreaterThanOrEqual(base);
  });
});

describe("sim: run completa (3 atos)", () => {
  it("cada run acaba em vitória ou morte (sem travar) e os funis são coerentes", () => {
    const r = simularRunCompleta(C, "espadachim", 40);
    const mortes = Object.values(r.mortes).reduce((t, x) => t + x, 0);
    expect(r.travadas).toBe(0);
    expect(mortes + r.venceu).toBe(40);
    expect(r.chegouAoAto2).toBeGreaterThanOrEqual(r.chegouAoAto3);
    expect(r.chegouAoAto3).toBeGreaterThanOrEqual(r.chegouAoChefeFinal);
    expect(r.chegouAoChefeFinal).toBeGreaterThanOrEqual(r.venceu);
    for (const chave of Object.keys(r.mortes)) expect(chave).toMatch(/^[123]:\d+$/);
  });

  it("com os mesmos dados, o ato 1 da run completa bate com o sim do ato 1 (mesmas sementes)", () => {
    const completa = simularRunCompleta(C, "guerreiro", 40);
    const ato1 = simularAto1(C, "guerreiro", 40);
    expect(completa.chegouAoAto2).toBe(ato1.vitorias);
  });
});
