import "@fontsource/silkscreen/latin-400.css";
import "@fontsource/silkscreen/latin-700.css";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/pixelify-sans/latin-700.css";
import { content } from "../data";
import { App } from "./app";
import { clienteCompartilhado } from "../nuvem/cliente";
import { ContaSupabase } from "../nuvem/conta";
import { SavesSupabase } from "../nuvem/saves";
import { ContaIndisponivel, SavesIndisponivel } from "../nuvem/indisponivel";
import type { RepositorioDeSaves, ServicoDeConta } from "../nuvem/tipos";
import { W, areaUtil, canvasOffset, displayMetrics, pedeGirar, toGameCoords, type Margens } from "./layout";
import { Renderer } from "./render";
import { MemoryStore } from "./storage";
import { atalhoComModificador } from "./teclado";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;

const params = new URLSearchParams(location.search);
const seed = params.has("seed") ? Number(params.get("seed")) >>> 0 : Date.now() >>> 0;

/** Guarda o JSON do save como arquivo (o jogador leva para outro navegador ou guarda como backup). */
function downloadSave(text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "cards-of-the-hero-save.json";
  a.click();
  URL.revokeObjectURL(url);
}

/** Abre o seletor de arquivo e entrega o texto escolhido a `importSave`. */
function pickSaveFile(): void {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void file.text().then((text) => app.importSave(text));
  };
  input.click();
}

let store: Storage | undefined;
try {
  store = window.localStorage; // pode lançar (modo privado, cookies bloqueados): sem ele o jogo roda sem salvar
} catch {
  store = undefined;
}

/**
 * Login obrigatório. Só no servidor de desenvolvimento (npm run dev) dá para pular, com VITE_PULAR_LOGIN=1 no .env.local;
 * no build de produção `import.meta.env.DEV` é falso e este trecho nem existe no código final.
 */
const pularLogin = import.meta.env.DEV && import.meta.env.VITE_PULAR_LOGIN === "1";
/** O botão do Google só some se VITE_GOOGLE_LOGIN for "0" (o login por e-mail e senha não depende dele). */
const googleAtivo = import.meta.env.VITE_GOOGLE_LOGIN !== "0";

/** Conta e save na nuvem. Sem as variáveis do .env não há como entrar: a tela de login mostra "servidor indisponível". */
let nuvem: { conta: ServicoDeConta; saves: RepositorioDeSaves } | undefined;
// Sem localStorage (modo privado) o jogo ainda exige login: o save fica só na memória desta aba.
const armazenamento = store ?? (pularLogin ? undefined : new MemoryStore());
if (armazenamento) {
  try {
    const cliente = clienteCompartilhado();
    nuvem = { conta: new ContaSupabase(cliente, () => location.origin + location.pathname), saves: new SavesSupabase(cliente) };
  } catch (e) {
    console.warn(`Conta online desligada: ${e instanceof Error ? e.message : String(e)}`);
    if (!pularLogin) nuvem = { conta: new ContaIndisponivel(), saves: new SavesIndisponivel() };
  }
}

const app = new App(content, {
  seed, character: "guerreiro", chooseCharacter: true, title: true, storage: armazenamento, nuvem,
  exigirLogin: !pularLogin, googleAtivo, abrirLink: (url) => { window.open(url, "_blank", "noopener"); },
  exportText: downloadSave, requestImport: pickSaveFile,
  prefereMenosMovimento: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
});
app.splash = true; // a tela de título aparece só ao abrir o jogo (voltar de uma run vai direto ao menu)
app.sortearHeroiDoTitulo(Math.random);
const renderer = new Renderer(ctx, app);

/**
 * Aparelho de toque (celular/tablet): o jogo ocupa a tela toda, deitada, com escala fracionária (vizinho mais próximo,
 * sem suavização) e respeitando o entalhe e as barras do sistema. `?toque` força este modo (para testar no computador).
 */
const toque = params.has("toque") || (window.matchMedia?.("(pointer: coarse) and (hover: none)").matches ?? false);

/** Margens de segurança do sistema (entalhe, cantos arredondados, barras), em pixels CSS. */
function margensDoSistema(): Margens {
  const sonda = document.createElement("div");
  sonda.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.appendChild(sonda);
  const c = getComputedStyle(sonda);
  const m = { topo: parseFloat(c.paddingTop) || 0, direita: parseFloat(c.paddingRight) || 0, baixo: parseFloat(c.paddingBottom) || 0, esquerda: parseFloat(c.paddingLeft) || 0 };
  sonda.remove();
  return m;
}

const avisoGirar = document.getElementById("girar")!;

