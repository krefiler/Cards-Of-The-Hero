// Catálogo dos sprites animados: um nome por personagem/arte, com os caminhos dos JSON. Trocar a arte de um personagem
// para uma versão nova (v4...) é mudar uma linha aqui; os dados dos personagens só citam o nome (`spriteAnimado`).

export interface CaminhosDoSprite {
  /** Corpo visível do herói parado: extensão à esquerda e à direita da âncora e altura, em pixels da folha (a caixa de hover e de dica). */
  corpoPx?: readonly [number, number, number];
  /** JSON da folha do herói (a imagem tem o mesmo nome, com .png, na mesma pasta). */
  folha: string;
  /** JSON dos efeitos visuais (corte, impacto, redemoinho, estocada). */
  efeitos?: string;
  /** JSON dos retratos (card de seleção, rostos com expressões, ícones). */
  retratos?: string;
  /** Tira de expressões do rosto no HUD de combate (3 quadros neutro/dano/vitória, em pixel art de 48x48). */
  rostoCombate?: string;
  /**
   * Fator (padrão 1) nos efeitos presos ao corpo do herói (auras, escudo, esquiva, fumaça, brilho de habilidade) quando a
   * folha foi desenhada menor que as outras. Projéteis e efeitos no inimigo ficam como estão.
   */
  escalaEfeitos?: number;
  /** A folha não traz a lua da Bruxa: onde estão o JSON (centro por quadro) e a pasta das tiras `lua_<fase>.png`. */
  luaNaMao?: { json: string; pasta: string };
  /** A folha não traz a fumaça da capa (Assassino): o JSON (ponto por quadro) e a pasta das tiras `sombra_capa_<p|m|g>.png`; desenhada atrás do corpo. */
  sombraNaCapa?: { json: string; pasta: string };
  /** A folha não traz as runas da Carga Arcana (Espadachim Arcano): o JSON (a lâmina por quadro) e a pasta das tiras `runa_1` a `runa_6`. */
  runasNaLamina?: { json: string; pasta: string };
  /** Arquivos de antes, usados se os novos não existirem ou falharem ao carregar. */
  anterior?: { folha?: string; efeitos?: string; escalaEfeitos?: number };
  /**
   * Pixels internos por pixel da folha do herói (padrão: a escala da arte, `ESCALA_BASE` = 2). Uma folha com mais pixels por corpo
   * (a Maga de 224) usa 1: o corpo fica menor na tela e os pés continuam na linha do chão (a âncora da folha é quem manda).
   */
  escalaDesenho?: number;
  /**
   * A animação "habilidade" da folha já traz as chamas desenhadas em volta do corpo (Guerreiro): nela, o reforço não toca a aura
   * nem a fúria do jogo por cima (ficariam duplicadas). Efeitos de outro tipo (um debuff nos inimigos, a armadura) seguem normais.
   */
  habilidadeComAura?: boolean;
  /**
   * Pixels internos por pixel de referência (a folha de 160 do desenho antigo) nos pontos fixos do corpo (mão, escudo, centro da aura, corpo).
   * Sem ele vale `altura do quadro / 160 × escala de desenho`, certo quando o corpo ocupa a mesma fração do quadro que na folha de 160; numa
   * folha redesenhada em que o corpo ocupa mais (o Arcano de 288), é a altura do corpo novo sobre a do antigo, em pixels internos.
   */
  pontosPorPixel?: number;
}

const PASTA_ESPADACHIM = "/assets/sprites/herois/espadachim_arcano/";

const PASTA_BRUXA = "/assets/sprites/herois/bruxa_astral/";

const PASTA_ALQUIMISTA = "/assets/sprites/herois/alquimista_errante/";

const PASTA_GUARDIAO = "/assets/sprites/herois/guardiao_silvestre/";

const PASTA_NECROMANTE = "/assets/sprites/herois/necromante/";

const PASTA_ASSASSINO = "/assets/sprites/herois/assassino/";

