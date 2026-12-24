// Cinco sons novos: congelar, gelo_quebra, lua, runa e sombra (arquivos em public/assets/sons/, ligados em data/sons.json).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import type { CombatEvent } from "../src/engine";
import { MotorDeSom, VOLUMES_PADRAO, type ContextoDeSom } from "../src/audio/motor";
import { EVENTOS_DE_COMBATE, INTERVALOS_DE_SOM, MAPA_DE_SINTESE, MAPA_DE_SONS, TODOS_OS_EVENTOS_DE_SOM, sonsDoEvento } from "../src/audio/sons";

const NOVOS = { congelar: 0.5, gelo_quebra: 0.5, lua: 0.45, runa: 0.32, sombra: 0.36 } as const;
const status = (target: "player" | number, st: string, amount: number, total = Math.max(0, amount)): CombatEvent => ({ type: "status", target, status: st, amount, total });
const sons = (ev: CombatEvent, view?: { enemies: { defId: string; statuses?: Record<string, number> }[]; allies: { uid: number; defId: string }[] }) => sonsDoEvento(ev, content, view ? { view } : {});
const comInimigo = (statuses: Record<string, number>) => ({ enemies: [{ defId: "slime-verde", statuses }], allies: [] });

describe("sons novos: dados", () => {
  it("cada evento existe com o arquivo, o volume pedido e uma reserva sintetizada", () => {
    for (const [nome, vol] of Object.entries(NOVOS)) {
      expect(MAPA_DE_SONS[nome], nome).toEqual([{ arquivo: `/assets/sons/${nome}.mp3`, vol }]);
      expect(existsSync(`public/assets/sons/${nome}.mp3`), nome).toBe(true);
      expect(MAPA_DE_SINTESE[nome]?.length, `${nome} (reserva)`).toBeGreaterThan(0);
      expect(MAPA_DE_SINTESE[nome]!.every((c) => !c.arquivo)).toBe(true);
      expect(EVENTOS_DE_COMBATE, nome).toContain(nome);
      expect(TODOS_OS_EVENTOS_DE_SOM, nome).toContain(nome);
    }
  });

  it("intervalos mínimos: runa e sombra 0,4 s; congelar e gelo_quebra 0,15 s", () => {
    expect(INTERVALOS_DE_SOM).toMatchObject({ runa: 0.4, sombra: 0.4, congelar: 0.15, gelo_quebra: 0.15 });
    expect(INTERVALOS_DE_SOM["ui.hover"]).toBe(0.1); // os de antes continuam
  });
});

describe("sons novos: regras de sonsDoEvento", () => {
  it("Congelado ganho toca congelar; Resfriado continua tocando gelo", () => {
    expect(sons(status(0, "frozen", 1))).toEqual(["congelar"]);
    expect(sons(status(0, "chill", 2))).toEqual(["gelo"]);
    expect(sons(status(0, "frozen", 1))).not.toContain("gelo");
  });

  it("ganhar vários pontos de uma vez toca um som só", () => {
    expect(sons(status(0, "frozen", 3))).toEqual(["congelar"]);
    expect(sons(status("player", "arcaneCharge", 4))).toEqual(["runa"]);
    expect(sons(status("player", "umbra", 3))).toEqual(["sombra"]);
  });

  it("Congelado que acaba (amount < 0 e total 0) toca gelo_quebra; perder só parte, não", () => {
    expect(sons(status(0, "frozen", -1, 0))).toEqual(["gelo_quebra"]);
    expect(sons(status(0, "frozen", -1, 1))).toEqual([]);
  });

  it("inimigo que morre congelado toca gelo_quebra uma vez; se o gelo já tinha acabado, só o do status", () => {
    const morte: CombatEvent = { type: "death", target: 0 };
    expect(sons(morte, comInimigo({ frozen: 1 }))).toEqual(["gelo_quebra"]);
    expect(sons(morte, comInimigo({}))).toEqual([]);
    // Sequência real: o status acaba (view já sem o gelo) e depois a morte: um estalo só.
    const seq = [sons(status(0, "frozen", -1, 0), comInimigo({})), sons(morte, comInimigo({}))].flat();
    expect(seq.filter((s) => s === "gelo_quebra")).toHaveLength(1);
    // Sublimação não perde o seu som.
    expect(sons({ type: "death", target: 0, sublimacao: true }, comInimigo({ frozen: 1 }))).toEqual(["gelo_quebra", "sublimacao"]);
    // O herói morrendo não estala.
    expect(sons({ type: "death", target: "player" }, comInimigo({ frozen: 1 }))).toEqual([]);
  });

  it("Carga Arcana e Sombra: só ganho no jogador toca; perder ou gastar não toca nada novo", () => {
    expect(sons(status("player", "arcaneCharge", -2, 3))).toEqual([]);
    expect(sons(status("player", "arcaneCharge", -3, 0))).toEqual([]);
    expect(sons(status("player", "umbra", -1, 0))).toEqual([]);
    expect(sons(status("player", "umbra", -2, 1))).toEqual([]);
    expect(sons(status(0, "arcaneCharge", 2))).toEqual([]); // inimigo não toca "runa"
    expect(sons(status(0, "umbra", 2))).toEqual([]);
  });

  it("a Fase da Lua toca lua só quando muda", () => {
    expect(sons({ type: "moon", from: 0, phase: 1 })).toEqual(["lua"]);
    expect(sons({ type: "moon", from: 2, phase: 0 })).toEqual(["lua"]);
    expect(sons({ type: "moon", from: 1, phase: 1 })).toEqual([]);
  });

  it("amount 0 não toca nada", () => {
    for (const st of ["frozen", "chill", "arcaneCharge", "umbra", "burn", "shock"]) {
      expect(sons(status("player", st, 0, 2)), st).toEqual([]);
      expect(sons(status(0, st, 0, 0)), st).toEqual([]);
    }
  });
});

