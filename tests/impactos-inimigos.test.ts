// Impactos dos ataques dos inimigos (biblioteca 288): o do tipo do golpe, centrado no alvo; forte para golpe pesado ou atacante elite/chefe.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { carregarEfeitos, limparCacheDeEfeitos, type BibliotecaDeEfeitos } from "../src/render/efeitos";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";

const RAIZ = new URL("../public", import.meta.url).pathname;
const URL_LIB = "/assets/sprites/inimigos/_impactos/inimigos_impactos_288.json";
const fakeCtx = () => new Proxy({} as Record<string | symbol, unknown>, {
  get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
  set(t, p, v) { t[p] = v; return true; },
}) as unknown as CanvasRenderingContext2D;

async function combate(encontro: string) {
  limparCacheDeEfeitos();
  const app = new App(C, { seed: 4, character: "guerreiro", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  void encontro;
  const deps = {
    json: async (u: string) => JSON.parse(readFileSync(RAIZ + u, "utf8")),
    imagem: async (u: string) => { const b = readFileSync(RAIZ + u); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) } as never; },
  };
  const r = new Renderer(fakeCtx(), app, 1, undefined, (u) => carregarEfeitos(u, deps));
  for (let i = 0; i < 3; i++) { app.update(16); r.frame(); }
  await new Promise((res) => setTimeout(res, 30));
  app.update(16); r.frame();
  const p = r as unknown as {
    bibImpactosInimigos: BibliotecaDeEfeitos | null; tipoDoInimigo: string; ultimoAtaqueInimigo: unknown;
    impactoDeInimigo(alvo: unknown, peso: string): void; game: { time: number; view: { enemies: { defId: string }[] } };
  };
  const golpe = (tipo: string, peso: string, defId?: string, alvo: unknown = "player") => {
    (p.bibImpactosInimigos!.ativos as unknown as unknown[]).length = 0;
    if (defId) p.game.view.enemies[0]!.defId = defId;
    p.tipoDoInimigo = tipo;
    p.ultimoAtaqueInimigo = { enemy: 0, acao: "ataque", t: p.game.time };
    p.impactoDeInimigo(alvo, peso);
    return p.bibImpactosInimigos!.ativos.map((e) => e.nome);
  };
  return { p, golpe };
}

describe("impactos dos ataques dos inimigos", () => {
  it("a biblioteca 288 traz os seis impactos, de 288x288", async () => {
    const { p } = await combate("goblin");
    expect(p.bibImpactosInimigos).not.toBeNull();
    expect([...p.bibImpactosInimigos!.nomes].sort()).toEqual(["impacto_contundente", "impacto_contundente_forte", "impacto_fogo", "impacto_lamina", "impacto_lamina_forte", "impacto_mordida"]);
    expect(p.bibImpactosInimigos!.escalaPropria).toBe(true);
  });

  it("toca o impacto do tipo do golpe, centrado no corpo do alvo", async () => {
    const { p, golpe } = await combate("goblin");
    const normal = Object.keys(p.game.view.enemies).length > 0 ? p.game.view.enemies[0]!.defId : "";
    expect(normal).not.toBe("");
    expect(golpe("lamina", "leve", "goblin")).toEqual(["impacto_lamina"]);
    expect(golpe("contundente", "medio", "goblin")).toEqual(["impacto_contundente"]);
    expect(golpe("fogo", "leve", "goblin")).toEqual(["impacto_fogo"]);
    expect(golpe("mordida", "leve", "goblin")).toEqual(["impacto_mordida"]);
    const e = p.bibImpactosInimigos!.ativos[0]!;
    expect(e.origem).toEqual({ x: 144, y: 144 });
  });

  it("golpe pesado ou enorme, ou atacante elite/chefe: versão forte (lâmina e contundente)", async () => {
    const { golpe } = await combate("goblin");
    expect(golpe("contundente", "pesado", "goblin")).toEqual(["impacto_contundente_forte"]);
    expect(golpe("lamina", "enorme", "goblin")).toEqual(["impacto_lamina_forte"]);
    expect(golpe("contundente", "leve", "ogro-brutamontes")).toHaveLength(1);
    const act = C.acts.flatMap((a) => [...a.elites, a.boss]);
    expect(act.length).toBeGreaterThan(0);
    expect(golpe("lamina", "leve", act[0])).toEqual(["impacto_lamina_forte"]);
    expect(golpe("fogo", "enorme", "goblin")).toEqual(["impacto_fogo"]); // fogo e mordida só têm uma versão
  });

  it("tipo sem impacto na biblioteca usa o contundente; sem ataque recente, nada toca", async () => {
    const { p, golpe } = await combate("goblin");
    expect(golpe("perfurante", "leve", "goblin")).toEqual(["impacto_contundente"]);
    (p.bibImpactosInimigos!.ativos as unknown as unknown[]).length = 0;
    p.ultimoAtaqueInimigo = null;
    p.impactoDeInimigo("player", "leve");
    expect(p.bibImpactosInimigos!.ativos).toHaveLength(0);
  });
});
