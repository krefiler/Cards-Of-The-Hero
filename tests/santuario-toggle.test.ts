// Santuário do Herói: depois de liberada por marco, a melhoria pode ser desligada e ligada de novo (para testar builds).
// Padrão: ligada. Desligada, ela não entra na run. Bloqueada (nível 0) não pode ser alternada. A escolha fica no perfil (versão 9).
import { describe, expect, it } from "vitest";
import {
  PROFILE_VERSION, activeModifiers, alternarSantuario, createProfile, createRun, makeProfileFile, restoreProfile,
  workshopDesligado, workshopLevel, workshopLigado, workshopNivelEfetivo, type Profile,
} from "../src/engine";
import { content as C } from "../src/data";
import { sign } from "../src/engine/integrity";
import { App } from "../src/ui/app";
import { MemoryStore, PROFILE_KEY } from "../src/ui/storage";
import { SANT_ALTERNAR, santEmblemaCentro } from "../src/ui/layout";

const W = C.progression.workshop;
const H = "guerreiro";
const perfil = (workshop: Record<string, number> = {}, extra: Partial<Profile> = {}): Profile => ({ ...createProfile(), workshop, ...extra });
const arquivo = (version: number, profile: object) => JSON.stringify({ format: "cards-of-the-hero/profile", version, profile, sig: sign(JSON.stringify(profile)) });
const tipos = (p: Profile) => activeModifiers(C, p, H).map((m) => JSON.stringify(m)).sort();

const abrir = (profile: Profile, storage = new MemoryStore()): App => {
  const app = new App(C, { seed: 7, character: H, chooseCharacter: true, title: true, storage, profile }, () => 9);
  app.abrirSantuario();
  return app;
};
const indice = (id: string) => W.findIndex((w) => w.id === id);
const clicar = (app: App, id: string) => { const c = santEmblemaCentro(indice(id), W.length); app.pointerDown(c.x, c.y); };
const clicarBotao = (app: App) => app.pointerDown(SANT_ALTERNAR.x + SANT_ALTERNAR.w / 2, SANT_ALTERNAR.y + SANT_ALTERNAR.h / 2);

