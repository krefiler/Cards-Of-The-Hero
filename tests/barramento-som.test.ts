// Barramento do áudio: limitador, eco por ato, posição estéreo, música que reage e a opção "Eco e efeitos de ambiente".
import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import { Barramento, ECO_POR_ATO, FADE_DO_ECO_S, LIMITADOR, PAN_MAX, gerarImpulso, limitarPan, temEco } from "../src/audio/barramento";
import { MotorDeSom, VOLUMES_PADRAO, type ContextoDeSom } from "../src/audio/motor";
import { CORTE_ABERTO_HZ, CORTE_VIDA_BAIXA_HZ, MotorDeMusica, QUEDA_DO_GOLPE_DB, REACAO_TRANSICAO_S, VOLTA_DO_GOLPE_S, VOLUME_NA_PAUSA, dbParaGanho, vidaBaixa } from "../src/audio/musica";
import { MAPA_DE_SONS } from "../src/audio/sons";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";
import { carregarOpcoes, guardarOpcoes, OPCOES_KEY } from "../src/ui/opcoes";

interface Param { value: number; chamadas: { tipo: string; v: number; t: number }[]; setValueAtTime(v: number, t: number): void; linearRampToValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void; cancelScheduledValues(t: number): void }
interface No { id: string; tipo: string; saidas: No[]; connect(n: No): void;[k: string]: any }

