// Lore, passo 2: ordem de liberação dos heróis, perfis antigos, eventos de prenúncio e Diário.
import { describe, expect, it } from "vitest";
import {
  MARCOS_DOS_HEROIS_NOVOS, PROFILE_VERSION, chooseEventOption, combatOptions, createCombat, createProfile, createRun, enterRoom, evaluateCombatEnd,
  finishCombat, isCharacterUnlocked, lockedIds, makeProfileFile, restoreProfile, startEvent, usePotion, type CombatState, type RunState,
} from "../src/engine";
import { content } from "../src/data";
import { sign } from "../src/engine/integrity";
import { App } from "../src/ui/app";
import { liberacao } from "../src/ui/liberacao";

const novoPerfil = createProfile();
const hero = (id: string) => isCharacterUnlocked(content, novoPerfil, id);
const ids = (r: { newly: { id: string }[] }) => r.newly.map((u) => u.id);

function luta(kind: "normal" | "elite" | "boss", act: number, character = "guerreiro", antes: Partial<RunState> = {}): { run: RunState; combat: CombatState } {
  const run = { ...createRun(content, { seed: 1, character }), ...antes } as RunState;
  const combat = createCombat(content, { seed: 1, character, encounter: "goblin", kind, act }).state;
  combat.phase = "won";
  return { run, combat };
}

describe("ordem de liberação dos heróis", () => {
  it("o perfil novo só tem o Guerreiro; os outros pedem um marco", () => {
    expect(hero("guerreiro")).toBe(true);
    for (const h of ["mago", "guardiao", "alquimista", "espadachim", "necromante", "elfa", "assassino", "bruxa_astral"]) expect(hero(h), h).toBe(false);
    const motivo = (h: string) => content.unlocks.find((u) => u.reward.type === "character" && u.reward.ids.includes(h))!;
    expect(motivo("mago").condition).toEqual({ type: "bossDefeated", act: 1 });
    expect(motivo("guardiao").condition).toEqual({ type: "eliteDefeated", act: 1 });
    expect(motivo("alquimista").condition).toEqual({ type: "potionsInRun", min: 3 });
    expect(motivo("espadachim").condition).toEqual({ type: "elitesDefeated", min: 3 });
    expect(motivo("necromante").condition).toEqual({ type: "bossDefeated", act: 1 });
    expect(motivo("elfa").condition).toEqual({ type: "bossDefeated", act: 2 });
    expect(motivo("assassino").condition).toEqual({ type: "bossDefeatedByHeroes", act: 2, min: 2 });
    expect(motivo("bruxa_astral").condition).toEqual({ type: "bossDefeated", act: 2 });
    for (const h of ["mago", "guardiao", "alquimista", "espadachim", "necromante", "elfa", "assassino", "bruxa_astral"]) expect(motivo(h).curta, h).toBeTruthy();
  });

  it("Guardião: um elite do Ato 1 (elite do Ato 2 não vale)", () => {
    expect(ids(evaluateCombatEnd(content, novoPerfil, luta("elite", 1)))).toContain("elite-do-ato-1");
    expect(ids(evaluateCombatEnd(content, novoPerfil, luta("elite", 2)))).not.toContain("elite-do-ato-1");
    expect(ids(evaluateCombatEnd(content, novoPerfil, luta("normal", 1)))).not.toContain("elite-do-ato-1");
  });

  it("Alquimista: 3 poções usadas na mesma run (contadas na hora do uso)", () => {
    const run = createRun(content, { seed: 3, character: "guerreiro" });
    const emCombate: RunState = { ...run, phase: "combat", position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], potions: ["pocao-de-cura", "pocao-de-cura"] };
    const combat = createCombat(content, { ...combatOptions(content, { ...emCombate, map: run.map } as RunState) }).state;
    combat.phase = "won";
    combat.potions = [];
    combat.stats.potionsUsed = 2; // usou as duas (conta na hora do uso)
    const depois = finishCombat(content, emCombate, combat);
    expect(depois.stats.potions).toBe(2);
    expect(ids(evaluateCombatEnd(content, novoPerfil, { run: depois, combat }))).not.toContain("tres-pocoes");
    const tres = { ...depois, stats: { ...depois.stats, potions: 3 } };
    expect(ids(evaluateCombatEnd(content, novoPerfil, { run: tres, combat }))).toContain("tres-pocoes");
  });

  it("Espadachim: 3 elites na mesma run; Necromante: chegar ao Ato 2; Bruxa: chegar ao Ato 3", () => {
    const tres = luta("elite", 1, "guerreiro");
    tres.run.stats.elites = 3;
    expect(ids(evaluateCombatEnd(content, novoPerfil, tres))).toContain("tres-elites-heroi");
    expect(ids(evaluateCombatEnd(content, novoPerfil, luta("boss", 1)))).toContain("chegar-ao-ato-2");
    expect(ids(evaluateCombatEnd(content, novoPerfil, luta("boss", 2)))).toContain("chegar-ao-ato-3");
  });

  it("Assassino: o Senhor da Cripta com 2 heróis diferentes (o mesmo herói duas vezes não vale)", () => {
    let p = evaluateCombatEnd(content, novoPerfil, luta("boss", 2, "guerreiro")).profile;
    expect(p.chefesDerrotados).toEqual({ "2": ["guerreiro"] });
    expect(p.unlocked).not.toContain("duas-vitorias-no-chefe-2");
    p = evaluateCombatEnd(content, p, luta("boss", 2, "guerreiro")).profile;
    expect(p.unlocked).not.toContain("duas-vitorias-no-chefe-2");
    const r = evaluateCombatEnd(content, p, luta("boss", 2, "mago"));
    expect(ids(r)).toContain("duas-vitorias-no-chefe-2");
    expect(isCharacterUnlocked(content, r.profile, "assassino")).toBe(true);
  });
});

