// A escolha de Ascensão é por herói: cada um com a última escolha e o máximo dele; o + no máximo só mostra como liberar o próximo.
import { describe, expect, it } from "vitest";
import { createProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { MemoryStore } from "../src/ui/storage";

const perfil = (ascension: Record<string, number>, unlocked: string[] = ["chefe-do-ato-1"]) => ({ ...createProfile(), unlocked, ascension });
const abrir = (store: MemoryStore, profile = perfil({ guerreiro: 5, mago: 1 })): App => {
  const app = new App(C, { seed: 3, character: "guerreiro", chooseCharacter: true, title: true, storage: store, profile }, () => 9);
  app.abrirHeroi("guerreiro");
  return app;
};

describe("Ascensão por herói", () => {
  it("escolher 5 no Guerreiro, trocar para a Maga (máximo 1) e voltar mostra a escolha de cada um", () => {
    const app = abrir(new MemoryStore());
    for (let i = 0; i < 7; i++) app.keyDown("+");
    expect(app.ascensionChoice).toBe(5);
    app.keyDown("2");
    expect(app.ascensionChoice).toBe(0); // a Maga nunca escolheu: começa em 0
    app.keyDown("+");
    app.keyDown("+");
    expect(app.ascensionChoice).toBe(1); // o + não passa do máximo dela
    app.keyDown("1");
    expect(app.ascensionChoice).toBe(5);
    app.keyDown("2");
    expect(app.ascensionChoice).toBe(1);
  });
  it("no máximo, o + mostra como liberar o próximo nível (e com 0 liberado, o primeiro)", () => {
    const app = abrir(new MemoryStore());
    app.keyDown("2");
    app.keyDown("+");
    app.notice = "";
    app.keyDown("+");
    expect(app.notice).toBe("Vença uma run em A1 com Maga para liberar A2");
    const sem = abrir(new MemoryStore(), perfil({ guerreiro: 0 }));
    sem.keyDown("+");
    expect(sem.notice).toBe("Vença uma run com Guerreiro para liberar a Ascensão 1");
  });
  it("a escolha sobrevive a recarregar (mesmo armazenamento) e é limitada ao máximo atual", () => {
    const store = new MemoryStore();
    const a = abrir(store);
    for (let i = 0; i < 3; i++) a.keyDown("+");
    a.keyDown("2"); a.keyDown("+");
    const b = abrir(store);
    expect(b.ascensionChoice).toBe(3);
    b.keyDown("2");
    expect(b.ascensionChoice).toBe(1);
    const c = abrir(store, perfil({ guerreiro: 2, mago: 1 }));
    expect(c.ascensionChoice).toBe(2); // o máximo do herói caiu: a escolha é limitada em silêncio
  });
  it("herói bloqueado selecionado: o seletor fica em 0", () => {
    const app = abrir(new MemoryStore(), perfil({ guerreiro: 5 }, []));
    const i = app.characters.findIndex((c) => c.id !== "guerreiro" && !(app as unknown as { profile: { unlocked: string[] } }).profile.unlocked.includes(c.id));
    app.selectCharacter(i >= 0 ? i : 3);
    app.keyDown("+");
    expect(app.ascensionChoice).toBe(0);
  });
  it("a run começa com a Ascensão do herói jogado", () => {
    const app = abrir(new MemoryStore());
    app.keyDown("+"); app.keyDown("+");
    app.keyDown("Enter");
    expect(app.run.ascension).toBe(2);
  });
});
