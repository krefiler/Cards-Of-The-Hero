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
    for (const id of ["menu", "viagem", "combate", "elite", "chefe", "chefe_fase2"]) {
      const f = MAPA_DE_MUSICAS[id];
      expect(f, id).toBeDefined();
      expect(f!.bpm).toBeGreaterThan(0);
      for (const v of f!.vozes) expect(lerPadrao(v), `${id}/${v.nome}`).not.toBeNull();
      expect(duracaoEmTempos(f!)).toBeGreaterThan(0);
    }
    expect(MAPA_DE_MUSICAS["vitoria"]).toBeUndefined(); // vitória e derrota: só efeitos
    expect(MAPA_DE_MUSICAS["derrota"]).toBeUndefined();
    expect(MAPA_DE_MUSICAS["combate"]!.loop).toBe(true);
    expect(MAPA_DE_MUSICAS["chefe"]!.bpm).toBe(140);
    expect(frequenciaDaNota("A4")).toBeCloseTo(440);
    expect(frequenciaDaNota("C4")).toBeCloseTo(261.63, 1);
    expect(frequenciaDaNota("X9")).toBeNull();
  });
});

describe("música: troca de faixa", () => {
  const combate = (tipo: "normal" | "elite" | "boss", fase2 = false, resultado: "won" | "lost" | null = null) => faixaDoMomento({ tela: "combat", combate: { tipo, fase2, resultado } });

  it("a faixa muda ao entrar em combate normal, elite, chefe e na fase 2 do chefe; silêncio no fim", () => {
    expect(combate("normal")).toBe("combate");
    expect(combate("elite")).toBe("elite");
    expect(combate("boss")).toBe("chefe");
    expect(combate("boss", true)).toBe("chefe_fase2");
    expect(combate("boss", true, "won")).toBeNull();
    expect(combate("normal", false, "lost")).toBeNull();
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

  it("a reserva sintetizada em loop continua agendando notas à frente do relógio", () => {
    const { ctx, relogio, log } = falso();
    const m = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO);
    m.tocar("combate");
    m.atualizar();
    const a = log.osciladores;
    expect(a).toBeGreaterThan(0);
    relogio.t = 6;
    m.atualizar();
    expect(log.osciladores).toBeGreaterThan(a);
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

describe("música em arquivo", () => {
  /** Contexto falso que decodifica "arquivos" de duração conhecida e registra as fontes de buffer. */
  function comArquivos() {
    const f = falso();
    const fontes: { buffer: { duration: number }; loop: boolean; inicio: number | null; parou: boolean }[] = [];
    (f.ctx as unknown as { createBufferSource: () => unknown }).createBufferSource = () => {
      const x = { buffer: null as never, loop: false, inicio: null as number | null, parou: false, connect() {}, playbackRate: { value: 1 }, start(t: number) { x.inicio = t; }, stop() { x.parou = true; } };
      fontes.push(x as never);
      return x;
    };
    (f.ctx as unknown as { decodeAudioData: (d: ArrayBuffer) => Promise<unknown> }).decodeAudioData = async (d) => ({ duration: d.byteLength / 10 });
    const baixados: string[] = [];
    const buscar = async (url: string) => { baixados.push(url); return new ArrayBuffer(url.includes("intro") ? 20 : 600); };
    return { ...f, fontes, baixados, buscar };
  }
  const espera = () => new Promise((r) => setTimeout(r, 5));

  it("só baixa a faixa quando ela vai tocar, uma vez (cache), e a intro e o loop usam o mesmo relógio", async () => {
    const { ctx, relogio, fontes, baixados, buscar } = comArquivos();
    const m = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO, MAPA_DE_MUSICAS, buscar, () => "ogg");
    m.tocar("menu");
    m.atualizar();
    await espera();
    expect(baixados).toEqual(["/assets/musica/menu.ogg"]); // só a do menu
    m.atualizar();
    expect(m.tocando).toEqual(["menu"]);
    expect(fontes).toHaveLength(1);
    expect(fontes[0]!.loop).toBe(true);
    relogio.t = 10;
    m.tocar("combate");
    m.atualizar(); // ainda baixando: o menu segue
    expect(m.tocando).toEqual(["menu"]);
    await espera();
    m.atualizar();
    expect(m.tocando).toEqual(["combate"]);
    expect(baixados.sort()).toEqual(["/assets/musica/combate.ogg", "/assets/musica/combate_intro.ogg", "/assets/musica/menu.ogg"]);
    const [intro, loop] = fontes.slice(-2) as [typeof fontes[0], typeof fontes[0]];
    expect(intro.loop).toBe(false);
    expect(loop.loop).toBe(true);
    expect(loop.inicio).toBeCloseTo(intro.inicio! + intro.buffer.duration, 6); // o loop começa exatamente no fim da intro
    relogio.t = 20;
    m.tocar("menu");
    m.atualizar();
    expect(m.tocando).toEqual(["menu"]);
    expect(baixados.filter((u) => u.includes("menu"))).toHaveLength(1); // cache
  });

  it("escolhe .mp3 quando o navegador não toca ogg; precarregar baixa antes de pedir", async () => {
    const { ctx, baixados, buscar } = comArquivos();
    const m = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO, MAPA_DE_MUSICAS, buscar, () => "mp3");
    m.precarregar("combate");
    await espera();
    expect(baixados.sort()).toEqual(["/assets/musica/combate.mp3", "/assets/musica/combate_intro.mp3"]);
  });

  it("arquivo que falha: toca a reserva sintetizada", async () => {
    const { ctx, log } = comArquivos();
    const m = new MotorDeMusica(() => ctx, () => VOLUMES_PADRAO, MAPA_DE_MUSICAS, async () => { throw new Error("404"); }, () => "ogg");
    m.tocar("combate");
    m.atualizar();
    await espera();
    m.atualizar();
    expect(m.tocando).toEqual(["combate"]);
    expect(log.osciladores).toBeGreaterThan(0);
  });

  it("silêncio (vitória/derrota): a faixa pára com fade curto; mudo não começa arquivo; o volume manda", async () => {
    const { ctx, relogio, fontes, buscar } = comArquivos();
    const vol: VolumesDoSom = { ...VOLUMES_PADRAO };
    const m = new MotorDeMusica(() => ctx, () => vol, MAPA_DE_MUSICAS, buscar, () => "ogg");
    m.tocar("viagem");
    m.atualizar(); await espera(); m.atualizar();
    expect(m.tocando).toEqual(["viagem"]);
    m.tocar(null);
    m.atualizar();
    expect(m.tocando).toEqual([]);
    relogio.t = 1;
    m.atualizar();
    expect(m.soando).toEqual([]);
    expect(fontes[0]!.parou).toBe(true);
    vol.mudo = true;
    const antes = fontes.length;
    m.tocar("menu");
    m.atualizar(); await espera(); m.atualizar();
    expect(fontes.length).toBe(antes); // no mudo o arquivo não começa
    vol.mudo = false;
    m.atualizar();
    expect(m.tocando).toEqual(["menu"]);
  });

  it("todo arquivo de música apontado em musicas.json existe em .ogg e .mp3", async () => {
    const { existsSync } = await import("node:fs");
    for (const f of Object.values(MAPA_DE_MUSICAS)) for (const base of [f.arquivo, f.intro]) {
      if (!base) continue;
      for (const ext of ["ogg", "mp3"]) expect(existsSync(`public${base}.${ext}`), `${base}.${ext}`).toBe(true);
    }
  });
});