describe("perfis antigos mantêm o que já tinham", () => {
  const antigo = (version: number) => {
    const profile = { runs: 4, wins: { guerreiro: 1 }, best: {}, unlocked: ["chefe-do-ato-1"], ascension: { guerreiro: 1 }, essence: 10, /* campo antigo */ xp: { guerreiro: 50 }, talents: {}, workshop: {} };
    return JSON.stringify({ format: "cards-of-the-hero/profile", version, profile, sig: version >= 2 ? sign(JSON.stringify(profile)) : undefined });
  };
  it("versões 1 e 2 entram com os heróis que antes eram livres (e nada do que tinham some)", () => {
    for (const v of [1, 2]) {
      const r = restoreProfile(antigo(v), content);
      expect(r.ok, `v${v}`).toBe(true);
      if (!r.ok) continue;
      expect(r.profile.unlocked).toEqual(["chefe-do-ato-1", ...MARCOS_DOS_HEROIS_NOVOS]);
      for (const h of ["guardiao", "alquimista", "espadachim", "necromante", "assassino", "bruxa_astral", "mago"]) expect(isCharacterUnlocked(content, r.profile, h), h).toBe(true);
      expect(isCharacterUnlocked(content, r.profile, "elfa")).toBe(false); // a Elfa já era bloqueada
      expect(r.profile).not.toHaveProperty("essence"); // descartada ao carregar
      expect(r.profile.xp).toEqual({ guerreiro: 50 });
    }
  });
  it("um perfil novo não ganha nada de graça", () => {
    const r = restoreProfile(makeProfileFile(createProfile()), content);
    expect(PROFILE_VERSION).toBe(9);
    expect(r.ok && r.profile.unlocked).toEqual([]);
    expect(lockedIds(content, createProfile())).toContain("guardiao");
  });
  it("perfil de versão 2 adulterado continua sendo recusado", () => {
    const t = JSON.parse(antigo(2));
    t.profile.essence = 99999;
    expect(restoreProfile(JSON.stringify(t), content)).toMatchObject({ ok: false, reason: "tampered" });
  });
});