/**
 * Tamanho do canvas: 960x540 pixels internos vezes a maior escala que caiba na janela, medida em pixels *físicos*
 * (janela × devicePixelRatio). A escala é inteira quando a sobra é pequena (cada pixel interno vira um bloco inteiro,
 * sem borrar) e fracionada, com vizinho mais próximo, quando a inteira deixaria mais de ~15% vazio. O CSS devolve o
 * canvas ao tamanho da janela; o que sobrar vira barra. No celular a escala é sempre a maior que cabe (fracionária).
 */
function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const margens = toque ? margensDoSistema() : { topo: 0, direita: 0, baixo: 0, esquerda: 0 };
  const area = areaUtil(window.innerWidth, window.innerHeight, margens);
  const m = displayMetrics(area.w, area.h, dpr, !toque);
  if (canvas.width !== m.width || canvas.height !== m.height) {
    canvas.width = m.width;
    canvas.height = m.height;
  }
  canvas.style.width = `${m.cssWidth}px`;
  canvas.style.height = `${m.cssHeight}px`;
  const o = canvasOffset(area.w, area.h, dpr, !toque, margens);
  canvas.style.left = `${o.left}px`;
  canvas.style.top = `${o.top}px`;
  ctx.imageSmoothingEnabled = false; // mudar o tamanho do canvas devolve o contexto ao padrão (com suavização)
  renderer.setScale(m.scale);
  avisoGirar.style.display = pedeGirar(toque, window.innerWidth, window.innerHeight) ? "flex" : "none";
}

/** Posição do mouse na grade de 480x270 unidades de tela (cada unidade = 2 pixels internos). */
function toGame(e: MouseEvent) {
  const r = canvas.getBoundingClientRect();
  return toGameCoords(e.clientX, e.clientY, r.left, r.top, r.width / W);
}

/**
 * Um erro inesperado não pode deixar o jogo parado sem explicação: ele vai para o console e para uma faixa vermelha
 * sobre o canvas (clique nela para fechar), e o jogo segue funcionando.
 */
function report(error: unknown): void {
  console.error(error);
  let box = document.getElementById("error-box");
  if (!box) {
    box = document.createElement("pre");
    box.id = "error-box";
    box.style.cssText = "position:fixed;left:0;right:0;bottom:0;margin:0;padding:8px;background:#7a1f1f;color:#fff;font:12px monospace;white-space:pre-wrap;cursor:pointer;z-index:10";
    box.onclick = () => box!.remove();
    document.body.appendChild(box);
  }
  box.textContent = `Erro: ${error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error)}`;
}

/** Roda `fn` e manda qualquer exceção para `report`. */
const guarded = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A): void => {
  try {
    fn(...args);
  } catch (e) {
    report(e);
  }
};

window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => { setTimeout(resize, 120); setTimeout(resize, 500); }); // a janela demora a assentar
window.visualViewport?.addEventListener("resize", resize);

/** Tela cheia: botão discreto no canto e a tecla F (Esc sai, pelo próprio navegador). */
function alternarTelaCheia(): void {
  if (!document.fullscreenEnabled) return;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  else void document.documentElement.requestFullscreen().catch(() => undefined);
}
const botaoTelaCheia = document.createElement("button");
botaoTelaCheia.type = "button";
botaoTelaCheia.title = "Tela cheia (F)";
botaoTelaCheia.setAttribute("aria-label", "Tela cheia (F)");
botaoTelaCheia.style.cssText = "position:fixed;right:4px;top:4px;width:22px;height:22px;padding:0;border:1px solid #566c86;border-radius:3px;background:rgba(26,28,44,0.6);color:#b4cddc;opacity:0.45;cursor:pointer;z-index:5;display:flex;align-items:center;justify-content:center";
botaoTelaCheia.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 4V1h3M8 1h3v3M11 8v3H8M4 11H1V8"/></svg>';
botaoTelaCheia.onmouseenter = () => { botaoTelaCheia.style.opacity = "1"; };
botaoTelaCheia.onmouseleave = () => { botaoTelaCheia.style.opacity = "0.45"; };
botaoTelaCheia.onclick = () => { alternarTelaCheia(); botaoTelaCheia.blur(); };
app.telaCheiaDisponivel = document.fullscreenEnabled && !toque;
app.modoToque = toque;
app.onTelaCheia = alternarTelaCheia;
if (document.fullscreenEnabled && !toque) document.body.appendChild(botaoTelaCheia); // no celular a tela cheia vem sozinha ao começar a run
document.addEventListener("fullscreenchange", resize);
canvas.addEventListener("mousemove", guarded((e: MouseEvent) => { const p = toGame(e); app.pointerMove(p.x, p.y); }));
canvas.addEventListener("mousedown", guarded((e: MouseEvent) => { const p = toGame(e); app.pointerMove(p.x, p.y); app.pointerDown(p.x, p.y, e.button); }));
canvas.addEventListener("wheel", (e) => { e.preventDefault(); guarded(() => app.wheel(e.deltaY))(); }, { passive: false });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Toque ----------
// Toque curto = clique; segurar ~0,4 s = a dica (soltar esconde); arrastar rola listas, baralho e a árvore de talentos.
const SEGURAR_MS = 400;
const MOVIMENTO_MIN_PX = 8;
const TOQUE_MIN_PX = 22; // meia largura de um alvo de ~44 px reais
const campoDeTexto = document.getElementById("teclado") as HTMLInputElement;
const SENTINELA = "x";