export const SPRITES: Record<string, CaminhosDoSprite> = {
  elfa: { corpoPx: [82, 62, 242], folha: "/assets/sprites/herois/elfa/elfa_288_v2.json", escalaDesenho: 1, pontosPorPixel: 2, // corpo de 255 px (o arco incluído)
    efeitos: "/assets/sprites/herois/elfa/efeitos/288/elfa_efeitos_288.json",
    retratos: "/assets/sprites/herois/elfa/retratos/elfa_retratos.json",
    rostoCombate: "/assets/sprites/herois/elfa/retratos/elfa_rosto_expressoes_pixel_48.png" },
  maga: { corpoPx: [108, 102, 257], folha: "/assets/sprites/herois/maga/maga_288_v2.json", escalaDesenho: 1, efeitos: "/assets/sprites/herois/maga/efeitos/288/maga_efeitos_288.json",
    retratos: "/assets/sprites/herois/maga/retratos/maga_retratos.json",
    rostoCombate: "/assets/sprites/herois/maga/retratos/maga_rosto_expressoes_pixel_48.png" },
  guerreiro: { corpoPx: [136, 106, 241], // corpo visível (esquerda, direita e altura a partir da âncora, em pixels da folha)
    folha: "/assets/sprites/herois/guerreiro/guerreiro_288_v3.json",
    escalaDesenho: 1,
    habilidadeComAura: true,
    efeitos: "/assets/sprites/herois/guerreiro/efeitos/288/guerreiro_efeitos_288.json",
    retratos: "/assets/sprites/herois/guerreiro/retratos/guerreiro_retratos.json",
    rostoCombate: "/assets/sprites/herois/guerreiro/retratos/guerreiro_rosto_expressoes_pixel_48.png",
  },
  alquimista_errante: { corpoPx: [82, 85, 208], // corpo visível (esquerda, direita e altura a partir da âncora, em pixels da folha)
    folha: `${PASTA_ALQUIMISTA}alquimista_errante_288_v5.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.08, // corpo de 207 px (o capuz incluído)
    efeitos: `${PASTA_ALQUIMISTA}efeitos/288/alquimista_efeitos_288.json`,
    retratos: `${PASTA_ALQUIMISTA}retratos/alquimista_errante_retratos.json`,
    rostoCombate: `${PASTA_ALQUIMISTA}retratos/alquimista_errante_rosto_expressoes_pixel_48.png`,
  },
  bruxa_astral: { corpoPx: [140, 81, 257], // corpo visível medido na folha v3 (esquerda, direita e altura a partir da âncora; o chapéu incluído, sem a lua)
    folha: `${PASTA_BRUXA}bruxa_astral_288_v3.json`,
    escalaDesenho: 1,
    efeitos: `${PASTA_BRUXA}efeitos/288/bruxa_astral_efeitos_288.json`,
    retratos: `${PASTA_BRUXA}retratos/bruxa_astral_retratos.json`,
    rostoCombate: `${PASTA_BRUXA}retratos/bruxa_astral_rosto_expressoes_pixel_48.png`,
    // A folha v3 vem sem a lua: ela é desenhada na mão, por cima, a partir deste JSON (centro por quadro) e das três tiras de fases.
    luaNaMao: { json: `${PASTA_BRUXA}lua/bruxa_astral_lua.json`, pasta: `${PASTA_BRUXA}lua/` },
    // Enquanto os arquivos novos não existem (ou falham ao carregar), vale o conjunto antigo, sem erro.
    anterior: {
      folha: `${PASTA_BRUXA}bruxa_astral_288_v2.json`,
      efeitos: `${PASTA_BRUXA}efeitos/bruxa_astral_efeitos.json`,
      escalaEfeitos: 0.9, // corpo de 261 px contra os 145 x 2 = 290 da folha antiga (o chapéu incluído): só para a biblioteca antiga de 192
    },
  },
  // Sem retratos nem rostoCombate por enquanto (os campos são opcionais e a interface usa os mesmos fallbacks de antes da arte).
  necromante: { corpoPx: [47, 39, 142], // corpo visível (esquerda, direita e altura a partir da âncora, em pixels da folha)
    folha: `${PASTA_NECROMANTE}necromante_160_v2.json`,
    efeitos: `${PASTA_NECROMANTE}efeitos/necromante_efeitos.json`,
    retratos: `${PASTA_NECROMANTE}retratos/necromante_retratos.json`,
    rostoCombate: `${PASTA_NECROMANTE}retratos/necromante_rosto_expressoes_pixel_48.png`,
  },
  assassino: { corpoPx: [124, 95, 229], // corpo visível no parado da v5 (esquerda, direita e altura a partir da âncora, em pixels da folha)
    folha: `${PASTA_ASSASSINO}assassino_288_v5.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.69, // corpo de 229 px (capuz incluído) na mesma altura de tela de antes (85 pontos × 2)
    efeitos: `${PASTA_ASSASSINO}efeitos/288/assassino_efeitos_288.json`,
    retratos: `${PASTA_ASSASSINO}retratos/assassino_retratos.json`,
    rostoCombate: `${PASTA_ASSASSINO}retratos/assassino_rosto_expressoes_pixel_48.png`,
    sombraNaCapa: { json: `${PASTA_ASSASSINO}sombra/assassino_sombra.json`, pasta: `${PASTA_ASSASSINO}sombra/` },
    // Enquanto a v5 não existe (ou falha ao carregar), vale a folha de antes, sem erro.
    anterior: { folha: `${PASTA_ASSASSINO}assassino_288_v4.json` },
  },
  guardiao_silvestre: { corpoPx: [130, 46, 253], // corpo visível (esquerda, direita e altura a partir da âncora, em pixels da folha)
    folha: `${PASTA_GUARDIAO}guardiao_silvestre_288_v4.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.5, // corpo de 253 px (o chapéu incluído)
    efeitos: `${PASTA_GUARDIAO}efeitos/288/guardiao_efeitos_288.json`,
    retratos: `${PASTA_GUARDIAO}retratos/guardiao_silvestre_retratos.json`,
    rostoCombate: `${PASTA_GUARDIAO}retratos/guardiao_silvestre_rosto_expressoes_pixel_48.png`,
  },
  espadachim_arcano: { corpoPx: [140, 48, 240], // corpo visível (esquerda, direita e altura a partir da âncora, em pixels da folha)
    folha: `${PASTA_ESPADACHIM}espadachim_arcano_288_v12.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.37, // corpo de 240 px sem a espada (cabelo incluído; a lâmina e a guarda não entram na largura nem na altura)
    efeitos: `${PASTA_ESPADACHIM}efeitos/288/espadachim_efeitos_288.json`,
    retratos: `${PASTA_ESPADACHIM}retratos/espadachim_arcano_retratos.json`,
    rostoCombate: `${PASTA_ESPADACHIM}retratos/espadachim_arcano_rosto_expressoes_pixel_48.png`,
    runasNaLamina: { json: `${PASTA_ESPADACHIM}runas/espadachim_arcano_lamina.json`, pasta: `${PASTA_ESPADACHIM}runas/` },
    // Enquanto a v12 não existe (ou falha ao carregar), vale a folha de antes, sem erro.
    anterior: { folha: `${PASTA_ESPADACHIM}espadachim_arcano_288_v11.json` },
  },
};