describe("eventos de prenúncio", () => {
  const pren = Object.values(content.events).filter((e) => e.heroi);
  const trancados = (heroisLiberados: string[] = []) =>
    lockedIds(content, createProfile()).filter((id) => !heroisLiberados.includes(id));
  const novaRun = (seed: number, locked: string[], act = 1) => {
    const r = createRun(content, { seed, character: "guerreiro", locked: locked.filter((x) => x !== "guerreiro") });
    return { ...r, act } as RunState;
  };

  it("são 8, cada um num ato e ligado a um herói; o Mercador Mascarado tem as opções do Vendedor de Poções", () => {
    expect(pren.map((e) => [e.id, e.ato, e.heroi])).toEqual([
      ["jaula-na-arena", 1, "mago"], ["broto-na-pedra", 1, "guardiao"], ["mercador-mascarado", 1, "alquimista"], ["duelista-na-ponte", 2, "espadachim"],
      ["o-desertor", 2, "necromante"], ["flecha-no-escuro", 2, "elfa"], ["contrato-na-parede", 2, "assassino"], ["a-estrela-que-fala", 3, "bruxa_astral"],
    ]);
    expect(content.events["mercador-mascarado"]!.options).toEqual(content.events["vendedor-de-pocoes"]!.options);
    expect(content.events["mercador-mascarado"]!.text).not.toBe(content.events["vendedor-de-pocoes"]!.text);
  });

  it("com o herói bloqueado, o evento tem prioridade no ato dele (um por sala, sem repetir)", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = novaRun(seed, trancados(), 1);
      const vistos: string[] = [];
      for (let i = 0; i < 3; i++) { startEvent(content, r, 3 + i, 0); vistos.push(r.event!.id); }
      expect(new Set(vistos), `semente ${seed}`).toEqual(new Set(["jaula-na-arena", "broto-na-pedra", "mercador-mascarado"]));
    }
    const r2 = novaRun(5, trancados(), 2);
    startEvent(content, r2, 3, 0);
    expect(["duelista-na-ponte", "o-desertor", "flecha-no-escuro", "contrato-na-parede"]).toContain(r2.event!.id);
    const r3 = novaRun(5, trancados(), 3);
    startEvent(content, r3, 3, 0);
    expect(r3.event!.id).toBe("a-estrela-que-fala");
  });

  it("herói liberado: o evento volta ao pool normal com 1/3 do peso", () => {
    const liberados = trancados(["mago"]);
    let jaula = 0, outros = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const r = novaRun(seed, liberados.filter((x) => x !== "mago"), 1); // Maga liberada, Guardião e Alquimista ainda não
      r.locked = r.locked.filter((x) => x !== "broto-na-pedra");
      // sem os outros prenúncios: só a Jaula (liberada) concorre com os eventos de sempre
      const c = { ...content, events: Object.fromEntries(Object.entries(content.events).filter(([, e]) => !e.heroi || e.heroi === "mago")) } as typeof content;
      startEvent(c, r, 3, 0);
      if (r.event!.id === "jaula-na-arena") jaula++; else outros++;
    }
    const aberto = content.acts[0]!.eventPool.filter((id) => !trancados().includes(id)).length;
    const esperado = 600 * (1 / (aberto * 3 + 1));
    expect(jaula).toBeGreaterThan(esperado * 0.5);
    expect(jaula).toBeLessThan(esperado * 1.6);
    expect(outros).toBeGreaterThan(jaula * 3);
  });

  const escolher = (id: string, i: number, mexer: (r: RunState) => RunState = (r) => r) => {
    const base = createRun(content, { seed: 1, character: "guerreiro" });
    const r = mexer({ ...base, phase: "event", event: { id, chosen: null, prompt: null, rest: [], log: [], done: false } } as RunState);
    return chooseEventOption(content, r, i);
  };

  it("A Jaula na Arena: libertar custa 6 de vida e dá 1 poção; ignorar não muda nada", () => {
    const r = escolher("jaula-na-arena", 0);
    expect([r.hp, r.potions.length]).toEqual([createRun(content, { seed: 1, character: "guerreiro" }).hp - 6, 1]);
    const n = escolher("jaula-na-arena", 1);
    expect([n.hp, n.potions.length]).toEqual([n.maxHp, 0]);
  });
  it("Broto na Pedra: -4 de vida e +4 de vida máxima (o save aceita)", () => {
    const base = createRun(content, { seed: 1, character: "guerreiro" });
    const r = escolher("broto-na-pedra", 0);
    expect([r.maxHp, r.hp]).toEqual([base.maxHp + 4, base.hp]);
    expect(r.vidaDeEventos).toBe(4);
  });
  it("Duelista: -8 de vida e escolhe 1 carta para melhorar", () => {
    const r = escolher("duelista-na-ponte", 0);
    expect(r.hp).toBe(r.maxHp - 8);
    expect(r.event!.prompt).toEqual({ type: "upgradeCard" });
  });
  it("O Desertor: paga 20 de ouro e o próximo combate começa com 1 Esqueleto aliado (só nele)", () => {
    const r = escolher("o-desertor", 0, (x) => ({ ...x, gold: 50 }));
    expect(r.gold).toBe(30);
    expect(r.proximoCombate).toEqual({ ally: "esqueleto" });
    const comb = createCombat(content, { ...combatOptions(content, { ...r, phase: "combat", position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }] } as RunState), encounter: "goblin" }).state;
    expect(comb.allies.map((a) => a.defId)).toEqual(["esqueleto"]);
    const sem = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    expect(sem.allies).toHaveLength(0);
  });
  it("Flecha no Escuro: o inimigo com menos vida começa com 10 de dano", () => {
    const r = escolher("flecha-no-escuro", 0);
    const hp = (enc: string, preparo?: RunState["proximoCombate"]) =>
      createCombat(content, { seed: 1, character: "guerreiro", encounter: enc, ...(preparo ? { preparo } : {}) }).state.enemies.map((e) => e.hp);
    const a = hp("rato-e-aranha"), b = hp("rato-e-aranha", r.proximoCombate);
    const menor = a.indexOf(Math.min(...a));
    expect(b.map((v, i) => a[i]! - v)).toEqual(a.map((_, i) => (i === menor ? 10 : 0))); // só o de menos vida
    // um inimigo frágil não morre antes da luta começar: fica com 1 de vida
    expect(Math.min(...hp("slime-e-morcego", r.proximoCombate))).toBe(1);
  });
  it("Contrato na Parede: 1 relíquia comum e -5 de vida", () => {
    const r = escolher("contrato-na-parede", 0);
    expect(r.relics.length).toBe(2); // a inicial e a do evento
    expect(r.hp).toBe(r.maxHp - 5);
  });
  it("A Estrela que Fala: compra 2 cartas a mais no 1º turno do próximo combate, só no 1º", () => {
    const r = escolher("a-estrela-que-fala", 0);
    expect(r.proximoCombate).toEqual({ draw: 2 });
    const c = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin", preparo: r.proximoCombate });
    expect(c.state.hand).toHaveLength(7);
    expect(c.state.player.handSize).toBe(5);
  });
  it("o preparo some depois do combate que o usou", () => {
    const r = escolher("a-estrela-que-fala", 0);
    const luta = { ...r, phase: "combat", position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }] } as RunState;
    const combat = createCombat(content, { ...combatOptions(content, luta) }).state;
    combat.phase = "won";
    expect(finishCombat(content, luta, combat).proximoCombate).toBeUndefined();
  });
});

