// Efeitos visuais de combate (corte, impacto, redemoinho, estocada): folhas horizontais de quadros iguais, descritas por um
// JSON com as chaves em português. São desenhados com a mistura "lighter" (somam luz), sem suavização.
//
//   { "frame": { "largura": 192, "altura": 192 },
//     "efeitos": { "<nome>": { "arquivo": "...png", "quadros": [0..n], "fps": 14, "loop": false } } }
//
// O quadro N de cada folha fica em x = N × frame.largura, e o centro do quadro (96, 96) é o ponto em que o efeito é posto.
import { depsDoNavegador, type DepsDeCarregamento, type Fonte } from "./sprites";
import { duracaoTotal, estadoDoProjetil, pontosDoRastroFisico, type PerfilDeProjetil } from "./projeteis";
import { faixaRecortadaPor, type Banda } from "./reflexo";

export interface DefEfeitoDaBiblioteca {
  arquivo: string;
  quadros: number[];
  fps: number;
  loop: boolean;
  /** Quadro próprio deste efeito, quando difere do `frame` da biblioteca (os sopros do Vharzul têm 384x192). */
  frame?: { largura: number; altura: number };
  /**
   * Onde o efeito se apoia no alvo: "pes" = a linha y=273 do quadro de 288 fica nos pés do alvo (efeitos com base no chão), centrada no corpo;
   * "centro" (padrão) = o centro do quadro fica no meio do alvo.
   */
  apoio?: "pes" | "centro";
}

export interface DefBibliotecaDeEfeitos {
  /** Quadro padrão; opcional quando todo efeito traz o seu `frame` (as bibliotecas no padrão 288, desenhadas a 1 px por pixel). */
  frame?: { largura: number; altura: number };
  efeitos: Record<string, DefEfeitoDaBiblioteca>;
}

/** Âncora dos pés do herói nos quadros de 288 (o mesmo ponto da folha dele): os efeitos em volta do corpo são postos aqui, no chão. */
export const PES_288 = { x: 144, y: 273 } as const;
/**
 * Os pés num quadro de qualquer tamanho: a margem de baixo é a mesma do 288 (15 px) e o corpo fica no meio. 288 → (144, 273); 384 → (192, 369).
 * Os cristais grandes do Congelado (384x384) têm os pés ali; com a âncora fixa do 288 sairiam 48 px para o lado e 96 para baixo.
 */
export const pesDoQuadro = (f: { largura: number; altura: number }): { x: number; y: number } => ({ x: f.largura / 2, y: f.altura - (288 - PES_288.y) });
/** Efeitos em volta do corpo (e do inimigo congelado) das bibliotecas 288: ancorados nos pés, não no centro do quadro. */
export const EFEITOS_NOS_PES_288: ReadonlySet<string> = new Set([
  "aura_atras", "aura_frente", "escudo", "barreira", "ressonancia", "armadura", "furia", "congelado", "escudo_arcano",
  "redemoinho", "esquiva", "fumaca", "troca_fase", "cristal_astral", "escudo_luar", "colapso_astral", "emboscada", "escudo_alquimico", "aura_alquimica", "salto", "mira", "cura", "brotar", "escudo_folha",
  "congelado_p", "congelado_m", "congelado_g", // os cristais de gelo na base do inimigo, por tamanho do corpo
]);
/**
 * Efeitos da lista acima em que o `apoio` do JSON, se ele o traz, manda mais que a lista: a emboscada do Assassino nova (centro) cai no meio
 * do alvo, e a de antes (sem `apoio`) segue nos pés.
 */
export const EFEITOS_COM_APOIO_DO_JSON: ReadonlySet<string> = new Set(["emboscada"]);
export const apoioDoJsonManda = (nome: string, apoio: "pes" | "centro" | undefined): boolean => apoio !== undefined && EFEITOS_COM_APOIO_DO_JSON.has(nome);
const ORIGEM_288_POR_EFEITO: Record<string, { x: number; y: number }> = {
  // A estocada começa na borda esquerda do traço (x ≈ 25) e vai para a direita: nasce na ponta da espada.
  estocada: { x: 25, y: 144 },
};

