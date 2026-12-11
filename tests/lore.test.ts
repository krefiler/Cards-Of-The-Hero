// Lore: capítulo por Ascensão, fallback de falas e epílogos, fala antes do chefe, epílogo e o que o perfil guarda.
import { describe, expect, it } from "vitest";
import {
  capituloDaRun, comEpilogoVisto, comMonstrosDerrotados, createProfile, epilogoDoHeroi, falasDoChefe, nomeDoHeroi, restoreProfile, serializeProfile,
  type Lore, type RunState,
} from "../src/engine";
import { content, loreData } from "../src/data";
import { chooseAction } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { DIARIO_ABAS, FALA_PULAR } from "../src/ui/layout";

const lore: Lore = loreData;
const newApp = (character = "guerreiro") => new App(content, { seed: 7, character }, () => 1234);

function noChefe(app: App, ato: 1 | 2 | 3): void {
  const run = app.run;
  const mapa = ato === 1 ? run.map : run.nextMaps[ato - 2]!;
  const floors = mapa.floors.length;
  app.run = { ...run, act: ato, map: mapa, nextMaps: ato === 3 ? [] : run.nextMaps, position: { floor: floors, index: 0 }, path: [{ floor: floors, index: 0 }], phase: "combat" } as RunState;
  (app as unknown as { afterChange(b: string): void }).afterChange("map");
}

function vencer(app: App): void {
  app.update(100_000);
  const g = app.game as unknown as { state: Parameters<typeof chooseAction>[1]; dispatch(a: unknown): void };
  for (const e of g.state.enemies) e.hp = 1;
  while (g.state.phase === "player") { g.dispatch(chooseAction(content, g.state)); app.update(100_000); }
}

