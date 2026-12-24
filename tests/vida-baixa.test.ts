// Vida baixa: limite de 30%, perigo, relógio das batidas, coração no som, "mundo" do barramento, aura e manchas.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { content } from "../src/data";
import {
  ANTECEDENCIA_S, EfeitoDeVidaBaixa, RelogioDasBatidas, bpmDoPerigo, formaDoPulso, intervaloDoPerigo, opacidadeDaAura, perigoDaFracao, perigoDaVida,
  suavizarNivel, vidaBaixa, volumeDoCoracao,
} from "../src/audio/coracao";
import { Barramento, MUNDO_ABERTO_HZ, mundoCorteEntreBatidas, mundoGanhoEntreBatidas, mundoGanhoNaBatida, passaPeloMundo, temEco } from "../src/audio/barramento";
import { MotorDeSom, VOLUMES_PADRAO, type ContextoDeSom } from "../src/audio/motor";
import { INTERVALOS_DE_SOM, MAPA_DE_SINTESE, MAPA_DE_SONS } from "../src/audio/sons";
import {
  ARQUIVOS_DAS_MANCHAS, AURA_H, AURA_W, CORTES_DA_EROSAO, ESPIRRA_S, FICA_MAX_S, FICA_MIN_S, SOME_S, estagioDaErosao, faseDaMancha, gerarAura, limiaresDeErosao,
  DISTANCIA_DA_ULTIMA, PIXELS_FISICOS_POR_PIXEL_DA_ARTE, RAIO_DO_CORPO, SAIDA_DA_TELA, UNIDADES_POR_PIXEL,
  manchasDaBatida, maximoAoMesmoTempo, naFaixaDaBorda, quantasNascem, sortearLugar, tamanhoSorteado, corpoToca, raioDoCorpo, criarSorteio, type ManchaViva, type Rect,
} from "../src/render/vida-baixa";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";

describe("vida baixa: perigo e limite de 30%", () => {
  it("perigo 0 em 30% (e acima), 1 em 5% (e abaixo), linear no meio", () => {
    expect(perigoDaFracao(0.3)).toBe(0);
    expect(perigoDaFracao(0.9)).toBe(0);
    expect(perigoDaFracao(0.05)).toBe(1);
    expect(perigoDaFracao(0.01)).toBe(1);
    expect(perigoDaFracao(0.175)).toBeCloseTo(0.5);
    expect(perigoDaVida(28, 100)).toBeCloseTo(0.08);
    expect(perigoDaVida(17, 100)).toBeCloseTo(0.52);
    expect(perigoDaVida(7, 100)).toBeCloseTo(0.92);
    expect(perigoDaVida(5, 0)).toBe(0);
  });

  it("a regra é a mesma de vidaBaixa() da música: vivo e abaixo de 30%", () => {
    expect(vidaBaixa(29, 100)).toBe(true);
    expect(vidaBaixa(30, 100)).toBe(false); // 30% exatos não liga
    expect(vidaBaixa(0, 100)).toBe(false); // morto: desliga
    expect(vidaBaixa(1, 100)).toBe(true);
  });
});