/** Ponto do quadro que cai em (x, y), quando não é o centro. A estocada começa em x = 20: nasce na mão do herói. */
export const ORIGEM_POR_EFEITO: Record<string, { x: number; y: number }> = {
  estocada: { x: 20, y: 96 },
  // Necromante: o desenho não fica no meio do quadro. O ponto é onde cada efeito "pisa" ou se centra.
  erguer_ossos: { x: 103, y: 180 }, // meio da base dos ossos: o ponto é o chão do aliado
  pacto_funerario: { x: 130, y: 180 }, // meio da base da lápide: o ponto é o chão do herói (deslocado para a direita)
  explosao_ossos: { x: 102, y: 112 }, // meio da explosão: o ponto é o centro do aliado sacrificado
  // Invocação em camadas (a de trás e a da frente têm o mesmo quadro): o ponto é o chão do aliado.
  erguer_ossos_atras: { x: 100, y: 174 },
  erguer_ossos_frente: { x: 100, y: 174 },
  brotar_atras: { x: 98, y: 174 },
  brotar_frente: { x: 98, y: 174 },
  // Almas da vitória: o ponto de chegada (a ponta esquerda do quadro, na altura da cintura) é onde o efeito se prende à lanterna.
  vitoria_almas: { x: 30, y: 113 },
};

/**
 * Tamanho visível (união dos quadros, em pixels do efeito) de alguns efeitos, para escalá-los pelo alvo: o anel de ossos que cerca
 * o aliado que surge, a explosão sobre o aliado sacrificado e o impacto espectral sobre um inimigo.
 */
export const TAMANHO_VISIVEL_POR_EFEITO: Record<string, { w: number; h: number }> = {
  erguer_ossos: { w: 175, h: 104 },
  explosao_ossos: { w: 149, h: 155 },
  impacto_espectral: { w: 141, h: 134 },
  pacto_funerario: { w: 108, h: 174 },
  // Invocação em camadas: as duas metades medem o mesmo (a união delas), para tocarem na mesma escala.
  erguer_ossos_atras: { w: 174, h: 104 },
  erguer_ossos_frente: { w: 174, h: 104 },
  brotar_atras: { w: 166, h: 98 },
  brotar_frente: { w: 166, h: 98 },
  cura: { w: 119, h: 137 },
  // Maga: o impacto e as reações caem na escala do alvo.
  impacto_fogo: { w: 180, h: 167 },
  impacto_gelo: { w: 164, h: 144 },
  reacao_vapor: { w: 180, h: 168 },
  reacao_explosao: { w: 177, h: 177 },
  reacao_estilhaco: { w: 171, h: 149 },
  congelado: { w: 171, h: 167 },
  // Elfa: o impacto, a chuva e a marca caem na escala do alvo.
  impacto_flecha: { w: 149, h: 109 },
  impacto_carregado: { w: 179, h: 175 },
  chuva: { w: 160, h: 176 },
  marca: { w: 163, h: 159 },
  detonar_marca: { w: 166, h: 161 },
};

/** Efeitos desenhados ANTES (por trás) do sprite do herói; todos os outros são desenhados depois (na frente). */
export const EFEITOS_POR_TRAS: ReadonlySet<string> = new Set(["aura_atras", "legiao_do_veu"]);
/** Efeitos desenhados DEPOIS do herói e ANTES dos aliados (a lápide do Pacto Funerário: à frente do herói, atrás de quem for invocado). */
export const EFEITOS_ENTRE_HEROI_E_ALIADOS: ReadonlySet<string> = new Set(["pacto_funerario"]);
/** Camada de desenho: `"tras"` (antes do sprite do herói), `"meio"` (entre o herói e os aliados) ou `"frente"` (depois de todos). */
export type Camada = "tras" | "meio" | "frente";