/** Sprite de um aliado: o JSON da folha (160x160, âncora 80,152) e a altura do corpo parado em pixels do sprite (para pôr a barra de vida acima da cabeça). */
export interface SpriteDeAliado {
  folha: string;
  altura: number;
  /** Largura visível do corpo parado (pixels do sprite): serve para dimensionar os efeitos que cercam o aliado. */
  largura: number;
  /** Pixels internos por pixel da folha, quando ela é de 288 (1 = a 1 px por pixel); sem isso, a escala da arte (as folhas de 160). */
  escalaDesenho?: number;
}

const PASTA_ALIADOS = "/assets/sprites/aliados/";

/** Aliados com arte animada, pelo id do aliado (`allies.json`). Os demais usam as formas simples. */
export const SPRITES_ALIADOS: Record<string, SpriteDeAliado> = {
  esqueleto: { folha: `${PASTA_ALIADOS}esqueleto/aliado_esqueleto_160_v1.json`, altura: 82, largura: 42 },
  "cavaleiro-ossudo": { folha: `${PASTA_ALIADOS}cavaleiro_ossudo/aliado_cavaleiro_ossudo_160_v1.json`, altura: 114, largura: 69 },
  "espirito-do-veu": { folha: `${PASTA_ALIADOS}espirito_do_veu/aliado_espirito_do_veu_160_v1.json`, altura: 104, largura: 53 },
  // Aliados do Guardião (altura e largura do corpo parado, em pixels do sprite).
  // Folhas de 288 (1 px por pixel): altura e largura do corpo parado em pixels do sprite.
  "cogumelo-aliado": { folha: `${PASTA_ALIADOS}cogumelo_aliado/aliado_cogumelo_aliado_288_v3.json`, altura: 98, largura: 109, escalaDesenho: 1 },
  "guardiao-de-musgo": { folha: `${PASTA_ALIADOS}guardiao_de_musgo/aliado_guardiao_de_musgo_288_v3.json`, altura: 151, largura: 118, escalaDesenho: 1 },
  "raiz-espinhosa": { folha: `${PASTA_ALIADOS}raiz_espinhosa/aliado_raiz_espinhosa_288_v3.json`, altura: 115, largura: 180, escalaDesenho: 1 },
};