describe("vida baixa: relógio das batidas", () => {
  it("62 batidas por minuto sem perigo e 100 com o perigo máximo", () => {
    expect(bpmDoPerigo(0)).toBe(62);
    expect(bpmDoPerigo(1)).toBe(100);
    expect(bpmDoPerigo(0.5)).toBe(81);
    expect(intervaloDoPerigo(1)).toBeCloseTo(0.6);
    const conta = (perigo: number) => {
      const r = new RelogioDasBatidas();
      let n = 0;
      for (let t = 0; t < 60; t += 1 / 60) n += r.passo(t, true, perigo, "jogo").batidas.length;
      return n;
    };
    expect(conta(0)).toBeGreaterThanOrEqual(61);
    expect(conta(0)).toBeLessThanOrEqual(63);
    expect(conta(1)).toBeGreaterThanOrEqual(99);
    expect(conta(1)).toBeLessThanOrEqual(101);
  });

  it("começa logo ao ligar e para ao desligar; a fila não sobra", () => {
    const r = new RelogioDasBatidas();
    expect(r.passo(10, false, 0, "jogo")).toEqual({ agendadas: [], batidas: [] });
    const p = r.passo(10.0, true, 0.5, "jogo");
    expect(p.agendadas[0]).toBeCloseTo(10.05); // a primeira, 50 ms depois
    expect(r.ativo).toBe(true);
    r.passo(10.1, true, 0.5, "jogo");
    expect(r.passo(10.2, false, 0.5, "jogo").batidas).toEqual([]);
    expect(r.ativo).toBe(false);
    expect(r.pendentes).toHaveLength(0);
    // Ligar de novo recomeça, sem a batida antiga.
    expect(r.passo(20, true, 0.5, "jogo").agendadas[0]).toBeCloseTo(20.05);
  });

  it("no áudio as batidas são agendadas um pouco à frente do relógio e chegam na hora", () => {
    const r = new RelogioDasBatidas();
    const a = r.passo(5, true, 0, "audio");
    expect(a.agendadas.length).toBeGreaterThan(0);
    for (const t of a.agendadas) expect(t).toBeLessThanOrEqual(5 + ANTECEDENCIA_S);
    expect(a.batidas).toEqual([]); // ainda não chegou
    const b = r.passo(5.06, true, 0, "audio");
    expect(b.batidas.length).toBe(1);
    expect(r.ultima).toBeCloseTo(5.05);
  });

  it("pausa ou aba em segundo plano: nada acumula, segue da próxima batida", () => {
    const r = new RelogioDasBatidas();
    for (let t = 0; t < 2; t += 1 / 60) r.passo(t, true, 1, "jogo");
    const volta = r.passo(62, true, 1, "jogo"); // um minuto depois
    expect(volta.batidas.length).toBeLessThanOrEqual(1);
    expect(volta.agendadas.length).toBeLessThanOrEqual(1);
    expect(r.pendentes.length).toBeLessThanOrEqual(1);
  });

  it("trocar de relógio (som liga ou desliga) recomeça sem juntar batidas", () => {
    const r = new RelogioDasBatidas();
    r.passo(100, true, 0, "audio");
    const p = r.passo(3, true, 0, "jogo"); // outro relógio, outra hora
    expect(p.agendadas[0]).toBeCloseTo(3.05);
    expect(p.batidas).toEqual([]);
  });

  it("o pulso sobe em 0,07 s e cai suave, sem piscar", () => {
    expect(formaDoPulso(-1)).toBe(0);
    expect(formaDoPulso(0)).toBe(0);
    expect(formaDoPulso(0.07)).toBeCloseTo(1);
    let anterior = 0;
    for (let d = 0; d <= 0.07; d += 0.005) { const v = formaDoPulso(d); expect(v).toBeGreaterThanOrEqual(anterior); anterior = v; }
    for (let d = 0.07; d <= 1; d += 0.01) { const v = formaDoPulso(d); expect(v).toBeLessThanOrEqual(anterior + 1e-9); anterior = v; }
    expect(formaDoPulso(0.07 + 0.25)).toBeCloseTo(Math.exp(-1));
    // Variação entre quadros de 1/60 s nunca passa de ~24% (uma subida de 70 ms em ~4 quadros): sem salto.
    for (let d = 0; d < 1; d += 1 / 60) expect(Math.abs(formaDoPulso(d + 1 / 60) - formaDoPulso(d))).toBeLessThan(0.3);
  });

  it("opacidade da aura: 0,30 + 0,16 × perigo + (0,36 + 0,12 × perigo) × pulso; fixa e fraca em Reduzir movimento", () => {
    expect(opacidadeDaAura(0, 0)).toBeCloseTo(0.3);
    expect(opacidadeDaAura(1, 0)).toBeCloseTo(0.46);
    expect(opacidadeDaAura(0, 1)).toBeCloseTo(0.66);
    expect(opacidadeDaAura(1, 1)).toBeCloseTo(0.94);
    expect(opacidadeDaAura(1, 1, true)).toBe(opacidadeDaAura(0, 0, true));
    expect(opacidadeDaAura(0.5, 0.5, true)).toBeLessThan(opacidadeDaAura(0, 0));
  });

  it("entra e sai em ~0,5 s", () => {
    let n = 0;
    for (let i = 0; i < 30; i++) n = suavizarNivel(n, true, 1 / 60); // 0,5 s
    expect(n).toBeGreaterThan(0.8);
    expect(n).toBeLessThan(1);
    for (let i = 0; i < 120; i++) n = suavizarNivel(n, true, 1 / 60);
    expect(n).toBe(1);
    for (let i = 0; i < 300; i++) n = suavizarNivel(n, false, 1 / 60);
    expect(n).toBe(0);
  });

  it("o efeito: sobe, pulsa na batida, guarda o perigo e some ao desligar", () => {
    const fx = new EfeitoDeVidaBaixa();
    let batidas = 0;
    for (let i = 0; i < 120; i++) { fx.atualizar(1 / 60, { ativo: true, perigo: 0.6, fonte: "jogo", t: fx.tVisual }); batidas += fx.consumirBatidas(); }
    expect(batidas).toBeGreaterThanOrEqual(2);
    expect(fx.nivel).toBe(1);
    expect(fx.perigo).toBeCloseTo(0.6);
    expect(fx.visivel).toBe(true);
    for (let i = 0; i < 300; i++) fx.atualizar(1 / 60, { ativo: false, perigo: 0, fonte: "jogo", t: fx.tVisual });
    expect(fx.visivel).toBe(false);
    expect(fx.ligado).toBe(false);
    expect(fx.pulso).toBeLessThan(0.001);
  });
});

// ---------- Som: o mundo e o coração ----------