const camadaDoEfeito = (nome: string): Camada => (EFEITOS_POR_TRAS.has(nome) ? "tras" : EFEITOS_ENTRE_HEROI_E_ALIADOS.has(nome) ? "meio" : "frente");

export interface OpcoesDoEfeito {
  /** Vira o efeito para a esquerda, em torno do ponto (x, y). */
  espelhar?: boolean;
  /** Ponto do quadro que fica em (x, y); padrão: o centro do quadro (ou `ORIGEM_POR_EFEITO`). */
  origem?: { x: number; y: number };
  /** Para um efeito em loop: pára sozinho depois deste tempo (ms). */
  duracaoMs?: number;
  /** O efeito viaja de (x, y) até este ponto durante a volta dele (um projétil indo do herói ao alvo). */
  ate?: { x: number; y: number };
  /**
   * O efeito é um projétil com física (carga na mão, voo que acelera, rastro e esticar pela velocidade; veja `render/projeteis.ts`): precisa de `ate`.
   * Dura `duracaoTotal` (carga + voo) e termina no contato, não no fim da animação (que toca em loop).
   */
  voo?: { perfil: PerfilDeProjetil; reduzir?: boolean };
  /** O projétil gira para apontar da partida à chegada (os horizontais da Maga: a bola de fogo e a lança de gelo). */
  girar?: boolean;
  /** Roda uma vez quando o efeito chega ao fim sozinho (acabou a volta ou o tempo); `parar()` não dispara. Um projétil usa para tocar o impacto. */
  aoTerminar?: () => void;
  /** Escala própria (pixels internos por pixel do efeito), em vez da escala dada a `desenhar` (a do herói). Pode ser fracionada. */
  escala?: number;
  /** Esticar só na vertical (multiplica a altura; o comprimento fica). Sem suavizar, em pixels de tela inteiros. */
  escalaY?: number;
  /** Multiplica a escala (a própria ou a do herói): efeitos presos ao corpo de um herói desenhado menor. */
  fator?: number;
  /** Desenha o efeito ATRÁS do sprite do aliado `uid`: só aparece em `desenhar(..., { atrasDe: uid })`. */
  atrasDe?: number;
  /** Desenha o efeito NA FRENTE do sprite do aliado `uid`: só aparece em `desenhar(..., { frenteDe: uid })`. */
  frenteDe?: number;
  /** Desenha o efeito junto do inimigo `uid` (logo depois do sprite dele, antes da barra e dos status): só aparece em `desenhar(..., { inimigo: uid })`. */
  inimigo?: number;
  /** O efeito entra crescendo do chão (a altura vai de 0 a 1) neste tempo (ms); 0 ou sem valor: aparece inteiro. */
  entradaMs?: number;
}

/** Quanto o efeito em loop leva para sumir quando `sair()` é chamado (ms): os cristais do Congelado encolhem no chão e se desfazem. */
export const SAIDA_DO_EFEITO_MS = 200;

export interface EfeitoAtivo {
  readonly nome: string;
  readonly x: number;
  readonly y: number;
  /** Tempo (ms) desde que começou. */
  tempo: number;
  readonly espelhar: boolean;
  readonly origem: { x: number; y: number };
  readonly duracaoMs: number | undefined;
  /** Ponto de chegada, se o efeito viaja (o ponto (x, y) é a partida). */
  readonly ate?: { x: number; y: number };
  readonly aoTerminar?: () => void;
  readonly voo?: { perfil: PerfilDeProjetil; reduzir: boolean };
  readonly girar?: boolean;
  readonly escala?: number;
  readonly escalaY?: number;
  readonly fator?: number;
  readonly atrasDe?: number;
  readonly frenteDe?: number;
  readonly inimigo?: number;
  readonly entradaMs?: number;
  /** Quando `sair()` foi chamado: tempo (ms) que já passou na saída. */
  saidaT?: number;
  /** O reflexo de luz (ver `reflexo.ts`) a somar por cima do efeito agora, ou null: os cristais da base do Congelado levam a mesma faixa do corpo. */
  banda?: () => Banda | null;
  /** O efeito acabou (sem loop, no último quadro) ou foi parado. */
  terminou: boolean;
  /** Pára agora (para efeitos em loop, como o redemoinho da vitória). */
  parar(): void;
  /** Sai aos poucos (`SAIDA_DO_EFEITO_MS`): encolhe no chão e some, em vez de sumir de uma vez (os cristais ao descongelar). */
  sair(): void;
}

