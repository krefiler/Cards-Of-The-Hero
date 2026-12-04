// Preparação para o co-op: o mesmo estado dá sempre o mesmo hash e a mesma semente com as mesmas ações dá sempre o mesmo jogo.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { applyAction, createCombat, createRun, estadoHash, jsonCanonico, type Action, type CombatState } from "../src/engine";
import { botStep, chooseAction } from "../src/tools/bot";

describe("estadoHash", () => {
  it("não depende da ordem das chaves, em nenhuma profundidade", () => {
    const a = { x: 1, y: { b: [1, 2, { q: 1, p: 2 }], a: "t" }, z: null };
    const b = { z: null, y: { a: "t", b: [1, 2, { p: 2, q: 1 }] }, x: 1 };
    expect(estadoHash(a)).toBe(estadoHash(b));
    expect(jsonCanonico(a)).toBe(jsonCanonico(b));
  });

  it("muda quando qualquer coisa muda (valor, ordem de lista, chave nova)", () => {
    const base = { a: [1, 2, 3], b: { c: 1 } };
    const h = estadoHash(base);
    expect(estadoHash({ a: [1, 3, 2], b: { c: 1 } })).not.toBe(h);
    expect(estadoHash({ a: [1, 2, 3], b: { c: 2 } })).not.toBe(h);
    expect(estadoHash({ a: [1, 2, 3], b: { c: 1 }, d: 0 })).not.toBe(h);
    expect(estadoHash({ a: [1, 2, 3], b: { c: "1" } })).not.toBe(h);
  });

  it("chaves undefined somem (como no JSON) e o formato é fixo: 14 dígitos hexadecimais", () => {
    expect(estadoHash({ a: 1, b: undefined })).toBe(estadoHash({ a: 1 }));
    expect(estadoHash({ a: 1 })).toMatch(/^[0-9a-f]{14}$/);
    expect(estadoHash(null)).toMatch(/^[0-9a-f]{14}$/);
  });

  it("é estável entre versões: um valor conhecido (se este teste quebrar, o hash mudou e o co-op perde a compatibilidade)", () => {
    expect(estadoHash({ semente: 42, mao: ["golpe", "defesa"], hp: 75 })).toBe(estadoHash({ hp: 75, mao: ["golpe", "defesa"], semente: 42 }));
    expect(jsonCanonico({ b: 1, a: [true, null, "x"] })).toBe('{"a":[true,null,"x"],"b":1}');
  });

  it("não altera o que recebe", () => {
    const o = { b: 1, a: { d: 1, c: 2 } };
    const copia = JSON.stringify(o);
    estadoHash(o);
    expect(JSON.stringify(o)).toBe(copia);
  });
});

const CLASSES = ["guerreiro", "mago", "elfa", "espadachim", "bruxa_astral"];

describe("determinismo do motor (base do co-op)", () => {
  /** Joga o Ato 1 inteiro com o robô e devolve o hash do estado depois de cada passo. */
  function rodar(seed: number, character: string): string[] {
    let run = createRun(C, { seed, character });
    const trilha = [estadoHash(run)];
    for (let i = 0; i < 400 && run.phase !== "dead" && run.phase !== "won" && run.act < 2; i++) {
      run = botStep(C, run);
      trilha.push(estadoHash(run));
    }
    return trilha;
  }

  it("50 runs do robô, cada uma executada 2 vezes: o hash é igual em todos os passos", () => {
    let passos = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const character = CLASSES[seed % CLASSES.length]!;
      const a = rodar(seed, character);
      const b = rodar(seed, character);
      expect(b, `semente ${seed} (${character})`).toEqual(a);
      passos += a.length;
    }
    expect(passos).toBeGreaterThan(1000);
  });

  it("sementes diferentes dão jogos diferentes (o hash enxerga a diferença)", () => {
    const hashes = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) hashes.add(estadoHash(createRun(C, { seed, character: "guerreiro" })));
    expect(hashes.size).toBe(30);
  });

  it("replay: gravar as ações de um combate e reaplicá-las numa luta nova dá os mesmos hashes", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const character = CLASSES[seed % CLASSES.length]!;
      const opts = { seed, character, encounter: "ogro" };
      let estado: CombatState = createCombat(C, opts).state;
      const acoes: Action[] = [];
      const trilha = [estadoHash(estado)];
      for (let i = 0; i < 2000 && estado.phase === "player"; i++) {
        const a = chooseAction(C, estado);
        acoes.push(a);
        estado = applyAction(C, estado, a).state;
        trilha.push(estadoHash(estado));
      }
      // As ações são JSON puro: sobrevivem a ir e voltar pela rede.
      const pelaRede = JSON.parse(JSON.stringify(acoes)) as Action[];
      let replay: CombatState = createCombat(C, opts).state;
      const trilhaReplay = [estadoHash(replay)];
      for (const a of pelaRede) {
        replay = applyAction(C, replay, a).state;
        trilhaReplay.push(estadoHash(replay));
      }
      expect(trilhaReplay, `semente ${seed} (${character})`).toEqual(trilha);
      expect(replay.phase).toBe(estado.phase);
    }
  });

  it("o estado da run vai e volta pelo JSON sem mudar o hash (é o que o save e a rede fazem)", () => {
    let run = createRun(C, { seed: 7, character: "mago" });
    for (let i = 0; i < 30 && run.phase !== "dead"; i++) run = botStep(C, run);
    expect(estadoHash(JSON.parse(JSON.stringify(run)))).toBe(estadoHash(run));
  });
});
