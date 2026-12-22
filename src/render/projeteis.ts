// Física dos projéteis: carga (antecipação), lançamento com aceleração (posição = t^curva), rastro e esticar proporcionais à velocidade.
// Os perfis vêm de data/projeteis.json (um por tipo de projétil); aqui só há contas, sem desenho: quem desenha pergunta o estado em cada instante.
import dados from "../../data/projeteis.json";

export interface Ponto { x: number; y: number }

export interface PerfilDeProjetil {
  /** Carga: o efeito cresce e brilha na mão (ms). */
  cargaMs: number;
  /** Voo (ms) de `vooMinMs` (perto) a `vooMaxMs` (a `distanciaMaxima` unidades ou mais). */
  vooMinMs: number;
  vooMaxMs: number;
  distanciaMaxima?: number;
  /** Posição = t^curva (1 = constante; >1 sai devagar e acelera; chega na velocidade máxima). */
  curva: number;
  /** Altura do arco para cima (unidades), em parábola; some na chegada. */
  arco?: number;
  /** Ondulação vertical (amplitude em unidades) que some ao acelerar. */
  onda?: { amp: number; ciclos: number };
  /** Espiral em torno da reta (amplitude em unidades), acelerando no final. */
  espiral?: { amp: number; voltas: number };
  /** "seguir": aponta para onde vai; "rodar": gira `giroVoltas` voltas no voo; "fixo": sem giro. */
  giro?: "seguir" | "rodar" | "fixo";
  giroVoltas?: number;
  /** Esticar na direção do movimento (fração, vezes a velocidade). */
  estica?: number;
  rastro?: { max: number; espaco: number };
  /** Rastro com brasas / cristais (liga as partículas do desenho simples). */
  brasas?: number;
  cristais?: number;
  /** Tamanho inicial da carga (fração do tamanho final) e brilho extra. */
  cargaEscala?: number;
  brilho?: number;
  /** Sem voo: o efeito liga direto no alvo e tremula por `tremulaMs` (o raio). */
  instantaneo?: boolean;
  tremulaMs?: number;
  tremulaQuadros?: number;
}

export interface DadosDeProjeteis {
  perfis: Record<string, PerfilDeProjetil>;
  projeteis: Record<string, string>;
  tipoDeDano: Record<string, string>;
  reduzirMovimento: { fatorDoVoo: number };
}

export const PROJETEIS = dados as unknown as DadosDeProjeteis;

/** O perfil do projétil de arte `nome` (ex.: "projetil_fogo"), ou undefined se não tem. */
export function perfilDoProjetil(nome: string): PerfilDeProjetil | undefined {
  const p = PROJETEIS.projeteis[nome];
  return p ? PROJETEIS.perfis[p] : undefined;
}

/** O perfil de um ataque à distância pelo tipo do golpe (fogo, gelo, raio, sombra...). */
export function perfilDoTipo(tipo: string): PerfilDeProjetil | undefined {
  const p = PROJETEIS.tipoDeDano[tipo];
  return p ? PROJETEIS.perfis[p] : undefined;
}

const dist = (a: Ponto, b: Ponto) => Math.hypot(b.x - a.x, b.y - a.y);

/** Duração do voo (ms), de 350 a 550 conforme a distância (menor com "reduzir movimento"). */
export function duracaoDoVoo(perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, reduzir = false): number {
  if (perfil.instantaneo) return perfil.tremulaMs ?? 100;
  const k = Math.min(1, dist(de, ate) / (perfil.distanciaMaxima ?? 260));
  const ms = perfil.vooMinMs + (perfil.vooMaxMs - perfil.vooMinMs) * k;
  return Math.round(reduzir ? ms * PROJETEIS.reduzirMovimento.fatorDoVoo : ms);
}

/** Carga + voo: do instante em que o efeito aparece na mão até o contato com o alvo (é quando o dano é aplicado). */
export function duracaoTotal(perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, reduzir = false): number {
  return perfil.cargaMs + duracaoDoVoo(perfil, de, ate, reduzir);
}

/** Progresso na trajetória (0..1) no instante `u` (0..1) do voo: u^curva. */
export const progresso = (perfil: PerfilDeProjetil, u: number): number => Math.pow(Math.min(1, Math.max(0, u)), perfil.curva);

/** Velocidade relativa (0..1) no instante `u` do voo: a derivada de u^curva, normalizada pelo máximo (que é na chegada). */
export function velocidade(perfil: PerfilDeProjetil, u: number): number {
  const c = perfil.curva;
  if (c <= 1) return 1;
  return Math.pow(Math.min(1, Math.max(0, u)), c - 1);
}

/** Onde o projétil está no instante `u` do voo: a reta com aceleração, mais o arco, a ondulação e a espiral (que somem na chegada). */
export function posicaoNoVoo(perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, u: number, reduzir = false): Ponto {
  const uu = Math.min(1, Math.max(0, u));
  const p = progresso(perfil, uu);
  const dx = ate.x - de.x, dy = ate.y - de.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d; // normal à reta
  let x = de.x + dx * p, y = de.y + dy * p;
  const escalaD = Math.min(1, d / (perfil.distanciaMaxima ?? 260));
  if (perfil.arco) y -= perfil.arco * escalaD * 4 * uu * (1 - uu);
  if (!reduzir) {
    const resto = 1 - p; // a ondulação e a espiral somem ao acelerar
    if (perfil.onda) { const o = perfil.onda.amp * Math.sin(2 * Math.PI * perfil.onda.ciclos * uu) * resto; x += nx * o; y += ny * o; }
    if (perfil.espiral) {
      const th = 2 * Math.PI * perfil.espiral.voltas * uu, r = perfil.espiral.amp * resto;
      x += nx * r * Math.sin(th) + (dx / d) * r * 0.5 * (Math.cos(th) - 1);
      y += ny * r * Math.sin(th) + (dy / d) * r * 0.5 * (Math.cos(th) - 1);
    }
  }
  return { x, y };
}