describe("Santuário: liga/desliga no perfil", () => {
  it("a versão do perfil é 9", () => {
    expect(PROFILE_VERSION).toBe(9);
    expect(JSON.parse(makeProfileFile(createProfile())).version).toBe(9);
  });

  it("migração da versão 8: tudo continua igual e as melhorias começam ligadas", () => {
    const antigo = {
      runs: 12, wins: { guerreiro: 2 }, best: { guerreiro: { won: true, act: 3, floor: 15, ascension: 4 } }, unlocked: [],
      ascension: { guerreiro: 3 }, xp: { guerreiro: 2000 }, talents: {}, workshop: { "bolsa-de-viagem": 2, "corpo-forte": 1 },
      santuario: ["bolsa-de-viagem:1", "bolsa-de-viagem:2", "corpo-forte:1"],
    };
    const r = restoreProfile(arquivo(8, antigo), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile).toEqual({ ...antigo, santuarioDesligado: [] });
    for (const id of Object.keys(antigo.workshop)) expect(workshopLigado(r.profile, id)).toBe(true);
    expect(tipos(r.profile)).toEqual(tipos({ ...createProfile(), ...antigo } as Profile));
  });

  it("perfis mais antigos (versão 1) também chegam com a lista de desligadas vazia", () => {
    const r = restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: 1, profile: { runs: 1, wins: {}, best: {}, unlocked: [], ascension: {} } }), C);
    expect(r.ok && r.profile.santuarioDesligado).toEqual([]);
  });

  it("perfil com a lista de desligadas inválida é recusado", () => {
    const p = { ...createProfile(), santuarioDesligado: [3] };
    expect(restoreProfile(arquivo(9, p), C)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("desligar tira o efeito da run; ligar de novo devolve", () => {
    const p = perfil({ "bolsa-de-viagem": 2, "corpo-forte": 3 });
    const bolsa = C.progression.workshop.find((w) => w.id === "bolsa-de-viagem")!;
    const temBolsa = (q: Profile) => activeModifiers(C, q, H).some((m) => m.type === bolsa.effects[0]!.type && "amount" in m && m.amount === (bolsa.effects[0] as { amount: number }).amount * 2);
    expect(temBolsa(p)).toBe(true);
    const off = alternarSantuario(p, "bolsa-de-viagem");
    expect(p.santuarioDesligado).toBeUndefined(); // não altera o original
    expect(workshopDesligado(off, "bolsa-de-viagem")).toBe(true);
    expect(workshopLevel(off, "bolsa-de-viagem")).toBe(2); // o nível liberado continua
    expect(workshopNivelEfetivo(off, "bolsa-de-viagem")).toBe(0);
    expect(temBolsa(off)).toBe(false);
    expect(workshopLigado(off, "corpo-forte")).toBe(true); // as outras seguem ligadas
    const on = alternarSantuario(off, "bolsa-de-viagem");
    expect(workshopLigado(on, "bolsa-de-viagem")).toBe(true);
    expect(tipos(on)).toEqual(tipos(p));
  });

  it("desligar todas deixa a run sem nenhum modificador do Santuário", () => {
    let p = perfil(Object.fromEntries(W.map((w) => [w.id, w.unlocks.length])));
    expect(activeModifiers(C, p, H).length).toBeGreaterThan(0);
    for (const w of W) p = alternarSantuario(p, w.id);
    expect(activeModifiers(C, p, H)).toEqual([]);
    const run = createRun(C, { seed: 1, character: H, modifiers: activeModifiers(C, p, H) });
    expect(run.modifiers).toEqual([]);
  });

  it("melhoria bloqueada (nível 0) não pode ser alternada", () => {
    const p = perfil({ "corpo-forte": 1 });
    expect(alternarSantuario(p, "bolsa-de-viagem")).toBe(p);
    expect(alternarSantuario(p, "nao-existe")).toBe(p);
    expect(workshopDesligado(p, "bolsa-de-viagem")).toBe(false);
  });

  it("a escolha fica guardada no perfil salvo e volta ao carregar", () => {
    const store = new MemoryStore();
    const app = abrir(perfil({ "bolsa-de-viagem": 1, "segunda-chance": 1 }), store);
    app.santuarioFoco = indice("segunda-chance");
    app.keyDown("Enter");
    expect(app.profile.santuarioDesligado).toEqual(["segunda-chance"]);
    const salvo = store.getItem(PROFILE_KEY);
    expect(salvo).toBeTruthy();
    const r = restoreProfile(salvo!, C);
    expect(r.ok && r.profile.santuarioDesligado).toEqual(["segunda-chance"]);
    if (r.ok) expect(workshopDesligado(r.profile, "segunda-chance")).toBe(true);
  });
});

describe("Santuário: liga/desliga na tela", () => {
  it("clicar de novo no emblema liberado já selecionado desliga e liga", () => {
    const app = abrir(perfil({ "bolsa-de-viagem": 2 }));
    app.santuarioFoco = indice("corpo-forte");
    clicar(app, "bolsa-de-viagem"); // primeiro clique só seleciona
    expect(app.santuarioFoco).toBe(indice("bolsa-de-viagem"));
    expect(workshopDesligado(app.profile, "bolsa-de-viagem")).toBe(false);
    clicar(app, "bolsa-de-viagem");
    expect(workshopDesligado(app.profile, "bolsa-de-viagem")).toBe(true);
    clicar(app, "bolsa-de-viagem");
    expect(workshopDesligado(app.profile, "bolsa-de-viagem")).toBe(false);
  });

  it("o botão do painel e Enter/Espaço alternam a melhoria selecionada", () => {
    const app = abrir(perfil({ "corpo-forte": 1 }));
    app.santuarioFoco = indice("corpo-forte");
    clicarBotao(app);
    expect(workshopDesligado(app.profile, "corpo-forte")).toBe(true);
    app.keyDown(" ");
    expect(workshopDesligado(app.profile, "corpo-forte")).toBe(false);
    app.keyDown("Enter");
    expect(workshopDesligado(app.profile, "corpo-forte")).toBe(true);
  });

  it("número seleciona; o mesmo número de novo alterna a liberada", () => {
    const app = abrir(perfil({ "corpo-forte": 1 }));
    const k = String(indice("corpo-forte") + 1);
    app.santuarioFoco = 0;
    if (app.santuarioFoco !== indice("corpo-forte")) app.keyDown(k);
    expect(app.santuarioFoco).toBe(indice("corpo-forte"));
    expect(workshopDesligado(app.profile, "corpo-forte")).toBe(false);
    app.keyDown(k);
    expect(workshopDesligado(app.profile, "corpo-forte")).toBe(true);
  });

  it("bloqueada: clique, botão, número e Enter não alternam e mostram o aviso", () => {
    const app = abrir(perfil());
    const i = indice("bolsa-de-viagem");
    app.santuarioFoco = i;
    clicar(app, "bolsa-de-viagem");
    clicarBotao(app);
    app.keyDown(String(i + 1));
    app.keyDown("Enter");
    expect(app.profile.santuarioDesligado ?? []).toEqual([]);
    expect(app.notice).toContain("bloqueada");
  });
});
