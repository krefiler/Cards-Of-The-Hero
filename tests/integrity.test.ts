// Edição do save e do perfil fora do jogo (localStorage, arquivo exportado): recusada, sem derrubar o jogo.
import { describe, expect, it } from "vitest";
import {
  activeModifiers, createProfile, createRun, makeProfileFile, makeSave, restoreProfile, restoreRun, serializeProfile, serializeRun, sign, verify,
  type Profile, type RunState,
} from "../src/engine";
import { content as C } from "../src/data";
import { botStep } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { MemoryStore, PROFILE_KEY, SAVE_KEY, Persistence } from "../src/ui/storage";

const run = () => createRun(C, { seed: 5, character: "guerreiro" });
/** Edita o texto do save como quem mexe no localStorage pelo inspetor do navegador. */
const edit = (text: string, patch: (r: Record<string, unknown>) => void): string => {
  const data = JSON.parse(text);
  patch(data.run);
  return JSON.stringify(data);
};
const tampered = (text: string) => restoreRun(C, text);

describe("assinatura", () => {
  it("muda com qualquer caractere e só confere com o texto igual", () => {
    expect(sign("abc")).toBe(sign("abc"));
    expect(sign("abc")).not.toBe(sign("abd"));
    expect(sign("")).not.toBe(sign(" "));
    expect(verify("abc", sign("abc"))).toBe(true);
    expect(verify("abc", sign("abd"))).toBe(false);
    expect(verify("abc", undefined)).toBe(false);
    expect(verify("abc", 123)).toBe(false);
  });
});

