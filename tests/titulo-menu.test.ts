import { fillTextJuntando } from "./helpers";
// Tela de título (herói sorteado, logotipo, "Clique para começar") e menu principal (botão grande, Salão dos Heróis, Diário, Opções, Conta).
import { describe, expect, it, vi } from "vitest";
import { createProfile, fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { liberacao } from "../src/ui/liberacao";
import { SANT_VOLTAR, BACK_BUTTON, feitosSeletorRect, MENU_HEROI, OPCOES_LINHAS, OPCOES_TITLE_BUTTON, titleButtonAt, selectTabRect, titleButtonRect, unlockRowRect } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";

const mk = (extra: Record<string, unknown> = {}) =>
  new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: fullProfile(C), ...extra }, () => 9);
const id = (app: App, b: string) => app.titleButtons.findIndex((x) => x.id === b);
const centro = (r: { x: number; y: number; w: number; h: number }) => [r.x + r.w / 2, r.y + r.h / 2] as const;

function desenhar(app: App) {
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return fillTextJuntando(texts);
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  new Renderer(ctx, app, 1).frame();
  return texts;
}

describe("tela de título", () => {
  it("ao abrir (splash), um clique ou qualquer tecla passa para o menu; voltar de uma run vai direto ao menu", () => {
    const a = mk();
    a.splash = true;
    expect(desenhar(a)).toContain("Clique para começar");
    a.pointerDown(100, 100);
    expect([a.splash, a.screen]).toEqual([false, "title"]);
    expect(desenhar(a)).not.toContain("Clique para começar");
    const b = mk();
    b.splash = true;
    b.keyDown("x");
    expect(b.splash).toBe(false);
    // Sem splash (o estado depois de uma run), o menu já está na tela e os botões respondem.
    const c = mk();
    c.active = false;
    c.pointerDown(...centro(titleButtonRect(1)));
    expect(c.screen).toBe("select");
  });

  it("o herói do título é sorteado entre os liberados", () => {
    liberacao.personagens = false;
    try {
      const a = mk({ profile: createProfile() });
      const livres = a.viewable.map((c) => c.id);
      expect(livres).toEqual(["guerreiro"]);
      a.sortearHeroiDoTitulo(() => 0.99);
      expect(a.heroiDoTitulo).toBe("guerreiro");
      const todos = mk();
      todos.sortearHeroiDoTitulo(() => 0);
      expect(todos.heroiDoTitulo).toBe(todos.viewable[0]!.id);
      todos.sortearHeroiDoTitulo(() => 0.999);
      expect(todos.heroiDoTitulo).toBe(todos.viewable[todos.viewable.length - 1]!.id);
    } finally { liberacao.personagens = true; }
  });
});