describe("sons novos: passam pelo motor (barramento, eco, mudo)", () => {
  function falso() {
    const ligacoes: { de: string; para: string }[] = [];
    let n = 0;
    const no = (tipo: string, extra: object = {}) => { const id = `${tipo}${n++}`; return { id, connect(d: { id: string }) { ligacoes.push({ de: id, para: d.id }); }, gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }, frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { value: 0 }, ...extra }; };
    let t = 100;
    const ctx = {
      get currentTime() { return (t += 1); }, sampleRate: 8000, destination: { id: "destino" }, state: "running",
      createGain: () => no("gain"), createBiquadFilter: () => no("filtro"),
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len), duration: 1 }),
      createOscillator: () => no("osc", { start() {}, stop() {}, type: "" }),
      createBufferSource: () => no("fonte", { playbackRate: { value: 1 }, start() {}, stop() {}, buffer: null, loop: false }),
      createDynamicsCompressor: () => no("limitador", { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } }),
      createConvolver: () => no("convolver", { buffer: null }),
      createStereoPanner: () => no("panner", { pan: { value: 0 } }),
    };
    return { ctx: ctx as unknown as ContextoDeSom, ligacoes };
  }

  it("tocam (pela reserva até o arquivo carregar), com eco no combate, e ficam mudos no Mudo", () => {
    for (const nome of Object.keys(NOVOS)) {
      const { ctx, ligacoes } = falso();
      const volumes = { ...VOLUMES_PADRAO };
      const m = new MotorDeSom(() => volumes, () => ctx, MAPA_DE_SONS, () => 0.5);
      m.desbloquear();
      m.configurarAmbiente(true, 2);
      expect(m.tocar(nome, { pan: 0.3 }), nome).toBeGreaterThan(0);
      expect(ligacoes.some((l) => l.para.startsWith("limitador")), `${nome}: limitador`).toBe(true);
      expect(ligacoes.some((l) => l.para.startsWith("convolver")), `${nome}: eco`).toBe(true);
      expect(ligacoes.some((l) => l.para.startsWith("panner")), `${nome}: posição`).toBe(true);
      volumes.mudo = true;
      expect(m.tocar(nome), `${nome}: mudo`).toBe(0);
    }
  });

  it("o intervalo mínimo impede o mesmo som duas vezes em seguida (runa 0,4 s)", () => {
    const { ctx } = falso();
    let agora = 100;
    Object.defineProperty(ctx, "currentTime", { get: () => agora });
    const m = new MotorDeSom(() => ({ ...VOLUMES_PADRAO }), () => ctx, MAPA_DE_SONS, () => 0.5);
    m.desbloquear();
    expect(m.tocar("runa")).toBeGreaterThan(0);
    agora += 0.2;
    expect(m.tocar("runa")).toBe(0);
    agora += 0.25;
    expect(m.tocar("runa")).toBeGreaterThan(0);
  });
});
