// Catálogo dos sprites animados: um nome por personagem/arte, com os caminhos dos JSON. Trocar a arte de um personagem
// para uma versão nova (v4...) é mudar uma linha aqui; os dados dos personagens só citam o nome (`spriteAnimado`).

export interface CaminhosDoSprite {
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
  elfa: { folha: "/assets/sprites/herois/elfa/elfa_288_v2.json", escalaDesenho: 1, pontosPorPixel: 2, // corpo de 255 px (o arco incluído)
    efeitos: "/assets/sprites/herois/elfa/efeitos/288/elfa_efeitos_288.json",
    retratos: "/assets/sprites/herois/elfa/retratos/elfa_retratos.json",
    rostoCombate: "/assets/sprites/herois/elfa/retratos/elfa_rosto_expressoes_pixel_48.png" },
  maga: { folha: "/assets/sprites/herois/maga/maga_288_v2.json", escalaDesenho: 1, efeitos: "/assets/sprites/herois/maga/efeitos/288/maga_efeitos_288.json",
    retratos: "/assets/sprites/herois/maga/retratos/maga_retratos.json",
    rostoCombate: "/assets/sprites/herois/maga/retratos/maga_rosto_expressoes_pixel_48.png" },
  guerreiro: {
    folha: "/assets/sprites/herois/guerreiro/guerreiro_288_v3.json",
    escalaDesenho: 1,
    habilidadeComAura: true,
    efeitos: "/assets/sprites/herois/guerreiro/efeitos/288/guerreiro_efeitos_288.json",
    retratos: "/assets/sprites/herois/guerreiro/retratos/guerreiro_retratos.json",
    rostoCombate: "/assets/sprites/herois/guerreiro/retratos/guerreiro_rosto_expressoes_pixel_48.png",
  },
  alquimista_errante: {
    folha: `${PASTA_ALQUIMISTA}alquimista_errante_288_v5.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.08, // corpo de 207 px (o capuz incluído)
    efeitos: `${PASTA_ALQUIMISTA}efeitos/288/alquimista_efeitos_288.json`,
    retratos: `${PASTA_ALQUIMISTA}retratos/alquimista_errante_retratos.json`,
    rostoCombate: `${PASTA_ALQUIMISTA}retratos/alquimista_errante_rosto_expressoes_pixel_48.png`,
  },
  bruxa_astral: {
    folha: `${PASTA_BRUXA}bruxa_astral_288_v2.json`,
    escalaDesenho: 1,
    escalaEfeitos: 0.9, // corpo de 261 px contra os 145 x 2 = 290 da folha antiga (o chapéu incluído)
    efeitos: `${PASTA_BRUXA}efeitos/bruxa_astral_efeitos.json`,
    retratos: `${PASTA_BRUXA}retratos/bruxa_astral_retratos.json`,
    rostoCombate: `${PASTA_BRUXA}retratos/bruxa_astral_rosto_expressoes_pixel_48.png`,
  },
  // Sem retratos nem rostoCombate por enquanto (os campos são opcionais e a interface usa os mesmos fallbacks de antes da arte).
  necromante: {
    folha: `${PASTA_NECROMANTE}necromante_160_v2.json`,
    efeitos: `${PASTA_NECROMANTE}efeitos/necromante_efeitos.json`,
    retratos: `${PASTA_NECROMANTE}retratos/necromante_retratos.json`,
    rostoCombate: `${PASTA_NECROMANTE}retratos/necromante_rosto_expressoes_pixel_48.png`,
  },
  assassino: {
    folha: `${PASTA_ASSASSINO}assassino_288_v4.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.34, // corpo de 199 px (guarda agachada) contra os 85 x 2 da folha antiga
    efeitos: `${PASTA_ASSASSINO}efeitos/288/assassino_efeitos_288.json`,
    retratos: `${PASTA_ASSASSINO}retratos/assassino_retratos.json`,
    rostoCombate: `${PASTA_ASSASSINO}retratos/assassino_rosto_expressoes_pixel_48.png`,
  },
  guardiao_silvestre: {
    folha: `${PASTA_GUARDIAO}guardiao_silvestre_288_v4.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.5, // corpo de 253 px (o chapéu incluído)
    efeitos: `${PASTA_GUARDIAO}efeitos/288/guardiao_efeitos_288.json`,
    retratos: `${PASTA_GUARDIAO}retratos/guardiao_silvestre_retratos.json`,
    rostoCombate: `${PASTA_GUARDIAO}retratos/guardiao_silvestre_rosto_expressoes_pixel_48.png`,
  },
  espadachim_arcano: {
    folha: `${PASTA_ESPADACHIM}espadachim_arcano_288_v11.json`,
    escalaDesenho: 1,
    pontosPorPixel: 2.37,
    efeitos: `${PASTA_ESPADACHIM}efeitos/288/espadachim_efeitos_288.json`,
    retratos: `${PASTA_ESPADACHIM}retratos/espadachim_arcano_retratos.json`,
    rostoCombate: `${PASTA_ESPADACHIM}retratos/espadachim_arcano_rosto_expressoes_pixel_48.png`,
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
  morteMs: number;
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

const GOBLIN: SpriteDeInimigo = { folha: `${PASTA_INIMIGOS}goblin/inimigo_goblin_v1.json`, altura: 76, baixo: 0, largura: 53, escala: 1, morteMs: 750 };

const sp = (pasta: string, altura: number, largura: number, baixo = 0): SpriteDeInimigo =>
  ({ folha: `${PASTA_INIMIGOS}${pasta}/inimigo_${pasta}_v1.json`, altura, baixo, largura, escala: 1, morteMs: 750 });

/** Inimigos com arte animada, pelo id do inimigo (`enemies.json`). Os demais continuam como caixas. Medidas: corpo parado, em pixels da arte. */
export const SPRITES_INIMIGOS: Record<string, SpriteDeInimigo> = {
  "slime-verde": { folha: `${PASTA_INIMIGOS}slime_verde/inimigo_slime_verde_v1.json`, altura: 34, baixo: 0, largura: 49, escala: 1, morteMs: 750 },
  morcego: { folha: `${PASTA_INIMIGOS}morcego/inimigo_morcego_v1.json`, altura: 82, baixo: 40, largura: 50, escala: 1, morteMs: 750 },
  goblin: GOBLIN,
  "goblin-menor": { ...GOBLIN, escala: 0.85 },
  esqueleto: sp("esqueleto", 124, 86),
  cultista: sp("cultista", 117, 74),
  ogro: { ...sp("ogro", 158, 106), escala: 0.9 }, // reduzidos o mínimo para a cabeça ficar abaixo da linha da intenção
  "capitao-esqueleto": sp("capitao_esqueleto", 126, 125),
  "ogro-brutamontes": { ...sp("ogro_brutamontes", 182, 156), escala: 0.78 }, // reduzido o mínimo para a intenção caber acima da cabeça
  "mago-sombrio": sp("mago_sombrio", 132, 97, 7), // já flutua no desenho
  // Ato 2 (medidas: corpo parado, em pixels da arte). Os de 229 px reduzidos para a intenção caber acima da cabeça.
  "rato-gigante": sp("rato_gigante", 69, 95),
  aranha: { ...sp("aranha", 56, 100), escala: 1.3 }, // ficou pequena
  zumbi: sp("zumbi", 118, 60),
  "cavaleiro-caido": sp("cavaleiro_caido", 128, 121),
  necromante: sp("sacerdote_da_cripta", 115, 91), // Sacerdote da Cripta
  bruxa: sp("bruxa_do_pantano", 104, 62), // Bruxa do Pântano
  gargula: { ...sp("gargula", 139, 123), escala: 0.95 },
  "cavaleiro-negro": { ...sp("cavaleiro_negro", 151, 164), escala: 0.9 },
  "golem-de-pedra": { ...sp("golem_de_pedra", 166, 120), escala: 0.82 },
  "senhor-da-cripta": { ...sp("senhor_da_cripta", 186, 137), escala: 0.8, morteMs: 1000, aDireita: true, intencaoAoLado: true }, // magro: com 0.7 ficava quase do tamanho do herói
  // Ato 3 (corpo parado, em pixels da arte). Os grandes reduzidos para a intenção caber acima da cabeça.
  "cavaleiro-de-fogo": sp("cavaleiro_de_fogo", 132, 118),
  "mago-das-tempestades": sp("arauto_da_tempestade", 135, 105), // Arauto da Tempestade
  "ogro-ancestral": { ...sp("ogro_ancestral", 167, 186), escala: 0.8 },
  "guardiao-do-cume": { ...sp("sentinela_do_cume", 169, 106), escala: 0.8 }, // Sentinela do Cume
  "dragao-do-cume": {
    ...sp("dragao_do_cume", 197, 211), escala: 0.85, morteMs: 1000, aDireita: true, intencaoAoLado: true, // Vharzul
    gestos: { garra: "atacar", rajada: "atacar", sopro: "sopro", "sopro-infernal": "sopro", "furia-do-dragao": "rugido", escamas: "parado" },
    efeitos: `${PASTA_INIMIGOS}dragao_do_cume/efeitos/vharzul_efeitos.json`,
    esperaMs: { sopro: 1000, "sopro-infernal": 1000, "furia-do-dragao": 800 },
  },
  "rei-ogro": { ...sp("rei_ogro", 218, 176), escala: 0.7, morteMs: 1000, aDireita: true, intencaoAoLado: true }, // 8 quadros a 8 fps; reduzido o mínimo para caber na tela
};

/** Caminhos do sprite `nome` (o campo `spriteAnimado` do personagem), ou undefined se não existe no catálogo. */
export function caminhosDoSprite(nome: string | undefined): CaminhosDoSprite | undefined {
  return nome === undefined ? undefined : SPRITES[nome];
}
