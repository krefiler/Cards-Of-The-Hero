import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import { TIPOS_DANO } from "../src/engine";
import { MotorDeSom, VOLUMES_PADRAO, type ContextoDeSom, type VolumesDoSom } from "../src/audio/motor";
import { MAPA_DE_MUSICAS, MotorDeMusica, duracaoEmTempos, frequenciaDaNota, lerPadrao } from "../src/audio/musica";
import { faixaDoMomento } from "../src/audio/faixas";
import { MAPA_DE_SONS, sonsDoEvento, somDoTique } from "../src/audio/sons";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";

const valido = (t: unknown) => (TIPOS_DANO as readonly unknown[]).includes(t);

describe("tipoDano nos dados", () => {
  it("toda carta de ataque ou de dano tem um tipoDano válido (e a versão melhorada herda)", () => {
    let n = 0;
    for (const c of Object.values(content.cards)) {
      const dano = c.type === "attack" || c.effects.some((e) => ["damage", "alliesAttack", "detonate", "bleedBurst"].includes(e.type));
      if (!dano) continue;
      n++;
      expect(valido(c.tipoDano), `${c.id}: ${String(c.tipoDano)}`).toBe(true);
    }
    expect(n).toBeGreaterThan(100);
  });

  it("toda ação de inimigo com dano tem tipoDano válido; todo aliado também", () => {
    for (const e of Object.values(content.enemies)) {
      for (const a of e.actions) if (a.effects.some((f) => f.type === "damage")) expect(valido(a.tipoDano), `${e.id}:${a.id}`).toBe(true);
    }
    for (const a of Object.values(content.allies)) expect(valido(a.tipoDano), a.id).toBe(true);
  });

  it("todo tipo tem as camadas de lançamento e de contato no mapa de sons, e os tiques de status", () => {
    for (const t of TIPOS_DANO) {
      expect(MAPA_DE_SONS[`lancamento.${t}`]?.length, `lancamento.${t}`).toBeGreaterThan(0);
      expect(MAPA_DE_SONS[`contato.${t}`]?.length, `contato.${t}`).toBeGreaterThan(0);
      expect(MAPA_DE_SONS[somDoTique(t)], somDoTique(t)).toBeDefined();
    }
  });

  it("a carta e a ação de inimigo escolhem o som de lançamento do tipo", () => {
    const ev = (e: unknown) => e as never;
    const golpe = { id: "golpe", uid: 1 };
    expect(sonsDoEvento(ev({ type: "cardPlayed", card: golpe }), content)).toEqual(["ui.jogar", "lancamento.lamina"]);
    const view = { enemies: [{ defId: "morcego" }], allies: [{ uid: 5, defId: "raiz-espinhosa" }] };
    expect(sonsDoEvento(ev({ type: "enemyAction", enemy: 0, action: "mordida" }), content, { view })).toEqual(["lancamento.mordida"]);
    expect(sonsDoEvento(ev({ type: "allyAttack", uid: 5, target: 0 }), content, { view })).toEqual(["lancamento.perfurante"]);
    expect(sonsDoEvento(ev({ type: "detonation" }), content)).toEqual(["explosao.alquimia"]);
  });
});

/** Contexto de áudio falso com relógio manual. */
function falso() {
  const log = { osciladores: 0, fontes: 0 };
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const no = () => ({ connect() {}, gain: param(), frequency: param(), Q: { value: 0 } });
  const relogio = { t: 0 };
  const ctx: ContextoDeSom = {
    get currentTime() { return relogio.t; },
    sampleRate: 8000, destination: {}, state: "running",
    createGain: () => no(),
    createBiquadFilter: () => no(),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8000) }),
    createOscillator: () => ({ ...no(), start() { log.osciladores++; }, stop() {}, type: "" }),
    createBufferSource: () => ({ ...no(), playbackRate: { value: 1 }, start() { log.fontes++; }, stop() {}, buffer: null, loop: false }),
  };
  return { ctx, log, relogio };
}

describe("música: faixas em dados", () => {
  it("toda faixa existe, tem vozes legíveis e notas válidas", () => {
    for (const id of ["menu", "viagem", "combate", "elite", "chefe", "chefe_fase2", "vitoria", "derrota"]) {
      const f = MAPA_DE_MUSICAS[id];
      expect(f, id).toBeDefined();
      expect(f!.bpm).toBeGreaterThan(0);
      for (const v of f!.vozes) expect(lerPadrao(v), `${id}/${v.nome}`).not.toBeNull();
      expect(duracaoEmTempos(f!)).toBeGreaterThan(0);
    }
    expect(MAPA_DE_MUSICAS["vitoria"]!.loop).toBe(false);
    expect(MAPA_DE_MUSICAS["derrota"]!.loop).toBe(false);
    expect(MAPA_DE_MUSICAS["combate"]!.loop).toBe(true);
    expect(MAPA_DE_MUSICAS["chefe"]!.bpm).toBe(140);
    expect(frequenciaDaNota("A4")).toBeCloseTo(440);
    expect(frequenciaDaNota("C4")).toBeCloseTo(261.63, 1);
    expect(frequenciaDaNota("X9")).toBeNull();
  });
});