describe("save editado à mão", () => {
  it("o save de verdade carrega; mudar a vida (como no print: 75000) é recusado", () => {
    const text = serializeRun(run());
    expect(restoreRun(C, text).ok).toBe(true);
    for (const field of ["hp", "maxHp", "gold", "act", "fights", "nextUid"]) {
      const r = tampered(edit(text, (x) => { x[field] = 75000; }));
      expect(r.ok, field).toBe(false);
      if (!r.ok) expect(r.reason).toBe("tampered");
    }
    const r = tampered(edit(text, (x) => { x["hp"] = 75000; x["maxHp"] = 75000; }));
    expect(r).toMatchObject({ ok: false, reason: "tampered" });
    if (!r.ok) expect(r.message).toMatch(/alterado/);
  });

  it("mexer em baralho, relíquias, poções, mapa, semente ou modificadores também quebra a assinatura", () => {
    const text = serializeRun(run());
    const patches: ((x: Record<string, unknown>) => void)[] = [
      (x) => { (x["deck"] as unknown[]).push({ uid: 999, id: "ira" }); },
      (x) => { x["relics"] = ["medalha-de-ferro", "nucleo-instavel"]; },
      (x) => { x["potions"] = ["p", "p"]; },
      (x) => { x["seed"] = 1; },
      (x) => { x["modifiers"] = [{ type: "gold", amount: 9999 }]; },
      (x) => { x["balanced"] = true; },
      (x) => { (x["rng"] as { state: number }).state = 1; },
    ];
    for (const p of patches) expect(tampered(edit(text, p))).toMatchObject({ ok: false, reason: "tampered" });
  });

  it("tirar a assinatura ou trocar por outra também é recusado", () => {
    const data = JSON.parse(serializeRun(run()));
    delete data.sig;
    expect(restoreRun(C, JSON.stringify(data))).toMatchObject({ ok: false, reason: "tampered" });
    expect(restoreRun(C, JSON.stringify({ ...data, sig: "abc" }))).toMatchObject({ ok: false, reason: "tampered" });
  });

  it("quem refaz a assinatura ainda esbarra nos limites do que se alcança jogando", () => {
    const base = run();
    const forged = (patch: Partial<RunState> | Record<string, unknown>) => restoreRun(C, makeSave({ ...base, ...patch }));
    const impossible: Record<string, Record<string, unknown>> = {
      "vida acima do máximo": { hp: 75000 },
      "vida zerada": { hp: 0 },
      "vida máxima inflada": { hp: 75000, maxHp: 75000 },
      "vida máxima menor que a do personagem": { hp: 10, maxHp: 10 },
      "ouro absurdo": { gold: 99999999 },
      "ouro negativo": { gold: -5 },
      "baralho gigante": { deck: Array.from({ length: 400 }, (_, i) => ({ uid: i + 1, id: "golpe" })), nextUid: 500 },
      "cartas com o mesmo uid": { deck: [{ uid: 1, id: "golpe" }, { uid: 1, id: "defesa" }] },
      "poções demais": { potions: Object.keys(C.potions).slice(0, 1).flatMap((p) => [p, p, p, p, p, p]) },
      "melhoria que não existe": { modifiers: [{ type: "gold", amount: 1 }, { type: "maxHp", amount: 1 }] },
      "melhoria acima do máximo": { modifiers: [{ type: "gold", amount: 100000 }] },
      "melhoria de outro personagem": { modifiers: [{ type: "cardDamage", card: "centelha", amount: 1 }] },
      "Modo Equilibrado com melhorias": { balanced: true, modifiers: [{ type: "gold", amount: 10 }] },
      "contadores absurdos": { fights: 999999 },
    };
    for (const [why, patch] of Object.entries(impossible)) {
      const r = forged(patch);
      expect(r.ok, why).toBe(false);
    }
  });

  it("melhorias legítimas, no máximo possível, não são confundidas com trapaça", () => {
    const maxed: Profile = {
      ...createProfile(), xp: { mago: 1e6 },
      workshop: Object.fromEntries(C.progression.workshop.map((w) => [w.id, w.unlocks.length])),
      talents: { mago: Object.fromEntries(C.progression.talents.filter((t) => t.character === "mago").map((t) => [t.id, t.costs.length])) },
    };
    const mods = activeModifiers(C, maxed, "mago");
    expect(restoreRun(C, serializeRun(createRun(C, { seed: 3, character: "mago", ascension: 8, modifiers: mods }))).ok).toBe(true);
    expect(restoreRun(C, serializeRun(createRun(C, { seed: 3, character: "mago", modifiers: mods, balanced: true }))).ok).toBe(true);
  });

  it("nenhuma run jogada de verdade vira 'impossível': o robô joga e cada passo é restaurado", () => {
    for (const [character, ascension] of [["guerreiro", 0], ["mago", 3], ["elfa", 8], ["guerreiro", 8]] as const) {
      for (let seed = 1; seed <= 3; seed++) {
        let state = createRun(C, { seed, character, ascension });
        for (let i = 0; i < 80 && state.phase !== "won" && state.phase !== "dead"; i++) {
          if (state.phase !== "combat") {
            const back = restoreRun(C, serializeRun(state));
            expect(back.ok, `${character} ${ascension} semente ${seed} passo ${i} (${state.phase})`).toBe(true);
          }
          state = botStep(C, state);
        }
      }
    }
  });

  it("o jogo avisa e não carrega o save alterado (e não o apaga)", () => {
    const store = new MemoryStore();
    const text = edit(serializeRun(run()), (x) => { x["hp"] = 75000; x["maxHp"] = 75000; });
    store.setItem(SAVE_KEY, text);
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store }, () => 9);
    expect(app.active).toBe(false);
    expect(app.notice).toMatch(/não foi carregado|não pôde ser carregado/);
    expect(app.notice).toMatch(/alterado|impossível/);
    expect(store.getItem(SAVE_KEY)).toBe(text);
    expect(app.importSave(text)).toBe(false);
    expect(app.active).toBe(false);
  });
});