describe("menu principal", () => {
  it("com run: Continuar, Abandonar run, Salão dos Heróis e Diário; sem run: Nova jornada no lugar de Continuar", () => {
    const com = mk();
    com.active = true;
    const t1 = desenhar(com);
    expect(t1).toEqual(expect.arrayContaining(["Continuar", "Abandonar run", "Salão dos Heróis", "Diário"]));
    expect(t1).not.toContain("Nova jornada");
    const sem = mk();
    sem.active = false;
    const t2 = desenhar(sem);
    expect(t2).toEqual(expect.arrayContaining(["Nova jornada", "Salão dos Heróis", "Diário"]));
    expect(t2).not.toContain("Continuar");
    expect(t2).not.toContain("Abandonar run");
    // A lista antiga (Exportar, Importar...) saiu do menu.
    for (const t of [t1, t2]) for (const velho of ["Exportar save", "Importar save", "Personagens", "1. Continuar"]) expect(t).not.toContain(velho);
  });

  it("o botão grande vale para Continuar e Nova jornada, e o botão escondido não recebe clique", () => {
    const app = mk();
    app.active = false;
    const [x, y] = centro(titleButtonRect(0));
    expect(titleButtonAt(app.titleButtons.length, x, y, app.titleButtons.map((b) => b.visible))).toBe(id(app, "new"));
    app.active = true;
    expect(titleButtonAt(app.titleButtons.length, x, y, app.titleButtons.map((b) => b.visible))).toBe(id(app, "continue"));
    // Exportar e Importar não têm retângulo no menu.
    expect(titleButtonAt(app.titleButtons.length, 1, 1, app.titleButtons.map(() => true))).toBe(-1);
  });

  it("Enter faz Continuar (com run) ou Nova jornada (sem run)", () => {
    const com = mk();
    com.active = true;
    com.keyDown("Enter");
    expect(com.screen).toBe("map");
    const sem = mk();
    sem.active = false;
    sem.keyDown("Enter");
    expect(sem.screen).toBe("select");
  });

  it("Abandonar run pede confirmação no segundo clique", () => {
    const app = mk();
    app.active = true;
    const [x, y] = centro(titleButtonRect(id(app, "abandon")));
    app.pointerDown(x, y);
    expect(app.titleButtons[id(app, "abandon")]!.label).toMatch(/Confirmar/);
    expect(app.active).toBe(true);
    expect(desenhar(app)).toContain("Confirmar abandono");
    app.pointerDown(x, y);
    expect(app.active).toBe(false);
  });

  it("clicar no herói abre a página dele; o Salão dos Heróis abre a seleção; Santuário e Feitos continuam no menu", () => {
    const app = mk();
    app.heroiDoTitulo = "assassino";
    app.pointerDown(...centro(MENU_HEROI));
    expect([app.screen, app.characters[app.selected]!.id]).toEqual(["select", "assassino"]);
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
    app.pointerDown(...centro(titleButtonRect(id(app, "characters"))));
    expect(app.screen).toBe("select");
    app.keyDown("Escape");
    app.pointerDown(...centro(titleButtonRect(id(app, "diario"))));
    expect(app.screen).toBe("diario");
    app.keyDown("Escape");
    // Santuário e Feitos saíram do menu: ficam no Salão dos Heróis.
    expect(app.titleButtons.filter((b) => b.visible).map((b) => b.id)).not.toEqual(expect.arrayContaining(["workshop"]));
    expect(app.titleButtons.filter((b) => b.visible).map((b) => b.id)).not.toEqual(expect.arrayContaining(["unlocks"]));
  });

  it("aba Feitos: abre em \"Deste herói\"; \"Todos\" mostra a lista completa e o seletor volta", () => {
    const app = mk();
    app.pointerDown(...centro(titleButtonRect(id(app, "characters"))));
    app.keyDown("f");
    expect(app.screen).toBe("select");
    expect(desenhar(app).join(" ")).toContain("Deste herói");
    app.pointerDown(...centro(feitosSeletorRect(1)));
    expect(app.screen).toBe("unlocks");
    expect(desenhar(app).join(" ")).toContain("CONCLUÍDO");
    app.keyDown("Escape");
    expect([app.screen, app.heroTab]).toEqual(["select", 2]);
  });

  it("herói bloqueado mostra o marco que o libera no próprio retrato", () => {
    liberacao.personagens = false;
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: createProfile() }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "characters"));
    expect(desenhar(app).join(" ")).toMatch(/Chefe do/);
    liberacao.personagens = true;
  });

  it("o Salão dos Heróis tem a aba Santuário (melhorias por marcos) e o Esc volta para a página", () => {
    const app = mk();
    app.pointerDown(...centro(titleButtonRect(id(app, "characters"))));
    app.pointerDown(...centro(selectTabRect(3)));
    expect(app.screen).toBe("workshop");
    expect(desenhar(app).join(" ")).toContain("Santuário do Herói");
    app.keyDown("Escape");
    expect(app.screen).toBe("select");
    app.keyDown("a");
    expect(app.screen).toBe("workshop");
    app.pointerDown(...centro(SANT_VOLTAR));
    expect(app.screen).toBe("select");
  });

  it("a faixa do herói traz o nome e a frase da lore", () => {
    const app = mk();
    app.heroiDoTitulo = "bruxa_astral";
    const t = desenhar(app);
    expect(t).toContain("Morgana, do Observatório");
    expect(t.join(" ")).toContain(app.lore.herois["bruxa_astral"]!.frase.slice(0, 12));
  });
});

describe("Opções com Exportar e Importar save", () => {
  it("no menu a tela de Opções tem cinco linhas (Exportar e Importar viram ações); no combate, só as três", () => {
    const exportText = vi.fn();
    const app = mk({ exportText });
    app.active = true; // há uma run (no mapa) para exportar
    app.pointerDown(...centro(OPCOES_TITLE_BUTTON));
    expect(app.screen).toBe("opcoes");
    expect(app.linhasDasOpcoes).toBe(OPCOES_LINHAS);
    const t = desenhar(app);
    expect(t.some((x) => /^4\. Exportar save/.test(x)) && t.some((x) => /^5\. Importar save/.test(x))).toBe(true);
    const r = unlockRowRect(3);
    app.pointerDown(r.x + 5, r.y + 5);
    expect(exportText).toHaveBeenCalled();
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
  });

  it("Importar chama o seletor de arquivo só sem run em andamento", () => {
    const requestImport = vi.fn();
    const app = mk({ requestImport });
    app.abrirOpcoes();
    app.active = true;
    app.alternarOpcao(4);
    expect(requestImport).not.toHaveBeenCalled();
    app.active = false;
    app.alternarOpcao(4);
    expect(requestImport).toHaveBeenCalledTimes(1);
  });
});