/** Tela cheia (e paisagem travada, onde o sistema deixa) ao começar a run. */
function telaCheiaDoToque(): void {
  if (document.fullscreenElement || !document.fullscreenEnabled) return;
  void document.documentElement.requestFullscreen({ navigationUI: "hide" })
    .then(() => (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.("landscape"))
    .catch(() => undefined);
}

function pedirTecladoSeprecisar(): void {
  if (app.querTeclado()) {
    if (document.activeElement !== campoDeTexto) { campoDeTexto.value = SENTINELA; campoDeTexto.focus(); }
  } else campoDeTexto.blur();
}

if (toque) {
  let dedo: { id: number; x: number; y: number; ultimoY: number; segurou: boolean; arrastou: boolean; timer: number } | null = null;
  let tentouTelaCheia = false;
  const unidade = () => canvas.getBoundingClientRect().width / W; // pixels CSS por unidade de tela
  const folga = () => Math.min(16, TOQUE_MIN_PX / unidade());
  const ponto = (t: Touch) => { const r = canvas.getBoundingClientRect(); return toGameCoords(t.clientX, t.clientY, r.left, r.top, r.width / W); };
  const achar = (e: TouchEvent) => (dedo ? Array.from(e.changedTouches).find((t) => t.identifier === dedo!.id) : undefined);
  const encerrar = (tocou: boolean) => {
    if (!dedo) return;
    clearTimeout(dedo.timer);
    const d = dedo;
    dedo = null;
    if (d.segurou) app.soltar();
    else if (tocou && !d.arrastou) {
      const p = toGameCoords(d.x, d.y, canvas.getBoundingClientRect().left, canvas.getBoundingClientRect().top, unidade());
      app.tocar(p.x, p.y, folga());
      pedirTecladoSeprecisar();
      if (app.mode === null) { if (!tentouTelaCheia) { tentouTelaCheia = true; telaCheiaDoToque(); } } else tentouTelaCheia = false;
    }
    app.fimDoArrasto();
  };
  canvas.addEventListener("touchstart", guarded((e: TouchEvent) => {
    e.preventDefault();
    if (dedo) return; // só o primeiro dedo vale
    const t = e.changedTouches[0]!;
    const novo = { id: t.identifier, x: t.clientX, y: t.clientY, ultimoY: t.clientY, segurou: false, arrastou: false, timer: 0 };
    novo.timer = window.setTimeout(guarded(() => {
      if (dedo !== novo || novo.arrastou) return;
      novo.segurou = true;
      const p = toGameCoords(novo.x, novo.y, canvas.getBoundingClientRect().left, canvas.getBoundingClientRect().top, unidade());
      // Dica de algo pequeno (barra, status, intenção): o ponto vai para a dica mais próxima do dedo.
      const q = app.screen === "combat" && app.mode === null ? renderer.pontoDaDica(p.x, p.y, folga()) : { x: p.x, y: p.y, achou: false };
      app.segurar(q.x, q.y, q.achou ? 0 : folga());
    }), SEGURAR_MS);
    dedo = novo;
  }), { passive: false });
  canvas.addEventListener("touchmove", guarded((e: TouchEvent) => {
    e.preventDefault();
    const t = achar(e);
    if (!dedo || !t) return;
    if (!dedo.arrastou && Math.hypot(t.clientX - dedo.x, t.clientY - dedo.y) > MOVIMENTO_MIN_PX) {
      dedo.arrastou = true;
      clearTimeout(dedo.timer);
      if (dedo.segurou) { dedo.segurou = false; app.soltar(); }
    }
    if (dedo.arrastou) { app.arrastar((t.clientY - dedo.ultimoY) / unidade()); dedo.ultimoY = t.clientY; }
  }), { passive: false });
  canvas.addEventListener("touchend", guarded((e: TouchEvent) => { e.preventDefault(); if (achar(e)) encerrar(true); }), { passive: false });
  canvas.addEventListener("touchcancel", guarded((e: TouchEvent) => { if (achar(e)) encerrar(false); }));
  for (const nome of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(nome, (e) => e.preventDefault());
  document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false }); // sem rolagem nem zoom por pinça
  document.addEventListener("dblclick", (e) => e.preventDefault());

  // O teclado do celular escreve num campo escondido; o que chega vira teclas para o jogo. O "x" fixo garante que apagar sempre gere evento.
  campoDeTexto.addEventListener("input", guarded(() => {
    const v = campoDeTexto.value;
    if (v.length < SENTINELA.length) app.keyDown("Backspace");
    else for (const c of v.slice(SENTINELA.length)) app.keyDown(c);
    campoDeTexto.value = SENTINELA;
    campoDeTexto.setSelectionRange(SENTINELA.length, SENTINELA.length);
  }));
}
/**
 * Depuração dos sprites e efeitos: abra o jogo com `?debug` no endereço e, no combate (nesse modo estas teclas não
 * escolhem cartas nem mexem no resto):
 *   1 a 7: animações do herói (parado, atacar, dano, morrer, defesa, vitoria, habilidade)
 *   Q, W, E, R: efeitos (corte_arcano, impacto, aura, estocada)
 * A tecla M (em qualquer modo) liga e desliga "reduzir movimento".
 */
