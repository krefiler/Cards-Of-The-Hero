import { content } from "../data";
import { Game } from "./game";
import { H, W, integerScale, toGameCoords } from "./layout";
import { Renderer } from "./render";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;

const params = new URLSearchParams(location.search);
const seed = params.has("seed") ? Number(params.get("seed")) >>> 0 : Date.now() >>> 0;
const encounter = params.get("encounter") ?? "duo-inicial";

const game = new Game(content, { seed, character: "guerreiro", encounter });
const renderer = new Renderer(ctx, game);

/** Escala sempre inteira (2x, 3x, 4x...), nunca fracionária. */
function resize(): void {
  const scale = integerScale(window.innerWidth, window.innerHeight);
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}

function toGame(e: MouseEvent) {
  const r = canvas.getBoundingClientRect();
  return toGameCoords(e.clientX, e.clientY, r.left, r.top, r.width / W);
}

window.addEventListener("resize", resize);
canvas.addEventListener("mousemove", (e) => { const p = toGame(e); game.pointerMove(p.x, p.y); });
canvas.addEventListener("mousedown", (e) => { const p = toGame(e); game.pointerMove(p.x, p.y); game.pointerDown(p.x, p.y, e.button); });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("keydown", (e) => game.keyDown(e.key));
resize();

let last = performance.now();
function loop(now: number): void {
  game.update(Math.min(50, now - last));
  last = now;
  renderer.frame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
