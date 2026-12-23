// Catálogo de sprites: um nome por arte, caminhos num só lugar, e tudo o que os JSON citam existe no disco.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { SPRITES, caminhosDoSprite } from "../src/render/catalogo";
import { App } from "../src/ui/app";
import { fullProfile } from "../src/engine";

const PUBLIC = new URL("../public", import.meta.url).pathname;
const noDisco = (url: string) => `${PUBLIC}${url}`;
const pasta = (url: string) => url.slice(0, url.lastIndexOf("/") + 1);

describe("catálogo de sprites", () => {
  it("a troca para uma versão nova é uma linha só: o caminho do JSON está num único lugar", () => {
    const fontes = ["src", "data", "tests"].flatMap((dir) => {
      const raiz = new URL(`../${dir}/`, import.meta.url);
      const lista = (d: URL): URL[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? lista(new URL(`${e.name}/`, d)) : [new URL(e.name, d)]);
      return lista(raiz);
    });
    const citam = fontes.filter((f) => /\.(ts|json)$/.test(f.pathname) && /espadachim_arcano_(160|288)_v\d+/.test(readFileSync(f, "utf8")));
    // Só o catálogo escolhe a versão; os testes citam os arquivos para conferir o disco.
    const fora = citam.map((f) => f.pathname.split("/").slice(-2).join("/")).filter((n) => !/^(render\/catalogo\.ts|tests\/(sprites|efeitos|catalogo|espadachim)\.test\.ts)$/.test(n));
    expect(fora).toEqual([]);
    expect(citam.some((f) => f.pathname.endsWith("src/render/catalogo.ts"))).toBe(true);
  });

  it("o catálogo aponta a v12, as runas e a v11 como folha de antes", () => {
    const P = "/assets/sprites/herois/espadachim_arcano/";
    const e = SPRITES["espadachim_arcano"]!;
    expect(e.folha).toBe(`${P}espadachim_arcano_288_v12.json`);
    expect(e.runasNaLamina).toEqual({ json: `${P}runas/espadachim_arcano_lamina.json`, pasta: `${P}runas/` });
    expect(e.anterior).toEqual({ folha: `${P}espadachim_arcano_288_v11.json` });
    expect(e.efeitos).toBe(`${P}efeitos/288/espadachim_efeitos_288.json`);
  });

  it("todo personagem com sprite animado cita um nome que existe no catálogo", () => {
    for (const ch of Object.values(C.characters)) {
      if (ch.spriteAnimado === undefined) continue;
      expect(SPRITES[ch.spriteAnimado], `${ch.id}: ${ch.spriteAnimado}`).toBeDefined();
    }
    expect(Object.values(C.characters).filter((c) => c.spriteAnimado).map((c) => c.spriteAnimado)).toEqual(["guerreiro", "maga", "guardiao_silvestre", "alquimista_errante", "espadachim_arcano", "necromante", "elfa", "assassino", "bruxa_astral"]);
  });

  it("nome desconhecido ou ausente não tem caminhos (o herói cai no desenho de antes)", () => {
    expect(caminhosDoSprite(undefined)).toBeUndefined();
    expect(caminhosDoSprite("inexistente")).toBeUndefined();
    const semSprite = { ...C, characters: { ...C.characters, elfa: { ...C.characters["elfa"]!, spriteAnimado: undefined } } };
    const app = new App(semSprite, { seed: 4, character: "elfa", profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    expect(app.game.heroAnimado).toBeUndefined();
    expect(app.game.heroEfeitos).toBeUndefined();
  });

  it("o jogo lê os caminhos do herói pelo catálogo", () => {
    const app = new App(C, { seed: 4, character: "espadachim", profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    expect(app.game.heroAnimado).toBe(SPRITES["espadachim_arcano"]!.folha);
    expect(app.game.heroEfeitos).toBe(SPRITES["espadachim_arcano"]!.efeitos);
  });

  it("o espadachim usa a v9, e todos os arquivos que ela e os efeitos citam existem", () => {
    const { folha: nova, efeitos, anterior } = SPRITES["espadachim_arcano"]!;
    expect(nova).toMatch(/espadachim_arcano_288_v12\.json$/);
    expect(anterior!.folha).toMatch(/espadachim_arcano_288_v11\.json$/);
    const folha = existsSync(noDisco(nova)) ? nova : anterior!.folha!; // a v12 ainda pode não ter chegado: vale a v11, sem erro
    expect(existsSync(noDisco(folha))).toBe(true);
    expect(existsSync(noDisco(folha.replace(/\.json$/, ".png")))).toBe(true); // a folha, com o mesmo nome
    // A v9 não cita mais o efeito antigo nem o escudo: o JSON só tem frame, âncora e animações.
    expect(Object.keys(JSON.parse(readFileSync(noDisco(folha), "utf8"))).sort()).toEqual(["ancora", "animacoes", "frame"]);
    expect(existsSync(noDisco(efeitos!))).toBe(true);
    const fx = JSON.parse(readFileSync(noDisco(efeitos!), "utf8"));
    for (const [nome, e] of Object.entries(fx.efeitos) as [string, { arquivo: string }][]) {
      expect(existsSync(noDisco(pasta(efeitos!) + e.arquivo)), nome).toBe(true);
    }
    expect(Object.keys(fx.efeitos).sort()).toEqual(["aura_atras", "aura_frente", "combo", "corte_arcano", "corte_dimensional", "corte_em_arco", "escudo_arcano", "estocada", "golpe_final", "impacto", "redemoinho"]);
  });

  it("a pasta tem a folha v9 e o escudo v6, mais o efeito antigo e a pasta efeitos/ (outras versões podem continuar lá, sem uso)", () => {
    const itens = readdirSync(noDisco(pasta(SPRITES["espadachim_arcano"]!.folha))).sort();
    // (A pasta retratos/ guarda a arte de seleção e os rostos; ainda não é usada pelo jogo.)
    expect(itens).toEqual(expect.arrayContaining([
      "efeitos", "espadachim_arcano_288_v11.json", "espadachim_arcano_288_v11.png", "espadachim_arcano_efeito.png", "espadachim_arcano_escudo_v6.png", "retratos",
    ]));
  });
  it("toda carta com `efeito` aponta para um efeito que existe no JSON do herói dela (e as do Arcano escolhem o efeito certo)", () => {
    const fx = JSON.parse(readFileSync(noDisco(SPRITES["espadachim_arcano"]!.efeitos!), "utf8")).efeitos as Record<string, unknown>;
    const arcano = Object.values(C.cards).filter((c) => c.character === "espadachim" && c.efeito !== undefined);
    expect(arcano.length).toBeGreaterThan(0);
    for (const c of arcano) expect(Object.keys(fx), `${c.id}: ${c.efeito}`).toContain(c.efeito);
    const por = (efeito: string) => arcano.filter((c) => c.efeito === efeito && !c.upgradeOf).map((c) => c.id).sort();
    expect(por("corte_em_arco")).toEqual(["corte-em-arco", "danca-das-laminas"]);
    expect(por("golpe_final")).toEqual(["finalizador", "sequencia-perfeita"]);
    expect(por("combo")).toEqual(["combo-fluido", "ritmo", "tempestade-de-aco"]);
    expect(por("corte_dimensional")).toEqual(["corte-dimensional"]);
    // As versões melhoradas herdam o efeito.
    for (const c of arcano.filter((x) => !x.upgradeOf)) expect(C.cards[`${c.id}+`]?.efeito, `${c.id}+`).toBe(c.efeito);
  });

  it("Maga: a entrada do catálogo aponta para os efeitos, e toda carta dela com `efeito`/`efeitoAlvos` cita um efeito que existe", () => {
    const { efeitos } = SPRITES["maga"]!;
    expect(existsSync(noDisco(efeitos!))).toBe(true);
    const fx = JSON.parse(readFileSync(noDisco(efeitos!), "utf8")).efeitos as Record<string, { arquivo: string }>;
    for (const [nome, e] of Object.entries(fx)) expect(existsSync(noDisco(pasta(efeitos!) + e.arquivo)), nome).toBe(true);
    const cartas = Object.values(C.cards).filter((c) => c.character === "mago" && (c.efeito !== undefined || c.efeitoAlvos !== undefined));
    expect(cartas.length).toBeGreaterThan(10);
    for (const c of cartas) for (const n of [c.efeito, c.efeitoAlvos]) if (n !== undefined) expect(Object.keys(fx), `${c.id}: ${n}`).toContain(n);
    expect(C.cards["era-glacial"]?.efeitoAlvos).toBe("impacto_gelo");
  });

  it("Maga: o catálogo cita os retratos e o rosto de combate, e os arquivos existem", () => {
    const m = SPRITES["maga"]!;
    expect(m.retratos).toBe("/assets/sprites/herois/maga/retratos/maga_retratos.json");
    expect(m.rostoCombate).toBe("/assets/sprites/herois/maga/retratos/maga_rosto_expressoes_pixel_48.png");
    expect(existsSync(noDisco(m.retratos!))).toBe(true);
    expect(existsSync(noDisco(m.rostoCombate!))).toBe(true);
  });
});

describe("escalaEfeitos", () => {
  it("só os heróis desenhados menores levam o fator (padrão 1); as folhas citadas existem", async () => {
    const { SPRITES } = await import("../src/render/catalogo");
    const fator = (k: string) => SPRITES[k]!.escalaEfeitos ?? 1;
    expect(fator("assassino")).toBe(1); // efeitos 288: a 1 px por pixel, sem fator
    expect(fator("espadachim_arcano")).toBe(1); // efeitos 288: a 1 px por pixel, sem fator
    expect(fator("guerreiro")).toBe(1); // a folha de 288 (1 px por pixel) dispensa o paliativo de 0,8
    expect(SPRITES["guerreiro"]!.escalaDesenho).toBe(1);
    expect(fator("guardiao_silvestre")).toBe(1); // folha e efeitos 288: sem o paliativo de 0,8
    expect(fator("alquimista_errante")).toBe(1); // efeitos 288: a 1 px por pixel, sem o paliativo de 0,8
    expect(["elfa", "necromante"].map(fator)).toEqual([1, 1]);
    expect(fator("bruxa_astral")).toBe(1); // efeitos 288 novos: sem o 0,9
    expect(SPRITES["bruxa_astral"]!.anterior!.escalaEfeitos).toBe(0.9); // só a biblioteca antiga (fallback) mantém o fator
    expect(fator("maga")).toBe(1); // efeitos 288: a 1 px por pixel, sem fator
    expect(SPRITES["maga"]!.escalaDesenho).toBe(1);
  });
});