describe("perfil editado à mão", () => {
  const good: Profile = { ...createProfile(), runs: 3, xp: { mago: 400 }, talents: { mago: { "mg-pele-arcana": 2 } }, arvores: ["mago"], workshop: { "corpo-forte": 1 } };

  it("o perfil de verdade carrega; mudar o XP ou os talentos no texto (ou acrescentar um campo) quebra a assinatura", () => {
    const text = serializeProfile(good);
    expect(restoreProfile(text, C)).toEqual({ ok: true, profile: good });
    const edit2 = (patch: (p: Record<string, unknown>) => void) => {
      const d = JSON.parse(text);
      patch(d.profile);
      return JSON.stringify(d);
    };
    for (const patch of [
      (p: Record<string, unknown>) => { p["essence"] = 999999; }, // campo que não existe mais: a assinatura barra do mesmo jeito
      (p: Record<string, unknown>) => { p["xp"] = { mago: 999999 }; },
      (p: Record<string, unknown>) => { p["workshop"] = { "segunda-chance": 1 }; },
      (p: Record<string, unknown>) => { p["unlocked"] = ["chefe-do-ato-1"]; },
    ]) {
      expect(restoreProfile(edit2(patch), C)).toMatchObject({ ok: false, reason: "tampered" });
    }
    const noSig = JSON.parse(text);
    delete noSig.sig;
    expect(restoreProfile(JSON.stringify(noSig), C)).toMatchObject({ ok: false, reason: "tampered" });
  });

  it("quem refaz a assinatura esbarra em valores impossíveis", () => {
    const forged = (p: object) => restoreProfile(makeProfileFile({ ...good, ...p }), C);
    expect(forged({ xp: { mago: -5 } })).toMatchObject({ ok: false, reason: "tampered" });
    expect(forged({ runs: -1 })).toMatchObject({ ok: false });
    expect(forged({ workshop: { "corpo-forte": 99 } })).toMatchObject({ ok: false });
    expect(forged({ workshop: { inventada: 1 } })).toMatchObject({ ok: false });
    expect(forged({ talents: { mago: { "mg-pele-arcana": 5 } } })).toMatchObject({ ok: false });
    expect(forged({ talents: { mago: { fantasma: 1 } } })).toMatchObject({ ok: false });
    expect(forged({ talents: { mago: { "mg-pele-arcana": 3, "mg-heranca-arcana": 1, "mg-chama-viva": 1 } }, xp: { mago: 100 } })).toMatchObject({ ok: false }); // mais talentos que pontos
    expect(forged({ ascension: { guerreiro: 99 } })).toMatchObject({ ok: false });
    expect(forged({ unlocked: ["marco-inventado"] })).toMatchObject({ ok: false });
    expect(forged({ xp: { mago: 999999 } })).toMatchObject({ ok: true }); // XP alto não dá para provar: só a assinatura os guarda
  });

  it("o navegador descarta o perfil alterado, guarda uma cópia e recomeça limpo (e volta a gravar)", () => {
    const store = new MemoryStore();
    const bad = JSON.stringify({ ...JSON.parse(serializeProfile(good)), profile: { ...good, xp: { mago: 999999 } } });
    store.setItem(PROFILE_KEY, bad);
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store }, () => 9);
    expect(app.profile).toEqual(createProfile());
    expect(app.notice).toMatch(/alterado fora do jogo/);
    expect(app.notice).toMatch(/reiniciado/);
    expect(store.getItem(`${PROFILE_KEY}.rejected`)).toBe(bad);
    const persistence = new Persistence(store, C);
    expect(persistence.loadProfile().error).toMatch(/alterado/); // ainda é o perfil ruim até o jogo gravar
    persistence.saveProfile(createProfile());
    expect(persistence.loadProfile()).toEqual({ profile: createProfile(), error: null });
  });

  it("perfil de outra versão continua só avisando, sem apagar nem sobrescrever", () => {
    const store = new MemoryStore();
    const future = JSON.stringify({ format: "cards-of-the-hero/profile", version: 99, profile: good });
    store.setItem(PROFILE_KEY, future);
    const persistence = new Persistence(store, C);
    expect(persistence.loadProfile().error).toMatch(/versão/);
    persistence.saveProfile(createProfile());
    expect(store.getItem(PROFILE_KEY)).toBe(future);
  });

  it("jogar com um perfil que só tem os valores legítimos funciona de ponta a ponta", () => {
    const store = new MemoryStore();
    store.setItem(PROFILE_KEY, serializeProfile(good));
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store }, () => 9);
    expect(app.notice).toBe("");
    expect(app.profile).toEqual(good);
    app.pressTitle(1);
    app.keyDown("1");
    app.keyDown("Enter");
    expect(app.run.maxHp).toBe(C.characters["guerreiro"]!.maxHp + 2); // Guerreiro + Corpo Forte (os talentos do perfil são do Mago)
    expect(restoreRun(C, store.getItem(SAVE_KEY)!).ok).toBe(true);
  });
});