/** Contexto falso que registra o grafo (quem liga em quem) e os agendamentos dos parâmetros. */
function grafo(opcoes: { compressor?: boolean; convolver?: boolean; panner?: boolean } = {}) {
  const { compressor = true, convolver = true, panner = true } = opcoes;
  const nos: No[] = [];
  const relogio = { t: 10 };
  const param = (v = 1): Param => {
    const p: Param = {
      value: v, chamadas: [],
      setValueAtTime(x, t) { p.chamadas.push({ tipo: "set", v: x, t }); },
      linearRampToValueAtTime(x, t) { p.chamadas.push({ tipo: "linear", v: x, t }); p.value = x; },
      exponentialRampToValueAtTime(x, t) { p.chamadas.push({ tipo: "exp", v: x, t }); },
      cancelScheduledValues(t) { p.chamadas.push({ tipo: "cancel", v: 0, t }); },
    };
    return p;
  };
  const no = (tipo: string, extra: Record<string, unknown> = {}): No => {
    const n: No = { id: `${tipo}${nos.length}`, tipo, saidas: [], connect(d) { n.saidas.push(d); }, ...extra };
    nos.push(n);
    return n;
  };
  const destination = { id: "destino", tipo: "destino", saidas: [], connect() {} } as unknown as No;
  const iniciadas: No[] = [];
  const ctx: Record<string, unknown> = {
    get currentTime() { return relogio.t; },
    sampleRate: 8000, destination, state: "running",
    createGain: () => no("gain", { gain: param() }),
    createBiquadFilter: () => no("filtro", { frequency: param(1000), Q: { value: 0 }, type: "" }),
    createBuffer: (c: number, n: number) => ({ canais: c, length: n, dados: Array.from({ length: c }, () => new Float32Array(n)), getChannelData(i: number) { return this.dados[i]; } }),
    createOscillator: () => { const n = no("osc", { frequency: param(440), type: "", start() { iniciadas.push(n); }, stop() {} }); return n; },
    createBufferSource: () => { const n = no("fonte", { playbackRate: { value: 1 }, buffer: null, loop: false, start() { iniciadas.push(n); }, stop() {} }); return n; },
  };
  if (compressor) ctx.createDynamicsCompressor = () => no("limitador", { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  if (convolver) ctx.createConvolver = () => no("convolver", { buffer: null });
  if (panner) ctx.createStereoPanner = () => no("panner", { pan: param(0) });
  return { ctx: ctx as unknown as ContextoDeSom, nos, destination, relogio, iniciadas };
}
const doTipo = (nos: No[], tipo: string) => nos.filter((n) => n.tipo === tipo);
/** Todos os nós alcançáveis a partir de `no`. */
function alcanca(no: No): Set<No> {
  const visto = new Set<No>();
  const fila = [no];
  while (fila.length) { const n = fila.pop()!; if (visto.has(n)) continue; visto.add(n); fila.push(...n.saidas); }
  return visto;
}
/** Quem liga direto no destino. */
const ligadosNoDestino = (nos: No[], destino: No) => nos.filter((n) => n.saidas.includes(destino));

/** O passa-baixa da música: o único filtro que liga direto no barramento (limitador ou destino). */
const filtroDaMusica = (nos: No[]) => nos.find((n) => n.tipo === "filtro" && n.saidas.some((s) => s.tipo === "limitador" || s.tipo === "destino"))!;
const volumes = { ...VOLUMES_PADRAO };
function motor(g: ReturnType<typeof grafo>) {
  const m = new MotorDeSom(() => volumes, () => g.ctx, MAPA_DE_SONS, () => 0.5);
  m.desbloquear();
  return m;
}
/** Um evento que toca síntese (sem arquivo carregado nos testes, a reserva sintetizada entra). */
const COMBATE = "contato.fogo";

describe("barramento: limitador", () => {
  it("o limitador é um DynamicsCompressor (-6 dB, razão 12, ataque 3 ms, soltura 150 ms) ligado ao destino", () => {
    const g = grafo();
    const b = new Barramento(g.ctx as never);
    const lim = b.limitador as No;
    expect(lim.threshold.value).toBe(LIMITADOR.limiarDb);
    expect(LIMITADOR.limiarDb).toBe(-6);
    expect(lim.ratio.value).toBe(12);
    expect(lim.attack.value).toBeCloseTo(0.003);
    expect(lim.release.value).toBeCloseTo(0.15);
    expect(lim.saidas).toEqual([g.destination]);
    expect(b.saida).toBe(lim);
  });

  it("efeitos e música passam pelo limitador e só ele liga no destino", () => {
    const g = grafo();
    const m = motor(g);
    const musica = new MotorDeMusica(() => g.ctx, () => volumes);
    musica.tocar("menu");
    musica.atualizar();
    expect(m.tocar("ui.jogar")).toBeGreaterThan(0);
    expect(m.tocar(COMBATE)).toBeGreaterThan(0);
    const lim = doTipo(g.nos, "limitador");
    expect(lim).toHaveLength(1); // um barramento só, dividido pelos dois motores
    expect(ligadosNoDestino(g.nos, g.destination)).toEqual(lim);
    // Toda fonte que tocou chega ao limitador, e nenhuma o ultrapassa direto para o destino.
    expect(g.iniciadas.length).toBeGreaterThan(0);
    for (const f of g.iniciadas) { const r = alcanca(f); expect(r.has(lim[0]!)).toBe(true); expect(r.has(g.destination)).toBe(true); }
    // A música: mestre → … → limitador.
    const mestre = doTipo(g.nos, "gain").find((n) => n.saidas.some((s) => s.tipo === "gain" || s.tipo === "filtro"))!;
    expect(alcanca(mestre).has(lim[0]!)).toBe(true);
  });

  it("os volumes das Opções seguem iguais: o ganho da camada é o mesmo com e sem o barramento", () => {
    const com = grafo();
    const sem = grafo({ compressor: false, convolver: false, panner: false });
    motor(com).tocar(COMBATE);
    motor(sem).tocar(COMBATE);
    const picos = (g: ReturnType<typeof grafo>) => doTipo(g.nos, "gain").map((n) => (n.gain as Param).chamadas.find((c) => c.tipo === "linear")?.v);
    expect(picos(com)).toEqual(picos(sem));
  });
});

describe("eco por ato", () => {
  it("o eco de cada ato: 0,5 s/8%, 1,6 s/18% e 1,0 s/12% (o do ato 3 mais escuro)", () => {
    expect(ECO_POR_ATO[1]).toMatchObject({ dur: 0.5, envio: 0.08 });
    expect(ECO_POR_ATO[2]).toMatchObject({ dur: 1.6, envio: 0.18 });
    expect(ECO_POR_ATO[3]).toMatchObject({ dur: 1.0, envio: 0.12 });
    expect(ECO_POR_ATO[3]!.corteHz).toBeLessThan(ECO_POR_ATO[1]!.corteHz);
    expect(ECO_POR_ATO[3]!.corteHz).toBeLessThan(ECO_POR_ATO[2]!.corteHz);
  });

  it("a resposta ao impulso cai exponencialmente e tem a duração do ato; o ato 3 tem menos agudos", () => {
    const g = grafo();
    const b = new Barramento(g.ctx as never);
    const energia = (v: Float32Array, de: number, ate: number) => { let s = 0; for (let i = de; i < ate; i++) s += v[i]! * v[i]!; return s; };
    for (const ato of [1, 2, 3]) {
      expect(b.envioDoAto(ato)).not.toBeNull();
      const conv = doTipo(g.nos, "convolver").at(-1)!;
      const buf = conv.buffer as { length: number; getChannelData(i: number): Float32Array };
      expect(buf.length).toBe(Math.floor(8000 * ECO_POR_ATO[ato]!.dur));
      const v = buf.getChannelData(0);
      const q = Math.floor(v.length / 4);
      expect(energia(v, 0, q)).toBeGreaterThan(energia(v, v.length - q, v.length) * 20); // cai bastante
    }
    // Brilho: energia da diferença entre amostras (agudos) por energia total.
    const brilho = (ato: number) => {
      const v = new Float32Array(8000);
      gerarImpulso(8000, 1, ECO_POR_ATO[ato]!.corteHz, v, (() => { let x = 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; })());
      let d = 0, e = 0;
      for (let i = 1; i < v.length; i++) { d += (v[i]! - v[i - 1]!) ** 2; e += v[i]! ** 2; }
      return d / e;
    };
    expect(brilho(3)).toBeLessThan(brilho(1));
  });

  it("combate: o som de combate entra no eco do ato, em paralelo ao seco; ui.* fica seco", () => {
    const g = grafo();
    const m = motor(g);
    m.configurarAmbiente(true, 2);
    const envio = (m.barramento as Barramento).envioDoAto(2) as No;
    expect(temEco("ui.jogar")).toBe(false);
    expect(temEco(COMBATE)).toBe(true);
    m.tocar("ui.jogar");
    const ligadosAoEnvio = () => g.nos.filter((n) => n.saidas.includes(envio));
    expect(ligadosAoEnvio()).toHaveLength(0);
    // Mesmo assim o som de UI sai pelo limitador.
    expect(ligadosNoDestino(g.nos, g.destination)).toHaveLength(1);
    m.tocar(COMBATE);
    expect(ligadosAoEnvio().length).toBeGreaterThan(0);
    // O seco continua: a mesma camada também liga no limitador.
    const lim = doTipo(g.nos, "limitador")[0]!;
    for (const c of ligadosAoEnvio()) expect(c.saidas).toContain(lim);
    // O retorno do eco passa pelo limitador também.
    const conv = doTipo(g.nos, "convolver")[0]!;
    expect(alcanca(conv).has(lim)).toBe(true);
  });

  it("trocar de ato faz fade de 0,5 s: o anterior vai a 0 e o novo sobe ao envio; fora do combate, tudo a 0", () => {
    const g = grafo();
    const m = motor(g);
    const b = m.barramento as Barramento;
    m.configurarAmbiente(true, 1);
    expect(b.nivelDoAto(1)).toBe(ECO_POR_ATO[1]!.envio);
    const nivel = (ato: number) => ((b as unknown as { cadeias: Map<number, { nivel: No }> }).cadeias.get(ato)!.nivel.gain as Param);
    expect(nivel(1).chamadas.at(-1)).toMatchObject({ tipo: "linear", v: 0.08, t: g.relogio.t + FADE_DO_ECO_S });
    g.relogio.t += 20;
    m.configurarAmbiente(true, 2);
    expect(nivel(1).chamadas.at(-1)).toMatchObject({ tipo: "linear", v: 0, t: g.relogio.t + 0.5 });
    expect(nivel(2).chamadas.at(-1)).toMatchObject({ tipo: "linear", v: 0.18, t: g.relogio.t + 0.5 });
    m.configurarAmbiente(true, 3);
    expect(b.nivelDoAto(3)).toBe(0.12);
    expect(b.nivelDoAto(2)).toBe(0);
    m.configurarAmbiente(true, null); // saiu do combate
    expect(b.nivelDoAto(3)).toBe(0);
    expect(b.ato).toBeNull();
    // Fora do combate nenhuma camada vai a nenhum eco.
    const envios = [1, 2, 3].map((x) => b.envioDoAto(x) as No);
    m.tocar(COMBATE);
    expect(g.nos.filter((n) => envios.some((e) => n.saidas.includes(e)))).toHaveLength(0);
  });
});

describe("posição estéreo", () => {
  it("o pan fica entre -0,5 e 0,5, e só vale em som de combate", () => {
    expect(PAN_MAX).toBe(0.5);
    expect(limitarPan(3)).toBe(0.5);
    expect(limitarPan(-3)).toBe(-0.5);
    expect(limitarPan(0.2)).toBe(0.2);
    expect(limitarPan(NaN)).toBe(0);
    const g = grafo();
    const m = motor(g);
    m.tocar(COMBATE, { pan: 5 });
    const direita = doTipo(g.nos, "panner");
    expect(direita.length).toBeGreaterThan(0);
    for (const p of direita) expect(p.pan.value).toBe(0.5);
    g.relogio.t += 10;
    m.tocar("contato.gelo", { pan: -5 });
    expect(doTipo(g.nos, "panner").at(-1)!.pan.value).toBe(-0.5);
    for (const p of doTipo(g.nos, "panner")) expect(Math.abs(p.pan.value)).toBeLessThanOrEqual(0.5);
  });

  it("interface e sons sem pan ficam no centro (sem panner)", () => {
    const g = grafo();
    const m = motor(g);
    m.tocar("ui.jogar", { pan: 0.4 });
    m.tocar(COMBATE);
    expect(doTipo(g.nos, "panner")).toHaveLength(0);
  });
});

describe("música que reage", () => {
  const faixa = () => {
    const g = grafo();
    const m = new MotorDeMusica(() => g.ctx, () => volumes);
    m.tocar("combate");
    m.atualizar();
    const filtro = filtroDaMusica(g.nos);
    return { g, m, freq: filtro.frequency as Param };
  };

  it("vida abaixo de 30%: passa-baixa em 1.400 Hz em 0,6 s; volta ao curar ou ao acabar a luta", () => {
    expect(vidaBaixa(29, 100)).toBe(true);
    expect(vidaBaixa(30, 100)).toBe(false);
    expect(vidaBaixa(0, 100)).toBe(false);
    const { g, m, freq } = faixa();
    expect(freq.value).toBe(CORTE_ABERTO_HZ);
    g.relogio.t = 50;
    m.reagir({ vidaBaixa: true, pausa: false });
    m.atualizar();
    expect(freq.chamadas.at(-1)).toMatchObject({ tipo: "linear", v: CORTE_VIDA_BAIXA_HZ, t: 50 + REACAO_TRANSICAO_S });
    expect(freq.value).toBe(1400);
    const n = freq.chamadas.length;
    m.atualizar(); // sem mudança, sem novo agendamento
    expect(freq.chamadas.length).toBe(n);
    g.relogio.t = 60;
    m.reagir({ vidaBaixa: false, pausa: false });
    m.atualizar();
    expect(freq.chamadas.at(-1)).toMatchObject({ tipo: "linear", v: CORTE_ABERTO_HZ, t: 60 + REACAO_TRANSICAO_S });
  });

  it("menu de pausa: música a 60% em 0,6 s e volta ao fechar; a faixa não reinicia", () => {
    const { g, m } = faixa();
    const pausa = g.nos.filter((n) => n.tipo === "gain").find((n) => n.saidas.some((s) => s.tipo === "gain" && s.saidas.some((x) => x.tipo === "filtro")))!;
    const antes = m.tocando;
    g.relogio.t = 70;
    m.reagir({ vidaBaixa: false, pausa: true });
    m.atualizar();
    expect((pausa.gain as Param).chamadas.at(-1)).toMatchObject({ tipo: "linear", v: VOLUME_NA_PAUSA, t: 70 + 0.6 });
    g.relogio.t = 80;
    m.reagir({ vidaBaixa: false, pausa: false });
    m.atualizar();
    expect((pausa.gain as Param).chamadas.at(-1)).toMatchObject({ v: 1 });
    expect(m.tocando).toEqual(antes);
  });

  it("golpe enorme, vitória e derrota: -5 dB e volta em ~0,8 s", () => {
    const { g, m } = faixa();
    const queda = g.nos.filter((n) => n.tipo === "gain").find((n) => n.saidas.some((s) => s.tipo === "filtro"))!;
    g.relogio.t = 90;
    m.abafar();
    const c = (queda.gain as Param).chamadas.filter((x) => x.tipo === "linear");
    expect(c[0]!.v).toBeCloseTo(dbParaGanho(QUEDA_DO_GOLPE_DB));
    expect(c[0]!.v).toBeCloseTo(0.562, 2);
    expect(c[1]!.v).toBe(1);
    expect(c[1]!.t - 90).toBeCloseTo(0.05 + VOLTA_DO_GOLPE_S);
  });

  it("o App liga a queda ao estrondo, à vitória e à derrota", async () => {
    const { EVENTOS_QUE_ABAFAM_A_MUSICA } = await import("../src/audio/sons");
    expect([...EVENTOS_QUE_ABAFAM_A_MUSICA].sort()).toEqual(["estrondo", "ui.derrota", "ui.vitoria"]);
    const g = grafo();
    const app = new App(content, { seed: 4, character: "guerreiro" }, () => 1);
    (app.som as unknown as { ctx: unknown }).ctx = g.ctx;
    app.musica.tocar("combate");
    app.musica.atualizar();
    const queda = g.nos.filter((n) => n.tipo === "gain").find((n) => n.saidas.some((s) => s.tipo === "filtro"))!;
    const antes = (queda.gain as Param).chamadas.length;
    app.som.tocar("estrondo");
    expect((queda.gain as Param).chamadas.length).toBeGreaterThan(antes);
    const depois = (queda.gain as Param).chamadas.length;
    g.relogio.t += 5;
    app.som.tocar("contato.fogo"); // golpe comum não abafa
    expect((queda.gain as Param).chamadas.length).toBe(depois);
  });
});

describe("opção \"Eco e efeitos de ambiente\"", () => {
  it("ligada por padrão, guardada com as opções e alternada pelo clique da linha de som", () => {
    expect(carregarOpcoes(null).ecoEAmbiente).toBeUndefined();
    const guardado: Record<string, string> = {};
    const store = { getItem: (k: string) => guardado[k] ?? null, setItem: (k: string, v: string) => { guardado[k] = v; }, removeItem: () => {} };
    guardarOpcoes(store as never, { reduzirMovimento: false, ecoEAmbiente: false });
    expect(carregarOpcoes(store as never).ecoEAmbiente).toBe(false);
    expect(OPCOES_KEY in guardado).toBe(true);
    const app = new App(content, { seed: 4, character: "guerreiro" }, () => 1);
    expect(app.opcoes.ecoEAmbiente).toBeUndefined();
    app.cliqueNoSom(4, 0);
    expect(app.opcoes.ecoEAmbiente).toBe(false);
    app.cliqueNoSom(4, 0);
    expect(app.opcoes.ecoEAmbiente).toBe(true);
  });

  it("desligada, não há eco nem pan e a música não reage: tudo soa como antes", () => {
    const g = grafo();
    const m = motor(g);
    m.configurarAmbiente(false, 2);
    m.tocar(COMBATE, { pan: 0.4 });
    expect(doTipo(g.nos, "panner")).toHaveLength(0);
    expect(doTipo(g.nos, "convolver")).toHaveLength(0);
    const musica = new MotorDeMusica(() => g.ctx, () => volumes);
    musica.configurarReacao(false);
    musica.tocar("combate");
    musica.atualizar();
    const filtro = filtroDaMusica(g.nos).frequency as Param;
    g.relogio.t = 40;
    musica.reagir({ vidaBaixa: true, pausa: true });
    musica.atualizar();
    musica.abafar();
    expect(filtro.value).toBe(CORTE_ABERTO_HZ);
    expect(filtro.chamadas.filter((c) => c.tipo === "linear")).toHaveLength(0);
  });

  it("no App: vida baixa no combate liga o passa-baixa, curar desliga, e a opção desligada impede", () => {
    const g = grafo();
    const app = new App(content, { seed: 4, character: "guerreiro" }, () => 1);
    (app.som as unknown as { ctx: unknown }).ctx = g.ctx;
    app.game = new Game(content, { seed: 4, character: "guerreiro", encounter: "slime-verde" }, () => 1);
    (app.run as unknown as { phase: string }).phase = "combat";
    app.run = { ...app.run, phase: "combat" };
    app.musica.tocar("combate");
    const freq = () => filtroDaMusica(g.nos).frequency as Param;
    app.update(16);
    expect(freq().value).toBe(CORTE_ABERTO_HZ);
    app.game.state.player.hp = Math.floor(app.game.state.player.maxHp * 0.2);
    g.relogio.t += 5;
    app.update(16);
    expect(freq().value).toBe(CORTE_VIDA_BAIXA_HZ);
    expect(app.som.barramento!.ato).toBe(app.game.state.act);
    app.game.state.player.hp = app.game.state.player.maxHp;
    g.relogio.t += 5;
    app.update(16);
    expect(freq().value).toBe(CORTE_ABERTO_HZ);
    // Desligada: nem o filtro nem o eco.
    app.game.state.player.hp = 3;
    app.opcoes = { ...app.opcoes, ecoEAmbiente: false };
    g.relogio.t += 5;
    app.update(16);
    expect(freq().value).toBe(CORTE_ABERTO_HZ);
    expect(app.som.barramento!.ato).toBeNull();
  });

  it("menu de pausa aberto sobre o combate abaixa a música a 60%", () => {
    const g = grafo();
    const app = new App(content, { seed: 4, character: "guerreiro" }, () => 1);
    (app.som as unknown as { ctx: unknown }).ctx = g.ctx;
    app.game = new Game(content, { seed: 4, character: "guerreiro", encounter: "slime-verde" }, () => 1);
    app.run = { ...app.run, phase: "combat" };
    app.active = true;
    app.update(16);
    const pausa = g.nos.filter((n) => n.tipo === "gain").find((n) => n.saidas.some((s) => s.tipo === "gain" && s.saidas.some((x) => x.tipo === "filtro")))!;
    expect((pausa.gain as Param).value).toBe(1);
    app.abrirOpcoes();
    expect(app.mode).toBe("opcoes");
    g.relogio.t += 5;
    app.update(16);
    expect((pausa.gain as Param).value).toBe(VOLUME_NA_PAUSA);
    app.fecharOpcoes();
    g.relogio.t += 5;
    app.update(16);
    expect((pausa.gain as Param).value).toBe(1);
  });
});

describe("segurança: contexto sem os nós novos", () => {
  it("sem compressor, convolver nem panner o som toca direto no destino, sem erro (síntese de reserva incluída)", () => {
    const g = grafo({ compressor: false, convolver: false, panner: false });
    const m = motor(g);
    m.configurarAmbiente(true, 2);
    for (const e of Object.keys(MAPA_DE_SONS)) expect(() => m.tocar(e, { pan: 0.3 })).not.toThrow();
    expect(m.camadasIniciadas).toBeGreaterThan(0);
    expect(doTipo(g.nos, "limitador")).toHaveLength(0);
    expect(ligadosNoDestino(g.nos, g.destination).length).toBeGreaterThan(0);
    const musica = new MotorDeMusica(() => g.ctx, () => volumes);
    musica.tocar("combate");
    expect(() => { musica.atualizar(); musica.reagir({ vidaBaixa: true, pausa: true }); g.relogio.t += 3; musica.atualizar(); musica.abafar(); }).not.toThrow();
    expect(musica.tocando).toEqual(["combate"]);
  });

  it("só o compressor ausente, ou só o convolver, ou só o panner: cada um cai no caminho antigo sozinho", () => {
    for (const falta of ["compressor", "convolver", "panner"] as const) {
      const g = grafo({ [falta]: false });
      const m = motor(g);
      m.configurarAmbiente(true, 1);
      expect(() => m.tocar(COMBATE, { pan: -0.3 })).not.toThrow();
      expect(m.camadasIniciadas).toBeGreaterThan(0);
      expect(doTipo(g.nos, "limitador")).toHaveLength(falta === "compressor" ? 0 : 1);
      expect(doTipo(g.nos, "convolver")).toHaveLength(falta === "convolver" ? 0 : 1);
      expect(doTipo(g.nos, "panner").length > 0).toBe(falta !== "panner");
    }
  });
});

describe("posição dos golpes no jogo", () => {
  it("o pan de quem recebe vem da coluna dele na tela, dentro de ±0,5; golpe em todos e aliados ficam no centro", () => {
    const game = new Game(content, { seed: 4, character: "guerreiro", encounter: "slime-verde" }, () => 1);
    const heroi = game.panDoAlvo("player")!;
    const inimigo = game.panDoAlvo(0)!;
    expect(heroi).toBeLessThan(0); // o herói fica à esquerda
    expect(inimigo).toBeGreaterThan(0); // os inimigos, à direita
    for (const p of [heroi, inimigo]) expect(Math.abs(p)).toBeLessThanOrEqual(0.5);
    expect(game.panDoAlvo({ ally: 1 })).toBeUndefined();
    game.golpeEmTodos = true;
    expect(game.panDoAlvo(0)).toBeUndefined();
    expect(game.panDoAlvo("player")).toBeUndefined();
  });

  it("os sons de lançamento chegam com pan do atacante e a carta que acerta todos, sem pan", () => {
    const game = new Game(content, { seed: 4, character: "guerreiro", encounter: "slime-verde" }, () => 1);
    const toques: { e: string; pan: number | undefined }[] = [];
    game.onSom = (e, pan) => toques.push({ e, pan });
    for (let i = 0; i < 200 && (game as unknown as { pending: unknown[] }).pending.length > 0; i++) game.update(5000); // esvazia a abertura do combate
    const passa = (ev: unknown) => { (game as unknown as { pending: unknown[] }).pending.push({ kind: "event", ev }); for (let i = 0; i < 200 && (game as unknown as { pending: unknown[] }).pending.length > 0; i++) game.update(5000); };
    game.onSom = (e, pan) => toques.push({ e, pan });
    const uma = Object.values(content.cards).find((c) => c.target === "enemy" && c.tipoDano)!;
    const todos = Object.values(content.cards).find((c) => c.target === "allEnemies" && c.tipoDano);
    passa({ type: "cardPlayed", card: { uid: 1, id: uma.id }, targetIndex: 0 });
    expect(toques.map((t) => t.e), uma.id).toContain(`lancamento.${uma.tipoDano}`);
    const lanc = toques.find((t) => t.e.startsWith("lancamento."))!;
    expect(lanc.pan).toBeLessThan(0);
    if (todos) {
      toques.length = 0;
      passa({ type: "cardPlayed", card: { uid: 2, id: todos.id } });
      expect(toques.find((t) => t.e.startsWith("lancamento."))!.pan).toBeUndefined();
      expect(game.golpeEmTodos).toBe(true);
    }
  });
});