const debug = params.has("debug");
const ANIMACOES_DEBUG = ["parado", "atacar", "dano", "morrer", "defesa", "vitoria", "habilidade"] as const;
const EFEITOS_DEBUG: Record<string, "corte_arcano" | "impacto" | "aura" | "estocada"> = {
  q: "corte_arcano", w: "impacto", e: "aura", r: "estocada",
};
window.addEventListener("keydown", guarded((e: KeyboardEvent) => {
  // Ctrl/Cmd/Alt + tecla é atalho do navegador ou do sistema (Ctrl+V cola, Ctrl+C copia...): o jogo não trata como digitação.
  // AltGr (Ctrl+Alt) continua valendo, porque em vários teclados escreve caracteres como @.
  if (atalhoComModificador(e)) return;
  if (e.target === campoDeTexto && (e.key.length === 1 || e.key === "Backspace" || e.key === "Unidentified" || e.key === "Process")) return; // o campo do celular escreve pelo evento "input"
  if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !e.altKey && !app.digitando()) {
    e.preventDefault();
    alternarTelaCheia();
    return;
  }
  if (debug && app.screen === "combat") {
    if (/^[1-7]$/.test(e.key)) {
      renderer.debugAnimacao(ANIMACOES_DEBUG[Number(e.key) - 1]!);
      return;
    }
    const efeito = EFEITOS_DEBUG[e.key.toLowerCase()];
    if (efeito) {
      renderer.debugEfeito(efeito);
      return;
    }
  }
  if (e.key === "Tab" && (app.screen === "combat" || app.screen === "talents")) e.preventDefault(); // Tab troca o alvo na mira
  if (e.key === "Tab" && app.screen === "conta") e.preventDefault(); // Tab/Shift+Tab andam pelo formulário, sem ir para o navegador
  app.keyDown(e.key, { shiftKey: e.shiftKey });
}));
// Texto colado nos campos de e-mail e senha, e volta da rede: sincroniza o que ficou pendente.
window.addEventListener("paste", guarded((e: ClipboardEvent) => { const t = e.clipboardData?.getData("text"); if (t) app.colar(t); }));
window.addEventListener("online", guarded(() => { void app.reconectar(); }));
window.addEventListener("error", (e) => report(e.error ?? e.message));
resize();
void app.iniciarNuvem();

// Com 8 UI de texto no mínimo, a fonte precisa estar pronta antes do primeiro quadro (senão aparece a reserva por um instante).
void Promise.all([
  document.fonts.load('16px "Silkscreen"'),
  document.fonts.load('bold 16px "Silkscreen"'),
  document.fonts.load('11px "Pixelify Sans"'),
  document.fonts.load('bold 11px "Pixelify Sans"'),
]).catch(() => undefined).then(() => {
  let last = performance.now();
  function loop(now: number): void {
    requestAnimationFrame(loop); // agendado antes: um erro num quadro não pára o jogo
    guarded(() => {
      botaoTelaCheia.style.display = app.screen === "combat" ? "none" : "flex"; // no combate o botão é da HUD, ao lado do menu
      app.update(Math.min(50, now - last));
      renderer.frame();
    })();
    last = now;
  }
  requestAnimationFrame(loop);
});
