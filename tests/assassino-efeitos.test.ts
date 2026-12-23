// Efeitos visuais do Assassino: catálogo, arquivos, que carta dispara qual efeito e o que a tela anima em cada evento.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCombat, type CombatEvent } from "../src/engine";
import { content as C } from "../src/data";
import { SPRITES } from "../src/render/catalogo";
import { tipoDeJogada } from "../src/render/animacao";
import { applyEvent, initialView } from "../src/ui/view";

const DIR = new URL("../public/assets/sprites/herois/assassino/", import.meta.url);
const efeitosJson = JSON.parse(readFileSync(new URL("efeitos/assassino_efeitos.json", DIR), "utf8"));
const pngW = (rel: string) => readFileSync(new URL(rel, DIR)).readUInt32BE(16);
const carta = (id: string) => C.cards[`as-${id}`]!;

describe("catálogo e arquivos", () => {
  it("o catálogo aponta a folha, os efeitos, os retratos e o rosto de combate", () => {
    const P = "/assets/sprites/herois/assassino/";
    expect(SPRITES["assassino"]).toEqual({
      folha: `${P}assassino_288_v5.json`, efeitos: `${P}efeitos/288/assassino_efeitos_288.json`,
      retratos: `${P}retratos/assassino_retratos.json`, rostoCombate: `${P}retratos/assassino_rosto_expressoes_pixel_48.png`,
      escalaDesenho: 1, pontosPorPixel: 2.34, corpoPx: [84, 124, 202],
      sombraNaCapa: { json: `${P}sombra/assassino_sombra.json`, pasta: `${P}sombra/` },
      anterior: { folha: `${P}assassino_288_v4.json` }, // enquanto a v5 não existe, vale a de antes
    });
  });

  it("as nove folhas existem com os quadros que o JSON declara", () => {
    expect(Object.keys(efeitosJson.efeitos).sort()).toEqual(["adaga_arremessada", "aura_atras", "aura_frente", "corte", "emboscada", "esquiva", "fumaca", "mil_cortes", "sangue"]);
    for (const e of Object.values(efeitosJson.efeitos) as { arquivo: string; quadros: number[] }[]) expect(pngW(`efeitos/${e.arquivo}`)).toBe(e.quadros.length * 192);
  });
});

describe("cartas e efeitos", () => {
  it("cortes, mil cortes, adagas, sombra, fumaça e as cartas de Esquiva", () => {
    for (const id of ["golpe-de-adaga", "corte-profundo", "ferida-aberta", "lamina-serrilhada", "golpe-traicoeiro", "assassinato", "execucao", "golpe-final"]) expect(carta(id).efeito, id).toBe("corte");
    for (const id of ["estocada-rapida", "mil-cortes", "corte-em-leque", "tempestade-de-aco"]) expect(carta(id).efeito, id).toBe("mil_cortes");
    for (const id of ["adaga-arremessada", "adaga"]) expect(carta(id).efeito, id).toBe("adaga_arremessada");
    for (const id of ["sumir-nas-sombras", "desaparecer", "sombra-viva"]) expect(carta(id).efeito, id).toBe("emboscada");
    expect(carta("bomba-de-fumaca").efeito).toBe("fumaca");
    for (const id of ["esquiva", "passo-sombrio", "manto-da-noite", "contra-ataque"]) expect(tipoDeJogada(carta(id)), id).toBe("defesa");
    expect(tipoDeJogada(carta("sumir-nas-sombras"))).toBe("buff");
    expect(tipoDeJogada(carta("golpe-de-adaga"))).toBe("ataque");
  });
});

describe("eventos da tela", () => {
  const start = () => {
    const { state, events } = createCombat(C, { seed: 1, character: "assassino", encounter: "esqueleto" });
    return { view: initialView(state, events), state };
  };
  const fx = (view: ReturnType<typeof initialView>, ev: CombatEvent) => applyEvent(view, ev, C).fx;
  const nomes = (l: { type: string; nome?: string }[]) => l.filter((x) => x.type === "efeitoSobreInimigos" || x.type === "efeitoNoHeroi").map((x) => `${x.type}:${x.nome}`);

  it("Sangramento aplicado e Sangramento ativado fazem o sangue jorrar no inimigo", () => {
    const { view } = start();
    expect(nomes(fx(view, { type: "status", target: 0, status: "bleed", amount: 3, total: 3 }))).toEqual(["efeitoSobreInimigos:sangue"]);
    expect(nomes(fx(view, { type: "status", target: 0, status: "bleed", amount: -1, total: 2 }))).toEqual([]);
    expect(nomes(fx(view, { type: "hpLoss", target: 0, amount: 3, hp: 10, sangramento: true }))).toEqual(["efeitoSobreInimigos:sangue"]);
    expect(nomes(fx(view, { type: "hpLoss", target: 0, amount: 3, hp: 10 }))).toEqual([]); // Veneno não sangra
  });

  it("esquivar toca a esquiva no herói, com o ESQUIVOU!; com Contra-Ataque o herói revida", () => {
    const { view } = start();
    const a = fx(view, { type: "dodge", enemy: 0, left: 0, avoided: 6 });
    expect(nomes(a)).toEqual(["efeitoNoHeroi:esquiva"]);
    expect(a.some((x) => x.type === "float" && x.text === "ESQUIVOU!")).toBe(true);
    view.player.statuses["counter"] = 6;
    expect(fx(view, { type: "dodge", enemy: 0, left: 0, avoided: 6 }).some((x) => x.type === "ataqueDoHeroi" && x.alvo === 0)).toBe(true);
  });

  it("um ataque que gasta Sombra faz a Emboscada cair sobre o alvo (e sobre todos nas cartas a todos)", () => {
    const { view } = start();
    const c = { uid: 1, id: "as-golpe-de-adaga" };
    view.hand.push(c);
    applyEvent(view, { type: "cardPlayed", card: c, targetIndex: 0 }, C);
    const f = fx(view, { type: "status", target: "player", status: "umbra", amount: -1, total: 0 });
    expect(f).toContainEqual({ type: "efeitoSobreInimigos", nome: "emboscada", alvos: [0] });
    const l = { uid: 2, id: "as-corte-em-leque" };
    view.hand.push(l);
    applyEvent(view, { type: "cardPlayed", card: l }, C);
    expect(fx(view, { type: "status", target: "player", status: "umbra", amount: -1, total: 0 })).toContainEqual({ type: "efeitoSobreInimigos", nome: "emboscada", alvos: [0] });
    expect(nomes(fx(view, { type: "status", target: "player", status: "umbra", amount: 1, total: 1 }))).toEqual([]); // ganhar não é emboscada
  });
});
