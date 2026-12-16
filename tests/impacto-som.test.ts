import { describe, expect, it } from "vitest";
import { MotorDeSom, VOLUMES_PADRAO, variarTom, volumeDosEfeitos, type ContextoDeSom, type VolumesDoSom } from "../src/audio/motor";
import { eventoVaria, EVENTOS_DE_COMBATE, EVENTOS_DE_INTERFACE, MAPA_DE_SINTESE, MAPA_DE_SONS, TODOS_OS_EVENTOS_DE_SOM, camadasDoGolpe, sonsDoEvento } from "../src/audio/sons";
import { COR_DA_FAISCA, FAISCA_MAX, FAISCA_MIN, FAISCA_MS, TIPOS_DE_DANO, desenharFaisca, particulasDaFaisca, tipoDaFonte, faiscaDoTipo } from "../src/render/faiscas";
import { PROJETIL_DE_ACAO, RASTRO_PIXELS, VOO_PADRAO_MS, desenharProjetil, pontosDoRastro } from "../src/render/rastro";
import { anotarGolpes, applyEvent, initialView } from "../src/ui/view";
import { content } from "../src/data";
import { start } from "./helpers";
import { carregarOpcoes, guardarOpcoes, volumesDe } from "../src/ui/opcoes";
import { TIPOS_DANO, type CombatEvent } from "../src/engine";

/** Um AudioContext falso: conta as fontes de som iniciadas. */
function contextoFalso() {
  const log = { iniciadas: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const no = () => ({ connect() {}, gain: param(), frequency: param(), Q: { value: 0 } });
  let t = 0;
  const ctx: ContextoDeSom = {
    get currentTime() { return (t += 1); },
    sampleRate: 8000, destination: {}, state: "running",
    createGain: () => no(),
    createBiquadFilter: () => no(),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8000) }),
    createOscillator: () => ({ ...no(), start() { log.iniciadas++; }, stop() {}, type: "" }),
    createBufferSource: () => ({ ...no(), playbackRate: { value: 1 }, start() { log.iniciadas++; }, stop() {}, buffer: null, loop: false }),
  };
  return { ctx, log };
}
const motor = (v: Partial<VolumesDoSom> = {}) => {
  const { ctx, log } = contextoFalso();
  const volumes = { ...VOLUMES_PADRAO, ...v };
  return { m: new MotorDeSom(() => volumes, () => ctx, MAPA_DE_SONS, () => 0.5), log };
};

describe("impacto: a faísca padrão", () => {
  it("de 6 a 10 pixels, cada tipo com a sua cor, e dura ~200 ms", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const n = particulasDaFaisca(seed).length;
      expect(n).toBeGreaterThanOrEqual(FAISCA_MIN);
      expect(n).toBeLessThanOrEqual(FAISCA_MAX);
    }
    expect(FAISCA_MS).toBe(200);
    expect(new Set(TIPOS_DE_DANO.map((t) => COR_DA_FAISCA[t])).size).toBe(TIPOS_DE_DANO.length);
    const pintados: string[] = [];
    desenharFaisca((_x, _y, _w, _h, cor) => pintados.push(cor), 50, 50, 40, "fogo", 3);
    expect(pintados).toContain(COR_DA_FAISCA.fogo);
    const depois: string[] = [];
    desenharFaisca((_x, _y, _w, _h, cor) => depois.push(cor), 50, 50, FAISCA_MS, "fogo", 3);
    expect(depois).toHaveLength(0);
  });

  it("o tipo vem da origem: Brasa é fogo, Sangramento é sangue, Veneno é natureza", () => {
    expect(tipoDaFonte("burn")).toBe("fogo");
    expect(tipoDaFonte("poison")).toBe("veneno");
    expect(tipoDaFonte("chill")).toBe("gelo");
    expect(tipoDaFonte("shock")).toBe("raio");
    expect(tipoDaFonte(undefined, true)).toBe("sangue");
    expect(tipoDaFonte("relicx")).toBe("contundente");
    expect(faiscaDoTipo("lamina")).toBe("fisico");
    expect(faiscaDoTipo("veneno")).toBe("natureza");
    expect(faiscaDoTipo("fogo")).toBe("fogo");
  });
});