/**
 * Sprite de um inimigo: a folha (frame e âncora vêm do JSON; as folhas já olham para a esquerda, não se espelha) e o corpo visível
 * parado, em pixels da arte, medido a partir da âncora (os pés): `altura` até o topo, `baixo` até a base (0 para quem pisa no chão;
 * o morcego voa) e `largura`. `escala` é um fator sobre a escala única do jogo e `morteMs` a duração do "morrer" (6 quadros a 8 fps).
 */
export interface SpriteDeInimigo {
  folha: string;
  altura: number;
  baixo: number;
  largura: number;
  escala: number;
  /** Pixels internos por pixel da folha (1 = as folhas de 288/384 a 1 px por pixel); sem isso, a escala única da arte (as de 160). */
  escalaDesenho?: number;
  /** A folha olha para a direita: desenha espelhada, para o inimigo encarar o herói (as folhas de 288/384). */
  espelhar?: true;
  morteMs: number;
  /** Extensão do corpo visível à esquerda e à direita da âncora, em pixels da folha (antes de espelhar). */
  corpoPx?: readonly [number, number];
  /** Sozinho em campo, fica bem à direita da zona dos inimigos (o rei ogro), em vez de no meio dela. */
  aDireita?: true;
  /** A intenção fica à esquerda da cabeça, na altura dela, em vez de na linha fixa do alto (o rei ogro, que quase toca as barras). */
  intencaoAoLado?: true;
  /** Gesto do sprite por ação do inimigo (id da ação em enemies.json → animação da folha); vale mais que o gesto pela intenção. */
  gestos?: Readonly<Record<string, string>>;
  /** JSON dos efeitos visuais do inimigo (o sopro do Vharzul...). */
  efeitos?: string;
  /** Quanto a ação espera (ms) antes de os eventos seguintes (o dano) acontecerem; padrão 480. O sopro espera o fogo chegar. */
  esperaMs?: Readonly<Record<string, number>>;
}

const PASTA_INIMIGOS = "/assets/sprites/inimigos/";

/**
 * Onde o corpo visível (qualquer quadro do "parado") começa e termina, em pixels da folha, à esquerda e à direita da âncora (esq, dir), medido nas
 * folhas _v2. O corpo não é simétrico (espada, cauda, pata de um lado só): a área de clique parte daqui, não do centro do quadro.
 */
const CORPO_PX: Readonly<Record<string, readonly [number, number]>> = {
  aranha: [76, 136],
  arauto_da_tempestade: [99, 100],
  bruxa_do_pantano: [62, 70],
  capitao_esqueleto: [136, 109],
  cavaleiro_caido: [102, 128],
  cavaleiro_de_fogo: [100, 125],
  cavaleiro_negro: [126, 136],
  cultista: [66, 83],
  dragao_do_cume: [183, 184],
  esqueleto: [76, 106],
  gargula: [110, 112],
  goblin: [46, 61],
  golem_de_pedra: [100, 98],
  mago_sombrio: [76, 123],
  morcego: [122, 136],
  ogro: [90, 101],
  ogro_ancestral: [134, 136],
  ogro_brutamontes: [116, 116],
  rato_gigante: [104, 88],
  rei_ogro: [134, 124],
  sacerdote_da_cripta: [90, 115],
  senhor_da_cripta: [108, 109],
  sentinela_do_cume: [90, 80],
  slime_verde: [52, 52],
  zumbi: [48, 77],
};

/** Inimigo com folha de 288 (ou 384, os chefes), desenhada a 1 px por pixel: `escala` 1 = sem ajuste (só o goblin-menor ainda usa 0,85). */
const sp = (pasta: string, altura: number, largura: number, baixo = 0): SpriteDeInimigo =>
  ({ folha: `${PASTA_INIMIGOS}${pasta}/inimigo_${pasta}_v2.json`, altura, baixo, largura, escala: 1, escalaDesenho: 1, espelhar: true, morteMs: 750, corpoPx: CORPO_PX[pasta]! });