interface Recursos {
  def: DefBibliotecaDeEfeitos;
  imagens: Record<string, Fonte>;
  /** A versão `_hd` (2x) dos efeitos de `EFEITOS_COM_HD`, quando o arquivo existe; a tela a usa quando cada pixel da arte vale 2 ou mais pixels dela. */
  hd: Record<string, Fonte>;
}

/** Efeitos que podem ter o par `_hd` (a mesma folha em 2x): os cristais do Congelado. Sem o arquivo, vale só o normal, sem erro. */
export const EFEITOS_COM_HD: ReadonlySet<string> = new Set(["congelado_p", "congelado_m", "congelado_g"]);

const cache = new Map<string, Promise<Recursos>>();

export function limparCacheDeEfeitos(): void {
  cache.clear();
}

function validar(def: unknown, url: string): DefBibliotecaDeEfeitos {
  const fail = (msg: string): never => {
    throw new Error(`Efeitos inválidos (${url}): ${msg}`);
  };
  const d = def as Partial<DefBibliotecaDeEfeitos> | null;
  if (!d || typeof d !== "object") return fail("o JSON não é um objeto");
  const medidaOk = (f: { largura: number; altura: number } | undefined) => !!f && f.largura > 0 && f.altura > 0;
  if (d.frame !== undefined && !medidaOk(d.frame)) fail("frame.largura e frame.altura são obrigatórios");
  if (!d.efeitos || Object.keys(d.efeitos).length === 0) fail("efeitos é obrigatório");
  for (const [nome, e] of Object.entries(d.efeitos!)) {
    if (!medidaOk(e.frame ?? d.frame)) fail(`o efeito "${nome}" não tem frame (nem o da biblioteca)`);
    if (e.apoio !== undefined && e.apoio !== "pes" && e.apoio !== "centro") fail(`o efeito "${nome}" tem "apoio" inválido (use "pes" ou "centro")`);
    if (typeof e.arquivo !== "string" || !Array.isArray(e.quadros) || e.quadros.length === 0 || !(e.fps > 0) || typeof e.loop !== "boolean") {
      fail(`o efeito "${nome}" está incompleto`);
    }
  }
  return d as DefBibliotecaDeEfeitos;
}

async function carregarRecursos(urlJson: string, deps: DepsDeCarregamento): Promise<Recursos> {
  const def = validar(await deps.json(urlJson), urlJson);
  const pasta = urlJson.slice(0, urlJson.lastIndexOf("/") + 1);
  const imagens: Record<string, Fonte> = {};
  const hd: Record<string, Fonte> = {};
  await Promise.all(Object.entries(def.efeitos).map(async ([nome, e]) => {
    const img = await deps.imagem(pasta + e.arquivo);
    const maior = Math.max(...e.quadros);
    const larg = (e.frame ?? def.frame)!.largura;
    if ((maior + 1) * larg > img.width) {
      throw new Error(`Efeitos inválidos (${urlJson}): "${nome}" usa o quadro ${maior}, mas a folha tem ${Math.floor(img.width / larg)}`);
    }
    imagens[nome] = img;
    if (EFEITOS_COM_HD.has(nome)) {
      try { hd[nome] = await deps.imagem(pasta + e.arquivo.replace(/(\.\w+)$/, "_hd$1")); } catch { /* sem o _hd, fica o normal */ }
    }
  }));
  return { def, imagens, hd };
}