describe("impacto: projéteis com rastro", () => {
  it("o rastro tem de 3 a 4 pixels atrás da cabeça e some ao chegar", () => {
    const pts = pontosDoRastro({ x: 0, y: 0 }, { x: 100, y: 0 }, VOO_PADRAO_MS * 0.8, VOO_PADRAO_MS);
    expect(pts.length - 1).toBe(RASTRO_PIXELS);
    expect(RASTRO_PIXELS).toBeGreaterThanOrEqual(3);
    expect(RASTRO_PIXELS).toBeLessThanOrEqual(4);
    const x = pts.map((p) => p.x);
    expect([...x].sort((a, b) => b - a)).toEqual(x); // cada pixel do rastro fica mais para trás
    const feitos: number[] = [];
    desenharProjetil((px) => feitos.push(px), { x: 0, y: 0 }, { x: 100, y: 0 }, VOO_PADRAO_MS, VOO_PADRAO_MS, "raio");
    expect(feitos).toHaveLength(0);
  });

  it("os ataques à distância dos magos inimigos têm projétil, e cada um é uma ação que existe", () => {
    for (const id of ["mago-sombrio:raio", "necromante:raio-sombrio", "bruxa:raio", "mago-das-tempestades:relampago"]) expect(PROJETIL_DE_ACAO[id]).toBeDefined();
    for (const chave of Object.keys(PROJETIL_DE_ACAO)) {
      const [id, acao] = chave.split(":");
      expect(content.enemies[id!]?.actions.some((a) => a.id === acao), chave).toBe(true);
    }
  });
});

describe("som: o mapa de dados", () => {
  it("cobre todos os eventos de combate e de interface, com camadas válidas", () => {
    for (const e of TODOS_OS_EVENTOS_DE_SOM) expect(MAPA_DE_SONS[e], e).toBeDefined();
    expect(EVENTOS_DE_COMBATE.length + EVENTOS_DE_INTERFACE.length).toBe(TODOS_OS_EVENTOS_DE_SOM.length);
    for (const [nome, camadas] of Object.entries(MAPA_DE_SONS)) {
      expect(camadas.length, nome).toBeGreaterThan(0);
      for (const c of camadas) {
        if (c.arquivo) continue;
        expect(["square", "sawtooth", "triangle", "sine", "ruido"], nome).toContain(c.onda);
        expect(c.dur ?? 0.15, nome).toBeGreaterThan(0);
        expect(c.vol ?? 0.3, nome).toBeLessThanOrEqual(1);
      }
    }
  });

  it("o golpe empilha camadas pelo peso: contato do tipo sempre, baque do médio para cima, estrondo só no enorme", () => {
    expect(camadasDoGolpe("leve", "lamina")).toEqual(["contato.lamina"]);
    expect(camadasDoGolpe("medio", "lamina")).toEqual(["contato.lamina", "peso"]);
    expect(camadasDoGolpe("pesado", "contundente")).toEqual(["contato.contundente", "peso"]);
    expect(camadasDoGolpe("enorme", "fogo")).toEqual(["contato.fogo", "peso", "estrondo"]);
    for (const peso of ["leve", "medio", "pesado", "enorme"] as const) for (const t of TIPOS_DANO) for (const s of camadasDoGolpe(peso, t)) expect(MAPA_DE_SONS[s]).toBeDefined();
  });

  it("os eventos do motor de combate escolhem o som certo", () => {
    const ev = (e: unknown) => e as CombatEvent;
    expect(sonsDoEvento(ev({ type: "heal", target: "player", amount: 3, hp: 5 }), content)).toEqual(["cura"]);
    expect(sonsDoEvento(ev({ type: "block", target: "player", amount: 5, total: 5 }), content, { personagem: "guerreiro" })).toEqual(["bloqueio.metal"]);
    expect(sonsDoEvento(ev({ type: "block", target: "player", amount: 5, total: 5 }), content, { personagem: "guardiao" })).toEqual(["bloqueio.folhas"]);
    expect(sonsDoEvento(ev({ type: "block", target: "player", amount: 5, total: 5 }), content, { personagem: "mago" })).toEqual(["bloqueio.arcano"]);
    expect(sonsDoEvento(ev({ type: "dodge", enemy: 0, left: 0, avoided: 3 }), content)).toEqual(["esquiva"]);
    expect(sonsDoEvento(ev({ type: "status", target: 0, status: "burn", amount: 2, total: 2 }), content)).toEqual(["brasa"]);
    expect(sonsDoEvento(ev({ type: "status", target: 0, status: "chill", amount: 1, total: 1 }), content)).toEqual(["gelo"]);
    expect(sonsDoEvento(ev({ type: "status", target: 0, status: "shock", amount: 1, total: 1 }), content)).toEqual(["choque"]);
    expect(sonsDoEvento(ev({ type: "death", target: 0, sublimacao: true }), content)).toEqual(["sublimacao"]);
    expect(sonsDoEvento(ev({ type: "gold", amount: 10, total: 10 }), content)).toEqual(["ui.ouro"]);
    expect(sonsDoEvento(ev({ type: "shuffle" }), content)).toEqual(["ui.embaralhar"]);
  });
});