describe("música: troca de faixa", () => {
  const combate = (tipo: "normal" | "elite" | "boss", fase2 = false, resultado: "won" | "lost" | null = null) => faixaDoMomento({ tela: "combat", combate: { tipo, fase2, resultado } });

  it("a faixa muda ao entrar em combate normal, elite, chefe e na fase 2 do chefe; vinhetas no fim", () => {
    expect(combate("normal")).toBe("combate");
    expect(combate("elite")).toBe("elite");
    expect(combate("boss")).toBe("chefe");
    expect(combate("boss", true)).toBe("chefe_fase2");
    expect(combate("boss", true, "won")).toBe("vitoria");
    expect(combate("normal", false, "lost")).toBe("derrota");
    for (const t of ["title", "select", "talents", "opcoes", "diario"]) expect(faixaDoMomento({ tela: t })).toBe("menu");
    for (const t of ["map", "shop", "campfire", "reward"]) expect(faixaDoMomento({ tela: t })).toBe("viagem");
  });

  it("o app pede a faixa do momento: combate normal, elite, chefe e fase 2 (evento 'phase')", () => {
    const app = new App(content, { seed: 4, character: "guerreiro" }, () => 1);
    app.game = new Game(content, { seed: 4, character: "guerreiro", encounter: "slime-verde" }, () => 1);
    (app as unknown as { tipoDeCombate: string }).tipoDeCombate = "normal";
    app.run = { ...app.run, phase: "combat" };
    expect(app.momentoDoJogo().tela).toBe("combat");
    expect(faixaDoMomento(app.momentoDoJogo())).toBe("combate");
    for (const [tipo, faixa] of [["elite", "elite"], ["boss", "chefe"]] as const) {
      (app as unknown as { tipoDeCombate: string }).tipoDeCombate = tipo;
      expect(faixaDoMomento(app.momentoDoJogo())).toBe(faixa);
    }
    app.game.faseDoChefe = 2;
    expect(faixaDoMomento(app.momentoDoJogo())).toBe("chefe_fase2");
  });

  it("o motor troca com crossfade: a antiga desvanece enquanto a nova sobe, e depois some", () => {
    const { ctx, relogio } = falso();
    const m = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO);
    m.tocar("menu");
    m.atualizar();
    expect(m.tocando).toEqual(["menu"]);
    relogio.t = 5;
    m.tocar("combate");
    m.atualizar();
    expect(m.tocando).toEqual(["combate"]);
    expect(m.soando).toEqual(["menu", "combate"]); // as duas soam durante o fade
    relogio.t = 6.5;
    m.atualizar();
    expect(m.soando).toEqual(["combate"]);
  });

  it("a música em loop continua agendando notas à frente do relógio; a vinheta toca uma vez só", () => {
    const { ctx, relogio, log } = falso();
    const m = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO);
    m.tocar("combate");
    m.atualizar();
    const a = log.osciladores;
    expect(a).toBeGreaterThan(0);
    relogio.t = 6;
    m.atualizar();
    expect(log.osciladores).toBeGreaterThan(a);
    const v = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO);
    relogio.t = 100;
    v.tocar("vitoria");
    for (let i = 0; i < 40; i++) { relogio.t += 0.5; v.atualizar(); }
    const depois = v.notasAgendadas;
    for (let i = 0; i < 40; i++) { relogio.t += 0.5; v.atualizar(); }
    expect(v.notasAgendadas).toBe(depois);
    expect(depois).toBeGreaterThan(0);
  });
});

describe("Mudo silencia música e efeitos", () => {
  it("no mudo, nada soa: nem notas nem efeitos; o volume de Música manda na música", () => {
    const { ctx, log, relogio } = falso();
    const vol: VolumesDoSom = { ...VOLUMES_PADRAO, mudo: true };
    const musica = new MotorDeMusica(() => ctx, () => vol);
    const som = new MotorDeSom(() => vol, () => ctx);
    som.desbloquear();
    musica.tocar("chefe");
    for (let i = 0; i < 10; i++) { relogio.t += 0.4; musica.atualizar(); }
    for (const e of Object.keys(MAPA_DE_SONS)) som.tocar(e);
    expect(log.osciladores + log.fontes).toBe(0);
    expect(musica.volumeAgora()).toBe(0);
    vol.mudo = false;
    expect(musica.volumeAgora()).toBeCloseTo(vol.geral * vol.musica);
    vol.musica = 0;
    expect(musica.volumeAgora()).toBe(0);
  });
});