/**
 * Lê o JSON dos efeitos e as folhas (com cache) e devolve uma biblioteca nova, com a lista de efeitos tocando vazia.
 * Os arquivos de imagem ficam ao lado do JSON.
 */
export async function carregarEfeitos(urlJson: string, deps: DepsDeCarregamento = depsDoNavegador): Promise<BibliotecaDeEfeitos> {
  let recursos = cache.get(urlJson);
  if (!recursos) {
    recursos = carregarRecursos(urlJson, deps);
    cache.set(urlJson, recursos);
    recursos.catch(() => cache.delete(urlJson));
  }
  return new BibliotecaDeEfeitos(await recursos);
}

const quadros = (ms: number, fps: number) => Math.floor((ms * fps) / 1000 + 1e-6);

export class BibliotecaDeEfeitos {
  private tocando: EfeitoAtivo[] = [];

  constructor(private recursos: Recursos) {}

  get nomes(): string[] {
    return Object.keys(this.recursos.def.efeitos);
  }

  get frame(): { largura: number; altura: number } {
    return this.recursos.def.frame ?? Object.values(this.recursos.def.efeitos)[0]!.frame!;
  }

  /** Biblioteca no padrão 288 (sem `frame` no topo): cada efeito tem o seu quadro e é desenhado a 1 px por pixel, sem fator de escala. */
  get escalaPropria(): boolean {
    return this.recursos.def.frame === undefined;
  }

  /** Medida do quadro do efeito: a própria (`frame` dentro dele) ou a da biblioteca. */
  frameDe(nome: string): { largura: number; altura: number } {
    return this.recursos.def.efeitos[nome]?.frame ?? this.frame;
  }

  def(nome: string): DefEfeitoDaBiblioteca {
    const e = this.recursos.def.efeitos[nome];
    if (!e) throw new Error(`Efeito desconhecido: ${nome}`);
    return e;
  }

  /** Onde o efeito se apoia no alvo: nos pés ou no centro (padrão). */
  apoioDe(nome: string): "pes" | "centro" {
    return this.recursos.def.efeitos[nome]?.apoio ?? "centro";
  }

  /** Efeitos que estão tocando agora. */
  get ativos(): readonly EfeitoAtivo[] {
    return this.tocando;
  }

  /** Duração (ms) de uma volta do efeito. */
  duracaoMs(nome: string): number {
    const e = this.def(nome);
    return (e.quadros.length / e.fps) * 1000;
  }

  /**
   * Começa o efeito `nome` com o centro do quadro (ou a origem dele) em (`x`, `y`), nas unidades do contexto em que for
   * desenhado. Devolve o efeito, que `parar()` interrompe (útil para o redemoinho em loop).
   */
  tocarEfeito(nome: string, x: number, y: number, opcoes: OpcoesDoEfeito = {}): EfeitoAtivo {
    const def = this.def(nome);
    const f = this.frameDe(nome);
    const efeito: EfeitoAtivo = {
      nome, x, y, tempo: 0, espelhar: opcoes.espelhar ?? false,
      duracaoMs: opcoes.voo && opcoes.ate ? duracaoTotal(opcoes.voo.perfil, { x, y }, opcoes.ate, opcoes.voo.reduzir ?? false) : opcoes.duracaoMs,
      origem: opcoes.origem ?? (this.escalaPropria ? (apoioDoJsonManda(nome, def.apoio) ? (def.apoio === "pes" ? pesDoQuadro(f) : undefined) : ORIGEM_288_POR_EFEITO[nome] ?? (EFEITOS_NOS_PES_288.has(nome) || def.apoio === "pes" ? pesDoQuadro(f) : undefined)) : ORIGEM_POR_EFEITO[nome]) ?? { x: f.largura / 2, y: f.altura / 2 },
      ...(opcoes.ate ? { ate: opcoes.ate } : {}),
      ...(opcoes.voo && opcoes.ate ? { voo: { perfil: opcoes.voo.perfil, reduzir: opcoes.voo.reduzir ?? false } } : {}),
      ...(opcoes.aoTerminar ? { aoTerminar: opcoes.aoTerminar } : {}),
      ...(opcoes.girar ? { girar: true } : {}),
      ...(opcoes.escala !== undefined ? { escala: opcoes.escala } : {}),
      ...(opcoes.escalaY !== undefined ? { escalaY: opcoes.escalaY } : {}),
      ...(opcoes.fator !== undefined && opcoes.fator !== 1 ? { fator: opcoes.fator } : {}),
      ...(opcoes.atrasDe !== undefined ? { atrasDe: opcoes.atrasDe } : {}),
      ...(opcoes.frenteDe !== undefined ? { frenteDe: opcoes.frenteDe } : {}),
      ...(opcoes.inimigo !== undefined ? { inimigo: opcoes.inimigo } : {}),
      ...(opcoes.entradaMs ? { entradaMs: opcoes.entradaMs } : {}),
      terminou: false,
      parar() {
        this.terminou = true;
      },
      sair() {
        if (this.saidaT === undefined) this.saidaT = 0;
      },
    };
    void def;
    this.tocando.push(efeito);
    return efeito;
  }

