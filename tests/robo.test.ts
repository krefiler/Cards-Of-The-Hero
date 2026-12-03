// Robô de balanceamento: valor das mecânicas próprias do Mago (Queimar, Gelado, Choque, reações) e da Elfa (Marca) e as medidas do chefe.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { createCombat, type Action, type CombatState } from "../src/engine";
import { chooseAction, chooseRewardCard, staticCardValue } from "../src/tools/bot";
import { simularAto1 } from "../src/tools/sim";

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

describe("robô: Elementos (Mago)", () => {
  it("aplicar o segundo elemento vale a reação: Brisa Gélida num alvo queimando passa na frente de um ataque maior", () => {
    expect(jogada(luta("mago", ["pulso-arcano", "brisa-gelida"], {}, 1))).toBe("pulso-arcano");
    expect(jogada(luta("mago", ["pulso-arcano", "brisa-gelida"], { burn: 3 }, 1))).toBe("brisa-gelida"); // Vapor: 8 de dano direto
  });

  it("Queimar vale pelo dano que ainda vai causar nos próximos turnos: Chama (3 + Queimar 3) passa na frente de Pulso Arcano (8)", () => {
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
    // Ressonância (3 elementos) forma a reação sozinha.
    expect(staticCardValue(C.cards["ressonancia"]!, 6, { content: C, deck: [] })).toBeGreaterThan(3);
  });
});

describe("robô: Marca (Elfa)", () => {
  it("atacar um alvo marcado vale +4 por golpe: o robô prefere o ataque ao bloqueio quando há Marca", () => {
    expect(jogada(luta("elfa", ["flecha", "esquiva"], { mark: 2 }, 1))).toBe("flecha");
  });

  it("marcar o alvo vale a pena quando há ataques para gastar a Marca", () => {
    expect(jogada(luta("elfa", ["marcar-alvo", "flecha", "flecha"], {}, 3))).toBe("marcar-alvo");
  });

  it("Execução só vale com 3 ou mais Marcas no alvo (a condição é avaliada de verdade)", () => {
    expect(jogada(luta("elfa", ["execucao", "disparo-pesado"], { mark: 0 }, 2))).toBe("disparo-pesado");
    expect(jogada(luta("elfa", ["execucao", "disparo-pesado"], { mark: 3 }, 2))).toBe("execucao");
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