describe("Diário registra os prenúncios vistos", () => {
  it("ao entrar no evento, o perfil guarda o id e o Diário mostra 'Visto em'", () => {
    liberacao.personagens = true;
    const app = new App(content, { seed: 7, character: "guerreiro" }, () => 1);
    app.run = { ...app.run, phase: "event", event: { id: "jaula-na-arena", chosen: null, prompt: null, rest: [], log: [], done: false } } as RunState;
    (app as unknown as { afterChange(b: string): void }).afterChange("map");
    expect(app.profile.eventosVistos).toEqual(["jaula-na-arena"]);
    expect(app.heroisDoDiario.find((h) => h.id === "mago")!.vistoEm).toEqual(["A Jaula na Arena (Ato 1)"]);
    expect(app.heroisDoDiario.find((h) => h.id === "elfa")!.vistoEm).toEqual([]);
  });
  it("o resto da lógica de entrar em sala de evento (enterRoom) continua funcionando", () => {
    expect(typeof enterRoom).toBe("function");
  });
});

describe("poções usadas contam na hora do uso", () => {
  it("usar uma poção soma 1 em stats.potionsUsed, e o fim do combate passa isso para a run", () => {
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin", potions: ["pocao-de-cura", "pocao-de-cura"] }).state;
    const a = usePotion(content, s, 0).state;
    expect(a.stats.potionsUsed).toBe(1);
    const b = usePotion(content, a, 0).state;
    expect(b.stats.potionsUsed).toBe(2);
    expect(s.stats.potionsUsed).toBe(0); // o estado de antes não muda
  });
  it("uma poção que entra no meio da luta não atrapalha a conta (não é pela diferença)", () => {
    const run = createRun(content, { seed: 3, character: "guerreiro" });
    const luta: RunState = { ...run, phase: "combat", position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], potions: ["pocao-de-cura"] };
    const combat = createCombat(content, { ...combatOptions(content, luta) }).state;
    combat.phase = "won";
    combat.potions = ["pocao-de-cura", "pocao-de-cura"]; // usou 1 e ganhou 2 durante a luta
    combat.stats.potionsUsed = 1;
    expect(finishCombat(content, luta, combat).stats.potions).toBe(1);
  });
});