const GOBLIN = sp("goblin", 146, 102);

/** Inimigos com arte animada, pelo id do inimigo (`enemies.json`). Os demais continuam como caixas. Medidas: corpo parado, em pixels da arte (a 1 px por pixel). */
export const SPRITES_INIMIGOS: Record<string, SpriteDeInimigo> = {
  "slime-verde": sp("slime_verde", 67, 104),
  morcego: sp("morcego", 204, 200, 80), // voa: a base do corpo fica 80 px acima do chão
  goblin: GOBLIN,
  "goblin-menor": { ...GOBLIN, escala: 0.85 },
  esqueleto: sp("esqueleto", 234, 165),
  cultista: sp("cultista", 230, 116),
  ogro: sp("ogro", 260, 171),
  "capitao-esqueleto": sp("capitao_esqueleto", 250, 204),
  "ogro-brutamontes": sp("ogro_brutamontes", 260, 230),
  "mago-sombrio": sp("mago_sombrio", 266, 168, 16), // já flutua no desenho
  // Ato 2
  "rato-gigante": sp("rato_gigante", 127, 183),
  aranha: sp("aranha", 140, 207),
  zumbi: sp("zumbi", 234, 113),
  "cavaleiro-caido": sp("cavaleiro_caido", 251, 203),
  necromante: sp("sacerdote_da_cripta", 229, 180), // Sacerdote da Cripta
  bruxa: sp("bruxa_do_pantano", 214, 127), // Bruxa do Pântano
  gargula: sp("gargula", 251, 220),
  "cavaleiro-negro": sp("cavaleiro_negro", 264, 244),
  "golem-de-pedra": sp("golem_de_pedra", 262, 195),
  "senhor-da-cripta": { ...sp("senhor_da_cripta", 302, 207), morteMs: 1000, aDireita: true, intencaoAoLado: true }, // chefe: quadro de 384
  // Ato 3
  "cavaleiro-de-fogo": sp("cavaleiro_de_fogo", 253, 210),
  "mago-das-tempestades": sp("arauto_da_tempestade", 259, 174), // Arauto da Tempestade
  "ogro-ancestral": sp("ogro_ancestral", 262, 270),
  "guardiao-do-cume": sp("sentinela_do_cume", 262, 167), // Sentinela do Cume
  "dragao-do-cume": {
    ...sp("dragao_do_cume", 341, 357), morteMs: 1000, aDireita: true, intencaoAoLado: true, // Vharzul (chefe: quadro de 384)
    gestos: { garra: "atacar", rajada: "atacar", sopro: "sopro", "sopro-infernal": "sopro", "furia-do-dragao": "rugido", escamas: "parado" },
    efeitos: `${PASTA_INIMIGOS}dragao_do_cume/efeitos/vharzul_efeitos.json`,
    esperaMs: { sopro: 1000, "sopro-infernal": 1000, "furia-do-dragao": 800 },
  },
  "rei-ogro": { ...sp("rei_ogro", 309, 237), morteMs: 1000, aDireita: true, intencaoAoLado: true }, // chefe: quadro de 384
};

/** Caminhos do sprite `nome` (o campo `spriteAnimado` do personagem), ou undefined se não existe no catálogo. */
export function caminhosDoSprite(nome: string | undefined): CaminhosDoSprite | undefined {
  return nome === undefined ? undefined : SPRITES[nome];
}

/** Os endereços de antes (a folha e os efeitos antigos) dos que o catálogo trocou por arquivos novos: `url` → o anterior. */
export function alternativaDe(url: string | undefined): string | undefined {
  if (!url) return undefined;
  for (const c of Object.values(SPRITES)) {
    if (c.folha === url) return c.anterior?.folha;
    if (c.efeitos === url) return c.anterior?.efeitos;
  }
  return undefined;
}

/** Carrega `url`; se falhar e o catálogo tiver o arquivo de antes, carrega esse (o erro só aparece se os dois falharem). */
export async function carregarComAlternativa<T>(url: string, carregar: (u: string) => Promise<T>): Promise<T> {
  try {
    return await carregar(url);
  } catch (e) {
    const alt = alternativaDe(url);
    if (!alt) throw e;
    return carregar(alt);
  }
}