/** Ângulo (rad) do sprite: para onde ele vai (seguir), girando no ar (rodar) ou parado (fixo). */
export function anguloNoVoo(perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, u: number, reduzir = false): number {
  if (perfil.giro === "fixo") return 0;
  if (perfil.giro === "rodar") return 2 * Math.PI * (perfil.giroVoltas ?? 2) * Math.min(1, Math.max(0, u));
  const e = 0.02;
  const a = posicaoNoVoo(perfil, de, ate, Math.max(0, u - e), reduzir), b = posicaoNoVoo(perfil, de, ate, Math.min(1, u + e), reduzir);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export type FaseDoProjetil = "carga" | "voo" | "fim";

export interface EstadoDoProjetil {
  fase: FaseDoProjetil;
  pos: Ponto;
  angulo: number;
  /** Escala (carga: cresce da `cargaEscala` a 1) e esticar na direção do movimento (>= 1). */
  escala: number;
  estica: number;
  /** 0..1: velocidade relativa (rastro e faíscas crescem com ela). */
  velocidade: number;
  brilho: number;
  /** Progresso do voo (0..1) e, na carga, da carga (0..1). */
  u: number;
}

/** O estado do projétil `tMs` depois de aparecer na mão (carga e depois voo); chega em `ate` exatamente em `duracaoTotal`. */
export function estadoDoProjetil(perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, tMs: number, reduzir = false): EstadoDoProjetil {
  const carga = perfil.cargaMs;
  if (tMs < carga) {
    const c = carga > 0 ? Math.max(0, tMs) / carga : 1;
    const e = perfil.cargaEscala ?? 0.4;
    const crescer = 1 - Math.pow(1 - c, 2); // ease-out: cresce rápido e acomoda
    return { fase: "carga", pos: { ...de }, angulo: anguloNoVoo(perfil, de, ate, 0, reduzir), escala: e + (1 - e) * crescer, estica: 1, velocidade: 0, brilho: (perfil.brilho ?? 1) * (0.5 + 0.5 * c), u: c };
  }
  const voo = duracaoDoVoo(perfil, de, ate, reduzir);
  if (perfil.instantaneo) {
    const fim = tMs - carga >= voo;
    return { fase: fim ? "fim" : "voo", pos: { ...ate }, angulo: 0, escala: 1, estica: 1, velocidade: 1, brilho: perfil.brilho ?? 1, u: fim ? 1 : (tMs - carga) / Math.max(1, voo) };
  }
  const u = voo > 0 ? Math.min(1, (tMs - carga) / voo) : 1;
  const v = velocidade(perfil, u);
  return {
    fase: tMs - carga >= voo ? "fim" : "voo", pos: posicaoNoVoo(perfil, de, ate, u, reduzir), angulo: anguloNoVoo(perfil, de, ate, u, reduzir),
    escala: 1, estica: reduzir || perfil.giro === "rodar" ? 1 : 1 + (perfil.estica ?? 0) * v, velocidade: v, brilho: perfil.brilho ?? 1, u,
  };
}

/** Os pontos do rastro (do mais perto da cabeça ao mais longe): mais longo quanto mais rápido; vazio na carga. */
export function pontosDoRastroFisico(perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, tMs: number, reduzir = false): { pos: Ponto; k: number }[] {
  const r = perfil.rastro;
  const e = estadoDoProjetil(perfil, de, ate, tMs, reduzir);
  if (!r || e.fase === "carga" || perfil.instantaneo) return [];
  const n = Math.round(e.velocidade * r.max);
  const out: { pos: Ponto; k: number }[] = [];
  for (let k = 1; k <= n; k++) {
    const u = e.u - k * r.espaco * (0.4 + e.velocidade);
    if (u < 0) break;
    out.push({ pos: posicaoNoVoo(perfil, de, ate, u, reduzir), k: k / (n + 1) });
  }
  return out;
}

/** O mesmo perfil com o voo fixado em `vooMs` (depois do fator de "reduzir movimento"): vários projéteis de uma salva chegam juntos, cada um na sua trajetória. */
export function perfilComVoo(perfil: PerfilDeProjetil, vooMs: number, reduzir = false): PerfilDeProjetil {
  const ms = reduzir ? vooMs / PROJETEIS.reduzirMovimento.fatorDoVoo : vooMs;
  return { ...perfil, vooMinMs: ms, vooMaxMs: ms, ...(perfil.instantaneo ? { tremulaMs: vooMs } : {}) };
}

/** Quanto leva, da carga ao contato, o projétil `perfil` de `de` até o alvo mais distante de `alvos` (o dano espera por isso). */
export function tempoAteOContato(perfil: PerfilDeProjetil, de: Ponto, alvos: Ponto[], reduzir = false): number {
  const voo = Math.max(0, ...alvos.map((a) => duracaoDoVoo(perfil, de, a, reduzir)));
  return perfil.cargaMs + voo;
}