  private apoioDaFaixa: HTMLCanvasElement | null = null;

  /** Soma (por cima, em "lighter") a faixa de luz recortada pelo quadro do efeito: o contexto já está em coordenadas do efeito (translate e espelho feitos). */
  private somarFaixa(ctx: CanvasRenderingContext2D, e: EfeitoAtivo, img: CanvasImageSource, largura: number, altura: number, k: number, xs: number, ys: number, banda: Banda, f = 1): void {
    if (typeof document === "undefined") return;
    const c = (this.apoioDaFaixa ??= document.createElement("canvas"));
    if (c.width !== largura || c.height !== altura) { c.width = largura; c.height = altura; }
    const g = c.getContext("2d");
    if (!g) return;
    const sx = e.espelhar ? -1 : 1;
    const q = { wx0: xs + sx * (-e.origem.x * k), wy0: ys - e.origem.y * k, k, sx: sx as 1 | -1 };
    faixaRecortadaPor(g, largura, altura, q, banda, (gg) => gg.drawImage(img, this.quadroDe(e) * largura * f, 0, largura * f, altura * f, 0, 0, largura, altura));
    ctx.drawImage(c, 0, 0, largura, altura, -e.origem.x * k, -e.origem.y * k, largura * k, altura * k);
  }

  /** Avança o relógio dos efeitos e tira os que acabaram. */
  atualizar(dtMs: number): void {
    const acabaram: (() => void)[] = [];
    if (dtMs > 0) {
      for (const e of this.tocando) {
        if (e.terminou) continue;
        e.tempo += dtMs;
        if (e.saidaT !== undefined) { e.saidaT += dtMs; if (e.saidaT >= SAIDA_DO_EFEITO_MS) e.terminou = true; }
        const def = this.recursos.def.efeitos[e.nome]!;
        if (e.duracaoMs !== undefined && e.tempo >= e.duracaoMs) e.terminou = true;
        else if (!e.voo && !def.loop && quadros(e.tempo, def.fps) >= def.quadros.length) e.terminou = true;
        if (e.terminou && e.aoTerminar) acabaram.push(e.aoTerminar);
      }
    }
    this.tocando = this.tocando.filter((e) => !e.terminou);
    for (const f of acabaram) f(); // depois do filtro: o callback pode tocar efeitos novos (o impacto do frasco)
  }

  /** Quadro (da folha) de um efeito agora. */
  quadroDe(e: EfeitoAtivo): number {
    const def = this.recursos.def.efeitos[e.nome]!;
    const n = quadros(e.tempo, def.fps);
    return def.quadros[def.loop || e.voo ? n % def.quadros.length : Math.min(n, def.quadros.length - 1)]!;
  }

  /** Para todos os efeitos (ao trocar de combate). */
  limpar(): void {
    this.tocando = [];
  }

