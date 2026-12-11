// Encerrar turno automaticamente: a contagem de ~1 s sem nenhuma carta jogável, o cancelamento, a opção no perfil e a tela de Opções.
import { readFileSync, readdirSync } from "node:fs";
import { fillTextJuntando } from "./helpers";
import { describe, expect, it } from "vitest";
import { createProfile, encerrarTurnoAuto, fullProfile, makeProfileFile, restoreProfile, type CombatState, type Profile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { AUTO_FIM_MS } from "../src/ui/game";
import { END_TURN, OPCOES_COMBAT_BUTTON, OPCOES_TITLE_BUTTON } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { MemoryStore, PROFILE_KEY } from "../src/ui/storage";

type G = {
  state: CombatState; view: { hand: unknown[]; potions: string[] }; result: string | null; busy: boolean;
  telaOcupada: (() => boolean) | null; contandoAutoFim: boolean; autoFimProgresso: number; autoFimMs: number;
  dispatch(a: unknown): void; usePotionSlot(i: number): void;
};

function setup(character = "guerreiro", profile: Profile = fullProfile(C), storage?: MemoryStore) {
  const app = new App(C, { seed: 4, character, profile, ...(storage ? { storage } : {}) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000); // termina a abertura do combate
  const g = app.game as unknown as G;
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  const mao = (ids: string[], energia: number, gratis: number[] = []) => {
    g.state.hand = ids.map((id, i) => ({ uid: 9000 + i, id, ...(gratis.includes(i) ? { gratis: true } : {}) }));
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = energia;
  };
  const passa = (ms: number, passo = 50) => { for (let t = 0; t < ms; t += passo) app.update(Math.min(passo, ms - t)); };
  return { app, g, mao, passa };
}

describe("encerrar turno automaticamente: quando acontece", () => {
  it("sem nenhuma carta jogável (energia insuficiente), conta ~1 s e encerra o turno sozinho", () => {
    const { g, mao, passa } = setup();
    mao(["golpe", "defesa"], 0);
    expect(g.state.turn).toBe(1);
    passa(100);
    expect(g.contandoAutoFim).toBe(true);
    expect(g.autoFimProgresso).toBeGreaterThan(0);
    expect(g.autoFimProgresso).toBeLessThan(1);
    expect(g.state.turn).toBe(1);
    passa(AUTO_FIM_MS + 100);
    expect(g.state.turn).toBe(2);
    expect(g.contandoAutoFim).toBe(false);
  });

  it("a contagem leva ~0,5 s (AUTO_FIM_MS = 500)", () => {
    expect(AUTO_FIM_MS).toBe(500);
    const { g, mao, passa } = setup();
    mao(["golpe"], 0);
    passa(400);
    expect(g.state.turn).toBe(1);
    passa(200);
    expect(g.state.turn).toBe(2);
  });

  it("mão vazia também encerra", () => {
    const { g, mao, passa } = setup();
    mao([], 3);
    passa(AUTO_FIM_MS + 200);
    expect(g.state.turn).toBe(2);
  });

  it("não encerra com uma carta de custo 0 jogável", () => {
    const { g, mao, passa } = setup("mago");
    mao(["faisca"], 0);
    passa(AUTO_FIM_MS * 4);
    expect(g.state.turn).toBe(1);
    expect(g.contandoAutoFim).toBe(false);
  });

  it("carta grátis conta como jogável (custo 3 sem energia, mas grátis)", () => {
    const { g, mao, passa } = setup();
    mao(["golpe"], 0, [0]);
    passa(AUTO_FIM_MS * 3);
    expect(g.state.turn).toBe(1);
  });

  it("carta que custa o que a energia paga é jogável; um ponto a menos de energia e deixa de ser", () => {
    const { g, mao, passa } = setup();
    mao(["golpe"], 1);
    passa(AUTO_FIM_MS * 3);
    expect(g.state.turn).toBe(1);
    mao(["golpe"], 0);
    passa(AUTO_FIM_MS + 200);
    expect(g.state.turn).toBe(2);
  });

  it("carta injogável (Estado/Maldição) não impede", () => {
    const { g, mao, passa } = setup();
    const injogavel = Object.values(C.cards).find((c) => c.keywords?.includes("unplayable"))!;
    mao([injogavel.id], 3);
    passa(AUTO_FIM_MS + 200);
    expect(g.state.turn).toBe(2);
  });

  it("espera as animações e os efeitos em andamento antes de começar a contar", () => {
    const { g, mao, passa } = setup();
    mao(["golpe"], 0);
    let ocupada = true;
    g.telaOcupada = () => ocupada;
    passa(AUTO_FIM_MS * 3);
    expect(g.contandoAutoFim).toBe(false);
    expect(g.state.turn).toBe(1);
    ocupada = false;
    passa(AUTO_FIM_MS + 200);
    expect(g.state.turn).toBe(2);
  });

  it("não conta enquanto o combate ainda toca os eventos da jogada", () => {
    const { app, g, mao, passa } = setup();
    mao(["golpe", "defesa"], 1);
    app.keyDown("1"); // joga o Golpe (1 inimigo: alvo automático)
    expect(g.busy).toBe(true);
    app.update(16);
    expect(g.contandoAutoFim).toBe(false);
    passa(AUTO_FIM_MS * 3); // a animação acaba, a energia é 0 e a Defesa não dá para pagar: conta e encerra
    expect(g.state.turn).toBe(2);
  });

  it("não dispara durante uma escolha (descartar)", () => {
    const { g, mao, passa } = setup();
    mao(["golpe", "defesa"], 0);
    g.state.pending = { count: 1 } as never;
    passa(AUTO_FIM_MS * 3);
    expect(g.state.turn).toBe(1);
    expect(g.contandoAutoFim).toBe(false);
  });

  it("não dispara com um alvo esperando (carta ou poção escolhida)", () => {
    const { g, mao, passa } = setup();
    mao(["golpe"], 0);
    (g as unknown as { selected: number | null }).selected = 0;
    passa(AUTO_FIM_MS * 3);
    expect(g.state.turn).toBe(1);
  });
});

describe("encerrar turno automaticamente: cancelar", () => {
  it("um clique no botão Encerrar turno durante a contagem cancela, e o turno não termina até o jogador agir", () => {
    const { app, g, mao, passa } = setup();
    mao(["golpe"], 0);
    passa(200);
    expect(g.contandoAutoFim).toBe(true);
    app.pointerDown(END_TURN.x + 5, END_TURN.y + 5);
    expect(g.contandoAutoFim).toBe(false);
    expect(g.autoFimProgresso).toBe(0);
    expect(g.state.turn).toBe(1);
    passa(AUTO_FIM_MS * 5);
    expect(g.state.turn).toBe(1);
    app.pointerDown(END_TURN.x + 5, END_TURN.y + 5); // fora da contagem, o botão encerra normalmente
    expect(g.state.turn).toBe(2);
  });

  it("clique fora do botão e teclas não cancelam a contagem", () => {
    const { app, g, mao, passa } = setup();
    mao(["golpe"], 0);
    passa(150);
    app.pointerDown(100, 100);
    app.keyDown("Shift");
    expect(g.contandoAutoFim).toBe(true);
    passa(AUTO_FIM_MS + 100);
    expect(g.state.turn).toBe(2);
  });

  it("poções não entram na regra: com poções e sem cartas jogáveis, encerra", () => {
    const { g, mao, passa } = setup();
    mao(["golpe"], 0);
    g.state.potions = ["pocao-de-cura", "pocao-de-escudo"];
    g.view.potions = ["pocao-de-cura", "pocao-de-escudo"];
    passa(AUTO_FIM_MS + 200);
    expect(g.state.turn).toBe(2);
  });

  it("usar uma poção durante a contagem não cancela nem reinicia: o turno ainda termina no tempo", () => {
    const { g, mao, passa } = setup();
    mao(["golpe"], 0);
    g.state.potions = ["pocao-de-cura"];
    g.view.potions = ["pocao-de-cura"];
    passa(300);
    const antes = g.autoFimMs;
    expect(antes).toBeGreaterThan(0);
    g.usePotionSlot(0);
    expect(g.autoFimMs).toBe(antes);
    passa(2000);
    expect(g.state.turn).toBe(2);
  });

  it("usar uma poção depois de cancelar não religa a contagem", () => {
    const { app, g, mao, passa } = setup();
    mao(["golpe"], 0);
    g.state.potions = ["pocao-de-cura"];
    g.view.potions = ["pocao-de-cura"];
    passa(200);
    app.pointerDown(END_TURN.x + 5, END_TURN.y + 5);
    g.usePotionSlot(0);
    passa(AUTO_FIM_MS * 5);
    expect(g.state.turn).toBe(1);
  });

  it("depois do cancelamento, jogar uma carta libera a contagem: no fim ela encerra", () => {
    const { app, g, mao, passa } = setup();
    mao(["golpe", "golpe"], 1);
    // sem carta jogável só depois da jogada: mão de 2, energia 1
    app.keyDown("1");
    passa(100);
    app.pointerDown(100, 100); // clique no meio da animação não conta
    passa(AUTO_FIM_MS * 4);
    expect(g.state.turn).toBe(2);
  });
});

describe("encerrar turno automaticamente: a opção", () => {
  it("desligada, nunca encerra sozinho", () => {
    const { app, g, mao, passa } = setup();
    app.alternarOpcao(0);
    expect(app.encerrarTurnoAuto).toBe(false);
    mao(["golpe"], 0);
    passa(AUTO_FIM_MS * 5);
    expect(g.state.turn).toBe(1);
    expect(g.contandoAutoFim).toBe(false);
  });

  it("vem ligada por padrão, inclusive para perfis antigos (sem o campo)", () => {
    expect(encerrarTurnoAuto(createProfile())).toBe(true);
    const antigo = JSON.parse(JSON.stringify(createProfile())) as Record<string, unknown>;
    expect("preferencias" in antigo).toBe(false);
    const r = restoreProfile(makeProfileFile(antigo), C);
    expect(r.ok).toBe(true);
    if (r.ok) expect(encerrarTurnoAuto(r.profile)).toBe(true);
  });

  it("é guardada no perfil e volta igual ao carregar", () => {
    const store = new MemoryStore();
    const { app } = setup("guerreiro", createProfile(), store);
    app.alternarOpcao(0);
    const salvo = restoreProfile(store.getItem(PROFILE_KEY)!, C);
    expect(salvo.ok).toBe(true);
    if (salvo.ok) expect(salvo.profile.preferencias).toEqual({ encerrarTurnoAuto: false });
    const outro = new App(C, { seed: 4, character: "guerreiro", storage: store }, () => 1);
    expect(outro.encerrarTurnoAuto).toBe(false);
    outro.alternarOpcao(0);
    expect(outro.encerrarTurnoAuto).toBe(true);
  });

  it("um valor inválido no perfil o deixa corrompido", () => {
    const ruim = { ...createProfile(), preferencias: { encerrarTurnoAuto: "sim" } };
    expect(restoreProfile(makeProfileFile(ruim), C).ok).toBe(false);
  });

  it("os robôs de simulação não passam pela interface: nada em src/tools importa o Game da tela", () => {
    const dir = new URL("../src/tools/", import.meta.url);
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      const texto = readFileSync(new URL(f, dir), "utf8");
      expect(texto, f).not.toMatch(/ui\/(game|app)/);
    }
  });
});

describe("tela de Opções", () => {
  it("abre pela tela inicial (botão e tecla O), liga e desliga as linhas e volta com Esc", () => {
    const app = new App(C, { seed: 4, character: "guerreiro", title: true, profile: fullProfile(C) }, () => 1);
    expect(app.screen).toBe("title");
    app.pointerDown(OPCOES_TITLE_BUTTON.x + 2, OPCOES_TITLE_BUTTON.y + 2);
    expect(app.screen).toBe("opcoes");
    app.keyDown("1");
    expect(app.encerrarTurnoAuto).toBe(false);
    app.keyDown("2");
    expect(app.opcoes.reduzirMovimento).toBe(true);
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
    app.keyDown("o");
    expect(app.screen).toBe("opcoes");
    app.pointerDown(30, 30); // 1ª linha
    expect(app.encerrarTurnoAuto).toBe(true);
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
  });

  it("abre pelo combate (botão e tecla O), pausa o combate e volta para ele", () => {
    const { app, g, mao, passa } = setup();
    mao(["golpe"], 0);
    passa(300);
    expect(g.contandoAutoFim).toBe(true);
    app.keyDown("o");
    expect(app.screen).toBe("opcoes");
    passa(AUTO_FIM_MS * 4);
    expect(g.state.turn).toBe(1); // o combate está parado
    app.keyDown("Escape");
    expect(app.screen).toBe("combat");
    app.pointerDown(OPCOES_COMBAT_BUTTON.x + 2, OPCOES_COMBAT_BUTTON.y + 2);
    expect(app.screen).toBe("opcoes");
    app.pointerDown(404 + 4, 4 + 4); // Voltar
    expect(app.screen).toBe("combat");
  });

  it("desenha o título, as duas linhas e os estados", () => {
    const app = new App(C, { seed: 4, character: "guerreiro", title: true, profile: fullProfile(C) }, () => 1);
    app.keyDown("o");
    const textos: string[] = [];
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get(t, p) {
        if (p in t) return t[p];
        if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
        if (p === "fillText") return fillTextJuntando(textos);
        return () => undefined;
      },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    new Renderer(ctx, app, 1).frame();
    expect(textos).toContain("OPÇÕES");
    expect(textos.some((t) => t.includes("Encerrar turno automaticamente"))).toBe(true);
    expect(textos.some((t) => t.includes("Reduzir movimento"))).toBe(true);
    expect(textos).toContain("LIGADO");
  });
});

describe("o botão durante a contagem", () => {
  function renderizar(reduzir: boolean) {
    const { app, g, mao, passa } = setup();
    if (reduzir) app.alternarReduzirMovimento();
    mao(["golpe"], 0);
    const textos: string[] = [];
    const rects: number[][] = [];
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get(t, p) {
        if (p in t) return t[p];
        if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
        if (p === "fillText") return fillTextJuntando(textos);
        if (p === "fillRect") return (...a: number[]) => { rects.push(a); };
        return () => undefined;
      },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    const r = new Renderer(ctx, app, 1);
    r.frame();
    textos.length = 0;
    return { app, g, passa, r, textos, rects };
  }

  it("mostra \"Encerrando...\" com a barra enchendo; fora da contagem, \"Encerrar turno\"", () => {
    const { g, passa, r, textos } = renderizar(false);
    r.frame();
    expect(textos.some((t) => /^Encerrar( turno)?$/.test(t))).toBe(true); // a forma curta entra se a fonte for larga
    passa(200);
    textos.length = 0;
    r.frame();
    expect(g.contandoAutoFim).toBe(true);
    expect(textos).toContain("Encerrando...");
    expect(textos.some((t) => /^Encerrar( turno)?$/.test(t))).toBe(false);
  });

  it("com reduzir movimento a barra anda em passos de 25%", () => {
    const larguras = (reduzir: boolean) => {
      const { passa, r, rects } = renderizar(reduzir);
      const vistos = new Set<number>();
      for (let i = 0; i < 40; i++) { passa(25); rects.length = 0; r.frame(); vistos.add(rects.filter((a) => a[3] === 3).length > 1 ? rects.filter((a) => a[3] === 3)[1]![2]! : 0); }
      return vistos;
    };
    expect(larguras(true).size).toBeLessThanOrEqual(5);
    expect(larguras(false).size).toBeGreaterThan(5);
  });
});
