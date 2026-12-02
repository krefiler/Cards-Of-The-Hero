import "@fontsource/silkscreen/latin-400.css";
import "@fontsource/silkscreen/latin-700.css";
import { content } from "../data";
import { App } from "./app";
import { W, displayMetrics, toGameCoords } from "./layout";
import { Renderer } from "./render";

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

const app = new App(content, {
  seed, character: "guerreiro", chooseCharacter: true, title: true, storage: store,
  exportText: downloadSave, requestImport: pickSaveFile,
});
const renderer = new Renderer(ctx, app);

/**
 * Tamanho do canvas: 960x540 pixels internos vezes uma escala inteira medida em pixels *físicos*
 * (janela × devicePixelRatio). O canvas tem exatamente esse tamanho físico e o CSS o devolve ao tamanho da janela,
 * então cada pixel interno vira um bloco inteiro de pixels da tela, sem borrar. Sobra de espaço vira barra.
 */
function resize(): void {
  const m = displayMetrics(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  if (canvas.width !== m.width || canvas.height !== m.height) {
    canvas.width = m.width;
    canvas.height = m.height;
  }
  canvas.style.width = `${m.cssWidth}px`;
  canvas.style.height = `${m.cssHeight}px`;
  renderer.setScale(m.scale);
}

/** Posição do mouse na grade de 480x270 unidades de tela (cada unidade = 2 pixels internos). */
function toGame(e: MouseEvent) {
  const r = canvas.getBoundingClientRect();
  return toGameCoords(e.clientX, e.clientY, r.left, r.top, r.width / W);
}

window.addEventListener("resize", resize);
canvas.addEventListener("mousemove", (e) => { const p = toGame(e); app.pointerMove(p.x, p.y); });
canvas.addEventListener("mousedown", (e) => { const p = toGame(e); app.pointerMove(p.x, p.y); app.pointerDown(p.x, p.y, e.button); });
canvas.addEventListener("wheel", (e) => { app.wheel(e.deltaY); e.preventDefault(); }, { passive: false });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("keydown", (e) => app.keyDown(e.key));
resize();

// Com 8 UI de texto no mínimo, a fonte precisa estar pronta antes do primeiro quadro (senão aparece a reserva por um instante).
void Promise.all([
  document.fonts.load('16px "Silkscreen"'),
  document.fonts.load('bold 16px "Silkscreen"'),
]).catch(() => undefined).then(() => {
  let last = performance.now();
  function loop(now: number): void {
    app.update(Math.min(50, now - last));
    last = now;
    renderer.frame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
});