describe("som: o motor", () => {
  it("só toca depois do primeiro clique", () => {
    const { m, log } = motor();
    expect(m.tocar("contato.lamina")).toBe(0);
    m.desbloquear();
    expect(m.tocar("contato.lamina")).toBeGreaterThan(0);
    expect(log.iniciadas).toBeGreaterThan(0);
  });

  it("mudo não toca nada; volume zero também; a música não afeta os efeitos", () => {
    for (const v of [{ mudo: true }, { geral: 0 }, { efeitos: 0 }]) {
      const { m, log } = motor(v);
      m.desbloquear();
      for (const e of TODOS_OS_EVENTOS_DE_SOM) expect(m.tocar(e), e).toBe(0);
      expect(log.iniciadas).toBe(0);
    }
    const { m } = motor({ musica: 0 });
    m.desbloquear();
    expect(m.tocar("cura")).toBeGreaterThan(0);
    expect(volumeDosEfeitos({ geral: 0.5, efeitos: 0.5, musica: 1, mudo: false })).toBe(0.25);
    expect(volumeDosEfeitos({ geral: 1, efeitos: 1, musica: 1, mudo: true })).toBe(0);
  });

  it("cada camada vira uma fonte; evento desconhecido não toca", () => {
    const { m } = motor();
    m.desbloquear();
    expect(m.tocar("estrondo")).toBe(MAPA_DE_SINTESE["estrondo"]!.length); // arquivo ainda não carregado: toca a síntese de reserva
    expect(m.tocar("nao-existe")).toBe(0);
  });

  it("todo evento tem arquivo existente e síntese de reserva; só o combate varia", async () => {
    const { existsSync } = await import("node:fs");
    for (const [nome, camadas] of Object.entries(MAPA_DE_SONS)) {
      expect(MAPA_DE_SINTESE[nome], nome).toBeDefined();
      for (const c of camadas) if (c.arquivo) expect(existsSync(`public${c.arquivo}`), c.arquivo).toBe(true);
    }
    expect(Object.keys(MAPA_DE_SONS)).toHaveLength(62);
    for (const e of ["lancamento.fogo", "contato.lamina", "bloqueio.metal", "tique.brasa", "peso", "esquiva"]) expect(eventoVaria(e), e).toBe(true);
    for (const e of Object.keys(MAPA_DE_SONS).filter((k) => k.startsWith("ui."))) expect(eventoVaria(e), e).toBe(false);
  });

  it("com o arquivo carregado, ele toca (uma camada); a altura varia no combate (0,94–1,06) e não na interface", async () => {
    const fontes: { rate: number }[] = [];
    const { ctx } = contextoFalso();
    const base = ctx.createBufferSource;
    (ctx as unknown as { createBufferSource: () => unknown }).createBufferSource = () => { const f = base() as { playbackRate: { value: number } }; fontes.push({ get rate() { return f.playbackRate.value; } } as never); return Object.assign(f, { buffer: null }); };
    (ctx as unknown as { decodeAudioData: () => Promise<unknown> }).decodeAudioData = async () => ({ duration: 0.3 });
    let rnd = 0;
    const m = new MotorDeSom(() => VOLUMES_PADRAO, () => ctx, MAPA_DE_SONS, () => rnd, async () => new ArrayBuffer(8));
    m.desbloquear();
    await new Promise((r) => setTimeout(r, 10));
    fontes.length = 0;
    rnd = 0; expect(m.tocar("contato.lamina")).toBe(1);
    expect(fontes[0]!.rate).toBeCloseTo(0.94);
    expect(m.tocar("ui.clique")).toBe(1);
    expect(fontes[1]!.rate).toBe(1);
  });

  it("arquivo que falha ao carregar: o evento toca a síntese de reserva", async () => {
    const { ctx } = contextoFalso();
    (ctx as unknown as { decodeAudioData: () => Promise<unknown> }).decodeAudioData = async () => { throw new Error("x"); };
    for (const e of Object.keys(MAPA_DE_SONS)) {
      const m = new MotorDeSom(() => VOLUMES_PADRAO, () => ctx, MAPA_DE_SONS, () => 0.5, async () => new ArrayBuffer(8));
      m.desbloquear();
      await new Promise((r) => setTimeout(r, 1));
      expect(m.tocar(e), e).toBeGreaterThan(0);
    }
  });

  it("a variação de tom fica dentro de ±5%", () => {
    expect(variarTom(1000, 0)).toBeCloseTo(950);
    expect(variarTom(1000, 0.5)).toBeCloseTo(1000);
    expect(variarTom(1000, 0.9999)).toBeLessThanOrEqual(1050);
  });

  it("as opções de volume e mudo são guardadas e lidas", () => {
    const dados = new Map<string, string>();
    const store = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v), removeItem: (k: string) => void dados.delete(k) };
    expect(volumesDe(carregarOpcoes(store))).toEqual(VOLUMES_PADRAO);
    guardarOpcoes(store, { reduzirMovimento: false, volumeGeral: 0.3, volumeEfeitos: 0.6, volumeMusica: 0.1, mudo: true });
    expect(volumesDe(carregarOpcoes(store))).toEqual({ geral: 0.3, efeitos: 0.6, musica: 0.1, mudo: true });
  });
});

describe("impacto: o peso chega ao efeito de tremor", () => {
  const dano = (hpLost: number, hp: number) => ({ type: "damage", target: 0, amount: hpLost, blocked: 0, hpLost, hp }) as CombatEvent;
  const peso = (view: ReturnType<typeof initialView>, e: CombatEvent) => (applyEvent(view, e, content).fx.find((f) => f.type === "shake") as { peso?: string }).peso;

  it("salva de vários acertos: cada um leve, o último pesa o total; o golpe que mata é enorme", () => {
    const view = initialView(start().state);
    view.enemies[0]!.maxHp = 100;
    const salva = [dano(4, 96), dano(4, 92), dano(4, 88)];
    anotarGolpes(salva);
    expect(salva.map((e) => peso(view, e))).toEqual(["leve", "leve", "medio"]); // total 12
    const mata = [dano(5, 0), { type: "death", target: 0 } as CombatEvent];
    anotarGolpes(mata);
    expect(peso(view, mata[0]!)).toBe("enorme");
  });
});