interface Param { value: number; chamadas: { tipo: string; v: number; t: number; tau?: number }[]; [k: string]: any }
interface No { id: string; tipo: string; saidas: No[]; connect(n: No): void;[k: string]: any }
function grafo(opcoes: { filtro?: boolean } = {}) {
  const nos: No[] = [];
  const relogio = { t: 10 };
  const param = (v = 1): Param => {
    const p: Param = {
      value: v, chamadas: [],
      setValueAtTime(x: number, t: number) { p.chamadas.push({ tipo: "set", v: x, t }); },
      linearRampToValueAtTime(x: number, t: number) { p.chamadas.push({ tipo: "linear", v: x, t }); p.value = x; },
      exponentialRampToValueAtTime(x: number, t: number) { p.chamadas.push({ tipo: "exp", v: x, t }); },
      setTargetAtTime(x: number, t: number, tau: number) { p.chamadas.push({ tipo: "alvo", v: x, t, tau }); },
      cancelScheduledValues(t: number) { p.chamadas.push({ tipo: "cancel", v: 0, t }); },
    };
    return p;
  };
  const no = (tipo: string, extra: Record<string, unknown> = {}): No => { const n: No = { id: `${tipo}${nos.length}`, tipo, saidas: [], connect(d) { n.saidas.push(d); }, ...extra }; nos.push(n); return n; };
  const destination = { id: "destino", tipo: "destino", saidas: [], connect() {} } as unknown as No;
  const ctx: Record<string, unknown> = {
    get currentTime() { return relogio.t; }, sampleRate: 8000, destination, state: "running",
    createGain: () => no("gain", { gain: param() }),
    createBuffer: (c: number, n: number) => ({ getChannelData: () => new Float32Array(n), duration: 1, c }),
    createOscillator: () => no("osc", { frequency: param(440), type: "", start() {}, stop() {} }),
    createBufferSource: () => no("fonte", { playbackRate: { value: 1 }, buffer: null, loop: false, start() {}, stop() {} }),
    createDynamicsCompressor: () => no("limitador", { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createConvolver: () => no("convolver", { buffer: null }),
    createStereoPanner: () => no("panner", { pan: param(0) }),
  };
  if (opcoes.filtro !== false) ctx.createBiquadFilter = () => no("filtro", { frequency: param(1000), Q: { value: 0 }, type: "" });
  return { ctx: ctx as unknown as ContextoDeSom, nos, destination, relogio };
}
const doTipo = (nos: No[], tipo: string) => nos.filter((n) => n.tipo === tipo);
function alcanca(no: No): Set<No> { const v = new Set<No>(); const f = [no]; while (f.length) { const n = f.pop()!; if (v.has(n)) continue; v.add(n); f.push(...n.saidas); } return v; }

describe("barramento: o nó mundo", () => {
  it("passa-baixa + ganho antes do limitador; ui.* e o coração vão direto ao limitador, o resto passa pelo mundo", () => {
    expect(passaPeloMundo("contato.fogo")).toBe(true);
    expect(passaPeloMundo("ui.jogar")).toBe(false);
    expect(passaPeloMundo("coracao")).toBe(false);
    expect(temEco("coracao")).toBe(false);
    const g = grafo();
    const b = new Barramento(g.ctx as never);
    const lim = b.limitador as No;
    expect(b.temMundo).toBe(true);
    expect(b.mundo!.filtro.saidas).toContain(b.mundo!.ganho);
    expect(b.mundo!.ganho.saidas).toContain(lim);
    expect(b.saidaMundo).toBe(b.mundo!.filtro);
    expect(b.saida).toBe(lim);
    expect(b.mundo!.filtro.frequency.value).toBe(MUNDO_ABERTO_HZ);
  });

  it("efeitos de combate, música e o retorno do eco passam pelo mundo; interface e coração não", () => {
    const g = grafo();
    const volumes = { ...VOLUMES_PADRAO };
    const m = new MotorDeSom(() => volumes, () => g.ctx, MAPA_DE_SONS, () => 0.5);
    m.desbloquear();
    m.configurarAmbiente(true, 2);
    const b = m.barramento!;
    const lim = b.limitador as No;
    const mundo = b.mundo!.filtro as No;
    const ligadosA = (alvo: No) => g.nos.filter((n) => n.tipo === "gain" && n.saidas.includes(alvo));
    const doEco = ligadosA(mundo).length; // o retorno do eco já liga no mundo
    m.tocar("ui.jogar");
    m.tocar("coracao", { quando: 11, volume: 0.7 });
    expect(ligadosA(mundo)).toHaveLength(doEco);
    expect(ligadosA(lim).length).toBeGreaterThan(0);
    g.relogio.t += 1;
    m.tocar("contato.fogo");
    expect(ligadosA(mundo).length).toBeGreaterThan(0);
    // O retorno do eco: convolver → nível → mundo.
    const conv = doTipo(g.nos, "convolver")[0]!;
    const retorno = conv.saidas[0]!;
    expect(retorno.saidas).toContain(mundo);
    // Nada chega ao destino sem passar pelo limitador.
    for (const n of g.nos) if (n.saidas.includes(g.destination)) expect(n).toBe(lim);
  });

  it("a batida abafa e a saída reabre: corte, ganho e tempos do protótipo", () => {
    const g = grafo();
    const b = new Barramento(g.ctx as never);
    const f = b.mundo!.filtro.frequency as Param, ganho = b.mundo!.ganho.gain as Param;
    b.batida(20, 1, 0.6);
    expect(mundoCorteEntreBatidas(0)).toBe(1500);
    expect(mundoCorteEntreBatidas(1)).toBe(700);
    expect(mundoGanhoEntreBatidas(0)).toBeCloseTo(0.8);
    expect(mundoGanhoEntreBatidas(1)).toBeCloseTo(0.6);
    expect(mundoGanhoNaBatida(0)).toBeCloseTo(0.42);
    expect(mundoGanhoNaBatida(1)).toBeCloseTo(0.28);
    // Na batida: corte a 40% do de repouso e ganho a 0,42 − 0,14 × perigo, em uns 30 ms.
    expect(f.chamadas[0]).toMatchObject({ tipo: "alvo", v: 700 * 0.4, t: 20 });
    expect(f.chamadas[0]!.tau!).toBeLessThanOrEqual(0.015);
    expect(ganho.chamadas[0]).toMatchObject({ tipo: "alvo", t: 20 });
    expect(ganho.chamadas[0]!.v).toBeCloseTo(0.28);
    // Volta suave depois de ~0,4 do intervalo.
    expect(f.chamadas[1]).toMatchObject({ tipo: "alvo", v: 700 });
    expect(f.chamadas[1]!.t).toBeCloseTo(20 + 0.4 * 0.6);
    expect(ganho.chamadas[1]!.v).toBeCloseTo(0.6);
    expect(b.abafando).toBe(true);
    // Fim: 20.000 Hz e ganho 1 em ~0,4 s, partindo do valor de agora (sem estalo).
    g.relogio.t = 30;
    b.abrirMundo();
    expect(f.chamadas.at(-1)).toMatchObject({ tipo: "alvo", v: 20000, t: 30 });
    expect(ganho.chamadas.at(-1)).toMatchObject({ tipo: "alvo", v: 1, t: 30 });
    expect(f.chamadas.some((c) => c.tipo === "cancel" && c.t === 30)).toBe(true);
    expect(f.chamadas.some((c) => c.tipo === "set" && c.t === 30)).toBe(true);
    expect(f.chamadas.at(-1)!.tau!).toBeLessThanOrEqual(0.15);
    expect(b.abafando).toBe(false);
  });

  it("sem o nó de filtro tudo toca como antes, sem erro", () => {
    const g = grafo({ filtro: false });
    const b = new Barramento(g.ctx as never);
    expect(b.temMundo).toBe(false);
    expect(b.saidaMundo).toBe(b.saida);
    expect(() => { b.batida(1, 1, 0.6); b.abrirMundo(); }).not.toThrow();
    const m = new MotorDeSom(() => ({ ...VOLUMES_PADRAO }), () => g.ctx, MAPA_DE_SONS, () => 0.5);
    m.desbloquear();
    expect(m.tocar("coracao")).toBeGreaterThan(0); // (o passa-baixa das camadas sintetizadas já era exigido antes)
    expect(g.nos.some((n) => n.saidas.includes(m.barramento!.saida))).toBe(true);
  });
});

describe("o som do coração", () => {
  it("evento 'coracao': arquivo, reserva, sem variação de tom, sem eco, no centro; volume de 0,62 a 0,92 pelo perigo", () => {
    expect(MAPA_DE_SONS["coracao"]).toEqual([{ arquivo: "/assets/sons/coracao.mp3", vol: 1 }]);
    expect(existsSync("public/assets/sons/coracao.mp3")).toBe(true);
    expect(MAPA_DE_SINTESE["coracao"]!.length).toBeGreaterThan(0);
    expect(volumeDoCoracao(0)).toBeCloseTo(0.62);
    expect(volumeDoCoracao(1)).toBeCloseTo(0.92);
    expect(INTERVALOS_DE_SOM["coracao"]).toBeUndefined();

    const g = grafo();
    const volumes = { ...VOLUMES_PADRAO, efeitos: 0.5 };
    const m = new MotorDeSom(() => volumes, () => g.ctx, MAPA_DE_SONS, () => 0.9);
    m.desbloquear();
    m.configurarAmbiente(true, 2);
    const pico = (perigo: number) => {
      g.relogio.t += 5;
      const antes = g.nos.length;
      expect(m.tocar("coracao", { quando: g.relogio.t + 0.05, volume: volumeDoCoracao(perigo), pan: 0.4 })).toBeGreaterThan(0);
      const novos = g.nos.slice(antes);
      expect(novos.some((n) => n.tipo === "panner")).toBe(false); // centro
      return Math.max(...novos.filter((n) => n.tipo === "gain").map((n) => Math.max(...(n.gain as Param).chamadas.filter((c) => c.tipo === "linear" || c.tipo === "set").map((c) => c.v))));
    };
    const baixo = pico(0), alto = pico(1);
    expect(alto / baixo).toBeCloseTo(0.92 / 0.62, 2); // volume pelo perigo
    const envio = m.barramento!.envioDoAto(2) as No;
    expect(g.nos.some((n) => n.saidas.includes(envio))).toBe(false); // nenhuma camada do coração entra no eco
    // Vezes o volume de efeitos: efeitos 0,5 → metade.
    volumes.efeitos = 1;
    expect(pico(1)).toBeCloseTo(alto * 2, 5);
    // No mudo não toca.
    volumes.mudo = true;
    expect(m.tocar("coracao", { volume: 1 })).toBe(0);
  });

  it("sem variação de tom: o mesmo som, altura fixa", () => {
    const g = grafo();
    const toques: number[] = [];
    const orig = g.ctx.createBufferSource.bind(g.ctx);
    (g.ctx as unknown as { createBufferSource: () => unknown }).createBufferSource = () => { const n = orig() as { playbackRate: { value: number } }; toques.push(n.playbackRate.value); return n; };
    const m = new MotorDeSom(() => ({ ...VOLUMES_PADRAO }), () => g.ctx, MAPA_DE_SONS, () => 0.99);
    m.desbloquear();
    m.tocar("coracao");
    for (const t of toques) expect(t).toBe(1);
  });
});

// ---------- No App ----------

function appEmCombate(vida: number, opcoes: Partial<App["opcoes"]> = {}) {
  const g = grafo();
  const app = new App(content, { seed: 4, character: "guerreiro" }, () => 1);
  (app.som as unknown as { ctx: unknown }).ctx = g.ctx;
  app.game = new Game(content, { seed: 4, character: "guerreiro", encounter: "slime-verde" }, () => 1);
  app.run = { ...app.run, phase: "combat" };
  app.opcoes = { ...app.opcoes, ...opcoes };
  const p = app.game.view.player;
  app.game.state.player.hp = p.hp = Math.round((p.maxHp * vida) / 100);
  return { g, app, p };
}
const roda = (app: App, g: ReturnType<typeof grafo>, quadros: number, dtMs = 16) => { for (let i = 0; i < quadros; i++) { g.relogio.t += dtMs / 1000; app.update(dtMs); } };

describe("vida baixa no App", () => {
  it("liga abaixo de 30% da vida MOSTRADA, desliga ao curar (30% ou mais)", () => {
    const { g, app, p } = appEmCombate(28);
    roda(app, g, 60);
    expect(app.vidaBaixaFx.ligado).toBe(true);
    expect(app.vidaBaixaFx.perigo).toBeCloseTo(perigoDaVida(p.hp, p.maxHp));
    expect(app.vidaBaixaFx.nivel).toBeGreaterThan(0.5);
    // A vida real (state) não manda: só a mostrada (view).
    app.game.state.player.hp = 1;
    app.game.view.player.hp = Math.ceil(p.maxHp * 0.3) + 1; // (a view troca de objeto a cada evento: sempre lida de novo)
    roda(app, g, 5);
    expect(app.vidaBaixaFx.ligado).toBe(false);
    roda(app, g, 200);
    expect(app.vidaBaixaFx.visivel).toBe(false);
  });

  it("perigo nos exemplos de 28%, 17% e 7%; some na morte, na vitória e ao sair do combate", () => {
    for (const [v, esperado] of [[28, 0.08], [17, 0.52], [7, 0.92]] as const) {
      const { g, app } = appEmCombate(v);
      roda(app, g, 30);
      expect(app.vidaBaixaFx.perigo).toBeCloseTo(esperado, 1);
    }
    let c = appEmCombate(20);
    roda(c.app, c.g, 30); expect(c.app.vidaBaixaFx.ligado).toBe(true);
    c.app.game.view.player.hp = 0; roda(c.app, c.g, 3); expect(c.app.vidaBaixaFx.ligado).toBe(false); // morte
    c = appEmCombate(20);
    roda(c.app, c.g, 30);
    (c.app.game as unknown as { result: string }).result = "won";
    roda(c.app, c.g, 3); expect(c.app.vidaBaixaFx.ligado).toBe(false); // vitória
    c = appEmCombate(20);
    roda(c.app, c.g, 30);
    c.app.run = { ...c.app.run, phase: "map" };
    roda(c.app, c.g, 3); expect(c.app.vidaBaixaFx.ligado).toBe(false); // saiu do combate
  });

  it("com som: batidas agendadas no relógio do áudio, coração tocando e o mundo abafando; ao curar o mundo reabre", () => {
    const { g, app, p } = appEmCombate(17);
    const tocar = vi.spyOn(app.som, "tocar");
    roda(app, g, 120);
    const coracao = tocar.mock.calls.filter((c) => c[0] === "coracao");
    expect(coracao.length).toBeGreaterThan(0);
    for (const [, o] of coracao) {
      expect(o!.quando!).toBeGreaterThan(0);
      expect(o!.volume!).toBeGreaterThanOrEqual(0.62);
      expect(o!.volume!).toBeLessThanOrEqual(0.92);
      expect(o).not.toHaveProperty("pan");
    }
    const bus = app.som.barramento!;
    expect(bus.abafando).toBe(true);
    app.game.view.player.hp = p.maxHp;
    roda(app, g, 5);
    expect(bus.abafando).toBe(false);
    const f = bus.mundo!.filtro.frequency as Param;
    expect(f.chamadas.at(-1)).toMatchObject({ tipo: "alvo", v: 20000 });
  });

  it("no mudo (ou antes do primeiro clique) o visual funciona igual, no tempo do jogo, e não toca nem abafa", () => {
    const { g, app } = appEmCombate(17);
    app.opcoes = { ...app.opcoes, mudo: true };
    const tocar = vi.spyOn(app.som, "tocar");
    let batidas = 0;
    for (let i = 0; i < 240; i++) { g.relogio.t += 0.016; app.update(16); batidas += app.vidaBaixaFx.consumirBatidas(); }
    expect(batidas).toBeGreaterThanOrEqual(4);
    expect(app.vidaBaixaFx.nivel).toBe(1);
    expect(tocar.mock.calls.filter((c) => c[0] === "coracao")).toHaveLength(0);
    expect(app.som.barramento!.abafando).toBe(false);
    // Antes do primeiro clique (sem contexto de áudio): o mesmo.
    const c2 = appEmCombate(17);
    (c2.app.som as unknown as { ctx: unknown }).ctx = null;
    let n2 = 0;
    for (let i = 0; i < 240; i++) { c2.app.update(16); n2 += c2.app.vidaBaixaFx.consumirBatidas(); }
    expect(n2).toBeGreaterThanOrEqual(4);
  });

  it("opção 'Eco e efeitos de ambiente' desligada: nada é abafado, mas o coração e as batidas continuam", () => {
    const { g, app } = appEmCombate(17, { ecoEAmbiente: false });
    const tocar = vi.spyOn(app.som, "tocar");
    roda(app, g, 120);
    expect(tocar.mock.calls.some((c) => c[0] === "coracao")).toBe(true);
    expect(app.som.barramento!.abafando).toBe(false);
    const f = app.som.barramento!.mundo!.filtro.frequency as Param;
    expect(f.chamadas.filter((c) => c.tipo === "alvo" && c.v < 20000)).toHaveLength(0);
    expect(app.vidaBaixaFx.ligado).toBe(true);
  });

  it("ligar a opção de ambiente no meio do efeito abafa; desligar reabre", () => {
    const { g, app } = appEmCombate(17);
    roda(app, g, 60);
    expect(app.som.barramento!.abafando).toBe(true);
    app.opcoes = { ...app.opcoes, ecoEAmbiente: false };
    roda(app, g, 3);
    expect(app.som.barramento!.abafando).toBe(false);
  });

  it("pausa (Opções abertas) e aba em segundo plano não juntam batidas", () => {
    const { g, app } = appEmCombate(17);
    roda(app, g, 60);
    app.fecharOpcoes();
    // A aba some por 30 s e volta no mesmo quadro: no máximo uma batida no quadro de volta.
    g.relogio.t += 30;
    app.vidaBaixaFx.consumirBatidas();
    app.update(16);
    expect(app.vidaBaixaFx.consumirBatidas()).toBeLessThanOrEqual(1);
  });
});

// ---------- Aura e manchas ----------

describe("a aura", () => {
  it("240x135, só nas bordas (centro limpo), cor #B00A18 e 8 degraus com dithering", () => {
    const d = gerarAura();
    expect(d.length).toBe(AURA_W * AURA_H * 4);
    const alfa = (x: number, y: number) => d[(y * AURA_W + x) * 4 + 3]!;
    for (let y = 40; y < 95; y++) for (let x = 80; x < 160; x++) expect(alfa(x, y)).toBe(0); // centro limpo
    let bordas = 0, vistos = new Set<number>();
    for (let y = 0; y < AURA_H; y++) for (let x = 0; x < AURA_W; x++) { const a = alfa(x, y); vistos.add(a); if (a > 0) { bordas++; expect([d[(y * AURA_W + x) * 4], d[(y * AURA_W + x) * 4 + 1], d[(y * AURA_W + x) * 4 + 2]]).toEqual([0xb0, 0x0a, 0x18]); } }
    expect(bordas).toBeGreaterThan(1000);
    expect(vistos.size).toBeLessThanOrEqual(8);
    expect(alfa(0, 0)).toBeGreaterThan(alfa(20, 67)); // mais forte no canto que perto do centro
    expect(alfa(239, 134)).toBeGreaterThan(0);
  });
});

describe("as manchas", () => {
  const W = 480, H = 270;
  const todas = ARQUIVOS_DAS_MANCHAS;

  it("os arquivos: p1–p5 (64 px), m1–m4 (128 px), g1–g3 (256 px) em public/assets/hud/telas/vida_baixa/", () => {
    expect(todas.map((a) => a.nome)).toEqual(["mancha_p1", "mancha_p2", "mancha_p3", "mancha_p4", "mancha_p5", "mancha_m1", "mancha_m2", "mancha_m3", "mancha_m4", "mancha_g1", "mancha_g2", "mancha_g3"]);
    expect(todas.filter((a) => a.tamanho === "p").every((a) => a.px === 64)).toBe(true);
    expect(todas.filter((a) => a.tamanho === "m").every((a) => a.px === 128)).toBe(true);
    expect(todas.filter((a) => a.tamanho === "g").every((a) => a.px === 256)).toBe(true);
    expect(todas.every((a) => a.caminho.startsWith("/assets/hud/telas/vida_baixa/"))).toBe(true);
  });

  it("quantas nascem: 1 por batida e às vezes 2 ou 3 conforme o perigo; máximo 3 + 6 × perigo", () => {
    expect(quantasNascem(0, 0.99, 0.0)).toBe(1);
    expect(quantasNascem(0, 0.1, 0.99)).toBe(2);
    expect(quantasNascem(1, 0.1, 0.1)).toBe(3);
    expect(quantasNascem(1, 0.99, 0.99)).toBe(1);
    expect(maximoAoMesmoTempo(0)).toBe(3);
    expect(maximoAoMesmoTempo(1)).toBe(9);
    expect(maximoAoMesmoTempo(0.5)).toBe(6);
  });

  it("tamanho sorteado: 45% pequena, 37% média, 18% grande", () => {
    const sorteio = criarSorteio(3);
    const n = { p: 0, m: 0, g: 0 };
    for (let i = 0; i < 20000; i++) n[tamanhoSorteado(sorteio())]++;
    expect(n.p / 20000).toBeCloseTo(0.45, 1);
    expect(n.m / 20000).toBeCloseTo(0.37, 1);
    expect(n.g / 20000).toBeCloseTo(0.18, 1);
  });

  it("o sorteio fica fora das áreas proibidas, na faixa das bordas e sem encostar nas outras", () => {
    const proibidas: Rect[] = [{ x: 100, y: 60, w: 160, h: 150 }, { x: 330, y: 80, w: 60, h: 80 }, { x: 0, y: 200, w: 480, h: 70 }];
    const sorteio = criarSorteio(11);
    const vivas: ManchaViva[] = [];
    for (let i = 0; i < 400; i++) {
      const lado = [16, 32, 64][i % 3]!;
      const l = sortearLugar(sorteio, lado, W, H, proibidas, vivas);
      if (!l) continue;
      expect(naFaixaDaBorda(l.x, l.y, W, H)).toBe(true);
      for (const r of proibidas) expect(corpoToca(l.x, l.y, raioDoCorpo(lado), r)).toBe(false);
      for (const v of vivas) expect(Math.hypot(v.x - l.x, v.y - l.y)).toBeGreaterThanOrEqual(raioDoCorpo(v.lado) + raioDoCorpo(lado));
      vivas.push({ x: l.x, y: l.y, lado, tamanho: "p", indice: 0, espelhada: false, t0: 0, fica: 1 });
      if (vivas.length > 12) vivas.shift();
    }
    expect(vivas.length).toBeGreaterThan(0);
  });

  it("sem lugar livre, pula (devolve null)", () => {
    const tudo: Rect[] = [{ x: -10, y: -10, w: W + 20, h: H + 20 }];
    expect(sortearLugar(criarSorteio(1), 16, W, H, tudo, [])).toBeNull();
    expect(manchasDaBatida({ t: 0, perigo: 1, sorteio: criarSorteio(1), W, H, vivas: [], proibidas: tudo, disponiveis: todas })).toEqual([]);
  });

  it("falta de arquivo: nenhuma mancha, sem erro", () => {
    expect(manchasDaBatida({ t: 0, perigo: 1, sorteio: criarSorteio(1), W, H, vivas: [], proibidas: [], disponiveis: [] })).toEqual([]);
    // Só uma imagem: nasce com ela, e nunca repetida ao mesmo tempo.
    const so = [todas[0]!];
    const a = manchasDaBatida({ t: 0, perigo: 1, sorteio: criarSorteio(5), W, H, vivas: [], proibidas: [], disponiveis: so });
    expect(a.length).toBeLessThanOrEqual(1);
    const b = manchasDaBatida({ t: 0.1, perigo: 1, sorteio: criarSorteio(6), W, H, vivas: a, proibidas: [], disponiveis: so });
    expect(b).toEqual([]); // a única imagem já está na tela
  });

  it("máximo ao mesmo tempo, sem imagem repetida, vida de 0,7 a 2,6 s mais 0,9 s, atraso de até 0,12 s", () => {
    const sorteio = criarSorteio(21);
    let vivas: ManchaViva[] = [];
    for (let i = 0; i < 300; i++) {
      const t = i * 0.3;
      const perigo = (i % 10) / 10;
      const novas = manchasDaBatida({ t, perigo, sorteio, W, H, vivas, proibidas: [], disponiveis: todas });
      const antes = vivas.filter((m) => t < m.t0 + m.fica + SOME_S).length;
      vivas = [...vivas.filter((m) => t < m.t0 + m.fica + SOME_S), ...novas];
      expect(novas.length === 0 || antes < maximoAoMesmoTempo(perigo)).toBe(true); // só nasce se há vaga
      expect(vivas.length).toBeLessThanOrEqual(9);
      const ids = vivas.map((m) => `${m.tamanho}${m.indice}`);
      expect(new Set(ids).size).toBe(ids.length);
      for (const m of novas) { expect(m.t0 - t).toBeGreaterThanOrEqual(0); expect(m.t0 - t).toBeLessThanOrEqual(0.12); expect(m.fica).toBeGreaterThanOrEqual(FICA_MIN_S); expect(m.fica).toBeLessThanOrEqual(FICA_MAX_S); }
    }
  });

  it("o sorteio é só visual: nunca usa o gerador aleatório da partida nem Math.random", () => {
    const rnd = vi.spyOn(Math, "random");
    manchasDaBatida({ t: 0, perigo: 1, sorteio: criarSorteio(9), W, H, vivas: [], proibidas: [], disponiveis: todas });
    limiaresDeErosao(new Uint8ClampedArray(16 * 16 * 4).fill(255), 16, 16, criarSorteio(2));
    expect(rnd).not.toHaveBeenCalled();
    rnd.mockRestore();
  });

  it("espirra em 0,12 s, fica e some em 0,9 s passando por 7 estágios", () => {
    const m = { t0: 10, fica: 1 };
    expect(faseDaMancha(m, 9.9).nascida).toBe(false);
    expect(faseDaMancha(m, 10 + ESPIRRA_S / 2).espirra).toBeCloseTo(0.5);
    expect(faseDaMancha(m, 10 + ESPIRRA_S).espirra).toBeCloseTo(1);
    expect(faseDaMancha(m, 10.5)).toMatchObject({ some: 0, estagio: 0, viva: true });
    expect(faseDaMancha(m, 11 + SOME_S / 2).estagio).toBe(3);
    expect(faseDaMancha(m, 11 + SOME_S - 0.001).estagio).toBe(CORTES_DA_EROSAO.length - 1);
    expect(faseDaMancha(m, 11 + SOME_S + 0.01).viva).toBe(false);
    expect(CORTES_DA_EROSAO).toHaveLength(7);
  });

  it("a erosão tira pixels da borda para o meio, estágio a estágio", () => {
    const w = 32, h = 32;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 4; y < 28; y++) for (let x = 4; x < 28; x++) { const i = (y * w + x) * 4; rgba[i] = 120; rgba[i + 1] = 8; rgba[i + 2] = 16; rgba[i + 3] = 255; }
    const lim = limiaresDeErosao(rgba, w, h, criarSorteio(4));
    const contar = (d: Uint8ClampedArray) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++; return n; };
    const contagens = CORTES_DA_EROSAO.map((c) => contar(estagioDaErosao(rgba, lim, c)));
    expect(contagens[0]).toBe(24 * 24); // o primeiro estágio é a imagem inteira
    for (let i = 1; i < contagens.length; i++) expect(contagens[i]).toBeLessThan(contagens[i - 1]!);
    expect(contagens.at(-1)).toBeGreaterThan(0);
    // O miolo sobrevive mais que a borda: no estágio 4 a densidade perto do centro é maior que perto da borda.
    const e = estagioDaErosao(rgba, lim, CORTES_DA_EROSAO[4]!);
    const densidade = (x0: number, y0: number, x1: number, y1: number) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (e[(y * w + x) * 4 + 3]! > 0) n++; return n / ((x1 - x0) * (y1 - y0)); };
    expect(densidade(12, 12, 20, 20)).toBeGreaterThan(densidade(4, 4, 8, 28));
  });
});

