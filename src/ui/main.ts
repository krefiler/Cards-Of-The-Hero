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
import { W, canvasOffset, displayMetrics, toGameCoords } from "./layout";
import { Renderer } from "./render";
import { MemoryStore } from "./storage";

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
const renderer = new Renderer(ctx, app);

/**
 * Tamanho do canvas: 960x540 pixels internos vezes a maior escala que caiba na janela, medida em pixels *físicos*
 * (janela × devicePixelRatio). A escala é inteira quando a sobra é pequena (cada pixel interno vira um bloco inteiro,
 * sem borrar) e fracionada, com vizinho mais próximo, quando a inteira deixaria mais de ~15% vazio. O CSS devolve o
 * canvas ao tamanho da janela; o que sobrar vira barra.
 */
function resize(): void {
  const m = displayMetrics(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  if (canvas.width !== m.width || canvas.height !== m.height) {
    canvas.width = m.width;
    canvas.height = m.height;
  }
  canvas.style.width = `${m.cssWidth}px`;
  canvas.style.height = `${m.cssHeight}px`;
  const o = canvasOffset(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  canvas.style.left = `${o.left}px`;
  canvas.style.top = `${o.top}px`;
  ctx.imageSmoothingEnabled = false; // mudar o tamanho do canvas devolve o contexto ao padrão (com suavização)
  renderer.setScale(m.scale);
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
if (document.fullscreenEnabled) document.body.appendChild(botaoTelaCheia);
document.addEventListener("fullscreenchange", resize);
canvas.addEventListener("mousemove", guarded((e: MouseEvent) => { const p = toGame(e); app.pointerMove(p.x, p.y); }));
canvas.addEventListener("mousedown", guarded((e: MouseEvent) => { const p = toGame(e); app.pointerMove(p.x, p.y); app.pointerDown(p.x, p.y, e.button); }));
canvas.addEventListener("wheel", (e) => { e.preventDefault(); guarded(() => app.wheel(e.deltaY))(); }, { passive: false });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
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
  app.keyDown(e.key);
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
      app.update(Math.min(50, now - last));
      renderer.frame();
    })();
    last = now;
  }
  requestAnimationFrame(loop);
});