describe("capítulo da run", () => {
  it("é o maior capítulo com ascensaoMin <= Ascensão", () => {
    const ids = [0, 1, 2, 3, 4, 5, 8].map((a) => capituloDaRun(lore, a).id);
    expect(ids).toEqual([1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("falas e epílogos: variante do herói e fallback", () => {
  it("usa a variante do herói; sem ela, o padrão do capítulo", () => {
    expect(falasDoChefe(lore, "senhor-da-cripta", 1, "guerreiro")[0]![1]).toContain("Bram");
    expect(falasDoChefe(lore, "senhor-da-cripta", 1, "elfa")).toEqual(lore.chefes["senhor-da-cripta"]!.falas["1"]!["padrao"]);
  });
  it("capítulo sem a fala do herói cai no padrão do mesmo capítulo, não na variante do capítulo anterior", () => {
    expect(falasDoChefe(lore, "senhor-da-cripta", 3, "guerreiro")).toEqual(lore.chefes["senhor-da-cripta"]!.falas["3"]!["padrao"]);
  });
  it("capítulo sem nenhuma fala usa o capítulo anterior", () => {
    const l: Lore = { ...lore, chefes: { x: { nome: "X", falas: { "1": { padrao: [["chefe", "um"]] }, "2": { heroi: [["heroi", "dois"]] } } } } } as Lore;
    expect(falasDoChefe(l, "x", 4, "qualquer")).toEqual([["chefe", "um"]]);
    expect(falasDoChefe(l, "x", 2, "heroi")).toEqual([["heroi", "dois"]]);
    expect(falasDoChefe(l, "sem-chefe", 1, "x")).toEqual([]);
  });
  it("o epílogo vem do capítulo da run; sem ele, do capítulo 1", () => {
    expect(epilogoDoHeroi(lore, 1, "assassino")!.texto).toContain("Vex");
    expect(epilogoDoHeroi(lore, 3, "assassino")).toEqual({ capitulo: 1, texto: lore.epilogos["1"]!["assassino"] });
    expect(epilogoDoHeroi(lore, 1, "inexistente")).toBeNull();
  });
  it("todos os heróis do jogo têm nome, frase e epílogo; 'Nome, título' sem vírgula sobrando", () => {
    for (const id of Object.keys(content.characters)) {
      expect(nomeDoHeroi(lore, id), id).not.toBeNull();
      expect(epilogoDoHeroi(lore, 1, id), id).not.toBeNull();
    }
    expect(nomeDoHeroi(lore, "guerreiro")).toBe("Bram, o Último Escudo");
    expect(nomeDoHeroi(lore, "guardiao")).toBe("Ulmo");
  });
});

describe("perfil guarda o que foi visto", () => {
  it("epílogos vistos e contador de monstros sobrevivem a salvar e carregar", () => {
    let p = comEpilogoVisto(createProfile(), "assassino", 1);
    p = comEpilogoVisto(p, "assassino", 1);
    p = comMonstrosDerrotados(p, ["slime", "slime", "morcego"]);
    p = comMonstrosDerrotados(p, ["slime"]);
    expect(p.epilogosVistos).toEqual({ assassino: [1] });
    expect(p.bestiario).toEqual({ slime: 3, morcego: 1 });
    const lido = restoreProfile(serializeProfile(p), content);
    expect(lido.ok && lido.profile.bestiario).toEqual({ slime: 3, morcego: 1 });
    expect(lido.ok && lido.profile.epilogosVistos).toEqual({ assassino: [1] });
  });
  it("perfil antigo, sem esses campos, continua válido", () => {
    expect(restoreProfile(serializeProfile(createProfile()), content).ok).toBe(true);
  });
});

describe("fala antes do chefe", () => {
  it("abre ao entrar na luta do chefe, trava o combate, avança com clique/Enter e fecha na última", () => {
    const app = newApp("guerreiro");
    noChefe(app, 2);
    expect(app.game.encounter).toBe("senhor-da-cripta");
    expect(app.falas?.linhas.length).toBe(2);
    const mao = app.game.state.hand.length;
    app.pointerDown(240, 200); // não joga carta nenhuma
    expect(app.falas?.indice).toBe(1);
    expect(app.game.state.hand.length).toBe(mao);
    app.keyDown("Enter");
    expect(app.falas).toBeNull();
  });
  it("'Pular' fecha tudo de uma vez; sem variante do herói usa o padrão", () => {
    const app = newApp("mago");
    noChefe(app, 2);
    expect(app.falas?.linhas.length).toBe(1);
    app.pointerMove(FALA_PULAR.x + 2, FALA_PULAR.y + 2);
    expect(app.hoverPular).toBe(true);
    app.pointerDown(FALA_PULAR.x + 2, FALA_PULAR.y + 2);
    expect(app.falas).toBeNull();
  });
  it("a Ascensão escolhe o capítulo das falas", () => {
    const app = newApp("elfa");
    app.run = { ...app.run, ascension: 5 };
    noChefe(app, 3);
    expect(app.falas?.linhas[0]![1]).toContain("Cem anos, mil voltas");
  });
  it("lutas comuns não têm fala", () => {
    const app = newApp();
    expect(app.run.phase).toBe("map");
    expect(app.falas).toBeNull();
  });
});

describe("epílogo e Bestiário", () => {
  it("vencer o dragão mostra o epílogo do herói, depois a linha final, e só então a vitória; o perfil guarda o epílogo", () => {
    const app = newApp("assassino");
    noChefe(app, 3);
    app.pularFalas();
    vencer(app);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("epilogo");
    expect(app.epilogo!.passos[0]!.texto).toBe(lore.epilogos["1"]!["assassino"]);
    app.keyDown("Enter");
    expect(app.epilogo!.passos[1]!.texto).toBe(lore.mundo.linhaFinalEpilogo);
    app.keyDown("Enter");
    expect(app.screen).toBe("won");
    expect(app.profile.epilogosVistos).toEqual({ assassino: [1] });
  });
  it("cada monstro derrotado conta uma vitória no Bestiário", () => {
    const app = newApp();
    noChefe(app, 1);
    app.pularFalas();
    vencer(app);
    app.pointerDown(5, 5);
    expect(app.profile.bestiario?.["rei-ogro"]).toBe(1);
    expect(app.bestiario.find((m) => m.id === "rei-ogro")).toMatchObject({ nome: "Rei Ogro", ato: 1, vitorias: 1 });
  });
});

describe("Diário", () => {
  it("abre pelo menu, tem duas abas, mostra frase e epílogo visto, e volta com Esc", () => {
    const app = new App(content, { seed: 1, character: "guerreiro", title: true }, () => 1);
    const i = app.titleButtons.findIndex((b) => b.id === "diario");
    app.pressTitle(i);
    expect(app.screen).toBe("diario");
    expect(app.heroisDoDiario.find((h) => h.id === "guerreiro")).toMatchObject({ nome: "Bram, o Último Escudo", epilogos: [] });
    app.profile = comEpilogoVisto(app.profile, "guerreiro", 1);
    expect(app.heroisDoDiario.find((h) => h.id === "guerreiro")!.epilogos).toHaveLength(1);
    const aba = DIARIO_ABAS[1]!;
    app.pointerDown(aba.x + 2, aba.y + 2);
    expect(app.diarioAba).toBe(1);
    expect(app.bestiario).toEqual([]);
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
  });
});