describe("as manchas: escala 2x, uma grande por vez, fora da tela, longe da última, fallback", () => {
  const W = 480, H = 270;
  const todas = ARQUIVOS_DAS_MANCHAS;

  it("escala 2x: cada pixel da arte ocupa 2x2 pixels físicos a 1080p; a grande tem 256 pixels em 960x540 (128 unidades); igual para todas", () => {
    expect(PIXELS_FISICOS_POR_PIXEL_DA_ARTE).toBe(2);
    expect(UNIDADES_POR_PIXEL).toBe(0.5);
    expect(256 * UNIDADES_POR_PIXEL * 2).toBe(256); // em pixels da tela de 960x540 (1 unidade = 2 pixels)
    expect(256 * UNIDADES_POR_PIXEL * 4).toBe(512); // em pixels da tela de 1920x1080
    const lados = todas.map((a) => a.px * UNIDADES_POR_PIXEL / a.px);
    expect(new Set(lados).size).toBe(1);
  });

  it("no máximo UMA grande por vez", () => {
    const sorteio = criarSorteio(77);
    let vivas: ManchaViva[] = [];
    const ultimas = {};
    let grandesVistas = 0;
    for (let i = 0; i < 400; i++) {
      const t = i * 0.25;
      const novas = manchasDaBatida({ t, perigo: 1, sorteio, W, H, vivas, proibidas: [], disponiveis: todas, ultimas });
      vivas = [...vivas.filter((m) => t < m.t0 + m.fica + SOME_S), ...novas];
      const g = vivas.filter((m) => m.tamanho === "g").length;
      if (g > 0) grandesVistas++;
      expect(g).toBeLessThanOrEqual(1);
    }
    expect(grandesVistas).toBeGreaterThan(0);
  });

  it("podem nascer parcialmente para fora da tela (o corpo cortado pela borda), mas sempre na faixa das bordas", () => {
    const sorteio = criarSorteio(5);
    let fora = 0;
    for (let i = 0; i < 300; i++) {
      const lado = 128;
      const l = sortearLugar(sorteio, lado, W, H, [], []);
      expect(l).not.toBeNull();
      expect(naFaixaDaBorda(l!.x, l!.y, W, H)).toBe(true);
      const r = lado * RAIO_DO_CORPO;
      expect(l!.x).toBeGreaterThanOrEqual(-r * SAIDA_DA_TELA - 1e-9);
      expect(l!.x).toBeLessThanOrEqual(W + r * SAIDA_DA_TELA + 1e-9);
      if (l!.x < 0 || l!.y < 0 || l!.x > W || l!.y > H) fora++;
    }
    expect(fora).toBeGreaterThan(0);
  });

  it("cada nova nasce a pelo menos ~170 unidades (de 960x540) da última do mesmo tamanho", () => {
    expect(DISTANCIA_DA_ULTIMA).toBe(85); // 170 em 960x540 = 85 unidades do jogo
    const sorteio = criarSorteio(8);
    let ultima: { x: number; y: number } | undefined;
    for (let i = 0; i < 200; i++) {
      const l = sortearLugar(sorteio, 32, W, H, [], [], ultima);
      if (!l) continue;
      if (ultima) expect(Math.hypot(l.x - ultima.x, l.y - ultima.y)).toBeGreaterThanOrEqual(DISTANCIA_DA_ULTIMA);
      ultima = l;
    }
    // Pela batida: as ultimas de cada tamanho são guardadas e respeitadas.
    const ultimas: Record<string, { x: number; y: number }> = {};
    const pos: Record<string, { x: number; y: number }[]> = {};
    for (let i = 0; i < 120; i++) {
      const t = i * 5; // nada vive até a próxima batida
      for (const m of manchasDaBatida({ t, perigo: 1, sorteio, W, H, vivas: [], proibidas: [], disponiveis: todas, ultimas })) (pos[m.tamanho] ??= []).push({ x: m.x, y: m.y });
    }
    for (const lista of Object.values(pos)) for (let i = 1; i < lista.length; i++) expect(Math.hypot(lista[i]!.x - lista[i - 1]!.x, lista[i]!.y - lista[i - 1]!.y)).toBeGreaterThanOrEqual(DISTANCIA_DA_ULTIMA);
  });

  it("o CORPO (raio ~31% da largura) é que conta: gotas soltas passam por trás; o corpo não cobre as áreas proibidas", () => {
    expect(RAIO_DO_CORPO).toBe(0.31);
    const alvo: Rect = { x: 200, y: 100, w: 40, h: 40 };
    const raio = 128 * RAIO_DO_CORPO; // ~39,7
    expect(corpoToca(165, 120, raio, alvo)).toBe(true); // a 35 do retângulo: o corpo (raio 39,7) encosta
    expect(corpoToca(150, 120, raio, alvo)).toBe(false); // a 50: não encosta (a gota solta, que passa do corpo, pode ficar atrás)
  });

  it("se a grande não cabe, sorteia uma média ou pequena no lugar", () => {
    // Uma área proibida que só barra o corpo da grande (raio 39,7) mas deixa as menores passarem nos cantos.
    const proibidas: Rect[] = [{ x: 6, y: 6, w: W - 12, h: H - 12 }]; // só sobram 6 unidades de borda: o corpo da grande (raio 39,7) nunca cabe, nem o da média; a pequena (9,9) cabe cortada pela borda
    const sorteio = criarSorteio(13);
    const tams = new Set<string>();
    for (let i = 0; i < 300; i++) for (const m of manchasDaBatida({ t: i * 5, perigo: 1, sorteio, W, H, vivas: [], proibidas, disponiveis: todas, ultimas: {} })) tams.add(m.tamanho);
    expect(tams.has("g")).toBe(false); // a grande nunca cabe aqui (sai no máximo 22 para fora e o corpo entra 18)
    expect(tams.has("m") || tams.has("p")).toBe(true); // mas nasce alguma menor no lugar
    // Sem nenhum lugar, não nasce nada.
    expect(manchasDaBatida({ t: 0, perigo: 1, sorteio, W, H, vivas: [], proibidas: [{ x: -100, y: -100, w: W + 200, h: H + 200 }], disponiveis: todas })).toEqual([]);
  });
});

describe("ordem das camadas e Reduzir movimento (estáticas)", () => {
  it("o desenho da vida baixa entra no fim de entities(), antes das barras e intenções, e a barra de cima vem depois dela", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/ui/render.ts", "utf8");
    const iEnt = src.indexOf("this.desenharAliados(now, \"frente\");\n    this.vidaBaixa();\n    for (const f of this.sobre) f();");
    expect(iEnt).toBeGreaterThan(0);
    expect(src).toContain("if (!comVidaBaixa) this.topBar();\n    this.entities();\n    if (comVidaBaixa) this.topBar();");
    expect(src).toMatch(/if \(reduzir\) \{ this\.vbVivas = \[\];/); // Reduzir movimento: sem manchas
    expect(src).toMatch(/opacidadeDaAura\(fx\.perigo, fx\.pulso, reduzir\)/); // aura fixa e fraca, sem pulso
  });
});