  /** Um projétil com física: rastro (cópias que somem), depois o corpo, com a escala da carga, o esticar e o giro do instante. */
  private desenharProjetil(ctx: CanvasRenderingContext2D, e: EfeitoAtivo, k: number, snap: (v: number) => number, _px: number): void {
    const v = e.voo!;
    const de = { x: e.x, y: e.y }, ate = e.ate!;
    const img = this.recursos.imagens[e.nome]!;
    const { largura, altura } = this.frameDe(e.nome);
    const quadro = this.quadroDe(e) * largura;
    const um = (pos: { x: number; y: number }, ang: number, sx: number, sy: number, alfa: number) => {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(1, alfa);
      ctx.translate(snap(pos.x), snap(pos.y));
      ctx.rotate(ang);
      if (e.espelhar) ctx.scale(-1, 1);
      ctx.scale(sx, sy);
      ctx.drawImage(img, quadro, 0, largura, altura, -e.origem.x * k, -e.origem.y * k, largura * k, altura * k);
      ctx.restore();
    };
    const est = estadoDoProjetil(v.perfil, de, ate, e.tempo, v.reduzir);
    if (est.fase === "voo" || est.fase === "carga") {
      for (const r of pontosDoRastroFisico(v.perfil, de, ate, e.tempo, v.reduzir)) um(r.pos, est.angulo, est.escala * (0.9 - 0.4 * r.k), est.escala * (0.9 - 0.4 * r.k), 0.55 * (1 - r.k));
    }
    um(est.pos, est.angulo, est.escala * est.estica, est.escala, 1);
    if (est.brilho > 1) um(est.pos, est.angulo, est.escala * est.estica, est.escala, est.brilho - 1); // brilho extra: soma luz de novo
    else if (est.fase === "carga") um(est.pos, est.angulo, est.escala * 1.25, est.escala * 1.25, 0.35 * est.u); // a carga brilha mais a cada instante
  }

  /**
   * Desenha os efeitos que estão tocando, somando luz ("lighter"), sem suavização.
   * `escala`: pixels internos por pixel do efeito (inteiro). `pixelsPorUnidade`: pixels internos por unidade do contexto.
   * `camada`: `"frente"` (o padrão) desenha todos os efeitos, menos os de `EFEITOS_POR_TRAS`; `"tras"` desenha só esses
   * (o jogo os desenha antes do sprite do herói).
   */
  desenhar(
    ctx: CanvasRenderingContext2D, escala = 1, pixelsPorUnidade = 1, camada: Camada = "frente",
    opcoes: { /** aceita escala fracionada (a tela escolhe a que dá pixels de tela inteiros) */ livre?: boolean; /** pixels físicos por pixel interno */ pixelFisico?: number; /** só os efeitos que vão atrás do sprite deste aliado (os demais ficam de fora) */ atrasDe?: number; /** só os que vão na frente do sprite deste aliado */ frenteDe?: number; /** só os que ficam junto deste inimigo (logo depois do sprite dele) */ inimigo?: number } = {},
  ): void {
    if (opcoes.livre ? !(escala > 0) : !Number.isInteger(escala) || escala < 1) throw new Error(`A escala dos efeitos deve ser um inteiro >= 1 (veio ${escala})`);
    const fis = opcoes.pixelFisico ?? 1;
    const snap = (v: number) => Math.round(v * pixelsPorUnidade * fis) / (pixelsPorUnidade * fis);
    for (const e of this.tocando) {
      const doAliado = e.atrasDe !== undefined || e.frenteDe !== undefined;
      if (opcoes.inimigo !== undefined ? e.inimigo !== opcoes.inimigo : e.inimigo !== undefined) continue; // o efeito de um inimigo só sai na vez dele
      if (opcoes.atrasDe !== undefined || opcoes.frenteDe !== undefined ? e.atrasDe !== opcoes.atrasDe || e.frenteDe !== opcoes.frenteDe : doAliado) continue;
      if (!doAliado && camadaDoEfeito(e.nome) !== camada) continue;
      const k = ((e.escala ?? escala) * (e.fator ?? 1)) / pixelsPorUnidade;
      const { largura, altura } = this.frameDe(e.nome);
      const normal = this.recursos.imagens[e.nome]!;
      const hdImg = this.recursos.hd[e.nome];
      // A versão _hd (2x) quando a tela dá 2 ou mais pixels por pixel da arte; `f` é quantos pixels dela valem 1 da original.
      const usaHd = hdImg !== undefined && k * pixelsPorUnidade * (opcoes.pixelFisico ?? 1) >= 1.5;
      const img = usaHd ? hdImg : normal;
      const f = usaHd ? Math.max(1, Math.round(hdImg.width / normal.width)) : 1;
      if (e.voo && e.ate) { this.desenharProjetil(ctx, e, k, snap, pixelsPorUnidade * fis); continue; }
      ctx.save();
      // Nítido (vizinho mais próximo) quando cada pixel do efeito cai em pixels de tela inteiros (a escala 1 continua 1:1); numa escala fracionária
      // (o efeito escalado pelo corpo de quem recebe), suavizado, sem pixels tortos.
      const emTela = k * pixelsPorUnidade * fis;
      ctx.imageSmoothingEnabled = Math.abs(emTela - Math.round(emTela)) > 0.02;
      if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = "high";
      ctx.globalCompositeOperation = "lighter";
      // Um efeito que viaja anda do ponto de partida ao de chegada na duração de uma volta (sempre em pixel inteiro).
      const andou = e.ate ? Math.min(1, e.tempo / this.duracaoMs(e.nome)) : 0;
      ctx.translate(snap(e.ate ? e.x + (e.ate.x - e.x) * andou : e.x), snap(e.ate ? e.y + (e.ate.y - e.y) * andou : e.y));
      if (e.girar && e.ate) ctx.rotate(Math.atan2(e.ate.y - e.y, e.ate.x - e.x));
      if (e.espelhar) ctx.scale(-1, 1);
      // Entrando (cresce do chão) ou saindo (encolhe e some): a altura anda de 0 a 1 em torno dos pés, e a saída também apaga.
      const entrando = e.entradaMs ? Math.min(1, e.tempo / e.entradaMs) : 1;
      const saindo = e.saidaT !== undefined ? 1 - Math.min(1, e.saidaT / SAIDA_DO_EFEITO_MS) : 1;
      const crescimento = Math.max(0.001, (1 - (1 - entrando) ** 2) * saindo * saindo);
      if (saindo < 1) ctx.globalAlpha = saindo;
      const mexendo = crescimento < 0.999;
      const ky = k * (e.escalaY ?? 1) * crescimento;
      const px = pixelsPorUnidade * fis; // pixels de tela por unidade: a altura esticada cai em pixels inteiros
      const topo = Math.round(-e.origem.y * ky * px) / px, alto = Math.max(1 / px, Math.round(altura * ky * px) / px);
      const esticado = !!e.escalaY || mexendo;
      ctx.drawImage(img, this.quadroDe(e) * largura * f, 0, largura * f, altura * f, -e.origem.x * k, esticado ? topo : -e.origem.y * k, largura * k, esticado ? alto : altura * k);
      const banda = e.banda?.();
      if (banda && !esticado) this.somarFaixa(ctx, e, img, largura, altura, k, snap(e.x), snap(e.y), banda, f);
      ctx.restore();
    }
  }
}

/** Os cristais de gelo na base do inimigo Congelado, pelo tamanho do corpo: até 150 px de altura = p, 151–260 = m, acima de 260 e chefes = g. */
export function nomeDoGelo(altura: number, chefe: boolean): "congelado_p" | "congelado_m" | "congelado_g" {
  if (chefe || altura > 260) return "congelado_g";
  return altura > 150 ? "congelado_m" : "congelado_p";
}
