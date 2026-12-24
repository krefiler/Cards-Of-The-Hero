// Desenho em canvas, sem suavização. Só lê o Game; nunca altera o estado do jogo.
//
// O canvas tem 960x540 pixels internos, e todo o desenho usa a grade de 480x270 "unidades" (1 unidade = 2 pixels
// internos): `frame()` aplica a transformação que leva a grade ao canvas, qualquer que seja a escala de exibição.
// Texto: fonte pixelada, só nos tamanhos de `typography.ts` (mínimo 16 px internos), sempre com sombra escura de
// 1 pixel interno e em posições de pixel interno inteiro.
import { personagemLiberado } from "./liberacao";
import { CORES_DA_LUA, LUA_PX, destacarFases, dicaDaLua, faseBate, faseDaLinha, partirMarcas, pixelsDaLua, trechosDaLinha, volatilAtivo } from "./lua";
import {
  STATUSES, nomeDoHeroi, type TalentDef, availableRooms, characterXp, levelFromXp, levelProgress, talentLevel, talentPoints, talentsOf, treeBlock, treeOf, talentState, workshopLevel, workshopMaxLevel, workshopDesligado, potionSlotsOf,  unlockProgress, campfireHealAmount, campfireHealRate, cardCostFor, currentRoom, relicPending, eventOptionBlocked, removalPrice, shopRemovalsLeft, upgradedId,
  type CardDef, type CardInstance, type CharacterDef, type WorkshopDef, type MapNode, type PotionDef, type RelicDef, type RoomType,
} from "../engine";
import { ROOM_NAMES, type App } from "./app";
import { POTION_KEYS, type Game } from "./game";
import {
  CARD_H, CARD_W, CARD_COMBATE_W, CARD_COMBATE_H, HAND_CARD_W, HAND_CARD_H, BARRA_HEROI, BARRA_INIMIGO_W, CHIPS_Y_HEROI, INTENCAO_Y, CAMP_REST, CAMP_UPGRADE, UPGRADE_CANCEL, UPGRADE_CONFIRM, UPGRADE_SCALE, DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EVENT_CONTINUE, EXHAUST_PILE, GRID,
  H, HERO, MAP_POTION, MAP_RELIC, TREASURE_TAKE, REWARD_RELIC_TAKE, REWARD_POTION, REWARD_RELIC, REWARD_SCALE, REWARD_SKIP, SHOP_LEAVE, SHOP_REMOVE, DECK_CLOSE, APRENDER_BUTTON, REFAZER_BUTTON, REWARD_DECK,
  TREASURE_BUTTON, TREASURE_CHEST, UNIT, W, enemyRect, entityRect, eventOptionRect, gridRect, handRects, maxScrollRows,
  ASC_MINUS, ASC_PLUS, BACK_BUTTON, SANTUARIO_BACK_BUTTON, CONTA_BUTTON, OPCOES_TITLE_BUTTON, OPCOES_COMBAT_BUTTON, OPCOES_ENCERRAR_RUN, OPCOES_RUN_BUTTON, opcSomRect, opcSomBarra, TELA_CHEIA_BUTTON, CONTADOR_FIM, BALANCED_BUTTON, SEED_FIELD, SEED_ICON, ASC_BOX, SELECT_BACK, SELECT_DECK, SELECT_RELIC, SELECT_MECANICA, MENU_HEROI, MENU_FRASE, LOGO_TITULO, LOGO_CANTO, TITULO_HEROI_X, TITULO_HEROI_PES, selectTabRect, feitosSeletorRect, feitosSeletorTelaRect, miniCartaRect, characterTileRect, LIST_VIEW, FALA_BOX, FALA_PULAR, DIARIO_ABAS, DIARIO_VIEW, DIARIO_HEROI_H, DIARIO_BICHO_H, TALENT_VIEW, ARVORE_VIEW, ARVORE_PAINEL, ARV_UTIL, ARV_MOLDURA, ARV_VOLTAR, ARV_PAINEL_PAD, ARV_FAIXA_NOMES_H, ARV_ROW_H, ARV_COL_W, ARV_NUMEROS_X, arvCentroY, barraDeRolagem, LIST_ROW_H, SELECT_DETAIL, SELECT_PAD, SELECT_CARTA_ESCALA, SELECT_PLAY_BUTTON, titleButtonRect, unlockRowRect, nodeCenter, nodeRect, rolagemDoMapa, MAPA_INICIO, MAPA_PLACA, MAPA_LEGENDA, potionChipRect, potionSlotRect, UPGRADE_PAINEL, LISTA_PAINEL, LISTA_VISAO, relicBarRect, RELIC_ROW_MAX, relicCombatRect, rewardCardRect, shopCardRect,
  SANT_ALTAR, SANT_BOCA_Y, SANT_CENTRO_X, SANT_ALTERNAR, SANT_ESCALA, SANT_PAINEL, SANT_PEDESTAL, SANT_VOLTAR, santEmblemaCentro,
  shopPotionRect, shopRelicRect, intentRect, hudDoInimigo, enemyHit, handIndexAt, potionSlotRect as potionSlotRectDebug, allyRect, allyPlace, passoDosAliados, ESCALA_TRAS, enemyPlace, ALLY_FORMA_W, ALLY_FORMA_ESCALA, ESCALA_BASE, alturaDoAliado, fatorDoAliado, CHAO_Y, HERO_CX, STATUS_DY, INDICADOR_Y, OURO_POS, BARRA_Y, BARRA_H, CHIPS_Y, CONTADOR, INTENCAO_H, type AllyPlace, type Lugar, placeTooltip, inside, powerRect, previewRect, POWER_ICON, type Rect,
  HERANCA_SCALE, LOJA_CARTA_SCALE, REWARD_CONTINUE, REWARD_PAINEL, REWARD_TITULO, rewardItemRect, aplicarLayoutDaRecompensa, REWARD_DIVISOR, REWARD_CARTAS_CX, LOJA_CARTAS, LOJA_RELIQUIAS, LOJA_POCOES, EVENT_PAINEL, EVENT_IMAGEM, TREASURE_PAINEL, RESUMO_PAINEL, RESUMO_TITULO, RESUMO_VOLTAR, RESUMO_NOVA,
} from "./layout";
import { maxAscension } from "../engine";
import { emblemaDe, escalaDoFogo, estadoDoEmblema, marcosDoSantuario, totalDoSantuario, type EstadoDoEmblema } from "./santuario";
import { SpriteStore } from "./sprites";
import { tipoDeJogada } from "../render/animacao";
import { corDaFita, corDoTipo, desenharAnelDeExaurir, tingirFaixaDoNome, trocarPaletaDoOrbe } from "../render/tipos-de-carta";
import { EFEITOS_NOS_PES_288, apoioDoJsonManda, nomeDoGelo, TAMANHO_VISIVEL_POR_EFEITO, carregarEfeitos, type BibliotecaDeEfeitos, type EfeitoAtivo } from "../render/efeitos";
import { camadasDoGolpe, somDoTique } from "../audio/sons";
import { volumesDe } from "./opcoes";
import { PROJETIL_DE_ACAO, TIPO_DO_PROJETIL_DO_HEROI, VOO_PADRAO_MS, desenharProjetil, desenharProjetilFisico } from "../render/rastro";
import { duracaoTotal, perfilComVoo, perfilDoProjetil, perfilDoTipo, tempoAteOContato, type PerfilDeProjetil } from "../render/projeteis";
import { FAISCA_MS, desenharFaisca, faiscaDoTipo, type TipoDeDano } from "../render/faiscas";
import { FLASH_ALVO_MS, IMPACTO_POR_PESO, emFlash, recuoDoAlvo, tremorDeTela, type PesoDoGolpe } from "../render/impacto";
import { ArteDaHud } from "../render/hud";
import { FundoAnimado } from "../render/fundo";
import { LUZ_AMBIENTE, ParticulasDeCenario, caminhoDoCenario, escolherCenario, tipoDeCenarioDaLuta, type TipoDeCenario } from "../render/cenario";
import { SPRITES_ALIADOS, SPRITES_INIMIGOS, alternativaDe, caminhosDoSprite, carregarComAlternativa, type SpriteDeInimigo } from "../render/catalogo";
import { atualizarLamina, calcularRunas, carregarRunasDaLamina, desenharRunas, estadoNovoDaLamina, pontoDaLamina, quantidadeDeRunas, sobrecarregada, RUNAS_FORA_DO_COMBATE, type EstadoDaLamina, type MudancaDasRunas, type RunaDesenhada, type RunasDaLamina } from "../render/runas-lamina";
import { carregarSombraDaCapa, desenharSombraDaCapa, nivelDaSombra, type SombraDaCapa } from "../render/sombra-capa";
import {
  ARQUIVOS_DAS_MANCHAS, AURA_H, AURA_W, CORTES_DA_EROSAO, ESCORRE_UNIDADES, criarSorteio, estagioDaErosao, faseDaMancha, gerarAura,
  limiaresDeErosao, manchasDaBatida, type ArquivoDeMancha, type ManchaViva,
} from "../render/vida-baixa";
import { opacidadeDaAura } from "../audio/coracao";
import { FASE_FORA_DO_COMBATE, carregarLuaDaMao, desenharLuaNaMao, type LuaDaMao } from "../render/lua-mao";
import { TEXTO_DE_PRIVACIDADE } from "./conta";
import { carregarRetratos, expressaoAgora, type Retratos } from "../render/retratos";
import { QUADRO_EFEITO, QUADRO_IMPACTO, QUADRO_LANCAMENTO, TREMOR_DANO_PX, carregarSprite, depsDoNavegador, type SpriteAnimado } from "../render/sprites";
import { COR_DO_TRONCO, alternativasDe, caminhoDoSimbolo, corComAlfa, corDoRamo, ehSuporte, estadoVisual, letraDoSimbolo, misturar, simboloDe } from "./arvore";
import { KEYWORD_NAMES, termosDaCarta, termosDoTexto, avisoDeFimDeTurno, cardSummary, intentInfo, novasReliquias, statusNameEm, statusDescEm, semMarcas, statusName, textoDaMelhoria, unlockRewardText } from "./text";
import {
  CHIP_H, CHIP_ICON, GLYPHS, PLAY_FLIGHT_MS, TooltipTimer, destinationOf, layoutChips, powerCounter, powerIcons, statusStyle, iconeDaFonte,
  type CardDestination, type StatusStyle,
} from "./statusicons";
import { bandaNoCorpo, passadaDoReflexo, type Banda } from "../render/reflexo";
import { raiosDoChoque, type PontoPx } from "../render/raios";
import { particulasDeStatus, type Elemento, type Rajada } from "../render/particulas";
import { DISPERSAO_MS, PASTA_DOS_FLOCOS, configDoGelo, flocosDoGelo, type FlocoDesenhado } from "../render/gelo";
import { fadeDaOrbita, orbitasDoMarco, type OrbitaDesenhada } from "../render/orbitas";
import { escalaComOCorpo, fatorDoCorpo } from "../render/escala-corpo";
import { ruido as ruidoDoMapa } from "../render/gelo";
import { AFASTAMENTO_DO_PROP, MEIA_ESTRADA, pedrasDaTrilha, pegadasDaTrilha, pontoDaCurva, propsDoMapa, variacoesDeCombate, type Caixa, type Pedra, type Pegada, type Ponto as PontoDoMapa, type Prop } from "../render/mapa-ato";
import { MARCO, definirMapaNovo, nodeCenterMundo, nodeTrilha, xDoAndar, TESOURO_MEDIDAS, aplicarLayoutDoEvento, restaurarLayoutDoEvento, aplicarLayoutDoTesouro, EVENT_COLUNA } from "./layout";
import { contornoDaImagem, type EstadoDoDestaque } from "./destaque";
import { construirTrelica, comprimento, pontoEm, type Pt as Ponto, type Trelica, type EstadoLigacao } from "./trelica";
import { desenharTitulo, larguraDoTitulo, tamanhoDeTitulo, TAMANHOS_TITULO, type EstiloTitulo, type TamanhoTitulo } from "./titulo";
import { FONTE_DAS_CARTAS, TAMANHO_BASE_DAS_CARTAS, ajustarDescricao, baseDoTexto, ellipsize, fitLine, snapPos, snapSize, wrapLines, type Measure } from "./typography";
import type { TipoDano } from "../engine";
import type { FxColor, FxTarget, ViewAlly, ViewEnemy, ViewEntity } from "./view";

// Paleta de 22 cores; o contorno é um azul quase preto, não preto puro.
// Texto: só tons claros (snow, mist, gold, ice...) sobre fundo escuro; `slate` fica para molduras e peças apagadas.
const C = {
  ink: "#1a1c2c", night: "#29366f", dusk: "#333c57", slate: "#566c86", mist: "#b4cddc", snow: "#f4f4f4",
  red: "#b13e53", coral: "#ef7d57", gold: "#ffcd75", lime: "#a7f070", green: "#38b764", teal: "#257179",
  blue: "#3b5dc9", sky: "#41a6f6", ice: "#73eff7", plum: "#5d275d", rose: "#ff6b81", floor: "#3a3358",
  sky1: "#1d2146", sky2: "#232a5c", sky3: "#2c3a7a",
};
/** O círculo de custo na cor do tipo da carta. */
export function circuloDoTipo(tipo: CardDef["type"]): string {
  const nome = { attack: "ataque", skill: "habilidade", power: "poder", status: "estado", curse: "maldicao" }[tipo];
  return `/assets/hud/combate/circulo_custo_${nome}.png`;
}
const TYPE_NAME: Record<CardDef["type"], string> = { attack: "Ataque", skill: "Habilidade", power: "Poder", status: "Estado", curse: "Maldição" };
const RARITY_NAME: Record<CardDef["rarity"], string> = { basic: "inicial", common: "comum", uncommon: "incomum", rare: "rara" };
const RARITY: Record<CardDef["rarity"], string> = { basic: C.mist, common: C.snow, uncommon: C.sky, rare: C.gold };
const TYPE_COLOR: Record<CardDef["type"], string> = { attack: C.red, skill: C.blue, power: "#a9791f", status: C.slate, curse: C.slate };
const TYPE_LABEL: Record<CardDef["type"], string> = { attack: "ATQ", skill: "HAB", power: "PDR", status: "EST", curse: "MLD" };
/** Carta montada (moldura pronta + ilustração): 132x184 pixels, 1 pixel da arte = 1 pixel interno. */
/** A boca do Vharzul (a ponta do focinho com a cabeça esticada no sopro) em relação à âncora dos pés, em pixels da arte; o corpo, para o rugido. */
const BOCA_DO_DRAGAO_PX = { x: 180, y: 225 };
const CORPO_DO_DRAGAO_PX = 170;
/** O sopro dura 8 quadros; ele sai quando o dragão estica a cabeça (quadro 3 da animação). Comprimento visível do sopro: 380 px. */
const SOPRO_COMECA_MS = 300;
const SOPRO_VISIVEL_PX = 380;
const MONTADA = { w: 132, h: 184, arte: { x: 6, y: 8, w: 120, h: 90 }, orbe: { x: 13, y: 13 }, fita: { y: 96, h: 16, x: 12, w: 108 }, caixa: { x: 10, y: 116, w: 112, h: 58 } };
const MOLDURA_DA_RARIDADE: Record<CardDef["rarity"], string> = { basic: "comum", common: "comum", uncommon: "incomum", rare: "rara" };
/** Quanto a carta montada ocupa na tela, em unidades (cada unidade = 2 pixels internos). */
const LEGADO_W = 60, LEGADO_H = 82;

/** Caminho da ilustração da carta (por id, sem o "+" da versão melhorada), se o personagem tem arte de cartas. */
const PERSONAGENS_COM_ARTE = new Set(["espadachim", "bruxa_astral", "alquimista", "necromante", "guardiao", "assassino", "guerreiro", "mago", "elfa"]);
export function arteDaCarta(def: Pick<CardDef, "id" | "character" | "upgradeOf">): string | undefined {
  if (!def.character || !PERSONAGENS_COM_ARTE.has(def.character)) return undefined;
  return `/assets/cartas/${def.character}/${def.upgradeOf ?? def.id.replace(/\+$/, "")}.png`;
}
export function molduraDaCarta(rarity: CardDef["rarity"], sobreposicao: boolean): string {
  return `/assets/cartas/molduras/moldura_${MOLDURA_DA_RARIDADE[rarity]}${sobreposicao ? "_sobreposicao" : ""}.png`;
}

/**
 * A moldura e a sobreposição da carta com a cor do tipo: o orbe troca de paleta (Ataque vermelho, Habilidade azul, Poder dourado,
 * Maldição e Estado cinza), cartas que exaurem ganham o anel roxo em volta dele e a faixa do nome é tingida ~25% com a cor do tipo.
 * Gerado uma vez por combinação (raridade, cor, exaurir) e guardado; sem canvas (testes), vale a imagem original.
 */
const camadasPorTipo = new Map<string, { moldura: CanvasImageSource; sobre: CanvasImageSource }>();
function camadasDoTipo(def: CardDef, img: { moldura: HTMLImageElement; sobre: HTMLImageElement }): { moldura: CanvasImageSource; sobre: CanvasImageSource } {
  if (typeof document === "undefined") return img;
  const cor = corDoTipo(def.type);
  const exaurir = def.keywords?.includes("exhaust") === true;
  const chave = `${molduraDaCarta(def.rarity, false)}|${cor}|${exaurir}`;
  const guardada = camadasPorTipo.get(chave);
  if (guardada) return guardada;
  const copia = (origem: HTMLImageElement, alterar: (d: Uint8ClampedArray, w: number) => void): CanvasImageSource => {
    const c = document.createElement("canvas");
    c.width = origem.naturalWidth;
    c.height = origem.naturalHeight;
    const cx = c.getContext("2d", { willReadFrequently: true });
    if (!cx) return origem;
    cx.drawImage(origem, 0, 0);
    const dados = cx.getImageData(0, 0, c.width, c.height);
    alterar(dados.data, c.width);
    cx.putImageData(dados, 0, 0);
    return c;
  };
  const feitas = {
    moldura: copia(img.moldura, (d, w) => tingirFaixaDoNome(d, w, cor)),
    sobre: copia(img.sobre, (d, w) => { trocarPaletaDoOrbe(d, cor); if (exaurir) desenharAnelDeExaurir(d, w); }),
  };
  camadasPorTipo.set(chave, feitas);
  return feitas;
}

/**
 * A silhueta da carta de combate (alfa da moldura + o círculo de custo no canto, com a janela da arte e a caixa de texto preenchidas) dilatada:
 * um contorno fino (1,5 px), o contorno de destaque (2,5 px) e o brilho suave por fora (5,5 px). Gerada uma vez por tamanho (normal e _hd) e guardada.
 * Fica atrás da carta, então só aparece pelas bordas, cantos recortados, ornamentos e pelo círculo.
 */
interface ContornoCache { fino: HTMLCanvasElement; nucleo: HTMLCanvasElement; brilho: HTMLCanvasElement; margem: number }
const MARGEM_CONTORNO = 7;
const contornosPorMoldura = new Map<string, ContornoCache | null>();

function calcularContorno(moldura: HTMLImageElement, circulo: HTMLImageElement, f: number): ContornoCache | null {
  if (typeof document === "undefined" || moldura.naturalWidth === 0) return null;
  const M = Math.round(MARGEM_CONTORNO * f), W2 = moldura.naturalWidth + 2 * M, H2 = moldura.naturalHeight + 2 * M;
  const nova = () => { const c = document.createElement("canvas"); c.width = W2; c.height = H2; return c; };
  const tmp = nova();
  const t = tmp.getContext("2d", { willReadFrequently: true });
  if (!t) return null;
  t.drawImage(moldura, M, M);
  t.drawImage(circulo, M - Math.round(4 * f), M - Math.round(4 * f), circulo.naturalWidth, circulo.naturalHeight);
  const dados = t.getImageData(0, 0, W2, H2).data;
  const solido = new Uint8Array(W2 * H2);
  for (let i = 0; i < solido.length; i++) solido[i] = dados[i * 4 + 3]! >= 128 ? 1 : 0;
  // O que a moldura deixa vazado por dentro (janela da arte, caixa de texto) também é carta: só é "fora" o que alcança a borda sem passar pela moldura.
  const fora = new Uint8Array(W2 * H2);
  const pilha: number[] = [];
  const entra = (x: number, y: number) => { const i = y * W2 + x; if (!solido[i] && !fora[i]) { fora[i] = 1; pilha.push(i); } };
  for (let x = 0; x < W2; x++) { entra(x, 0); entra(x, H2 - 1); }
  for (let y = 0; y < H2; y++) { entra(0, y); entra(W2 - 1, y); }
  while (pilha.length > 0) {
    const i = pilha.pop()!, x = i % W2, y = (i / W2) | 0;
    if (x > 0) entra(x - 1, y); if (x < W2 - 1) entra(x + 1, y); if (y > 0) entra(x, y - 1); if (y < H2 - 1) entra(x, y + 1);
  }
  const cheio = fora.map((v) => (v ? 0 : 1));
  /** Dilata `raio` pixels, alternando vizinhança de 4 e de 8 (fica redondo). */
  const dilatar = (m: Uint8Array, raio: number): Uint8Array => {
    let atual = m;
    for (let k = 0; k < raio; k++) {
      const novo = atual.slice();
      const diag = k % 2 === 1;
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
        const i = y * W2 + x;
        if (atual[i]) continue;
        if ((x > 0 && atual[i - 1]) || (x < W2 - 1 && atual[i + 1]) || (y > 0 && atual[i - W2]) || (y < H2 - 1 && atual[i + W2])
          || (diag && ((x > 0 && y > 0 && atual[i - W2 - 1]) || (x < W2 - 1 && y > 0 && atual[i - W2 + 1]) || (x > 0 && y < H2 - 1 && atual[i + W2 - 1]) || (x < W2 - 1 && y < H2 - 1 && atual[i + W2 + 1])))) novo[i] = 1;
      }
      atual = novo;
    }
    return atual;
  };
  const pintar = (mascara: Uint8Array, cor: string): HTMLCanvasElement => {
    const c = nova();
    const cx = c.getContext("2d")!;
    const im = cx.createImageData(W2, H2);
    for (let i = 0; i < mascara.length; i++) if (mascara[i]) im.data[i * 4 + 3] = 255;
    cx.putImageData(im, 0, 0);
    cx.globalCompositeOperation = "source-in";
    cx.fillStyle = cor;
    cx.fillRect(0, 0, W2, H2);
    return c;
  };
  return {
    fino: pintar(dilatar(cheio, Math.max(1, Math.round(1.5 * f))), "#ffe9a0"),
    nucleo: pintar(dilatar(cheio, Math.max(1, Math.round(2.5 * f))), "#ffd966"),
    brilho: pintar(dilatar(cheio, Math.max(2, Math.round(5.5 * f))), "#ffd24a"),
    margem: MARGEM_CONTORNO,
  };
}

/**
 * A ilustração da carta de combate já pronta para ir por baixo da moldura: preenche a janela (x 7-98, y 8-68) mais 3 px de sangria de cada lado
 * (x 4-101, y 5-71) no ajuste "cover" (cobre a área mantendo a proporção; o excesso de cima e de baixo é cortado, com o centro do corte a ~40% da altura,
 * para não cortar rostos) e recortada na silhueta interna da moldura: nada vaza pelos cantos recortados nem por baixo do círculo de custo.
 * O resultado fica em cache por (arte, moldura, círculo) no tamanho da moldura (normal ou HD).
 */
export const SANGRIA_DA_ARTE = { x: 4, y: 5, w: 97, h: 66 };
const CENTRO_DO_CORTE = 0.4;
/** O retângulo da arte que cobre `destino` (cover): ajusta a escala pela maior razão, corta o excesso e centra o corte vertical a `CENTRO_DO_CORTE` da altura. */
export function recorteCover(larg: number, alt: number, destino: { w: number; h: number }, centroV = CENTRO_DO_CORTE): { sx: number; sy: number; sw: number; sh: number } {
  const k = Math.max(destino.w / larg, destino.h / alt);
  const sw = destino.w / k, sh = destino.h / k;
  const sx = Math.min(Math.max(0, (larg - sw) / 2), larg - sw);
  const sy = Math.min(Math.max(0, centroV * alt - sh / 2), alt - sh);
  return { sx, sy, sw, sh };
}
const artesDaCarta = new Map<string, HTMLCanvasElement | null>();
const mascarasDaCarta = new Map<string, HTMLCanvasElement | null>();

/** A silhueta interna: tudo que a moldura (com o círculo de custo) cerca, janela e caixa de texto incluídas, menos o círculo (a arte nunca fica sob ele). */
function mascaraDaCarta(moldura: HTMLImageElement, circulo: HTMLImageElement, f: number): HTMLCanvasElement | null {
  const chave = `${moldura.src}|${circulo.src}|${f}`;
  const guardada = mascarasDaCarta.get(chave);
  if (guardada !== undefined) return guardada;
  let out: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined" && moldura.naturalWidth > 0) {
    const W2 = moldura.naturalWidth, H2 = moldura.naturalHeight;
    const nova = () => { const c = document.createElement("canvas"); c.width = W2; c.height = H2; return c; };
    const tmp = nova();
    const t = tmp.getContext("2d", { willReadFrequently: true });
    if (t) {
      t.drawImage(moldura, 0, 0);
      const mold = t.getImageData(0, 0, W2, H2).data;
      const solido = new Uint8Array(W2 * H2);
      for (let i = 0; i < solido.length; i++) solido[i] = mold[i * 4 + 3]! >= 128 ? 1 : 0;
      const fora = new Uint8Array(W2 * H2);
      const pilha: number[] = [];
      const entra = (x: number, y: number) => { const i = y * W2 + x; if (!solido[i] && !fora[i]) { fora[i] = 1; pilha.push(i); } };
      for (let x = 0; x < W2; x++) { entra(x, 0); entra(x, H2 - 1); }
      for (let y = 0; y < H2; y++) { entra(0, y); entra(W2 - 1, y); }
      while (pilha.length > 0) {
        const i = pilha.pop()!, x = i % W2, y = (i / W2) | 0;
        if (x > 0) entra(x - 1, y); if (x < W2 - 1) entra(x + 1, y); if (y > 0) entra(x, y - 1); if (y < H2 - 1) entra(x, y + 1);
      }
      // O círculo (opaco) cobre o canto: sai da máscara, para a arte não aparecer por baixo dele.
      t.clearRect(0, 0, W2, H2);
      t.drawImage(circulo, -Math.round(4 * f), -Math.round(4 * f), circulo.naturalWidth, circulo.naturalHeight);
      const circ = t.getImageData(0, 0, W2, H2).data;
      out = nova();
      const o = out.getContext("2d")!;
      const im = o.createImageData(W2, H2);
      for (let i = 0; i < fora.length; i++) if (!fora[i] && circ[i * 4 + 3]! < 128) im.data[i * 4 + 3] = 255;
      o.putImageData(im, 0, 0);
    }
  }
  mascarasDaCarta.set(chave, out);
  return out;
}

/** A arte `arte` da carta, em cover na janela com sangria, recortada na silhueta interna (no tamanho da moldura em HD ou normal); null sem canvas. */
function arteRecortadaDaCarta(arte: HTMLImageElement, moldura: HTMLImageElement, circulo: HTMLImageElement, f: number): HTMLCanvasElement | null {
  const chave = `${arte.src}|${moldura.src}|${circulo.src}|${f}`;
  const guardada = artesDaCarta.get(chave);
  if (guardada !== undefined) return guardada;
  const mascara = mascaraDaCarta(moldura, circulo, f);
  let out: HTMLCanvasElement | null = null;
  if (mascara && typeof document !== "undefined" && arte.naturalWidth > 0) {
    out = document.createElement("canvas");
    out.width = moldura.naturalWidth; out.height = moldura.naturalHeight;
    const c = out.getContext("2d")!;
    const r = SANGRIA_DA_ARTE;
    const { sx, sy, sw, sh } = recorteCover(arte.naturalWidth, arte.naturalHeight, r);
    c.imageSmoothingEnabled = false; // vizinho mais próximo: a ilustração não borra
    c.drawImage(arte, sx, sy, sw, sh, r.x * f, r.y * f, r.w * f, r.h * f);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(mascara, 0, 0);
  }
  artesDaCarta.set(chave, out);
  return out;
}

/** Largura máxima da placa do título (unidades); passando disso, a fonte diminui. */
const LARGURA_MAX_DA_PLACA = 230;

/** Duração da ampliação da carta sob o mouse e quanto as vizinhas se afastam (unidades). */
const ZOOM_MS = 100;
const ZOOM_AFASTA = 6;

/** Imagens da silhueta da moldura (132x184 com 1 pixel de margem em volta): contorno dourado, contorno cinza e sombra. */
interface Silhuetas { dourado: HTMLCanvasElement; cinza: HTMLCanvasElement; sombra: HTMLCanvasElement; selecao: HTMLCanvasElement }
/** Margem (pixels) das imagens de silhueta: cabe o contorno de 2 pixels da seleção. */
const MARGEM_SILHUETA = 2;
const silhuetasPorMoldura = new Map<string, Silhuetas | null>();

/**
 * Silhueta da carta = transparência da moldura + a da sobreposição (o orbe faz parte) + a janela da ilustração.
 * O contorno são os pixels que a máscara expandida em 1 pixel (4 direções) ganha. Calculado uma vez por moldura e guardado.
 */
function silhuetasDaMoldura(rarity: CardDef["rarity"], img: { moldura: HTMLImageElement; sobre: HTMLImageElement }): Silhuetas | null {
  const chave = molduraDaCarta(rarity, false);
  const guardada = silhuetasPorMoldura.get(chave);
  if (guardada !== undefined) return guardada;
  const resultado = calcularSilhuetas(img);
  silhuetasPorMoldura.set(chave, resultado);
  return resultado;
}

function calcularSilhuetas(img: { moldura: HTMLImageElement; sobre: HTMLImageElement }): Silhuetas | null {
  if (typeof document === "undefined") return null;
  const M = MONTADA, P = MARGEM_SILHUETA;
  const W2 = M.w + 2 * P, H2 = M.h + 2 * P;
  const nova = () => {
    const c = document.createElement("canvas");
    c.width = W2;
    c.height = H2;
    return c;
  };
  const tmp = nova();
  const tctx = tmp.getContext("2d", { willReadFrequently: true });
  if (!tctx) return null;
  tctx.drawImage(img.moldura, P, P);
  tctx.drawImage(img.sobre, P, P);
  tctx.fillStyle = "#000";
  tctx.fillRect(P + M.arte.x, P + M.arte.y, M.arte.w, M.arte.h);
  const dados = tctx.getImageData(0, 0, W2, H2).data;
  const dentro = new Uint8Array(W2 * H2);
  for (let i = 0; i < dentro.length; i++) dentro[i] = dados[i * 4 + 3]! >= 128 ? 1 : 0;
  /** Pixels que a máscara ganha ao ser expandida 1 pixel nas 4 direções (só os novos). */
  const expandir = (m: Uint8Array): Uint8Array => {
    const novo = new Uint8Array(W2 * H2);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const i = y * W2 + x;
      if (m[i]) continue;
      if ((x > 0 && m[i - 1]) || (x < W2 - 1 && m[i + 1]) || (y > 0 && m[i - W2]) || (y < H2 - 1 && m[i + W2])) novo[i] = 1;
    }
    return novo;
  };
  const borda = expandir(dentro);
  const maior = dentro.map((v, i) => v | borda[i]!);
  const borda2 = expandir(maior);
  const selecao = borda.map((v, i) => v | borda2[i]!); // contorno de 2 pixels
  const pintar = (mascara: Uint8Array, cor: string): HTMLCanvasElement => {
    const c = nova();
    const cx = c.getContext("2d")!;
    const im = cx.createImageData(W2, H2);
    for (let i = 0; i < mascara.length; i++) if (mascara[i]) im.data[i * 4 + 3] = 255;
    cx.putImageData(im, 0, 0);
    cx.globalCompositeOperation = "source-in";
    cx.fillStyle = cor;
    cx.fillRect(0, 0, W2, H2);
    return c;
  };
  return { dourado: pintar(borda, C.gold), cinza: pintar(borda, C.slate), sombra: pintar(dentro, "#0a0b16"), selecao: pintar(selecao, "#ffd24a") };
}

/** Tamanho (px da carta) do número de custo no orbe: 22 = 2x a grade de 11 da fonte, nítido. */
const TAMANHO_DO_CUSTO = 22;

const ENEMY_COLORS = [C.red, C.green, C.coral, C.plum, C.teal];
const FX_COLOR: Record<FxColor, string> = {
  damage: C.rose, block: C.ice, poison: C.lime, buff: C.gold, debuff: C.coral, heal: C.lime,
};
/** Nome do medalhão (arquivo) de cada tipo de sala, e o chefe de cada ato. */
const MEDALHAO_DA_SALA: Record<RoomType, string> = { combat: "combate", elite: "elite", rest: "fogueira", shop: "loja", event: "evento", treasure: "tesouro", boss: "chefe" };
/** O fundo e os props do mapa novo recuam; os marcos ficam com brilho e saturação cheios. */
const FILTRO_DO_CENARIO = "brightness(0.7) saturate(0.75)";
/** A cor da luz de palco sob cada marco, por ato: quente no 1, azul no 2, laranja no 3 (r, g, b). */
const LUZ_DO_ATO: Record<number, [number, number, number]> = { 1: [255, 224, 160], 2: [140, 185, 255], 3: [255, 140, 60] };
const CHEFE_DO_ATO: Record<number, string> = { 1: "rei_ogro", 2: "senhor_da_cripta", 3: "dragao_do_cume" };
const ROOM_COLOR: Record<RoomType, string> = {
  combat: C.red, elite: C.coral, rest: C.green, shop: C.blue, event: C.teal, treasure: C.gold, boss: C.plum,
};
const ROOM_LETTER: Record<RoomType, string> = { combat: "C", elite: "E", rest: "F", shop: "$", event: "?", treasure: "T", boss: "B" };
const JOIA_DA_RARIDADE: Record<RelicDef["rarity"], string> = { starter: "inicial", common: "comum", uncommon: "incomum", rare: "rara", boss: "chefe" };
const RARIDADE_DA_RELIC: Record<RelicDef["rarity"], string> = { starter: "Inicial", common: "Comum", uncommon: "Incomum", rare: "Rara", boss: "De chefe" };
const RELIC_COLOR: Record<RelicDef["rarity"], string> = { starter: C.coral, common: C.mist, uncommon: C.sky, rare: C.gold, boss: C.coral };
const POTION_COLOR: Record<PotionDef["target"], string> = { self: C.teal, enemy: C.red, allEnemies: C.coral };
const INTENT_COLOR = { attack: C.rose, defend: C.ice, buff: C.gold, debuff: C.coral } as const;

interface Pt { x: number; y: number }

/** Posição, em "atacar", do quadro em que a estocada sai do herói (a estocada do sprite começa um quadro antes da estocada do dano). */
export const QUADRO_ESTOCADA = 3;
/**
 * Posição, em "habilidade", do quadro em que o golpe especial (investida e corte dimensional) ou o efeito próprio de uma carta
 * (constelação, singularidade) acontece: o auge do gesto, em que o cajado ou a espada chegam mais longe.
 */
export const QUADRO_GOLPE_HABILIDADE = 4;
/** Altura do quadro (px) do sprite a que `MAO_DO_HEROI_PX` e `CORPO_DO_HEROI_PX` se referem; sprites maiores (o Arcano de 224) escalam os dois. */
const ALTURA_DE_REFERENCIA_PX = 160;
/** A mão do herói (de onde nasce a estocada), em pixels internos a partir do ponto do chão dele (x para a frente, y para cima), num sprite de 160. */
export const MAO_DO_HEROI_PX = { x: 30, y: -42 };
/**
 * Heróis cujos efeitos saem de outro ponto que a mão: a ponta do cajado da Maga (v2) no quadro 4 do ataque, em que ele aponta para a frente
 * (x 153, y 72 no quadro de 160; âncora em 80, 152). `quadro` é a posição em "atacar" em que o efeito sai (esse mesmo quadro).
 */
export const ORIGEM_DO_EFEITO_PX: Readonly<Record<string, { x: number; y: number; quadro?: number }>> = {
  maga: { x: 73, y: -80, quadro: 4 },
  // Arcano (288 v12, pontos a 2,37): a ponta da espada na estocada (quadro 3 de "atacar", folha 14: x 227, y 131 → 83 px à frente e 142 acima dos pés).
  espadachim_arcano: { x: 35, y: -60 },
  // Assassino (288 v5, pontos a 2,69): a mão que arremessa a adaga no quadro 2 de "atacar" (folha 14: luva em ~262,105 → 118 px à frente e 168 acima dos pés).
  assassino: { x: 44, y: -62 },
  // Elfa: a ponta da flecha no arco todo puxado (quadro 4 do atacar): ≈ 81 px à frente e 177 acima dos pés, na folha de 288.
  elfa: { x: 41, y: -89, quadro: 4 },
  // Guardião: a ponta do cajado no quadro 4 do atacar (≈ 91 px à frente e 173 acima dos pés, na folha de 288).
  guardiao_silvestre: { x: 36, y: -69, quadro: 4 },
  alquimista_errante: { x: 32, y: -76 }, // a mão estendida no quadro de lançamento (≈ 67 px à frente e 158 acima dos pés, na folha de 288)
  // Bruxa (288, pontos a 1,8): a palma na mão estendida no quadro 4 de "atacar" da folha v3 (sheet 16: ~255,98); daí sai o projétil estelar.
  bruxa_astral: { x: 62, y: -97, quadro: 4 },
};
/**
 * Centro do círculo mágico do escudo (efeito `escudo_arcano`), em pixels internos a partir do chão do herói num sprite de 160:
 * à frente da mão estendida da animação de defesa (a ponta da mão fica ~54 px à frente e ~58 px acima do chão).
 */
export const ESCUDO_ARCANO_PX = { x: 74, y: -66 };
/**
 * Efeitos de escudo próprios de cada herói (na biblioteca de efeitos dele): o ponto em que o centro do efeito cai, em pixels
 * internos a partir do chão num sprite de 160, à frente da mão estendida na defesa. Vale o primeiro que a biblioteca tiver; sem
 * nenhum, o herói usa o efeito_escudo do JSON do sprite (ancorado nos pés).
 * - escudo_arcano (círculo mágico de ~145 px): centro 74 px à frente.
 * - cristal_astral (cristal de ~115x158 px da Bruxa, cuja mão chega a ~35 px à frente): centro 84 px à frente, para a borda
 *   esquerda ficar além do rosto dela (~28 px) e a direita (~142 px) antes do primeiro inimigo.
 */
/** Escala de efeitos de escudo próprios grandes demais no tamanho natural (a lua do quadro de 192 chegaria a 150 px, a altura do herói). */
export const ESCALA_DO_ESCUDO_PROPRIO: Record<string, number> = { escudo_luar: 0.7 };
/** Escala do efeito de troca de fase da lua (o anel de runas de 192 px), para caber em volta do corpo da Bruxa. */
export const ESCALA_DA_TROCA_DE_FASE = 0.7;
export const ESCUDO_PX_POR_EFEITO: Record<string, { x: number; y: number }> = {
  // Lua crescente da Bruxa (quadro de 192, a lua ocupa ~95x150 px e fica 20 px à direita do centro do quadro, aberta para o herói):
  // o centro cai 70 px à frente da mão, para a borda esquerda (~43 px à frente) ficar além do rosto e a direita (~138 px) antes do inimigo.
  escudo_luar: { x: 66, y: -66 },
  // Costelas de ~77 px de largura e 111 de altura (a base fica 62 px abaixo do centro do quadro): o centro cai 30 px à frente e 62 px
  // acima do chão, para a base ficar nos pés e a borda esquerda (41 px à frente) livre do corpo.
  escudo_ossos: { x: 30, y: -62 },
  // Escudo de folhas (~94x146 px, base 3 px acima da dos ossos): mesma posição, a base nos pés.
  escudo_folha: { x: 27, y: -59 },
  escudo_arcano: ESCUDO_ARCANO_PX,
  cristal_astral: { x: 84, y: -66 },
  // Círculo alquímico de ~115 px (raio ~58): a mão estendida da defesa chega a ~50 px à frente e ~52 px acima do chão; o centro fica
  // 78 px à frente, para o círculo cobrir a mão e ficar fora do corpo do herói.
  escudo_alquimico: { x: 78, y: -62 },
  // Escudo do Guerreiro (quadro de 192x192, centro do corpo 56 px acima dos pés): à frente do corpo, na altura do peito.
  escudo: { x: 10, y: -56 },
};
/** Altura do meio do corpo do herói acima do chão (pixels internos): onde a aura gira. */
export const CORPO_DO_HEROI_PX = 70;
/** De onde o frasco do Alquimista sai (a mão esticada no quadro de lançamento de "atacar"), em pixels internos a partir do chão num sprite de 160. */
export const MAO_DO_ARREMESSO_PX = { x: 52, y: -78 };
/** Efeitos que caem sobre os inimigos mesmo quando a carta é de bloqueio, de habilidade ou de "si mesmo" (o veneno, a explosão, o frasco). */
const EFEITOS_SOBRE_INIMIGOS: ReadonlySet<string> = new Set(["nuvem_toxica", "detonacao", "impacto_pocao", "pocao_arremessada"]);
/** A biblioteca de impactos dos ataques dos inimigos (padrão 288). */
const IMPACTOS_DOS_INIMIGOS = "/assets/sprites/inimigos/_impactos/inimigos_impactos_288.json";
/** Ações do Dragão que já têm efeito próprio no alvo (o sopro e a garra). */
const ACOES_COM_EFEITO_PROPRIO: ReadonlySet<string> = new Set(["sopro", "sopro-infernal", "garra", "rajada"]);
/** Efeitos de carta que ficam no herói mesmo quando a carta atinge inimigos (Ceifar e Apocalipse trazem a Legião do Véu). */
const EFEITOS_NO_HEROI: ReadonlySet<string> = new Set(["pacto_funerario", "legiao_do_veu", "fumaca", "emboscada", "esquiva", "furia", "armadura"]);
/** Efeitos de carta que voam da mão do herói até o alvo e, ao chegar, tocam o impacto (nome do projétil → nome do impacto). */
const IMPACTO_DO_PROJETIL: Record<string, string> = { projetil_estelar: "impacto_estelar", pocao_arremessada: "impacto_pocao", toque_espectral: "impacto_espectral", rajada_folhas: "impacto_folhas", projetil_fogo: "impacto_fogo", projetil_gelo: "impacto_gelo", flecha: "impacto_flecha", flecha_carregada: "impacto_carregado" };
/** Efeito de carta que só existe na biblioteca nova: sem ele, vale o de antes (a biblioteca antiga da Bruxa não tem o raio lunar). */
const EFEITO_DE_ANTES: Record<string, string> = { raio_lunar: "projetil_estelar" };
/** Projéteis que giram para apontar ao alvo. */
const PROJETEIS_QUE_GIRAM: ReadonlySet<string> = new Set(["projetil_fogo", "projetil_gelo", "flecha", "flecha_carregada"]);
/** Efeitos que caem sobre o inimigo na escala dele (a largura da caixa) e não na do herói. */
const EFEITOS_NA_ESCALA_DO_ALVO: ReadonlySet<string> = new Set(["impacto_fogo", "impacto_gelo", "reacao_vapor", "reacao_explosao", "reacao_estilhaco", "impacto_flecha", "impacto_carregado", "chuva", "detonar_marca"]);
/** Lápide do Pacto Funerário: quanto o ponto da base (o meio) fica à direita dos pés do herói, em pixels internos num sprite de 160 (a borda esquerda cai a ~21 px dele, fora do corpo). */
export const PACTO_DESLOCAMENTO_PX = 8;
/** Anel de ossos: largura em vezes a do aliado. */
/** Borda direita da caixa de Almas (o espaço máximo dela), para os status do herói não a cobrirem. */
const ALMAS_DIREITA = 70;
/** Borda direita da caixa de Sombra (o espaço máximo dela). */
const SOMBRA_DIREITA = 84;
/** Cores do Guerreiro: Fúria em brasa, Armadura em aço. */
const RESSO_VIVA = "#6fa8ff", RESSO_APAGADA = "#1f3355", RESSO_ESCURA = "#10192b";
const MIRA_VIVA = "#7ee08a", MIRA_APAGADA = "#1f4a2c", MIRA_ESCURA = "#10281a";
const FURIA_VIVA = "#ff6a4d", FURIA_APAGADA = "#4a2530", FURIA_ESCURA = "#2a1119", ARMADURA_COR = "#b4cddc";
/** Cores da Sombra (Assassino): roxo vivo, apagado e o fundo da caixa. */
const SOMBRA_VIVA = "#b37bff", SOMBRA_APAGADA = "#3a2a55", SOMBRA_ESCURA = "#1d1330";
/** Quanto dura a mudança de tamanho do aliado do Guardião quando ele cresce (ms). */
export const DURACAO_CRESCIMENTO_MS = 300;
export const ANEL_LARGURA = 1.8;
/** Lápide do Pacto: altura máxima, como fração da altura do herói. */
export const PACTO_ALTURA_MAX = 0.55;
/** Legião do Véu (desenhada atrás do herói): o centro do quadro, um pouco acima do meio do corpo e à direita do herói, em pixels internos num sprite de 160. */
export const LEGIAO_PX = { x: 24, y: -72 };
/**
 * Centro do vórtice (aura_atras e aura_frente), em pixels internos acima do chão num sprite de 160: o quadro de 192x192 tem o
 * centro do corpo em (96, 96) e os pés em y = 152, ou seja, 56 px acima dos pés (o meio do corpo de 114 px de altura).
 */
export const AURA_CENTRO_PX = 56;
/**
 * Lanterna Fantasma no cinto do Necromante (na frente do corpo, na cintura): onde as almas da vitória chegam, em pixels internos a
 * partir do chão num sprite de 160 (1 px atrás e 49 px acima da âncora, no quadro de vitória).
 */
export const LANTERNA_PX = { x: -1, y: -49 };
/** Quadros do loop de `vitoria_almas` em que uma alma chega à lanterna (a ponta esquerda do quadro): ela pulsa nesses. */
const CHEGADAS_DAS_ALMAS = [2, 6, 9] as const;
/** As duas camadas da aura do Arcano: a de trás (desenhada antes do sprite) e a da frente (depois). */
const CAMADAS_DA_AURA = ["aura_atras", "aura_frente"] as const;
/** Uma volta da aura quando ela reforça o herói (ms); na vitória ela gira até sair do combate. */
export const DURACAO_BUFF_MS = 800;

/** Contorno de mira: cor, espessura (pixels internos) e opacidade. */
type ContornoDeMira = { cor: string; px: number; alfa: number };

/** Intervalo entre os golpes de uma carta de vários golpes (ms). */
const SALVA_INTERVALO_MS = 190;

/** Quanto tempo um efeito em loop (a singularidade) fica sobre o alvo (ms). */
const DURACAO_LOOP_MS = 900;

/** Pixels internos por pixel da arte na fileira da frente (herói, aliados e inimigos usam a mesma). Na tela vale `escalaArte()`. */
export const ESCALA_SPRITE = ESCALA_BASE;

/** De onde sai a carta quando não se sabe onde ela estava (o baralho). */
const HAND_FALLBACK: Pt = { x: DRAW_PILE.x, y: DRAW_PILE.y };

/** Um elemento da tela que tem dica: onde ele está e o que dizer. */
interface Hotspot { key: string; rect: Rect; title: string; body: string; color: string }

/** Rosto do herói no HUD de combate (unidades de 2 px): a moldura começa a 8 px (4 unidades) das bordas; o rosto é de 48x48 px. */
/** O retrato (moldura_retrato.png, 65x65 px) em (13, 7) px; o rosto de 48 px fica na janela dela, com 4 px de borda de cada lado. */
const ROSTO_X = 6.5, ROSTO_Y = 3.5, ROSTO_BORDA = 4, ROSTO_LADO = 24;

/** Aliado que acabou de sair do campo: com arte, o sprite toca o "morrer" até o fim; sem arte, some em 0,5 s. */
interface Fantasma { ally: ViewAlly; index: number; total: number; t0: number; anim?: SpriteAnimado; fimT?: number }

/** Altura (em pixels da arte) do desenho de cada herói parado, sem o espaço vazio do quadro: base para a mesma altura na tela. */
const ALTURA_VISIVEL_HEROI: Record<string, number> = {
  alquimista_errante: 207, guardiao_silvestre: 253, assassino: 229, bruxa_astral: 258, elfa: 255, espadachim_arcano: 239,
   guerreiro: 236, maga: 257, necromante: 142,
};
/** Os cristais do Congelado crescem do chão neste tempo (ms). */
const ENTRADA_DOS_CRISTAIS_MS = 250;
/** Quanto o inimigo sublimado leva para evaporar (ms): o tempo do efeito "sublimar" do Alquimista (8 quadros a 12 fps). */
const SUBLIMAR_MS = 650;
/** Pixel art da árvore de talentos: cadeado (bloqueado), X (alternativa descartada) e o selo de suporte. */
const ARTE_ARVORE = "/assets/hud/arvore";
const ARTE_SANT = "/assets/hud/santuario";
type ItemDeAliado = { ally: ViewAlly; lugar: AllyPlace; indice: number; fantasma?: Fantasma };
const CHECK = ["......#", ".....##", "#...##.", ".#.##..", "..###..", "...#..."];
const app_pulso = (app: { opcoes: { reduzirMovimento: boolean }; time: number }): number => (app.opcoes.reduzirMovimento ? 0.6 : 0.6 + 0.2 * Math.sin(app.time / 400));
const CADEADO = [".#####.", ".#...#.", ".#...#.", "#######", "###.###", "###.###", "#######"] as const;
const XIS = ["#.....#", ".#...#.", "..#.#..", "...#...", "..#.#..", ".#...#.", "#.....#"] as const;
const SELO = ["..#..", ".###.", "#####", ".###.", "..#.."] as const;
/** Altura alvo de todo herói nas telas de título, menu e página (unidades). */
const ALTURA_HEROI_TELA = 148;

/** Opções de desenho de uma carta. `texto` (com marcas verdes) e `custoVerde` são a prévia de melhoria. */
/** O contorno de destaque da carta (segue a silhueta da moldura): hover (dourado), selecionada/mirando (mais forte, com pulso) ou jogável (fino). */
type ContornoDaCarta = "hover" | "selecionada" | "jogavel";

interface OpcoesDaCarta {
  dim: boolean;
  selected: boolean;
  /** Contorno de destaque; sem ele, `selected` vale como "hover". */
  contorno?: ContornoDaCarta;
  index?: number;
  cost?: number;
  escala?: number;
  texto?: string;
  custoVerde?: boolean;
}

export class Renderer {
  private sprites = new SpriteStore();
  /** Imagem de fundo da luta (null: os retângulos de antes) e as partículas leves do ato. */
  private cenarioPath: string | null = null;
  /** Modo `?debug`: contorna por cima as áreas de clique (inimigos, herói, aliados, barras, selos, mão e botões). */
  debugAreas = false;
  private particulas: ParticulasDeCenario | null = null;
  private particulasT = 0;
  /** O fundo animado da tela inicial e do login (sorteado na primeira vez que aparece). */
  private fundoAnimado: FundoAnimado | null = null;
  private fundoT: number | null = null;
  private fundoParticulas = new Map<number, ParticulasDeCenario>();
  private cardPos = new Map<number, Pt>();
  /** Progresso (0 a 1) da ampliação de cada carta da mão, por uid. */
  private zoomT = new Map<number, number>();
  /** Cartas que já saíram voando para o destino quando foram jogadas (o `cardGone` delas não repete a viagem). */
  private launched = new Set<number>();
  private flying: { card: CardInstance; from: Pt; to: Pt; t0: number; dur: number; shrink: number }[] = [];
  /** Elementos com dica, montados a cada quadro (o que a tela desenhou e o mouse pode apontar). */
  private hotspots: Hotspot[] = [];
  /** Desenhos que vão por cima das cartas da mão (os ícones de status sob os pés), montados a cada quadro. */
  private sobreMao: (() => void)[] = [];
  /** Desenhos que vão por cima de todos os corpos do campo (barras de vida e intenções): guardados durante `entities` e rodados no fim. */
  private sobre: (() => void)[] = [];
  private tip = new TooltipTimer();
  private floats: { x: number; y: number; text: string; color: string; tipo: FxColor; t0: number; icone?: StatusStyle }[] = [];
  /** Cartas da mão que tremem porque vão causar o efeito delas no fim do turno (uid → início). */
  private cartasPiscando = new Map<number, number>();
  private shakes = new Map<string, number>();
  private lunges = new Map<string, number>();
  /** Aliados que acabaram de morrer: somem em fade no lugar em que estavam. */
  private fantasmas: Fantasma[] = [];
  /** Aliados com arte: o sprite de cada um (com o relógio próprio), os pedidos de carga (uid → quando) e a posição suavizada. */
  private aliadoAnims = new Map<number, SpriteAnimado>();
  private aliadoPedidos = new Map<number, number>();
  /** Tamanho de cada aliado que cresce (fator sobre a escala da arte): o atual e a transição de ~0,3 s quando o estágio muda. */
  private aliadoFatores = new Map<number, { de: number; para: number; t0: number }>();
  private posAliados = new Map<number, AllyPlace>();
  /** Inimigos com arte: o sprite de cada um (por uid, com o relógio próprio), os pedidos de carga e quem já está tocando o "morrer" (uid → quando acabou). */
  private inimigoAnims = new Map<number, SpriteAnimado>();
  private inimigoPedidos = new Set<number>();
  /** Símbolos da árvore de talentos já pintados com a cor do ramo (arte tingida em cache). */
  private trelicaCache: { chave: string; canvas: HTMLCanvasElement } | null = null;
  private simbolosTingidos = new Map<string, HTMLCanvasElement>();
  private inimigoMorrendo = new Map<number, { fimT?: number }>();
  /** Inimigos que morreram pela Sublimação (uid → quando): ficam parados e evaporam em `SUBLIMAR_MS`. */
  private sublimados = new Map<number, number>();
  private aliadosT = 0;
  private campoDeAliados: { itens: ItemDeAliado[]; visados: Map<number, number>; total: number; miraNoHeroi: number; setas: { de: Rect; para: Rect }[] } | null = null;
  /** Efeitos que esperam a hora de tocar (os ossos que se erguem depois do pacto): quando e o que fazer. */
  private agendados: { ate: number; fn: () => void }[] = [];
  /** Os ossos de uma invocação só se erguem depois deste instante (o Pacto Funerário vem antes). */
  private erguerDepoisDe = 0;
  private banner: { text: string; t0: number } | null = null;
  private lastSeq = 0;
  private lastTime = 0;

  private lastGame: Game | null = null;
  private lastEpoch = -1;

  // Sprite animado do herói (quando o personagem tem um) e o que acontece em volta dele.
  private sprites_animados = new Map<string, SpriteAnimado>();
  /** Os sprites "parado" do herói nas telas de título e de seleção (cada tela tem o dela, fora do combate). */
  private heroisDeTela = new Map<string, SpriteAnimado>();
  private heroisDeTelaPedidos = new Set<string>();
  private heroiTelaT: number | null = null;
  private heroAnim: SpriteAnimado | null = null;
  /** Folhas de herói carregadas do arquivo novo do catálogo (sem a lua desenhada: ela vai por cima, na mão); as de antes (fallback) já a trazem. */
  private folhasNovas = new WeakSet<SpriteAnimado>();
  /** A lua da mão (JSON + tiras) por endereço do JSON; null = não existe ainda (sem lua, sem erro). */
  private luasDaMao = new Map<string, LuaDaMao | null>();
  private luasPedidas = new Set<string>();
  /** A fumaça da capa (Assassino) por endereço do JSON; null = não existe ainda (sem fumaça, sem erro). */
  private sombrasDaCapa = new Map<string, SombraDaCapa | null>();
  private sombrasPedidas = new Set<string>();
  /** O nível da fumaça em combate, o anterior e quando trocou, a Sombra do último quadro e o estouro de quando se gasta Sombra. */
  private nivelDaCapa: { nivel: number | null; de: number | null; desde: number; sombra: number; estouro: { nivel: number; desdeMs: number } | null } = { nivel: null, de: null, desde: -1e9, sombra: 0, estouro: null };
  /** As runas da Carga Arcana (Espadachim) por endereço do JSON; null = não existe ainda (sem runas, sem erro). */
  private runasDaLamina = new Map<string, RunasDaLamina | null>();
  private runasPedidas = new Set<string>();
  /** A espada suavizada em combate e fora dele, e a Carga do último quadro com a runa nova que entra e o disparo (Carga zerada). */
  private laminaEmCombate: EstadoDaLamina = estadoNovoDaLamina();
  private laminaDeTela: EstadoDaLamina = estadoNovoDaLamina();
  private cargaDasRunas: { n: number | null } & MudancaDasRunas = { n: null };
  /** A fase da lua que está na mão em combate, a anterior e quando trocou (relógio do jogo), para a troca de ~0,3 s. */
  private faseDaLua: { fase: number | null; de: number | null; desde: number } = { fase: null, de: null, desde: -1e9 };
  /** Retratos dos personagens que têm (card de seleção, rostos, ícones), por id; chegam depois de carregar. */
  private retratos = new Map<string, Retratos>();
  private retratosPedidos = new Set<string>();
  /** Rosto do HUD de combate: quando o herói perdeu vida pela última vez, se venceu e se morreu. */
  private rostoDanoT0 = -1e9;
  private rostoVenceu = false;
  private rostoMorto = false;
  /** Efeitos visuais (corte, impacto, redemoinho, estocada) do herói; null enquanto não carregam ou se ele não tem. */
  private bib: BibliotecaDeEfeitos | null = null;
  private bibsCarregadas = new Map<string, BibliotecaDeEfeitos>();
  /** Efeitos próprios de inimigos (o sopro do Vharzul), por JSON: bibliotecas separadas da do herói. */
  private bibsDosInimigos = new Map<string, BibliotecaDeEfeitos>();
  private bibsDosInimigosPedidas = new Set<string>();
  /** O último golpe de garra ou rajada: o efeito da garra cai nos alvos que apanham logo depois. */
  private ultimaGarra: { enemy: number; t: number } | null = null;
  /** Aura da vitória (em loop até sair do combate): as duas camadas, ou o redemoinho nas bibliotecas sem elas. */
  private auraVitoria: EfeitoAtivo[] = [];
  /** Até quando a explosão do Detonador (da carta) vale por a do evento "Detonação!" (tempo do jogo, ms). */
  private detonacaoDaCartaAte = 0;
  /** Instante (tempo do jogo) do último impacto em cada alvo e a direção do recuo dele. */
  private impactos = new Map<string, { t0: number; dir: 1 | -1; peso: PesoDoGolpe }>();
  /** Instante do último tremor de tela. */
  private tremorTelaT0 = -1e9;
  private tremorPeso: PesoDoGolpe = "leve";
  /** Faíscas de impacto em andamento (centro em unidades internas). */
  private faiscas: { x: number; y: number; t0: number; tipo: TipoDeDano; seed: number }[] = [];
  private faiscaSeq = 0;
  /** O tipo do último ataque do herói (pelo efeito da carta) e do último ataque de um inimigo: a cor da faísca e o som do contato. */
  private tipoDoAtaque: TipoDano = "contundente";
  private tipoDoInimigo: TipoDano = "contundente";
  /** Biblioteca de impactos dos ataques dos inimigos (padrão 288), pedida na primeira vez que um combate precisa dela. */
  private bibImpactosInimigos: BibliotecaDeEfeitos | null = null;
  private bibImpactosPedida = false;
  /** O último ataque de inimigo: quem atacou, a ação e quando (para o impacto no alvo). */
  private ultimoAtaqueInimigo: { enemy: number; acao: string | undefined; t: number } | null = null;
  /** Projéteis simples com rastro (ataques à distância sem projétil de arte). */
  private projeteisSimples: { de: Ponto; ate: Ponto; t0: number; dur: number; tipo: TipoDeDano; perfil?: PerfilDeProjetil; seed?: number }[] = [];
  /** Escudos (efeito da defesa) abertos sobre o herói: quando começaram. */
  private escudos: number[] = [];
  private flashAte = 0;
  private tremorAte = 0;

  /**
   * `scale`: pixels físicos por pixel interno (o canvas tem 960x540 vezes isso).
   * `carregar` e `carregarFx`: como buscar o sprite animado e os efeitos (os testes passam falsos).
   */
  constructor(
    private ctx: CanvasRenderingContext2D, private app: App, private scale = 1,
    private carregar: (url: string) => Promise<SpriteAnimado> = carregarSprite,
    private carregarFx: (url: string) => Promise<BibliotecaDeEfeitos> = carregarEfeitos,
    private carregarRet: (url: string, rostoCombate?: string) => Promise<Retratos> = (url, rosto) => carregarRetratos(url, undefined, rosto),
    private carregarLua: (json: string, pasta: string) => Promise<LuaDaMao | null> = (json, pasta) => carregarLuaDaMao(json, pasta),
    private carregarSombra: (json: string, pasta: string) => Promise<SombraDaCapa | null> = (json, pasta) => carregarSombraDaCapa(json, pasta),
    private carregarRunas: (json: string, pasta: string) => Promise<RunasDaLamina | null> = (json, pasta) => carregarRunasDaLamina(json, pasta),
  ) {
    // A arte da interface (opcional): sem o manifesto ou sem a peça, tudo é desenhado como sempre.
    if (typeof fetch === "function" && typeof Image !== "undefined") void this.hud.carregar((u) => fetch(u));
  }

  /** A arte da HUD (molduras 9-slice e peças soltas, de public/assets/hud/hud.json). */
  readonly hud = new ArteDaHud(this.sprites);

  /** Um painel (caixa de contador, dica): a peça `painel` em 9 fatias ou, sem ela, o retângulo com contorno de sempre. */
  private painel(x: number, y: number, w: number, h: number, cor: string): void {
    if (!this.hud.desenhar(this.ctx, "painel", x, y, w, h)) outlined(this.ctx, x, y, w, h, cor);
  }

  setScale(scale: number): void {
    this.scale = Math.max(0.25, scale); // inteira quando a sobra é pequena, fracionada quando não
    this.ctx.imageSmoothingEnabled = false;
  }

  private get game(): Game {
    return this.app.game;
  }

  frame(): void {
    this.quadro();
    this.avisoDaNuvem();
  }

  private quadro(): void {
    this.quadroBase();
    if (this.app.screen !== "combat") this.dicaDaRelicDaRun(); // por cima de tudo
    this.previaDaCarta();
  }

  /**
   * A prévia da loja: numa faixa livre no alto da tela (sobre a carroça do mercador), nunca por cima da fileira de cartas, dos pedestais nem dos botões.
   * Carta: a carta (1x), o nome, a descrição inteira e as caixinhas das palavras-chave. Relíquia ou poção: o ícone, o nome e a descrição.
   */
  private previaDaLoja(): void {
    const { app, ctx } = this;
    const h = app.hoverShop;
    if (!h || (h.kind !== "card" && h.kind !== "relic" && h.kind !== "potion")) return;
    const shop = app.run.shop!;
    if (h.kind !== "card") {
      // Relíquia ou poção: a mesma caixinha das palavras-chave, à esquerda do item (a coluna dos itens fica à direita).
      const rl = h.kind === "relic" ? app.content.relics[shop.relics[h.index]?.id ?? ""] : undefined;
      const po = h.kind === "potion" ? app.content.potions[shop.potions[h.index]?.id ?? ""] : undefined;
      if (rl) this.caixaDeItem(shopRelicRect(h.index), { nome: rl.name, sub: RARIDADE_DA_RELIC[rl.rarity], corSub: RELIC_COLOR[rl.rarity], descricao: rl.description ?? "" }, "esq");
      else if (po) this.caixaDeItem(shopPotionRect(h.index), { nome: po.name, sub: "Poção", corSub: C.teal, descricao: po.description ?? "" }, "esq");
      return;
    }
    const P = { x: 100, y: 24, w: W - 108, h: 54 };
    let nome = "", corpo = "";
    let termos: ReturnType<typeof termosDaCarta> = [];
    if (h.kind === "card") {
      const def = app.content.cards[shop.cards[h.index]?.id ?? ""];
      if (!def) return;
      nome = `${def.name} (custo ${def.cost})`;
      const marcado = app.textoMarcadoDaCarta(def);
      corpo = semMarcas(marcado);
      termos = termosDaCarta(def, marcado);
    } else if (h.kind === "relic") {
      const def = app.content.relics[shop.relics[h.index]?.id ?? ""];
      if (!def) return;
      nome = def.name; corpo = def.description ?? "";
    } else {
      const def = app.content.potions[shop.potions[h.index]?.id ?? ""];
      if (!def) return;
      nome = def.name; corpo = def.description ?? "";
    }
    ctx.save();
    ctx.fillStyle = "rgba(10,12,28,0.82)";
    ctx.fillRect(P.x, P.y, P.w, P.h);
    ctx.restore();
    this.painelFino(P.x, P.y, P.w, P.h, 1);
    let x = P.x + 8;
    if (h.kind === "card") {
      const def = app.content.cards[shop.cards[h.index]!.id]!;
      this.card(def, x, P.y + 1, { dim: false, selected: false, escala: 0.68 });
      x += 40;
    } else if (h.kind === "relic") {
      this.iconeDeRelic(app.content.relics[shop.relics[h.index]!.id]!, x + 14, P.y + 10, 28);
      x += 36;
    }
    const colTermos = termos.length > 0 ? 132 : 0;
    const larg = P.x + P.w - 10 - x - colTermos - (colTermos ? 6 : 0);
    this.textoQueCabe(nome, x, P.y + 6, { px: 11, min: 8, bold: true, color: C.gold, maxW: larg });
    const medir = measurer(ctx, 8, false, 9);
    const linhas = wrapLines(medir, corpo, larg, 99);
    const passo = linhas.length > 4 ? 8 : 10;
    linhas.forEach((l, i) => text(ctx, l, x, P.y + 20 + i * passo, { size: 8, px: linhas.length > 4 ? 8 : 9, color: C.snow }));
    if (colTermos) {
      const tx = P.x + P.w - 8 - colTermos;
      const cada = Math.floor((P.h - 6) / Math.min(termos.length, 2));
      termos.slice(0, 2).forEach((t, i) => {
        const y = P.y + 3 + i * cada;
        const ls = wrapLines(measurer(ctx, 8, false, 6.5), t.desc, colTermos - 4, 99);
        text(ctx, t.nome, tx, y, { size: 8, px: 8, bold: true, color: C.gold });
        ls.forEach((l, k) => text(ctx, l, tx, y + 8 + k * 6.5, { size: 8, px: 6.5, color: C.snow }));
      });
    }
  }

  /** Uma carta fora do combate: sob o mouse, sobe um pouco, ganha um leve zoom (1,1x) e o brilho dourado na borda, sem cobrir as vizinhas. */
  private cartaComHover(def: CardDef, r: Rect, hover: boolean, o: { dim?: boolean; selected?: boolean; escala?: number; texto?: string; custoVerde?: boolean } = {}): void {
    const base = o.escala ?? r.w / CARD_COMBATE_W;
    if (!hover) { this.card(def, r.x, r.y, { dim: o.dim ?? false, selected: o.selected ?? false, escala: base, texto: o.texto, custoVerde: o.custoVerde }); return; }
    const z = base * 1.1;
    this.card(def, r.x - (r.w * 0.05), r.y - r.h * 0.05 - 2, { dim: false, selected: true, contorno: o.selected ? "selecionada" : "hover", escala: z, texto: o.texto, custoVerde: o.custoVerde });
  }

  /**
   * As caixinhas das palavras-chave ao lado da carta erguida, fora do combate: pequenas (a fonte do texto da carta, ~180 px de largura), do lado da
   * fileira que tiver espaço, sem cobrir as outras cartas nem os títulos; sem espaço dos lados, numa faixa livre (`yFaixa` é o fim dela).
   */
  private caixinhasFora(rect: Rect, fila: Rect[], termos: ReturnType<typeof termosDaCarta>, yFaixa: number): void {
    const { ctx } = this;
    if (termos.length === 0) return;
    const BOX_W = 90, px = 5.5, passo = 6.5;
    const medir = measurer(ctx, 8, false, px);
    const caixas = termos.map((t) => { const l = wrapLines(medir, t.desc, BOX_W - 12, 99); return { t, l, h: 15 + l.length * passo }; });
    const esq = Math.min(...fila.map((r) => r.x)), dir = Math.max(...fila.map((r) => r.x + r.w));
    const desenhar = (x: number, y: number, c: (typeof caixas)[number]) => {
      this.painelPequeno({ x, y, w: BOX_W, h: c.h }, "");
      text(ctx, c.t.nome, x + 6, y + 4, { size: 8, px: 7, bold: true, color: C.gold });
      c.l.forEach((l, i) => text(ctx, l, x + 6, y + 13 + i * passo, { size: 8, px, color: C.snow }));
    };
    if (this.app.screen === "reward") { this.caixinhasEmbaixoDaCarta(rect, termos); return; }
    const direita = W - dir - 4 >= BOX_W, esquerda = esq - 4 >= BOX_W;
    if (direita || esquerda) {
      // Do lado da fileira que tem espaço (o do meio da tela, se os dois têm), alinhadas ao topo da carta.
      const lado = direita && (!esquerda || rect.x + rect.w / 2 < W / 2) ? "d" : "e";
      const x = lado === "d" ? dir + 4 : esq - 4 - BOX_W;
      let y = Math.max(4, rect.y);
      for (const c of caixas) { if (y + c.h > H - 2) break; desenhar(x, y, c); y += c.h + 2; }
      return;
    }
    // Sem espaço dos lados: uma faixa de caixinhas lado a lado, na faixa livre.
    const total = caixas.length * BOX_W + (caixas.length - 1) * 3;
    let x = Math.max(4, Math.min(W - 4 - total, rect.x + rect.w / 2 - total / 2));
    const hmax = Math.max(...caixas.map((c) => c.h));
    for (const c of caixas) { desenhar(x, yFaixa - hmax, c); x += BOX_W + 3; }
  }

  /**
   * Na recompensa não há lado livre (à esquerda ficam os itens, à direita o painel acaba): as caixinhas vão numa faixa embaixo da carta, entre
   * ela (e o "xN") e os botões, lado a lado e dentro da área das cartas. Só as que cabem na altura da faixa; nunca cobrem item, carta vizinha ou botão.
   */
  private caixinhasEmbaixoDaCarta(rect: Rect, termos: ReturnType<typeof termosDaCarta>): void {
    const y0 = rect.y + rect.h + 10, fim = REWARD_SKIP.y - 1;
    const x0 = REWARD_DIVISOR.x + 5, x1 = REWARD_PAINEL.x + REWARD_PAINEL.w - 12;
    const altura = (t: { desc: string }, w: number) => 15 + wrapLines(measurer(this.ctx, 8, false, 5.5), t.desc, w - 12, 99).length * 6.5;
    // Tenta todas lado a lado; se alguma não couber na altura da faixa, tira a última e alarga as que sobram.
    let lista = termos.slice(0, 3);
    let BOX = 0;
    while (lista.length > 0) {
      BOX = Math.min(150, Math.floor((x1 - x0 - 3 * (lista.length - 1)) / lista.length));
      if (lista.every((t) => y0 + altura(t, BOX) <= fim)) break;
      lista = lista.slice(0, -1);
    }
    if (lista.length === 0) return;
    const total = lista.length * BOX + (lista.length - 1) * 3;
    let x = Math.max(x0, Math.min(x1 - total, rect.x + rect.w / 2 - total / 2));
    for (const t of lista) { this.caixinha(x, y0, BOX, t.nome, t.desc); x += BOX + 3; }
  }

  /** As caixinhas pequenas das palavras-chave ao lado da carta erguida da mão: à direita dela (ou à esquerda se não houver espaço), sem subir sobre os inimigos. */
  private caixinhasDaMao(rect: Rect, termos: ReturnType<typeof termosDaCarta>): void {
    const { ctx } = this;
    if (termos.length === 0) return;
    const alvo = previewRect(rect); // a carta erguida
    const BOX_W = 84;
    const direita = alvo.x + alvo.w + 3 + BOX_W <= END_TURN.x - 2;
    const x = direita ? alvo.x + alvo.w + 3 : alvo.x - 3 - BOX_W;
    let y = alvo.y;
    const medir = measurer(ctx, 8, false, 7);
    for (const t of termos) {
      const linhas = wrapLines(medir, t.desc, BOX_W - 12, 99);
      const h = 18 + linhas.length * 7.5;
      if (y + h > H - 2) break;
      this.painelPequeno({ x, y, w: BOX_W, h }, "");
      text(ctx, t.nome, x + 6, y + 5, { size: 8, px: 8.5, bold: true, color: C.gold });
      linhas.forEach((l, i) => text(ctx, l, x + 6, y + 15 + i * 7.5, { size: 8, px: 7, color: C.snow }));
      y += h + 2;
    }
  }

  /**
   * A prévia fora do combate (na mão só as caixinhas): a carta ampliada em 2x inteiro (cada pixel da arte vira 2 pixels internos, sem
   * borrar), com o texto completo, e ao lado as caixinhas que explicam as palavras-chave dela (Brasa, Gelado, Sublimação, Exaurir...).
   */
  private previaDaCarta(): void {
    const { app, ctx } = this;
    if (app.screen === "shop" && !app.removing && app.mode === null && app.hoverShop?.kind !== "card") { this.previaDaLoja(); return; }
    const sel = app.cartaSobOMouse();
    if (!sel) return;
    const emCombate = app.screen === "combat";
    if ((app.screen === "campfire" && app.upgrading) || (app.screen === "event" && app.run.event?.prompt?.type === "upgradeCard")) return; // aí a dica é a versão melhorada ao lado
    const termos = termosDaCarta(sel.def, sel.texto);
    if (emCombate) { this.caixinhasDaMao(sel.rect, termos); return; } // na mão: só a carta erguida (como antes) e as caixinhas pequenas ao lado
    this.caixinhasFora(sel.rect, sel.fila, termos, app.screen === "shop" ? 79 : H - 4);
  }

  private quadroBase(): void {
    const { ctx } = this;
    // O contexto perde a configuração quando o canvas muda de tamanho: refaz tudo a cada quadro.
    ctx.setTransform(this.scale * UNIT, 0, 0, this.scale * UNIT, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    if ("fontKerning" in ctx) (ctx as unknown as { fontKerning: string }).fontKerning = "none";
    const app = this.app;
    escalaFisica = Math.max(1, this.scale);
    nunito = ["summary", "reward", "heritage", "campfire", "shop", "event", "treasure", "map", "won", "combat", "select"].includes(app.screen);
    this.garantirRetratos();
    if (app.screen !== "combat" && this.auraVitoria.length > 0) {
      this.pararAuraVitoria();
      this.bib?.atualizar(0);
    }
    if (app.screen === "title") return this.titleScreen();
    if (app.screen === "conta") return this.contaScreen();
    if (app.screen === "summary") return this.summaryScreen();
    if (app.screen === "talents") return this.talentsScreen();
    if (app.screen === "workshop") return this.workshopScreen();
    if (app.screen === "opcoes") return this.opcoesScreen();
    if ((app.screen === "reward" || app.screen === "heritage") && app.viewingDeck) return this.deckScreen();
    if (app.screen === "heritage") return this.heritageScreen();
    if (app.screen === "unlocks") return this.unlocksScreen();
    if (app.screen === "diario") return this.diarioScreen();
    if (app.screen === "epilogo") return this.epilogoScreen();
    if (app.screen === "select") return this.selectScreen();
    if (app.screen === "reward") return this.rewardScreen();
    if (app.screen === "campfire") return this.campfireScreen();
    if (app.screen === "shop") return this.shopScreen();
    if (app.screen === "event") return this.eventScreen();
    if (app.screen === "treasure") return this.treasureScreen();
    if (app.screen === "map" || app.screen === "won") return this.mapScreen();
    const g = this.game;
    if (g !== this.lastGame || g.epoch !== this.lastEpoch) { this.lastGame = g; this.lastEpoch = g.epoch; this.reset(); this.lastTime = g.time; this.carregarHeroi(g); }
    const dt = Math.min(50, g.time - this.lastTime);
    this.lastTime = g.time;
    this.consumeFx();
    this.rodarAgendados(g.time);
    this.sincronizarCongelados();
    this.sincronizarFlocos();
    this.sincronizarElementais();
    this.sincronizarMarcaEMira();
    // A contagem para encerrar o turno sozinho espera as cartas voarem, o herói parar de animar e os efeitos acabarem.
    g.telaOcupada = () => this.flying.length > 0 || (this.heroAnim !== null && this.heroAnim.nome !== "parado") || (this.bib?.ativos.some((e) => !/^congelado_[pmg]$/.test(e.nome) && e.nome !== "marca" && e.nome !== "mira") ?? false) || this.agendados.length > 0;
    // O herói voltou à vida (Segunda Chance, Imortalidade, cura) com o sprite deitado no "morrer": levanta (toca o "dano" e volta ao "parado").
    if (this.heroAnim?.nome === "morrer" && g.view.player.hp > 0) { this.rostoMorto = false; this.heroAnim.tocar(this.heroAnim.tem("dano") ? "dano" : "parado"); }
    this.heroAnim?.atualizar(dt);
    for (const s of this.aliadoAnims.values()) s.atualizar(dt);
    for (const [uid, s] of this.inimigoAnims) { if (s.nome === "parado" && this.inimigoCongelado(uid)) continue; s.atualizar(dt); } // congelado: a animação para no quadro atual
    for (const f of this.fantasmas) f.anim?.atualizar(dt);
    this.bib?.atualizar(dt);
    this.garantirEfeitosDosInimigos();
    for (const b of this.bibsDosInimigos.values()) b.atualizar(dt);
    this.bibImpactosInimigos?.atualizar(dt);
    this.forgetCardsOutsideHand();
    this.hotspots = [];
    this.sobreMao = [];
    // Tremor de tela do golpe (3 px; nada com "reduzir movimento"): a cena inteira se desloca.
    const tremor = tremorDeTela(g.time - this.tremorTelaT0, this.app.opcoes.reduzirMovimento, this.tremorPeso);
    if (tremor !== 0) ctx.translate(tremor / UNIT, 0);
    this.background();
    // Vida baixa: a aura e as manchas ficam acima dos personagens e abaixo da interface; o alto da tela é desenhado depois delas.
    const comVidaBaixa = this.app.vidaBaixaFx.visivel;
    if (!comVidaBaixa) this.topBar();
    this.entities();
    if (comVidaBaixa) this.topBar();
    this.luzAmbiente();
    this.bib?.desenhar(ctx, this.escalaDosEfeitos(), UNIT, "frente", { livre: true, pixelFisico: this.scale });
    for (const b of this.bibsDosInimigos.values()) b.desenhar(ctx, this.escalaArte(), UNIT, "frente", { livre: true, pixelFisico: this.scale });
    this.bibImpactosInimigos?.desenhar(ctx, this.pxDeTelaPorPixelDaArte("frente", 1) / this.scale, UNIT, "frente", { livre: true, pixelFisico: this.scale }); // 288: 1 px por pixel
    this.desenharFaiscas();
    this.drawFloats();
    this.piles();
    this.energy();
    this.luas();
    this.frascos();
    this.almas();
    this.sombras();
    this.furia();
    this.miraDaElfa();
    this.ressonanciaDaMaga();
    this.endButton();
    this.info();
    this.hand(dt);
    this.drawFlying();
    this.discardPrompt();
    this.tooltip();
    this.drawBanner(); // por cima de tudo (some sozinho em ~1 s)
    if (this.debugAreas) this.desenharAreasDeClique();
    if (tremor !== 0) ctx.translate(-tremor / UNIT, 0);
    this.resultOverlay();
    this.caixaDeFala();
  }

  /** Pede os retratos de todos os personagens que têm (uma vez cada); eles aparecem quando chegam. */
  private garantirRetratos(): void {
    for (const ch of this.app.characters) {
      const caminhos = caminhosDoSprite(ch.spriteAnimado);
      const url = caminhos?.retratos;
      if (!url || this.retratosPedidos.has(ch.id)) continue;
      this.retratosPedidos.add(ch.id);
      this.carregarRet(url, caminhos?.rostoCombate).then((r) => { this.retratos.set(ch.id, r); })
        .catch((e) => console.warn(`Retratos de ${ch.name} indisponíveis: ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  /** Busca o sprite animado do herói (se ele tem um); enquanto não chega, o herói aparece como antes. */
  private carregarHeroi(g: Game): void {
    if (!this.bibImpactosPedida) {
      this.bibImpactosPedida = true;
      this.carregarFx(IMPACTOS_DOS_INIMIGOS).then((b) => { this.bibImpactosInimigos = b; })
        .catch((e) => console.warn(`Impactos dos inimigos indisponíveis: ${e instanceof Error ? e.message : String(e)}`));
    }
    const fx = g.heroEfeitos;
    if (fx) {
      const pronta = this.bibsCarregadas.get(fx);
      if (pronta) {
        if (this.bib !== pronta) { this.bib = pronta; this.definirTempo(g); }
      } else {
        carregarComAlternativa(fx, this.carregarFx).then((b) => {
          this.bibsCarregadas.set(fx, b);
          if (this.lastGame === g) {
            this.bib = b;
            this.definirTempo(g);
            if (this.app.screen === "combat" && this.rostoVenceu && !this.rostoMorto) this.iniciarAuraVitoria();
          }
        }).catch((e) => console.warn(`Efeitos do herói indisponíveis: ${e instanceof Error ? e.message : String(e)}`));
      }
    }
    const url = g.heroAnimado;
    if (!url) return;
    const pronto = this.sprites_animados.get(url);
    if (pronto) {
      this.usarSprite(g, pronto);
      return;
    }
    this.carregarSpriteDoHeroi(url).then((s) => {
      this.sprites_animados.set(url, s);
      if (this.lastGame === g) this.usarSprite(g, s);
    }).catch((e) => console.warn(`Sprite do herói indisponível: ${e instanceof Error ? e.message : String(e)}`));
  }

  /** A folha do herói: a do catálogo ou, se ela falhar, a de antes (que já traz a lua desenhada). */
  private async carregarSpriteDoHeroi(url: string): Promise<SpriteAnimado> {
    try {
      const s = await this.carregar(url);
      this.folhasNovas.add(s);
      return s;
    } catch (e) {
      const antes = alternativaDe(url);
      if (!antes) throw e;
      return this.carregar(antes);
    }
  }

  /** A lua da mão do herói `id` (pede os arquivos na primeira vez); null se ele não usa, ou se ainda não chegaram, ou não existem. */
  private luaDoHeroi(id: string): LuaDaMao | null {
    const c = caminhosDoSprite(this.app.content.characters[id]?.spriteAnimado)?.luaNaMao;
    if (!c) return null;
    const feita = this.luasDaMao.get(c.json);
    if (feita !== undefined) return feita;
    if (!this.luasPedidas.has(c.json)) {
      this.luasPedidas.add(c.json);
      this.carregarLua(c.json, c.pasta).then((l) => { this.luasDaMao.set(c.json, l); }).catch(() => { this.luasDaMao.set(c.json, null); });
    }
    return null;
  }

  /** Desenha a lua na mão do herói `id`, se a folha dele é a nova (sem lua) e os arquivos da lua existem. */
  private luaNaMao(id: string, s: SpriteAnimado, x: number, y: number, escala: number, o: { fase: number; de?: number | null; desdeMs?: number; eclipse?: boolean; flash?: boolean; tempoMs: number }): void {
    const lua = this.luaDoHeroi(id);
    if (!lua || !this.folhasNovas.has(s)) return;
    const criarCanvas = typeof document !== "undefined" ? depsDoNavegador.criarCanvas : undefined;
    desenharLuaNaMao(this.ctx, lua, x, y, {
      escala, pixelsPorUnidade: UNIT, pixelFisico: this.scale, ancora: s.def.ancora, quadro: s.quadro, reduzir: this.app.opcoes.reduzirMovimento,
      ...o, ...(criarCanvas ? { criarCanvas } : {}),
    });
  }

  /** A fumaça da capa do herói `id` (pede os arquivos na primeira vez); null se ele não usa, ou se ainda não chegaram, ou não existem. */
  private sombraDoHeroi(id: string): SombraDaCapa | null {
    const c = caminhosDoSprite(this.app.content.characters[id]?.spriteAnimado)?.sombraNaCapa;
    if (!c) return null;
    const feita = this.sombrasDaCapa.get(c.json);
    if (feita !== undefined) return feita;
    if (!this.sombrasPedidas.has(c.json)) {
      this.sombrasPedidas.add(c.json);
      this.carregarSombra(c.json, c.pasta).then((l) => { this.sombrasDaCapa.set(c.json, l); }).catch(() => { this.sombrasDaCapa.set(c.json, null); });
    }
    return null;
  }

  /** Desenha a fumaça atrás do corpo do herói `id`, se a folha dele é a nova (sem fumaça) e os arquivos existem. Vai ANTES de `s.desenhar`. */
  private sombraNaCapa(id: string, s: SpriteAnimado, x: number, y: number, escala: number, o: { nivel: number; de?: number | null; desdeMs?: number; estouro?: { nivel: number; desdeMs: number } | null; tempoMs: number }): void {
    const sombra = this.sombraDoHeroi(id);
    if (!sombra || !this.folhasNovas.has(s)) return;
    desenharSombraDaCapa(this.ctx, sombra, x, y, { escala, pixelsPorUnidade: UNIT, pixelFisico: this.scale, ancora: s.def.ancora, quadro: s.quadro, reduzir: this.app.opcoes.reduzirMovimento, ...o });
  }

  /** As runas da lâmina do herói `id` (pede os arquivos na primeira vez); null se ele não usa, ou se ainda não chegaram, ou não existem. */
  private runasDoHeroi(id: string): RunasDaLamina | null {
    const c = caminhosDoSprite(this.app.content.characters[id]?.spriteAnimado)?.runasNaLamina;
    if (!c) return null;
    const feita = this.runasDaLamina.get(c.json);
    if (feita !== undefined) return feita;
    if (!this.runasPedidas.has(c.json)) {
      this.runasPedidas.add(c.json);
      this.carregarRunas(c.json, c.pasta).then((l) => { this.runasDaLamina.set(c.json, l); }).catch(() => { this.runasDaLamina.set(c.json, null); });
    }
    return null;
  }

  /** Calcula as runas desta vez (só se a folha é a nova, sem runas, e os arquivos existem): nada se não. Desenhe com `desenharRunasDoHeroi`. */
  private runasDaVez(id: string, s: SpriteAnimado, est: EstadoDaLamina, x: number, y: number, escala: number, o: { n: number; sobrecarga: boolean; tempoMs: number } & MudancaDasRunas): { r: RunasDaLamina; lista: RunaDesenhada[] } | null {
    const r = this.runasDoHeroi(id);
    if (!r || !this.folhasNovas.has(s)) return null;
    const reduzir = this.app.opcoes.reduzirMovimento;
    atualizarLamina(est, pontoDaLamina(r, s.quadro), o.tempoMs, reduzir);
    return { r, lista: calcularRunas(est, x, y, { escala, pixelsPorUnidade: UNIT, pixelFisico: this.scale, ancora: s.def.ancora, reduzir, ...o }) };
  }

  private desenharRunasDoHeroi(v: { r: RunasDaLamina; lista: RunaDesenhada[] } | null, frente: boolean): void {
    if (v) desenharRunas(this.ctx, v.r, v.lista, frente);
  }

  /** Acompanha a Carga Arcana: a runa nova que entra na órbita e, se a Carga zerou, o disparo até os inimigos. */
  private mudancaDaCarga(carga: number): MudancaDasRunas & { n: number } {
    const n = quantidadeDeRunas(carga), antes = this.cargaDasRunas, agora = this.game.time;
    if (antes.n !== null && n > antes.n) this.cargaDasRunas = { n, entrada: { de: antes.n, desdeMs: agora }, disparo: antes.disparo ?? null };
    else if (antes.n !== null && n === 0 && antes.n > 0) {
      const vivos = this.game.view.enemies.flatMap((e, i) => (e.dead ? [] : [i]));
      const alvos = (vivos.length > 0 ? vivos : this.game.view.enemies.map((_, i) => i)).map((i) => { const r = this.game.areaDoInimigo(i); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; });
      this.cargaDasRunas = { n, entrada: null, disparo: { n: antes.n, desdeMs: agora, alvos } };
    } else this.cargaDasRunas = { ...antes, n };
    return { ...this.cargaDasRunas, n };
  }

  private usarSprite(g: Game, s: SpriteAnimado): void {
    s.tocar("parado");
    this.heroAnim = s;
    // O dano do ataque só acontece na estocada, e a morte espera a animação.
    this.definirTempo(g);
  }

  /** Atalho de depuração: toca uma das 7 animações do herói (parado, atacar, dano, morrer, defesa, vitoria, habilidade). */
  debugAnimacao(nome: "parado" | "atacar" | "dano" | "morrer" | "defesa" | "vitoria" | "habilidade"): void {
    const s = this.heroAnim;
    if (!s) return;
    if (nome === "atacar") this.iniciarAtaque("ataque", this.game.view.enemies.flatMap((e, i) => (e.dead ? [] : [i])).slice(0, 1), 0);
    else if (nome === "dano") this.iniciarDano(true);
    else if (nome === "defesa") this.iniciarDefesa(0, true);
    else s.tocar(nome);
  }

  /** Atalho de depuração: toca um efeito (corte_arcano, impacto, aura, estocada) no lugar em que ele é usado no jogo. */
  debugEfeito(nome: "corte_arcano" | "impacto" | "aura" | "estocada"): void {
    const alvo = this.game.view.enemies.findIndex((e) => !e.dead);
    if (nome === "estocada") this.efeitoEstocada();
    else if (nome === "aura") this.efeitoNoCorpo(undefined, DURACAO_BUFF_MS);
    else if (nome === "impacto") this.impactoEm(alvo >= 0 ? `e${alvo}` : "p", false);
    else this.efeitoSobreAlvos([alvo >= 0 ? alvo : 0], nome);
  }

  /** Enquanto o jogo espera um descarte, um aviso fixo no alto da cena. */
  private discardPrompt(): void {
    const { ctx, game } = this;
    if (game.discardPending === 0 || game.busy) return;
    const n = game.discardPending;
    rect(ctx, 0, 40, W, 18, "rgba(26,28,44,0.75)");
    tituloEmFonte(ctx, `Descarte ${n} carta${n > 1 ? "s" : ""}`, W / 2, 44, { size: 12, align: "center", color: C.gold });
  }

  private reset(): void {
    this.lastSeq = 0;
    this.rostoDanoT0 = -1e9;
    this.rostoVenceu = false;
    this.rostoMorto = false;
    this.pararAuraVitoria();
    this.bib?.limpar();
    this.bib = null;
    for (const b of this.bibsDosInimigos.values()) b.limpar();
    this.ultimaGarra = null;
    this.congelados.clear(); this.flocos.clear();
    this.marcas.clear();
    this.miraAtiva = null;
    this.salvas = null;
    this.impactos.clear();
    this.tremorTelaT0 = -1e9;
    this.faiscas = [];
    this.projeteisSimples = [];
    this.escudos = [];
    this.flashAte = 0;
    this.tremorAte = 0;
    this.heroAnim = null;
    this.faseDaLua = { fase: null, de: null, desde: -1e9 };
    this.nivelDaCapa = { nivel: null, de: null, desde: -1e9, sombra: 0, estouro: null };
    this.laminaEmCombate = estadoNovoDaLamina();
    this.cargaDasRunas = { n: null };
    this.cardPos.clear();
    this.launched.clear();
    this.flying = [];
    this.floats = [];
    this.shakes.clear();
    this.lunges.clear();
    this.cartasPiscando.clear(); // o relógio do combate novo volta a zero: um tremor antigo tremeria a carta de mesmo uid
    this.zoomT.clear();
    this.fantasmas = [];
    this.aliadoAnims.clear();
    this.aliadoPedidos.clear();
    this.inimigoAnims.clear();
    this.inimigoPedidos.clear();
    this.inimigoMorrendo.clear();
    this.sublimados.clear();
    this.aliadoFatores.clear();
    this.posAliados.clear();
    this.agendados = [];
    this.erguerDepoisDe = 0;
    this.banner = null;
    // Cenário da luta: a imagem do ato e do tipo de sala (variação sorteada pela semente da luta) e as partículas do ato.
    const g = this.game;
    this.cenarioPath = escolherCenario(g.state.act, tipoDeCenarioDaLuta(g.state.kind), g.seed);
    this.particulas = new ParticulasDeCenario(g.state.act, g.seed, { w: W, h: H, chaoY: CHAO_Y }, this.app.modoToque ? 0.5 : 1);
  }

  /** Depois de lidos os efeitos do quadro, a posição de quem saiu da mão não serve mais. */
  private forgetCardsOutsideHand(): void {
    const inHand = new Set(this.game.view.hand.map((c) => c.uid));
    for (const uid of this.cardPos.keys()) if (!inHand.has(uid)) this.cardPos.delete(uid);
    for (const uid of this.cartasPiscando.keys()) if (!inHand.has(uid)) this.cartasPiscando.delete(uid);
  }

  // ---------- Efeitos vindos dos eventos ----------

  private key(ref: FxTarget): string {
    return typeof ref === "object" ? `a${ref.ally}` : ref === "player" ? "p" : `e${ref}`;
  }

  /** Onde o alvo de um efeito está agora na tela (o herói, um inimigo ou um aliado em campo). */
  private rectDoAlvo(ref: FxTarget): Rect {
    if (typeof ref !== "object") return ref === "player" ? this.game.areaDoHeroi() : this.game.areaDoInimigo(ref);
    const i = this.game.view.allies.findIndex((a) => a.uid === ref.ally);
    return allyRect(Math.max(0, i), this.game.view.allies.length, this.alturaDoAliadoNaTela(this.game.view.allies[Math.max(0, i)]), this.game.esqDosInimigos());
  }

  /**
   * Pixels internos por pixel da arte para quem está na `fileira`: uma escala só para herói, aliados e inimigos. Na tela ela dá um
   * número INTEIRO de pixels físicos por pixel da arte (arredonda para baixo a partir de `ESCALA_BASE`, conforme a resolução); a fileira
   * de trás usa ~90% disso, também inteiro (se arredondar para baixo cortaria mais de 30%, como com 2 ou 3 pixels, fica igual à da frente).
   */
  pxDeTelaPorPixelDaArte(fileira: "frente" | "tras" = "frente", base = ESCALA_BASE): number {
    // Escala fracionária (janela que não é múltipla de 960x540): arredondar para baixo tiraria até metade do tamanho (1,8 → 1), então usa a escala exata.
    if (!this.escalaInteira()) return base * this.scale * (fileira === "tras" ? 0.9 : 1);
    const frente = Math.max(1, Math.floor(base * this.scale + 1e-6));
    if (fileira === "frente") return frente;
    const tras = Math.floor(0.9 * frente + 1e-6);
    return tras >= 0.7 * frente - 1e-9 && tras >= 1 ? tras : frente;
  }

  /** A escala da tela é um número inteiro de pixels físicos por pixel interno (aí a arte pode ficar em blocos inteiros). */
  private escalaInteira(): boolean {
    return Math.abs(this.scale - Math.round(this.scale)) < 1e-6;
  }

  escalaArte(fileira: "frente" | "tras" = "frente"): number {
    return this.pxDeTelaPorPixelDaArte(fileira) / this.scale;
  }

  /**
   * Pixels internos por pixel da folha do inimigo: a escala da arte vezes o `escala` dele (as folhas de 160), ou, nas de 288/384
   * (`escalaDesenho`), a `escalaDesenho` inteira em pixels de tela (1 px por pixel) e, só com ajuste de `escala` (o goblin-menor), a fração exata.
   */
  private escalaDoInimigo(arte: SpriteDeInimigo, fileira: "frente" | "tras"): number {
    if (arte.escalaDesenho === undefined) return this.escalaArte(fileira) * arte.escala;
    if (arte.escala === 1) return this.pxDeTelaPorPixelDaArte(fileira, arte.escalaDesenho) / this.scale;
    return arte.escalaDesenho * arte.escala * (fileira === "tras" ? ESCALA_TRAS : 1);
  }

  /** Pixels internos por pixel da folha do aliado `defId`: a escala da arte, ou a `escalaDesenho` do catálogo (folhas de 288, a 1 px por pixel). */
  private escalaDoAliado(defId: string, fileira: "frente" | "tras"): number {
    return this.pxDeTelaPorPixelDaArte(fileira, SPRITES_ALIADOS[defId]?.escalaDesenho ?? ESCALA_BASE) / this.scale;
  }

  /** Escala de uma biblioteca de efeitos desenhada junto a um aliado: nas bibliotecas 288, a do herói vezes o campo; nas antigas, a `esc` do aliado. */
  private escalaDosEfeitosNoLugar(lugar: AllyPlace, esc: number): number {
    return this.bib?.escalaPropria ? this.escalaDoHeroi() * this.campoDe(lugar) : esc;
  }

  private nInimigos(): number { return this.game.state.enemies.length; }

  private consumeFx(): void {
    const g = this.game;
    for (const entry of g.fx) {
      if (entry.seq <= this.lastSeq) continue;
      this.lastSeq = entry.seq;
      const fx = entry.fx;
      switch (fx.type) {
        case "float": {
          const r = this.rectDoAlvo(fx.target);
          const n = this.floats.filter((f) => g.time - f.t0 < 700 && Math.abs(f.x - (r.x + r.w / 2)) < 4).length;
          this.floats.push({ x: r.x + r.w / 2, y: r.y - 22 - n * 10, text: fx.text, color: FX_COLOR[fx.color], tipo: fx.color, t0: entry.t, ...(fx.fonte ? { icone: iconeDaFonte(fx.fonte) } : {}) });
          break;
        }
        case "cartaPisca": this.cartasPiscando.set(fx.uid, g.time); break;
        case "faisca": this.faiscaEm(fx.target, faiscaDoTipo(fx.tipo)); if (fx.reacao) this.rajadaDeReacao(fx.reacao, fx.target); break;
        case "shake":
          // Dano que passou (o golpe acertou): impacto no alvo, com parada, flash, tremor de tela e recuo.
          if (fx.target === "player") this.rostoDanoT0 = g.time;
          this.impactoEm(this.key(fx.target), true, fx.peso ?? "leve");
          // Todo dano sem efeito próprio no contato (status, aliados, espinhos, relíquias, quem não tem "impacto") ganha a faísca padrão.
          const tipoDoGolpe = fx.tipo ?? (typeof fx.target === "number" ? this.tipoDoAtaque : this.tipoDoInimigo);
          if (fx.propria || fx.fonte || typeof fx.target === "object" || !this.bib?.nomes.includes("impacto")) this.faiscaEm(fx.target, faiscaDoTipo(tipoDoGolpe));
          // Tique de status (Brasa, Sangramento, Veneno): som curto; o golpe: contato do tipo, e o peso por cima.
          if (!fx.propria && !fx.fonte && typeof fx.target !== "number") this.impactoDeInimigo(fx.target, fx.peso ?? "leve");
          const panDoGolpe = this.game.panDoAlvo(fx.target); // o lado da tela de quem recebe; golpe em todos e aliado: centro
          const opcoesDoSom = panDoGolpe === undefined ? {} : { pan: panDoGolpe };
          if (fx.propria) this.app.som.tocar(somDoTique(tipoDoGolpe), opcoesDoSom);
          else for (const som of camadasDoGolpe(fx.peso ?? "leve", tipoDoGolpe)) this.app.som.tocar(som, opcoesDoSom);
          if (typeof fx.target === "object") this.aliadoAnims.get(fx.target.ally)?.tocar("dano"); // aliado com arte: animação de dano
          else if (fx.target !== "player") this.tocarDoInimigo(fx.target, "dano");
          if (typeof fx.target !== "number" && this.ultimaGarra && g.time - this.ultimaGarra.t < 1500) this.garraNoAlvo(fx.target);
          if (fx.target === "player" && this.heroAnim && !(fx.propria && this.heroAnim.nome === "habilidade")) this.iniciarDano();
          break;
        case "lunge":
          this.lunges.set(this.key(fx.enemy), entry.t);
          // Gesto do sprite: ataque → "atacar"; buff → "rugido" (se a folha tem); as demais ações ficam paradas.
          const gesto = fx.acao ? SPRITES_INIMIGOS[this.game.view.enemies[fx.enemy]?.defId ?? ""]?.gestos?.[fx.acao] : undefined;
          this.tipoDoInimigo = fx.tipoDano ?? "contundente";
          this.ultimoAtaqueInimigo = { enemy: fx.enemy, acao: fx.acao, t: entry.t };
          if (fx.acao) { this.efeitosDaAcaoDoInimigo(fx.enemy, fx.acao); this.projetilDoInimigo(fx.enemy, fx.acao); }
          if (gesto) this.tocarDoInimigo(fx.enemy, gesto); // o gesto escolhido para a ação (o Dragão: garra, sopro, rugido...)
          else if (fx.acao?.startsWith("chamar")) this.tocarDoInimigo(fx.enemy, "invocar"); // o Senhor da Cripta chamando esqueletos
          else if (fx.intencao === "attack") this.tocarDoInimigo(fx.enemy, "atacar");
          else if (fx.intencao === "buff") this.tocarDoInimigo(fx.enemy, "rugido");
          break;
        case "allyLunge":
          this.lunges.set(`a${fx.uid}`, entry.t);
          this.tipoDoAtaque = fx.tipoDano ?? "contundente";
          this.aliadoAnims.get(fx.uid)?.tocar("atacar");
          break;
        case "allyGone": {
          // Com arte: o sprite toca o "morrer" inteiro e só então some (vale para morte, sacrifício e fim do tempo do Espírito).
          const anim = this.aliadoAnims.get(fx.ally.uid);
          this.aliadoAnims.delete(fx.ally.uid);
          this.aliadoPedidos.delete(fx.ally.uid);
          // (o fator fica: o aliado some em fade no tamanho em que estava)
          anim?.tocar("morrer");
          this.fantasmas.push({ ally: fx.ally, index: fx.index, total: this.game.view.allies.length + 1, t0: entry.t, ...(anim ? { anim } : {}) });
          break;
        }
        case "banner": this.banner = { text: fx.text, t0: entry.t }; break;
        case "death":
          if (fx.target === "player") {
            this.heroAnim?.tocar("morrer");
            this.rostoMorto = true;
          } else {
            // Inimigo com arte: toca o "morrer" inteiro e só então some.
            const en = this.game.view.enemies[fx.target];
            const anim = en ? this.inimigoAnims.get(en.uid) : undefined;
            if (en && fx.sublimacao) this.sublimados.set(en.uid, entry.t); // Sublimação: o corpo vira vapor, sem o "morrer"
            else if (en && anim) { anim.tocar("morrer"); this.inimigoMorrendo.set(en.uid, {}); }
          }
          break;
        case "victory":
          this.rostoVenceu = true;
          // Vitória: toca uma vez e fica no último quadro até sair do combate.
          if (!this.rostoMorto && this.heroAnim?.nome !== "morrer") {
            this.heroAnim?.tocar("vitoria");
            this.iniciarAuraVitoria();
          }
          break;
        case "cardPlay": {
          const jogada = this.app.content.cards[fx.card.id];
          const tipo = jogada ? tipoDeJogada(jogada) : null;
          let efeito = this.efeitoNaBiblioteca(jogada?.efeito);
          this.tipoDoAtaque = fx.tipoDano ?? "contundente";
          const vivos = g.view.enemies.flatMap((e, i) => (e.dead ? [] : [i]));
          const passou = g.time - entry.t;
          let alvos = fx.target !== undefined ? [fx.target] : vivos;
          // Carta cuja explosão depende do "Volátil:" (Pó de Faísca): com ele a Detonação cai em todos; sem ele, só o pó no alvo.
          if (efeito === "detonacao" && jogada?.effects.some((e) => "if" in e && e.if?.type === "instability")) {
            if (fx.volatil) alvos = vivos;
            else efeito = "impacto_pocao";
          }
          // Guerreiro: o corte vira o corte de Fúria quando o bônus de Fúria da carta está ativo (Golpe Pesado com Fúria 3).
          if (efeito === "corte" && this.bib?.nomes.includes("corte_furia")) {
            const exige = jogada?.effects.find((e) => e.type === "spendStatus" && e.status === "furia" && e.if?.type === "hasStatus");
            const min = exige && exige.type === "spendStatus" && exige.if?.type === "hasStatus" ? (exige.if.min ?? 1) : null;
            if (min !== null && (fx.furia ?? 0) >= min) efeito = "corte_furia";
          }
          // Elfa: o ataque que gasta Mira solta a flecha carregada; as cartas de vários golpes ou alvos mandam uma salva por golpe.
          if (efeito === "flecha" && (fx.mira ?? 0) > 0 && this.bib?.nomes.includes("flecha_carregada")) efeito = "flecha_carregada";
          if (efeito === "flecha" || efeito === "flecha_carregada" || efeito === "chuva") this.salvas = this.salvasDaCarta(jogada!, fx.target, vivos, efeito === "chuva");
          // O Detonador já ganha a explosão do evento "Detonação!": a da carta não repete.
          if (efeito === "detonacao" && jogada?.effects.some((e) => e.type === "detonate")) this.detonacaoDaCartaAte = g.time + 1500;
          // Pacto Funerário que invoca: os ossos só se erguem depois da lápide (que sai no auge do gesto e dura uma volta).
          if (efeito === "pacto_funerario" && this.heroAnim && this.bib?.nomes.includes(efeito) && jogada?.effects.some((e) => e.type === "summonAlly")) {
            this.erguerDepoisDe = g.time + this.heroAnim.duracaoMs("habilidade", this.heroAnim.quadroDe("habilidade", QUADRO_GOLPE_HABILIDADE)) + this.bib.duracaoMs(efeito) - passou;
          }
          if (this.heroAnim && tipo) {
            if (tipo === "ataque" || tipo === "estocada" || tipo === "investida" || tipo === "dimensional") {
              this.iniciarAtaque(tipo, alvos, passou, efeito);
            }
            else if (tipo === "defesa") this.iniciarDefesa(passou, false, efeito);
            else {
              const sobreInimigos = efeito !== undefined && EFEITOS_SOBRE_INIMIGOS.has(efeito);
              this.iniciarHabilidade(tipo === "buff", efeito, jogada?.target === "self" && !sobreInimigos ? null : alvos);
            }
          }
          // Bruxa: a carta que ataca e também dá bloqueio (Aurora) levanta a lua à frente dela, além do efeito do golpe.
          if (tipo === "ataque" && jogada?.effects.some((e) => e.type === "block") && this.heroAnim && this.escudoProprio()?.nome === "escudo_luar") {
            this.agendados.push({ ate: g.time + 200, fn: () => this.tocarEscudoProprio() });
          }
          // Efeito além do próprio da carta, sobre todos os inimigos vivos (Era Glacial: a barreira no herói e o gelo neles).
          if (jogada?.efeitoAlvos) { const extra = jogada.efeitoAlvos; const todos = vivos; this.agendados.push({ ate: g.time + 200, fn: () => this.efeitoSobreAlvos(todos, extra) }); }
          // A carta sai da mão direto para o destino (descarte, exaustão ou barra de Poderes), sem parar no campo.
          const def = this.app.content.cards[fx.card.id]!;
          const from = this.cardPos.get(fx.card.uid) ?? { x: HAND_FALLBACK.x, y: HAND_FALLBACK.y };
          const dest = destinationOf(def);
          const to = this.destinationPoint(dest, def.id);
          this.launched.add(fx.card.uid);
          this.flying.push({ card: fx.card, from, to, t0: entry.t, dur: PLAY_FLIGHT_MS, shrink: dest === "power" ? 1 - POWER_ICON / CARD_W : 0 });
          break;
        }
        case "efeitoSobreInimigos":
          if (fx.nome === "detonacao" && g.time < this.detonacaoDaCartaAte) break; // a carta (Detonador) já tocou a dela
          this.efeitoSobreAlvos(fx.alvos, fx.nome);
          break;
        case "efeitoNoAliado": this.efeitoNoAliado(fx.nome, fx.index); break;
        case "ataqueDoHeroi":
          if (this.heroAnim) this.iniciarAtaque("ataque", [fx.alvo], 0, fx.nome);
          else this.efeitoSobreAlvos([fx.alvo], fx.nome);
          break;
        case "efeitoNoHeroi": if (this.bib?.nomes.includes(fx.nome)) this.efeitoNoCorpo(fx.nome, DURACAO_BUFF_MS); break;
        case "cardGone": {
          const from = this.cardPos.get(fx.card.uid) ?? { x: HAND_FALLBACK.x, y: HAND_FALLBACK.y };
          this.cardPos.delete(fx.card.uid);
          // Carta jogada: a viagem já começou quando ela foi jogada.
          if (this.launched.delete(fx.card.uid)) break;
          const pile = fx.to === "exhaust" ? EXHAUST_PILE : DISCARD_PILE;
          this.flying.push({
            card: fx.card, from,
            to: { x: pile.x + (pile.w - CARD_W) / 2, y: pile.y + (pile.h - CARD_H) / 2 },
            t0: entry.t, dur: 260, shrink: 0,
          });
          break;
        }
      }
    }
  }

  /** Retângulo (em unidades) que o herói animado ocupa, para as dicas não o cobrirem: do chão até o topo do desenho (sprite de 160: y 28). */
  private areaDoSprite(): Rect {
    const chaoY = HERO.y + HERO.h - 2;
    const alto = ((this.heroAnim?.def.ancora.y ?? 152) - 8) * this.escalaDoHeroi() / UNIT; // o desenho começa ~8 px abaixo do topo do quadro
    const topo = Math.max(4, Math.round(chaoY - alto));
    return { x: HERO_CX - 48, y: topo, w: 96, h: HERO.y + HERO.h - topo };
  }

  /** O efeito de escudo próprio do herói (da biblioteca dele) e o ponto, em unidades, em que ele cai; null se não tem. */
  private escudoProprio(): { nome: string; x: number; y: number } | null {
    const nome = Object.keys(ESCUDO_PX_POR_EFEITO).find((n) => this.bib?.nomes.includes(n));
    if (!nome) return null;
    const { chao } = this.pontosDoHeroi();
    if (this.bib?.escalaPropria) return { nome, x: chao.x, y: chao.y }; // 288: o quadro inteiro ancora nos pés, como o herói
    const k = this.kDosPontos();
    const px = ESCUDO_PX_POR_EFEITO[nome]!;
    return { nome, x: chao.x + Math.round(px.x * k) / UNIT, y: chao.y + Math.round(px.y * k) / UNIT };
  }

  /** Pontos do herói, em unidades: o chão (onde fica a âncora), a mão (de onde nasce a estocada) e o meio do corpo. */
  private origemDoEfeito() {
    return ORIGEM_DO_EFEITO_PX[this.app.content.characters[this.app.run.character]?.spriteAnimado ?? ""];
  }

  private pontosDoHeroi() {
    const chao = { x: HERO.x + HERO.w / 2, y: HERO.y + HERO.h - 2 };
    const k = this.kDosPontos();
    const o = this.origemDoEfeito() ?? MAO_DO_HEROI_PX;
    return {
      chao,
      mao: { x: chao.x + Math.round(o.x * k) / UNIT, y: chao.y + Math.round(o.y * k) / UNIT },
      corpo: { x: chao.x, y: chao.y - Math.round(CORPO_DO_HEROI_PX * k) / UNIT },
    };
  }

  /**
   * Escala de um efeito para ele medir `alvoFisico` pixels de tela de largura (ou de altura) quando o desenho visível dele tem
   * `visivel` pixels. Inteira (para baixo) sempre que dá; só quando nem 1 pixel de tela por pixel do efeito cabe, fica a fração.
   * Devolve pixels internos por pixel do efeito.
   */
  private escalaDoEfeito(alvoFisico: number, visivel: number): number {
    const fis = alvoFisico / visivel;
    return (fis >= 1 && this.escalaInteira() ? Math.floor(fis + 1e-6) : fis) / this.scale;
  }

  /**
   * Efeito no aliado do lugar `index` da fila. Invocação (`erguer_ossos`): as duas camadas da biblioteca (`erguer_ossos_atras/frente`
   * do Necromante, `brotar_atras/frente` do Guardião) tocam no mesmo instante, com a base nos pés do aliado e ~1,8x a largura dele;
   * a de trás é desenhada ATRÁS do sprite e a da frente NA FRENTE dele (depois do Pacto Funerário se foi ele quem invocou). Sem
   * as camadas, vale o `erguer_ossos` antigo (atrás do sprite). `explosao_ossos` cobre o aliado sacrificado (~1,2x a altura, no
   * meio do corpo) e `cura` o aliado curado (~1,2x a altura). A escala vem do tamanho DAQUELE aliado (a do herói, ou a da fileira de trás).
   */
  private efeitoNoAliado(nome: "erguer_ossos" | "explosao_ossos" | "cura", index: number): void {
    const bib = this.bib;
    if (!bib) return;
    const camadas = nome === "erguer_ossos" ? this.camadasDeInvocacao() : null;
    if (camadas === null && !bib.nomes.includes(nome)) return;
    const alvo = this.game.view.allies[index];
    if (!alvo) return;
    const uid = alvo.uid;
    const tocar = () => {
      const total = this.game.view.allies.length;
      const i = this.game.view.allies.findIndex((a) => a.uid === uid);
      if (i < 0) return;
      const p = allyPlace(i, total, this.game.esqDosInimigos());
      const arte = SPRITES_ALIADOS[alvo.defId];
      // Largura e altura do aliado em pixels de tela: o sprite (pixels da arte) ou a forma simples (os aliados sem arte).
      let largura: number, altura: number;
      if (arte) {
        const px = this.pxDeTelaPorPixelDaArte(p.fileira, arte.escalaDesenho) * fatorDoAliado(alvo.stage, alvo.noGrowth) * this.campoDe(p); // no tamanho do estágio dele e do campo
        largura = arte.largura * px;
        altura = arte.altura * px;
      } else {
        const fk = ALLY_FORMA_ESCALA * p.escala;
        largura = ALLY_FORMA_W * fk * UNIT * this.scale;
        altura = 22 * fk * UNIT * this.scale;
      }
      const meioDoCorpo = p.feet - altura / this.scale / UNIT / 2;
      if (bib.escalaPropria) { // 288: o quadro inteiro ancora nos pés do aliado, a 1 px por pixel (vezes o campo)
        const escala = this.escalaDoHeroi() * this.campoDe(p);
        const fator = fatorDoCorpo(altura / this.scale, escala); // pelo corpo DESTE aliado
        if (camadas) {
          bib.tocarEfeito(camadas.atras, p.cx, p.feet, { escala, fator, atrasDe: uid });
          if (camadas.frente) bib.tocarEfeito(camadas.frente, p.cx, p.feet, { escala, fator, frenteDe: uid });
        } else bib.tocarEfeito(nome, p.cx, p.feet, { escala, fator });
      } else if (camadas) {
        const escala = this.escalaDoEfeito(ANEL_LARGURA * largura, TAMANHO_VISIVEL_POR_EFEITO[camadas.atras]!.w);
        bib.tocarEfeito(camadas.atras, p.cx, p.feet, { escala, atrasDe: uid });
        if (camadas.frente) bib.tocarEfeito(camadas.frente, p.cx, p.feet, { escala, frenteDe: uid });
      } else if (nome === "erguer_ossos") {
        bib.tocarEfeito(nome, p.cx, p.feet, { escala: this.escalaDoEfeito(ANEL_LARGURA * largura, TAMANHO_VISIVEL_POR_EFEITO[nome]!.w), atrasDe: uid });
      } else {
        bib.tocarEfeito(nome, p.cx, meioDoCorpo, { escala: this.escalaDoEfeito(1.2 * altura, TAMANHO_VISIVEL_POR_EFEITO[nome]!.h) });
      }
    };
    const agora = this.game.time;
    if (nome === "erguer_ossos" && this.erguerDepoisDe > agora) this.agendados.push({ ate: this.erguerDepoisDe, fn: tocar });
    else tocar();
  }

  /** As camadas de invocação da biblioteca do herói (trás e frente), ou o `erguer_ossos` de uma camada só (frente ausente); null sem nenhum. */
  private camadasDeInvocacao(): { atras: string; frente: string | null } | null {
    const nomes = this.bib?.nomes ?? [];
    for (const base of ["erguer_ossos", "brotar"]) {
      if (nomes.includes(`${base}_atras`) && nomes.includes(`${base}_frente`)) return { atras: `${base}_atras`, frente: `${base}_frente` };
    }
    return nomes.includes("erguer_ossos") ? { atras: "erguer_ossos", frente: null } : null;
  }

  /**
   * O fator dos efeitos 288 que acontecem NO personagem: altura do corpo de quem recebe (a caixa `r` do corpo visível, em unidades) pela escala com que a
   * biblioteca é desenhada, ÷ 240, entre 0,5 e 1,45. Projéteis, cortes em voo e os cristais do Congelado (que têm 3 tamanhos) ficam de fora.
   * Bibliotecas que não são 288 (as antigas escalam por outros meios) não mudam.
   */
  private fatorNoAlvo(bib: BibliotecaDeEfeitos | null, nome: string, r: Rect, escalaDaBib = this.escalaDosEfeitos()): { fator?: number } {
    if (!bib?.escalaPropria || !escalaComOCorpo(nome)) return {};
    return { fator: fatorDoCorpo(r.h * UNIT, escalaDaBib) };
  }

  /** Escala por alvo do impacto (só os que têm tamanho visível conhecido): do tamanho da caixa do inimigo. */
  private opcoesDoImpacto(nome: string, alvo: Rect): { escala?: number; fator?: number } {
    const visivel = TAMANHO_VISIVEL_POR_EFEITO[nome];
    if (this.bib?.escalaPropria) return this.fatorNoAlvo(this.bib, nome, alvo); // 288: 1 px por pixel, vezes o fator do corpo de quem recebe
    return visivel ? { escala: this.escalaDoEfeito(alvo.w * UNIT * this.scale, visivel.w) } : {};
  }

  /** Pede os efeitos próprios dos inimigos que estão no combate (uma vez por JSON); eles aparecem quando chegam. */
  private garantirEfeitosDosInimigos(): void {
    for (const en of this.game.view.enemies) {
      const url = SPRITES_INIMIGOS[en.defId]?.efeitos;
      if (!url || this.bibsDosInimigosPedidas.has(url)) continue;
      this.bibsDosInimigosPedidas.add(url);
      this.carregarFx(url).then((b) => { this.bibsDosInimigos.set(url, b); })
        .catch((e) => console.warn(`Efeitos do inimigo indisponíveis: ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  /** A biblioteca de efeitos, o lugar e a escala do inimigo `i` (null se ele não tem efeitos próprios ou ainda não chegaram). */
  private efeitosDoInimigo(i: number): { bib: BibliotecaDeEfeitos; arte: SpriteDeInimigo; lugar: Lugar; esc: number } | null {
    const en = this.game.view.enemies[i];
    const arte = en ? SPRITES_INIMIGOS[en.defId] : undefined;
    const bib = arte?.efeitos ? this.bibsDosInimigos.get(arte.efeitos) : undefined;
    if (!en || !arte || !bib) return null;
    const ids = this.game.view.enemies.map((e) => e.defId);
    const lugar = enemyPlace(i, ids.length, ids);
    return { bib, arte, lugar, esc: this.escalaDoInimigo(arte, lugar.fileira) };
  }

  /**
   * Os efeitos das ações do Vharzul: o sopro sai da boca e vai para a esquerda até o herói (junto com a animação "sopro") e, ao
   * terminar, o impacto_fogo cai no herói e nos aliados; o rugido nasce no corpo dele; a garra cai nos alvos (ver `garraNoAlvo`).
   */
  private efeitosDaAcaoDoInimigo(i: number, acao: string): void {
    if (acao !== "garra" && acao !== "rajada") this.ultimaGarra = null;
    const e = this.efeitosDoInimigo(i);
    if (!e) return;
    const { bib, lugar, esc } = e;
    const u = (px: number) => (px * esc) / UNIT; // pixels da arte do dragão em unidades da tela
    const agora = this.game.time;
    if (acao === "sopro" || acao === "sopro-infernal") {
      const nome = acao === "sopro" ? "sopro" : "sopro_infernal";
      if (!bib.nomes.includes(nome)) return;
      const boca = { x: lugar.cx - u(BOCA_DO_DRAGAO_PX.x), y: lugar.feet - u(BOCA_DO_DRAGAO_PX.y) };
      // O fogo cobre da boca até o herói: o comprimento visível do sopro (380 px da arte) vira essa distância.
      const alcance = Math.max(40, boca.x - (HERO.x + HERO.w / 2));
      const k = (alcance * UNIT) / SOPRO_VISIVEL_PX;
      this.agendados.push({ ate: agora + SOPRO_COMECA_MS, fn: () => {
        bib.tocarEfeito(nome, boca.x, boca.y, {
          origem: { x: 383, y: 95 }, escala: k, escalaY: 1.4, // 1,4x mais grosso, mesmo comprimento
          aoTerminar: () => this.impactoDoSopro(bib),
        });
      } });
    } else if (acao === "furia-do-dragao") {
      if (bib.nomes.includes("rugido")) bib.tocarEfeito("rugido", lugar.cx, lugar.feet - u(CORPO_DO_DRAGAO_PX), { escala: esc });
    } else if (acao === "garra" || acao === "rajada") this.ultimaGarra = { enemy: i, t: agora };
  }

  /** O fogo do sopro chegou: o impacto_fogo cai no herói e em cada aliado vivo. */
  private impactoDoSopro(bib: BibliotecaDeEfeitos): void {
    if (!bib.nomes.includes("impacto_fogo")) return;
    const alvos: FxTarget[] = ["player", ...this.game.view.allies.filter((a) => a.hp > 0).map((a) => ({ ally: a.uid }))];
    for (const t of alvos) {
      const r = this.rectDoAlvo(t);
      bib.tocarEfeito("impacto_fogo", r.x + r.w / 2, r.y + r.h / 2, { escala: this.escalaDoEfeito(r.h * UNIT * this.scale * 1.1, 167) });
    }
  }

  /** A garra do dragão cai em quem apanhou o golpe dele (no quadro em que o dano entra). */
  private garraNoAlvo(alvo: FxTarget): void {
    const e = this.ultimaGarra ? this.efeitosDoInimigo(this.ultimaGarra.enemy) : null;
    if (!e || !e.bib.nomes.includes("garra")) return;
    const r = this.rectDoAlvo(alvo);
    e.bib.tocarEfeito("garra", r.x + r.w / 2, r.y + r.h / 2, { escala: this.escalaDoEfeito(r.h * UNIT * this.scale * 1.1, 168) });
  }

  private rodarAgendados(agora: number): void {
    if (this.agendados.length === 0) return;
    const prontos = this.agendados.filter((a) => a.ate <= agora);
    this.agendados = this.agendados.filter((a) => a.ate > agora);
    for (const a of prontos) a.fn();
  }

  /** O gelo em loop sobre cada inimigo Congelado, na altura dele; some quando o Congelado acaba. */
  private congelados = new Map<number, EfeitoAtivo>();
  private inimigoCongelado(uid: number): boolean {
    const en = this.game.view.enemies.find((e) => e.uid === uid);
    return !!en && !en.dead && (en.statuses["frozen"] ?? 0) > 0;
  }
  private sincronizarCongelados(): void {
    const bib = this.bib;
    if (!bib) return;
    this.game.view.enemies.forEach((en, i) => {
      const congelado = !en.dead && (en.statuses["frozen"] ?? 0) > 0;
      const ativo = this.congelados.get(en.uid);
      if (ativo && (!congelado || ativo.terminou)) { if (ativo.terminou) ativo.parar(); else ativo.sair(); this.congelados.delete(en.uid); } // descongelou: os cristais encolhem e se desfazem (os flocos se dispersam junto)
      if (!congelado || this.congelados.has(en.uid)) return;
      const arte = SPRITES_INIMIGOS[en.defId];
      const chefe = this.app.content.acts.some((a) => a.boss === en.defId);
      const nome = nomeDoGelo(arte?.altura ?? 0, chefe);
      if (!bib.nomes.includes(nome)) return; // sem a arte dos cristais, fica só o tom de gelo no sprite
      const r = this.game.areaDoInimigo(i);
      // Preso nos pés (a base do corpo, nos voadores), entrando do chão em 0,25 s (sem "reduzir movimento": já inteiro), na vez do inimigo (depois do sprite, antes da barra).
      const cristais = bib.tocarEfeito(nome, r.x + r.w / 2, r.y + r.h, { duracaoMs: 600_000, inimigo: en.uid, ...(this.app.opcoes.reduzirMovimento ? {} : { entradaMs: ENTRADA_DOS_CRISTAIS_MS }) });
      cristais.banda = () => this.bandaDoCongelado(en.uid); // a mesma faixa do corpo, sincronizada
      this.congelados.set(en.uid, cristais);
    });
  }

  /** Elfa: o alvo da Marca em loop sobre cada inimigo marcado (some quando a Marca acaba) e a Mira em loop sobre ela enquanto ela a tiver. */
  private marcas = new Map<number, EfeitoAtivo>();
  private miraAtiva: EfeitoAtivo | null = null;
  private sincronizarMarcaEMira(): void {
    const bib = this.bib;
    if (!bib) return;
    if (bib.nomes.includes("marca")) {
      this.game.view.enemies.forEach((en, i) => {
        const marcado = !en.dead && (en.statuses["mark"] ?? 0) > 0;
        const ativo = this.marcas.get(en.uid);
        if (ativo && (!marcado || ativo.terminou)) { ativo.parar(); this.marcas.delete(en.uid); }
        if (!marcado || this.marcas.has(en.uid)) return;
        const r = this.game.areaDoInimigo(i);
        const escala = bib.escalaPropria ? undefined : this.escalaDoEfeito(r.h * UNIT * this.scale * 0.8, TAMANHO_VISIVEL_POR_EFEITO["marca"]!.h);
        this.marcas.set(en.uid, bib.tocarEfeito("marca", r.x + r.w / 2, r.y + r.h / 2, { ...(escala !== undefined ? { escala } : this.fatorNoAlvo(bib, "marca", r)), duracaoMs: 600_000 }));
      });
    }
    if (bib.nomes.includes("mira")) {
      const tem = this.game.view.player.hp > 0 && (this.game.view.player.statuses["mira"] ?? 0) > 0;
      if (this.miraAtiva && (!tem || this.miraAtiva.terminou)) { this.miraAtiva.parar(); this.miraAtiva = null; }
      if (tem && !this.miraAtiva) { const { corpo, chao } = this.pontosDoHeroi(); const p = bib.escalaPropria ? chao : corpo; this.miraAtiva = this.tocarNoHeroi("mira", p.x, p.y, { duracaoMs: 600_000 }); } // 288: o quadro ancora nos pés
    }
  }

  /** Um efeito (corte_arcano, impacto, corte_dimensional...) com o centro sobre cada inimigo alvo (o herói que não o tem não mostra nada). */
  /**
   * Onde pôr o efeito `nome` num alvo de caixa `r`: com `apoio` "pes", a base do corpo (os pés; nos voadores a base dele, não o chão) no meio do corpo;
   * senão o centro da caixa. `heroi`: a caixa do herói vai 2 unidades abaixo dos pés.
   */
  private pontoDoEfeito(bib: BibliotecaDeEfeitos, nome: string, r: Rect, heroi = false): Pt {
    const x = r.x + r.w / 2;
    return bib.nomes.includes(nome) && bib.apoioDe(nome) === "pes" ? { x, y: r.y + r.h - (heroi ? 2 : 0) } : { x, y: r.y + r.h / 2 };
  }

  private efeitoSobreAlvos(alvos: number[], nome: string): void {
    if (!this.bib?.nomes.includes(nome)) return;
    for (const i of alvos) {
      const r = this.game.areaDoInimigo(i);
      const ponto = this.pontoDoEfeito(this.bib, nome, r);
      // Efeito em loop (a singularidade) precisa de uma duração, senão giraria até o fim do combate.
      const noCorpo = this.fatorNoAlvo(this.bib, nome, r);
      this.bib.tocarEfeito(nome, ponto.x, ponto.y, this.bib.def(nome).loop ? { duracaoMs: DURACAO_LOOP_MS, ...noCorpo } : EFEITOS_NA_ESCALA_DO_ALVO.has(nome) ? this.opcoesDoImpacto(nome, r) : noCorpo);
    }
  }

  /**
   * Efeito de uma carta de ataque: o projétil estelar voa da mão do herói ao alvo; o frasco do Alquimista voa da mão esticada
   * e, ao chegar, toca o impacto da poção no alvo; os demais caem sobre cada alvo.
   */
  private efeitoDaCarta(alvos: number[], nome: string): void {
    // Carta de vários golpes (Flechas Gêmeas, Tempestade) ou de vários alvos (Ricocheteante): uma salva por golpe, uma depois da outra.
    const salvas = this.salvas;
    this.salvas = null;
    if (salvas && salvas.length > 0 && this.bib?.nomes.includes(nome)) {
      salvas.forEach((a, k) => { if (k === 0) this.efeitoDeUmaSalva(a, nome); else this.agendados.push({ ate: this.game.time + k * SALVA_INTERVALO_MS, fn: () => this.efeitoDeUmaSalva(a, nome) }); });
      return;
    }
    this.efeitoDeUmaSalva(alvos, nome);
  }

  /** Os alvos de cada golpe da carta de flechas: a chuva cai em todos a cada golpe; a flecha vai ao alvo (e, no ricochete, aos outros). */
  private salvasDaCarta(jogada: CardDef, alvo: number | undefined, vivos: number[], chuva: boolean): number[][] {
    const dano = jogada.effects.find((e) => e.type === "damage");
    const golpes = Math.max(1, dano && dano.type === "damage" ? dano.hits ?? 1 : 1);
    const ricochete = dano && dano.type === "damage" && dano.others !== undefined && alvo !== undefined;
    if (jogada.target === "allEnemies" || chuva) {
      if (chuva || golpes === 1) return Array.from({ length: golpes }, () => vivos);
      return Array.from({ length: golpes }, (_, k) => [vivos[k % Math.max(1, vivos.length)]!]); // golpes ao acaso: reparte entre os vivos
    }
    if (alvo === undefined) return [vivos.slice(0, 1)];
    return Array.from({ length: golpes }, () => (ricochete ? [alvo, ...vivos.filter((i) => i !== alvo)] : [alvo]));
  }

  /** As salvas que a carta jogada manda (cada uma é a lista de alvos de um golpe); `efeitoDaCarta` as consome. */
  private salvas: number[][] | null = null;

  /** O efeito da carta na biblioteca de agora: o próprio, ou o de antes se a biblioteca (antiga) não o tem. */
  private efeitoNaBiblioteca(efeito: string | undefined): string | undefined {
    const antes = efeito !== undefined ? EFEITO_DE_ANTES[efeito] : undefined;
    return efeito !== undefined && antes !== undefined && !this.bib?.nomes.includes(efeito) ? antes : efeito;
  }

  /** O cometa só voa da mão ao alvo (e solta o impacto estelar) na biblioteca nova; na antiga ele cai sobre o alvo, como sempre. */
  private cometaVoa(nome: string): boolean {
    return nome === "cometa" && this.bib?.nomes.includes("impacto_estelar") === true;
  }

  private efeitoDeUmaSalva(alvos: number[], nome: string): void {
    if (!this.bib) return;
    const frasco = nome === "pocao_arremessada";
    const impacto = this.cometaVoa(nome) ? "impacto_estelar" : IMPACTO_DO_PROJETIL[nome];
    const adaga = nome === "adaga_arremessada"; // voa da mão até o alvo, sem impacto próprio (o corte do dano vem do golpe)
    if (!this.bib.nomes.includes(nome) && TIPO_DO_PROJETIL_DO_HEROI[nome]) { // sem projétil de arte: um projétil simples com rastro
      const mao = this.pontosDoHeroi().mao;
      const perfil = perfilDoProjetil(nome);
      const vooMs = perfil ? tempoAteOContato(perfil, mao, this.centrosDosInimigos(alvos), this.app.opcoes.reduzirMovimento) - perfil.cargaMs : 0;
      for (const i of alvos) { const r = this.game.areaDoInimigo(i); this.projetilSimples(mao, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, TIPO_DO_PROJETIL_DO_HEROI[nome]!, 0, VOO_PADRAO_MS, perfil && perfilComVoo(perfil, vooMs, this.app.opcoes.reduzirMovimento)); }
      return;
    }
    if ((nome !== "projetil_estelar" && impacto === undefined && !adaga) || !this.bib.nomes.includes(nome)) return this.efeitoSobreAlvos(alvos, nome);
    const bib = this.bib;
    const mao = frasco ? this.maoDoArremesso() : this.pontosDoHeroi().mao;
    // Com perfil de física (data/projeteis.json): carga, voo que acelera e rastro; todos os projéteis da salva chegam juntos (o dano espera por isso).
    const perfil = perfilDoProjetil(nome);
    const reduzir = this.app.opcoes.reduzirMovimento;
    const vooMs = perfil ? tempoAteOContato(perfil, mao, this.centrosDosInimigos(alvos), reduzir) - perfil.cargaMs : 0;
    for (const i of alvos) {
      const r = this.game.areaDoInimigo(i);
      const alvo = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      bib.tocarEfeito(nome, mao.x, mao.y, {
        ate: alvo,
        ...(perfil ? { voo: { perfil: perfilComVoo(perfil, vooMs, reduzir), reduzir } } : {
          ...(adaga ? { duracaoMs: bib.duracaoMs(nome) } : {}),
          ...(PROJETEIS_QUE_GIRAM.has(nome) ? { girar: true } : {}),
        }),
        ...(impacto !== undefined ? {
          ...(perfil ? {} : { duracaoMs: bib.duracaoMs(nome) }), // o frasco e o toque espectral rodam em loop: uma volta é a viagem
          // O impacto cai sobre o inimigo na escala DELE (~a largura da caixa), não na do herói.
          aoTerminar: () => { if (bib.nomes.includes(impacto)) { const pt = this.pontoDoEfeito(bib, impacto, r); bib.tocarEfeito(impacto, pt.x, pt.y, this.opcoesDoImpacto(impacto, r)); } },
        } : {}),
      });
    }
  }

  /** Os centros dos inimigos `alvos` (pontos de chegada dos projéteis). */
  private centrosDosInimigos(alvos: number[]): Ponto[] {
    return alvos.map((i) => { const r = this.game.areaDoInimigo(i); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; });
  }

  /** Da carga ao contato do projétil da carta `efeito` até `alvos` (ms): o dano espera por isso; undefined se o efeito não é um projétil com física. */
  private vooMsDaCarta(efeito: string, alvos: number[]): number | undefined {
    efeito = this.efeitoNaBiblioteca(efeito) ?? efeito;
    const perfil = perfilDoProjetil(efeito);
    if (!perfil || !this.bib?.nomes.includes(efeito) || alvos.length === 0 || (efeito === "cometa" && !this.cometaVoa(efeito))) return undefined;
    const mao = efeito === "pocao_arremessada" ? this.maoDoArremesso() : this.pontosDoHeroi().mao;
    return tempoAteOContato(perfil, mao, this.centrosDosInimigos(alvos), this.app.opcoes.reduzirMovimento);
  }

  /** De onde o frasco sai: a mão esticada no quadro de lançamento, em unidades. */
  private maoDoArremesso(): Pt {
    const { chao } = this.pontosDoHeroi();
    const k = this.kDosPontos();
    const o = this.origemDoEfeito() ?? MAO_DO_ARREMESSO_PX; // a folha de 288 traz a mão própria em ORIGEM_DO_EFEITO_PX
    return { x: chao.x + Math.round(o.x * k) / UNIT, y: chao.y + Math.round(o.y * k) / UNIT };
  }

  /** Posição, em "atacar", do quadro em que o efeito do golpe sai: o lançamento do frasco (Alquimista) ou o padrão. */
  private quadroDoEfeitoDeAtaque(): number {
    return this.origemDoEfeito()?.quadro ?? (this.bib?.nomes.includes("pocao_arremessada") ? QUADRO_LANCAMENTO : QUADRO_EFEITO);
  }

  /** Quando o dano de um ataque acontece, e quanto o frasco leva para chegar: o combate espera por eles (veja `Temporizacao`). */
  private definirTempo(g: Game): void {
    const s = this.heroAnim;
    if (!s) return;
    const frasco = this.bib?.nomes.includes("pocao_arremessada") === true;
    // Projéteis que viajam da mão ao alvo: o dano espera a chegada deles.
    const voos = ["pocao_arremessada", "toque_espectral", "rajada_folhas", "projetil_fogo", "projetil_gelo", "flecha", "flecha_carregada"].filter((n) => this.bib?.nomes.includes(n)).map((n) => [n, this.bib!.duracaoMs(n)] as const);
    g.tempo = {
      impactoMs: s.duracaoMs("atacar", s.quadroDe("atacar", frasco ? QUADRO_LANCAMENTO : QUADRO_IMPACTO)),
      morteMs: s.duracaoMs("morrer"),
      ...(voos.length > 0 ? { voosMs: Object.fromEntries(voos) } : {}),
      vooDe: (efeito, alvos) => this.vooMsDaCarta(efeito, alvos),
    };
  }

  /** Pixels internos por pixel da folha do herói: a escala da arte, ou a `escalaDesenho` do catálogo (inteira em pixels de tela, no mínimo 1). */
  escalaDoHeroi(): number {
    const e = caminhosDoSprite(this.app.content.characters[this.app.run.character]?.spriteAnimado)?.escalaDesenho;
    return e === undefined ? this.escalaArte() : this.pxDeTelaPorPixelDaArte("frente", e) / this.scale;
  }

  /** Pixels internos por pixel de referência (160) nos pontos fixos do corpo: `pontosPorPixel` do catálogo ou altura do quadro / 160 × escala de desenho. */
  private kDosPontos(): number {
    const p = caminhosDoSprite(this.app.content.characters[this.app.run.character]?.spriteAnimado)?.pontosPorPixel;
    return p ?? ((this.heroAnim?.def.frame.altura ?? ALTURA_DE_REFERENCIA_PX) / ALTURA_DE_REFERENCIA_PX) * this.escalaDoHeroi();
  }

  /** A folha deste herói já traz a aura desenhada na animação "habilidade" (`habilidadeComAura` do catálogo). */
  private habilidadeComAura(): boolean {
    return caminhosDoSprite(this.app.content.characters[this.app.run.character]?.spriteAnimado)?.habilidadeComAura === true;
  }

  /** Escala dos efeitos do herói: a da folha (1 px de efeito = 1 px da folha) nas bibliotecas 288; a da arte nas antigas. */
  private escalaDosEfeitos(): number {
    return this.bib?.escalaPropria ? this.escalaDoHeroi() : this.escalaArte();
  }

  /** Fator dos efeitos presos ao corpo deste herói (`escalaEfeitos` do catálogo; 1 se não tem; sempre 1 nas bibliotecas 288). */
  private fatorDoHeroi(): number {
    if (this.bib?.escalaPropria) return 1;
    const c = caminhosDoSprite(this.app.content.characters[this.app.run.character]?.spriteAnimado);
    return c?.anterior?.escalaEfeitos ?? c?.escalaEfeitos ?? 1; // só a biblioteca antiga (de 192) usa fator
  }

  /** Toca um efeito preso ao corpo do herói, no tamanho certo para a folha dele. */
  private tocarNoHeroi(nome: string, x: number, y: number, opcoes: Parameters<BibliotecaDeEfeitos["tocarEfeito"]>[3] = {}): EfeitoAtivo {
    const bib = this.bib!;
    const corpo = this.fatorNoAlvo(bib, nome, this.game.areaDoHeroi());
    // A Maga: ressonância, barreira e auras centradas no corpo visível (não no centro do quadro).
    const dx = bib.escalaPropria && escalaComOCorpo(nome) && this.app.run.character === "mago" ? this.game.areaDoHeroi().x + this.game.areaDoHeroi().w / 2 - (HERO.x + HERO.w / 2) : 0;
    return bib.tocarEfeito(nome, x + dx, y, { ...opcoes, fator: corpo.fator ?? this.fatorDoHeroi() });
  }

  /** Efeito sobre o meio do corpo do herói (reforços e cartas de tempo): o que a carta pede, ou a aura (ou o que a biblioteca tem de parecido). */
  private efeitoNoCorpo(nome: string | undefined, duracaoMs?: number): void {
    const tem = (n: string) => !!this.bib?.nomes.includes(n);
    if (!nome || nome === "redemoinho" || !tem(nome) || this.auraDoHeroi().includes(nome)) {
      const aura = this.auraDoHeroi();
      if (aura.length > 0) { this.tocarAura(aura, duracaoMs ?? DURACAO_BUFF_MS); return; }
      if (!tem("constelacao")) return;
      nome = "constelacao";
    }
    const { chao, corpo } = this.pontosDoHeroi();
    const k = this.kDosPontos();
    const px = (v: number) => Math.round(v * k) / UNIT;
    // A lápide pisa o chão, à direita do herói; a Legião do Véu fica atrás dele, um pouco acima e à direita.
    if (nome === "pacto_funerario") {
      // Encostada na frente do herói (à direita do corpo), com no máximo ~55% da altura dele; é desenhada atrás dos aliados.
      const visivel = TAMANHO_VISIVEL_POR_EFEITO[nome]!;
      const alturaDoHeroi = (this.heroAnim?.def.frame.altura ?? ALTURA_DE_REFERENCIA_PX) * 0.7 * this.pxDeTelaPorPixelDaArte("frente"); // corpo ~70% do quadro
      const escala = this.escalaDoEfeito(PACTO_ALTURA_MAX * alturaDoHeroi, visivel.h);
      this.tocarNoHeroi(nome, chao.x + px(PACTO_DESLOCAMENTO_PX) + (visivel.w / 2) * escala / UNIT, chao.y, { escala });
      return;
    }
    if (nome === "legiao_do_veu") { this.tocarNoHeroi(nome, chao.x + px(LEGIAO_PX.x), chao.y + px(LEGIAO_PX.y)); return; }
    if (this.bib!.escalaPropria) { // 288: em volta do corpo, nos pés; os demais, no meio do corpo
      const apoio = this.bib!.def(nome).apoio;
      const nosPes = apoioDoJsonManda(nome, apoio) ? apoio === "pes" : EFEITOS_NOS_PES_288.has(nome) || apoio === "pes";
      this.tocarNoHeroi(nome, nosPes ? chao.x : corpo.x, nosPes ? chao.y : corpo.y, this.bib!.def(nome).loop ? { duracaoMs: duracaoMs ?? DURACAO_LOOP_MS } : {});
      return;
    }
    this.tocarNoHeroi(nome, corpo.x, corpo.y, this.bib!.def(nome).loop ? { duracaoMs: duracaoMs ?? DURACAO_LOOP_MS } : nome === "troca_fase" ? { escala: ESCALA_DA_TROCA_DE_FASE * this.escalaArte() } : {});
  }

  /** A estocada sai da mão do herói; o herói sem estocada na biblioteca (o Guerreiro) usa o efeito da própria carta sobre os alvos. */
  private efeitoDaEstocada(alvos: number[], efeito?: string): void {
    if (!this.bib?.nomes.includes("estocada") && efeito) this.efeitoDaCarta(alvos, efeito);
    else this.efeitoEstocada();
  }

  /** A estocada sai da mão do herói, para a frente. */
  private efeitoEstocada(): void {
    if (!this.bib?.nomes.includes("estocada")) return;
    const mao = this.pontosDoHeroi().mao;
    this.bib.tocarEfeito("estocada", mao.x, mao.y);
  }

  /** Os efeitos da aura em volta do herói: as duas camadas (atrás e frente) ou, sem elas, o redemoinho das bibliotecas antigas. */
  private auraDoHeroi(): string[] {
    const nomes = this.bib?.nomes ?? [];
    if (nomes.includes("vitoria_almas")) return []; // o Necromante não usa a aura em espiral: a vitória dele são as almas
    if (CAMADAS_DA_AURA.every((n) => nomes.includes(n))) return [...CAMADAS_DA_AURA];
    if (nomes.includes("aura_alquimica")) return ["aura_alquimica"]; // uma camada só, por cima do herói
    return nomes.includes("redemoinho") ? ["redemoinho"] : [];
  }

  /**
   * Toca a aura: todas as camadas no mesmo instante (começam juntas e andam juntas, pelo mesmo relógio), no centro do vórtice.
   * Com `duracaoMs`, param sozinhas depois dele; sem, giram até `parar()` (a vitória).
   */
  private tocarAura(nomes: string[], duracaoMs?: number): EfeitoAtivo[] {
    if (!this.bib) return [];
    const { chao, corpo } = this.pontosDoHeroi();
    const camadas = !nomes.includes("redemoinho"); // as auras novas giram no meio do corpo de 114 px; o redemoinho antigo, mais acima
    const k = this.kDosPontos();
    const y = camadas ? chao.y - Math.round(AURA_CENTRO_PX * k) / UNIT : corpo.y; // o redemoinho antigo fica no meio do corpo de antes
    if (this.bib.escalaPropria) return nomes.map((n) => this.tocarNoHeroi(n, chao.x, chao.y, duracaoMs === undefined ? {} : { duracaoMs })); // 288: nos pés
    return nomes.map((n) => this.tocarNoHeroi(n, corpo.x, y, duracaoMs === undefined ? {} : { duracaoMs }));
  }

  private pararAuraVitoria(): void {
    for (const e of this.auraVitoria) e.parar();
    this.auraVitoria = [];
  }

  private iniciarAuraVitoria(): void {
    this.pararAuraVitoria();
    if (this.bib?.nomes.includes("vitoria_almas")) {
      // As almas voam até a Lanterna Fantasma do cinto: o ponto de chegada do efeito cai sobre ela.
      const { chao } = this.pontosDoHeroi();
      const k = this.kDosPontos();
      const px = (v: number) => Math.round(v * k) / UNIT;
      this.auraVitoria = [this.bib.tocarEfeito("vitoria_almas", chao.x + px(LANTERNA_PX.x), chao.y + px(LANTERNA_PX.y))];
      return;
    }
    this.auraVitoria = this.tocarAura(this.auraDoHeroi());
  }

  /** A lanterna brilha mais forte (um pulso verde) a cada alma que chega a ela durante a vitória do Necromante. */
  private brilhoDaLanterna(): void {
    const e = this.auraVitoria.find((x) => x.nome === "vitoria_almas");
    if (!e || e.terminou || !this.bib) return;
    const quadro = (e.tempo / 1000) * 10 % 10; // 10 fps, 10 quadros: a posição (fracionada) dentro do loop
    // Sobe na chegada e some em ~1,5 quadro; várias chegadas por volta.
    const pulso = Math.max(...CHEGADAS_DAS_ALMAS.map((c) => Math.max(0, 1 - ((quadro - c + 10) % 10) / 1.5)));
    if (pulso <= 0) return;
    const { chao } = this.pontosDoHeroi();
    const k = this.kDosPontos();
    const cx = chao.x + (LANTERNA_PX.x * k) / UNIT, cy = chao.y + (LANTERNA_PX.y * k) / UNIT;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    // Três quadrados concentrados (pixel art): o halo, o brilho e o núcleo, maiores e mais fortes quanto mais forte o pulso.
    const lado = (v: number) => (v * k) / UNIT;
    for (const [tam, forca] of [[12, 0.25], [8, 0.4], [4, 0.7]] as const) {
      const l = lado(tam * (0.6 + 0.6 * pulso));
      ctx.fillStyle = `rgba(110,255,185,${forca * pulso})`;
      ctx.fillRect(cx - l / 2, cy - l / 2, l, l);
    }
    ctx.restore();
  }

  /**
   * O herói ataca. Ataque comum: "atacar" e o corte arcano sobre o alvo no quadro do efeito. Estocada: a estocada sai da
   * mão do herói. Investida (Investida Etérea, Eclipse): a animação "habilidade" e a estocada. Dimensional (Corte
   * Dimensional): "habilidade" e o corte dimensional sobre todos os alvos. O impacto vem depois, quando o dano acontece.
   */
  private iniciarAtaque(tipo: "ataque" | "estocada" | "investida" | "dimensional", alvos: number[], jaPassouMs: number, efeito?: string): void {
    const s = this.heroAnim;
    if (!s) return;
    if (tipo === "ataque") s.tocar("atacar", undefined, { [s.quadroDe("atacar", this.quadroDoEfeitoDeAtaque())]: () => this.efeitoDaCarta(alvos, efeito ?? "corte_arcano") });
    else if (tipo === "estocada") s.tocar("atacar", undefined, { [s.quadroDe("atacar", QUADRO_ESTOCADA)]: () => this.efeitoDaEstocada(alvos, efeito) });
    else if (tipo === "investida") s.tocar("habilidade", undefined, { [s.quadroDe("habilidade", QUADRO_GOLPE_HABILIDADE)]: () => this.efeitoDaEstocada(alvos, efeito) });
    else s.tocar("habilidade", undefined, { [s.quadroDe("habilidade", QUADRO_GOLPE_HABILIDADE)]: () => this.efeitoSobreAlvos(alvos, "corte_dimensional") });
    if (jaPassouMs > 0) s.atualizar(jaPassouMs);
  }

  /** Cartas de reforço e especiais: a animação "habilidade", com a aura em volta do herói quando é um buff. */
  private iniciarHabilidade(buff: boolean, efeito?: string, alvos: number[] | null = null): void {
    const s = this.heroAnim;
    if (!s || s.nome === "morrer") return;
    // Carta com efeito próprio: sobre os inimigos (debuffs) ou em volta do herói; reforço sem efeito próprio: a aura.
    const disparar = () => {
      if (efeito && alvos && alvos.length > 0 && !EFEITOS_NO_HEROI.has(efeito)) this.efeitoSobreAlvos(alvos, efeito);
      else if (efeito || buff) {
        // O Guerreiro já tem as chamas desenhadas na própria "habilidade": sem a aura nem a fúria do jogo por cima.
        if (this.habilidadeComAura() && (!efeito || efeito === "furia" || this.auraDoHeroi().includes(efeito))) return;
        this.efeitoNoCorpo(efeito, DURACAO_BUFF_MS);
      }
    };
    // O efeito próprio de uma carta (a constelação, a singularidade) sai no auge do gesto (QUADRO_GOLPE_HABILIDADE); o reforço
    // sem efeito próprio (a aura) começa junto com a animação.
    if (efeito) s.tocar("habilidade", undefined, { [s.quadroDe("habilidade", QUADRO_GOLPE_HABILIDADE)]: disparar });
    else { s.tocar("habilidade"); disparar(); }
  }

  private iniciarDefesa(jaPassouMs: number, forcar = false, extra?: string): void {
    const s = this.heroAnim;
    if (!s || (s.nome === "morrer" && !forcar)) return;
    s.tocar("defesa");
    if (jaPassouMs > 0) s.atualizar(jaPassouMs);
    // Herói com escudo próprio na biblioteca de efeitos (o círculo do Arcano, o cristal da Bruxa): à frente da mão, pelo tempo da
    // defesa; senão, o efeito_escudo do JSON do sprite, ancorado nos pés.
    const proprio = this.escudoProprio();
    if (proprio) this.tocarEscudoProprio(jaPassouMs);
    else if (s.temEscudo) this.escudos.push(this.game.time - Math.max(0, jaPassouMs));
    // Carta de bloqueio com efeito próprio além do escudo (a Armadura da Fortaleza, a Fúria da Ira Contida): em volta do herói.
    if (extra && extra !== proprio?.nome && this.bib?.nomes.includes(extra)) this.efeitoNoCorpo(extra, DURACAO_BUFF_MS);
  }

  /** Toca o escudo próprio do herói à frente da mão, pelo tempo da animação de defesa. */
  private tocarEscudoProprio(jaPassouMs = 0): void {
    const proprio = this.escudoProprio();
    if (!proprio || !this.heroAnim) return;
    const e = this.tocarNoHeroi(proprio.nome, proprio.x, proprio.y, { duracaoMs: this.heroAnim.duracaoMs("defesa"), ...(this.bib?.escalaPropria ? {} : { escala: (ESCALA_DO_ESCUDO_PROPRIO[proprio.nome] ?? 1) * this.escalaArte() }) });
    e.tempo = Math.max(0, jaPassouMs);
  }

  /** Um projétil simples com rastro de `de` a `ate`. */
  private projetilSimples(de: Ponto, ate: Ponto, tipo: TipoDeDano, atrasoMs = 0, dur = VOO_PADRAO_MS, perfil?: PerfilDeProjetil): void {
    const reduzir = this.app.opcoes.reduzirMovimento;
    const p = perfil ?? perfilDoTipo(tipo);
    this.projeteisSimples.push({ de, ate, t0: this.game.time + atrasoMs, dur: p ? duracaoTotal(p, de, ate, reduzir) : dur, tipo, ...(p ? { perfil: p } : {}), seed: ++this.faiscaSeq });
  }

  /** O inimigo `i` atira (ação à distância): um projétil com rastro até o herói. */
  private projetilDoInimigo(i: number, acao: string): void {
    const en = this.game.view.enemies[i];
    const tipo = en ? PROJETIL_DE_ACAO[`${en.defId}:${acao}`] : undefined;
    if (!tipo) return;
    const r = this.game.areaDoInimigo(i);
    this.projetilSimples({ x: r.x + r.w * 0.3, y: r.y + r.h * 0.4 }, { x: this.game.areaDoHeroi().x + this.game.areaDoHeroi().w / 2, y: this.game.areaDoHeroi().y + this.game.areaDoHeroi().h * 0.45 }, tipo, 120);
  }

  /**
   * O ataque de um inimigo acertou o herói ou um aliado: o impacto do tipo do golpe da biblioteca dos inimigos, centrado no corpo do alvo
   * (golpe bloqueado por inteiro não chega aqui: não perde vida). Versão forte (lâmina e contundente) quando o golpe é pesado ou enorme ou
   * o atacante é elite ou chefe. O Dragão mantém o sopro e a garra próprios; os outros golpes dele usam a biblioteca.
   */
  private impactoDeInimigo(alvo: FxTarget, peso: PesoDoGolpe): void {
    const bib = this.bibImpactosInimigos;
    const ataque = this.ultimoAtaqueInimigo;
    if (!bib || !ataque || this.game.time - ataque.t > 1500) return;
    if (ataque.acao !== undefined && ACOES_COM_EFEITO_PROPRIO.has(ataque.acao) && this.efeitosDoInimigo(ataque.enemy)) return; // o efeito do dragão já cobre o alvo
    const tipo = ["lamina", "contundente", "fogo", "mordida"].includes(this.tipoDoInimigo) ? this.tipoDoInimigo : "contundente"; // sem impacto próprio: contundente
    const defId = this.game.view.enemies[ataque.enemy]?.defId ?? "";
    const atos = this.app.content.acts;
    const elite = atos.some((a) => a.boss === defId || a.elites.includes(defId));
    const forte = (peso === "pesado" || peso === "enorme" || elite) && (tipo === "lamina" || tipo === "contundente");
    const nome = `impacto_${tipo}${forte ? "_forte" : ""}`;
    if (!bib.nomes.includes(nome)) return;
    const r = this.rectDoAlvo(alvo);
    bib.tocarEfeito(nome, r.x + r.w / 2, r.y + r.h / 2, this.fatorNoAlvo(bib, nome, r, this.pxDeTelaPorPixelDaArte("frente", 1) / this.scale)); // no tamanho de quem apanha
  }

  /** Faísca de impacto padrão no centro do alvo. */
  private faiscaEm(alvo: FxTarget, tipo: TipoDeDano): void {
    const r = this.rectDoAlvo(alvo);
    this.faiscas.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, t0: this.game.time, tipo, seed: ++this.faiscaSeq });
  }

  private desenharFaiscas(): void {
    const { ctx, game } = this;
    this.projeteisSimples = this.projeteisSimples.filter((p) => game.time - p.t0 < p.dur);
    for (const p of this.projeteisSimples) {
      const quad = (x: number, y: number, w: number, h: number, cor: string, alfa: number) => { ctx.globalAlpha = alfa; rect(ctx, x, y, w, h, cor); };
      if (p.perfil) desenharProjetilFisico(quad, p.perfil, p.de, p.ate, game.time - p.t0, p.tipo, this.app.opcoes.reduzirMovimento, p.seed);
      else desenharProjetil(quad, p.de, p.ate, game.time - p.t0, p.dur, p.tipo);
    }
    this.faiscas = this.faiscas.filter((f) => game.time - f.t0 < FAISCA_MS);
    for (const f of this.faiscas) {
      desenharFaisca((x, y, w, h, cor, alfa) => { ctx.globalAlpha = alfa; rect(ctx, x, y, w, h, cor); }, f.x, f.y, game.time - f.t0, f.tipo, f.seed);
    }
    ctx.globalAlpha = 1;
  }

  private iniciarDano(forcar = false): void {
    const s = this.heroAnim;
    if (!s || (s.nome === "morrer" && !forcar)) return;
    s.tocar("dano");
    this.flashAte = this.game.time + FLASH_ALVO_MS;
    this.tremorAte = this.game.time + s.duracaoMs("dano");
  }

  /**
   * O golpe acertou o alvo `chave` ("p" ou "e<i>"): o efeito de impacto sobre ele, a parada de 60 ms, o flash branco de
   * 80 ms, o tremor de tela de 3 px e o recuo de 4 px (os dois últimos param com "reduzir movimento").
   */
  private impactoEm(chave: string, completo: boolean, peso: PesoDoGolpe = "leve"): void {
    const g = this.game;
    const heroi = chave === "p";
    const r = heroi ? this.game.areaDoHeroi() : chave.startsWith("a") ? this.rectDoAlvo({ ally: Number(chave.slice(1)) }) : this.game.areaDoInimigo(Number(chave.slice(1)));
    if (this.bib?.nomes.includes("impacto")) { const pt = this.pontoDoEfeito(this.bib, "impacto", r, heroi); this.bib.tocarEfeito("impacto", pt.x, pt.y, { espelhar: heroi, ...this.fatorNoAlvo(this.bib, "impacto", r) }); } // (a Bruxa não tem impacto: ficam o flash e o tremor)
    this.impactos.set(chave, { t0: g.time, dir: heroi || chave.startsWith("a") ? -1 : 1, peso });
    const par = IMPACTO_POR_PESO[peso];
    if (heroi && this.heroAnim) this.flashAte = g.time + par.flashMs;
    if (completo) {
      this.tremorTelaT0 = g.time;
      this.tremorPeso = peso;
      g.congelar(par.hitStopMs);
    }
  }

  /** Ponto (canto da carta) em que a carta jogada chega: no centro da pilha, ou no ícone do Poder que ela vai ocupar. */
  private destinationPoint(dest: CardDestination, cardId: string): Pt {
    if (dest === "power") {
      const icons = powerIcons(this.app.content, this.game.view.powers, this.game.view.player.statuses);
      const at = icons.findIndex((p) => p.card === this.app.content.cards[cardId]!.id);
      const slot = powerRect(at >= 0 ? at : icons.length);
      return { x: slot.x + (slot.w - CARD_W) / 2, y: slot.y + (slot.h - CARD_H) / 2 };
    }
    const pile = dest === "exhaust" ? EXHAUST_PILE : DISCARD_PILE;
    return { x: pile.x + (pile.w - CARD_W) / 2, y: pile.y + (pile.h - CARD_H) / 2 };
  }

  // ---------- Cenário e interface ----------

  private background(): void {
    const { ctx } = this;
    const img = this.cenarioPath ? this.imagemHd(this.cenarioPath) : null;
    if (img) {
      // O cenário já tem o chão nas alturas dos pés (CHAO_Y e a fileira de trás): sem faixas nem juntas desenhadas por cima.
      const suave = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = this.suavizarHd(img.naturalWidth, W); // é uma pintura: suaviza ao reduzir ou em escala fracionária, nítida em inteiro
      ctx.drawImage(img, 0, 0, W, H);
      ctx.imageSmoothingEnabled = suave;
    } else {
      // Céu/parede acima da linha do chão; piso abaixo dela (até a faixa da mão).
      rect(ctx, 0, 0, W, 48, C.sky1);
      rect(ctx, 0, 48, W, 48, C.sky2);
      rect(ctx, 0, 96, W, CHAO_Y - 96, C.sky3);
      rect(ctx, 0, CHAO_Y, W, H - CHAO_Y, C.floor); // o piso desce até a borda: a mão fica por cima dele
      rect(ctx, 0, CHAO_Y, W, 1, C.slate);
      rect(ctx, 0, CHAO_Y + 13, W, 1, "rgba(26,28,44,0.35)"); // juntas do piso, para dar profundidade
      rect(ctx, 0, CHAO_Y + 28, W, 1, "rgba(26,28,44,0.35)");
      rect(ctx, 0, CHAO_Y + 46, W, 1, "rgba(26,28,44,0.35)");
    }
    this.vinheta();
    this.particulasDoCenario();
  }

  /**
   * Fundo da tela inicial e do login: um cenário de combate ou de chefe sorteado, com zoom lento e deslocamento leve,
   * as partículas do ato dele, vinheta, e a troca por outro cenário a cada ~12 s com fusão de 1,5 s. Com "reduzir movimento":
   * sem zoom, deslocamento nem partículas, só a fusão. O relógio só anda em quadros curtos (aba oculta não conta).
   */
  private fundoDaTelaInicial(): void {
    const { ctx, app } = this;
    rect(ctx, 0, 0, W, H, C.sky1);
    const fundo = (this.fundoAnimado ??= new FundoAnimado());
    const dt = this.fundoT === null ? 0 : app.time - this.fundoT;
    this.fundoT = app.time;
    fundo.atualizar(dt, (c) => this.sprites.get(c) !== null);
    const reduzir = app.opcoes.reduzirMovimento;
    const particulasLigadas = !reduzir && app.opcoes.efeitosDeCenario !== false;
    const quadro = Math.max(0, Math.min(100, dt));
    let desenhou = false;
    for (const camada of fundo.camadas(reduzir)) {
      const img = this.sprites.get(camada.cenario.caminho);
      if (!img) continue;
      desenhou = true;
      const { zoom, dx, dy } = camada.enq;
      ctx.save();
      ctx.globalAlpha = camada.alpha;
      ctx.imageSmoothingEnabled = true; // pintura, não pixel art
      ctx.translate(W / 2 + dx, H / 2 + dy);
      ctx.scale(zoom, zoom);
      ctx.drawImage(img, -W / 2, -H / 2, W, H);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    if (!desenhou) return;
    rect(ctx, 0, 0, W, H, "rgba(10,12,28,0.34)"); // escurece para o menu e o formulário continuarem legíveis
    this.vinheta();
    if (!particulasLigadas) return;
    const porAto = new Map<number, number>(); // cada ato desenha uma vez, com a maior opacidade das suas camadas
    for (const camada of fundo.camadas(reduzir)) porAto.set(camada.cenario.ato, Math.max(porAto.get(camada.cenario.ato) ?? 0, camada.alpha));
    for (const [ato, alpha] of [...porAto].sort((x, y) => x[1] - y[1])) {
      let ps = this.fundoParticulas.get(ato);
      if (!ps) this.fundoParticulas.set(ato, (ps = new ParticulasDeCenario(ato, 7, { w: W, h: H, chaoY: CHAO_Y }, app.modoToque ? 0.5 : 1)));
      ps.atualizar(quadro);
      ctx.globalAlpha = alpha;
      ps.desenhar(ctx);
    }
    ctx.globalAlpha = 1;
  }

  /** Vinheta suave: as bordas escurecem (sobre o cenário, sob os personagens e a interface). */
  private vinheta(): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(W / H, 1); // a elipse acompanha a proporção da tela
    const raio = H * 0.95;
    const g = ctx.createRadialGradient(0, 0, raio * 0.55, 0, 0, raio) as CanvasGradient | undefined;
    if (!g) { ctx.restore(); return; } // (contexto de teste sem gradientes)
    g.addColorStop(0, "rgba(6,8,20,0)");
    g.addColorStop(1, "rgba(6,8,20,0.5)");
    ctx.fillStyle = g;
    ctx.fillRect(-W, -H, W * 2, H * 2);
    ctx.restore();
  }

  /** As partículas do ato, atrás dos personagens (desligáveis nas opções; sem elas com "reduzir movimento"). */
  private particulasDoCenario(): void {
    const o = this.app.opcoes;
    if (!this.particulas || o.efeitosDeCenario === false || o.reduzirMovimento) return;
    const dt = Math.min(50, this.game.time - this.particulasT);
    this.particulasT = this.game.time;
    this.particulas.atualizar(dt);
    this.particulas.desenhar(this.ctx);
  }

  /** Luz ambiente do ato sobre os sprites (opção do código `luzAmbiente`, desligada por padrão). */
  private luzAmbiente(): void {
    if (!this.app.opcoes.luzAmbiente) return;
    const tom = LUZ_AMBIENTE[this.game.state.act] ?? LUZ_AMBIENTE[1]!;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = tom;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /**
   * Sombra oval sob um personagem: preta (~55%), com a borda suave, de largura proporcional ao corpo; a fileira de trás
   * é um pouco menor. `feet` é a linha dos pés.
   */
  private sombraOval(cx: number, feet: number, larguraDoCorpo: number, fileira: "frente" | "tras" = "frente"): void {
    const { ctx } = this;
    const w = Math.max(8, larguraDoCorpo * (fileira === "tras" ? 0.85 : 1));
    const h = Math.max(3, w * 0.26);
    ctx.save();
    ctx.translate(cx, feet + 0.5);
    ctx.scale(1, h / w);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2) as CanvasGradient | undefined;
    if (!g) { ctx.restore(); return; } // (contexto de teste sem gradientes)
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.6, "rgba(0,0,0,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Uma peça da arte nova do combate (public/assets/hud/combate/<nome>.png), ou null se ainda não carregou. */
  private novaPeca(nome: string): HTMLImageElement | null {
    return this.sprites.get(`/assets/hud/combate/${nome}.png`);
  }

  /** Desenha a peça nova em (x, y), em unidades: no tamanho dela (1 px por pixel) ou esticada para `w` x `h`. false se ainda não carregou. */
  private nova(nome: string, x: number, y: number, w?: number, h?: number, destaque?: EstadoDoDestaque): boolean {
    const d = this.hdDe(`/assets/hud/combate/${nome}.png`);
    if (!d) return false;
    const { ctx } = this;
    const suave = ctx.imageSmoothingEnabled;
    const dw = w ?? d.img.naturalWidth / d.f / UNIT, dh = h ?? d.img.naturalHeight / d.f / UNIT;
    if (destaque) this.destaqueDaImagem(d.img, x, y, dw, dh, destaque);
    ctx.imageSmoothingEnabled = this.suavizarHd(d.img.naturalWidth, dw);
    ctx.drawImage(d.img, x, y, dw, dh);
    ctx.imageSmoothingEnabled = suave;
    return true;
  }

  /**
   * Barra de vida com a arte nova: o fundo é a barra vazia (em duas metades, para a do inimigo, mais larga) e a parte colorida da barra
   * cheia aparece até a fração da vida, dentro da moldura (4 px de cada lado). false se as imagens ainda não carregaram.
   */
  private barraDeVida(x: number, y: number, w: number, h: number, cheia: "barra_vida_heroi" | "barra_vida_inimigo", hp: number, maxHp: number): boolean {
    const vazia = this.hdDe("/assets/hud/combate/barra_vida_vazia.png"), c = this.hdDe(`/assets/hud/combate/${cheia}.png`);
    if (!vazia || !c) return false;
    const { ctx } = this;
    const f = c.f; // pixels HD por pixel da arte original
    const Wn = c.img.naturalWidth / f, Hn = c.img.naturalHeight / f, k = w / Wn, kh = h / Hn;
    const suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = this.suavizarHd(c.img.naturalWidth, w);
    const meio = (vazia.img.naturalWidth / vazia.f) / 2;
    ctx.drawImage(vazia.img, 0, 0, meio * vazia.f, Hn * vazia.f, x, y, meio * k, h);
    ctx.drawImage(vazia.img, meio * vazia.f, 0, meio * vazia.f, Hn * vazia.f, x + (Wn - meio) * k, y, meio * k, h);
    const cheio = maxHp > 0 && hp > 0 ? Math.max(1, Math.round(((Wn - 8) * hp) / maxHp)) : 0;
    if (cheio > 0) ctx.drawImage(c.img, 0, 0, (4 + cheio) * f, Hn * f, x, y, (4 + cheio) * k, Hn * kh);
    ctx.imageSmoothingEnabled = suave;
    return true;
  }

  /**
   * Modo `?debug`: as áreas de clique em contorno colorido, por cima de tudo. Vermelho: caixa do corpo (enemyRect); laranja: a área de clique do
   * inimigo (corpo + 8 px); amarelo: barra de vida e selo de intenção; azul: herói; verde: aliados; magenta: cartas da mão; branco: botões e pilhas.
   */
  private desenharAreasDeClique(): void {
    const { ctx, game } = this;
    const caixa = (r: Rect, cor: string) => { ctx.strokeStyle = cor; ctx.lineWidth = 1 / UNIT; ctx.strokeRect(r.x + 0.25, r.y + 0.25, r.w - 0.5, r.h - 0.5); };
    const n = game.state.enemies.length, ids = game.idsDosInimigos();
    game.state.enemies.forEach((e, i) => {
      if (e.hp <= 0) return;
      const { corpo, extras } = enemyHit(i, n, e.defId, ids);
      caixa(game.areaDoInimigo(i), "#ff3030");
      caixa(corpo, "#ff9a1f");
      for (const r of extras) caixa(r, "#ffe83a");
    });
    caixa(game.areaDoHeroi(), "#3a8cff");
    const aliados = game.state.allies;
    aliados.forEach((a, i) => { if (a.hp > 0) caixa(allyRect(i, aliados.length, alturaDoAliado(a.defId, fatorDoAliado(a.stage, a.noGrowth)), game.esqDosInimigos()), "#3aff6a"); });
    handRects(game.view.hand.length, game.hoverCard).forEach((r) => caixa(r, "#ff3aff"));
    for (const r of [END_TURN, DRAW_PILE, DISCARD_PILE, EXHAUST_PILE, OPCOES_COMBAT_BUTTON, TELA_CHEIA_BUTTON]) caixa(r, "#ffffff");
    for (let i = 0; i < game.state.potionSlots; i++) caixa(potionSlotRectDebug(i, game.state.potionSlots), "#ffffff");
  }

  private topBar(): void {
    const { ctx, game } = this;
    text(ctx, `Turno ${game.view.turn}`, 45, 6.5, { size: 12, bold: true, color: C.snow, contorno: true });
    // O botão de menu/opções no canto superior direito (a semente fica só nessa tela).
    this.menuButton();
    // Relíquias (esquerda) e espaços de poção (direita)
    game.state.relics.forEach((id, i) => {
      const def = this.app.content.relics[id]!;
      this.relicChip(relicCombatRect(i), def, game.hoverRelic === i);
      this.hotspots.push({ key: `r:${id}`, rect: relicCombatRect(i), title: def.name, body: def.description ?? "", color: C.gold });
    });
    this.powerBar();
    const slots = this.game.state.potionSlots;
    for (let i = 0; i < slots; i++) {
      const r = potionSlotRect(i, slots);
      const id = game.view.potions[i];
      if (!id) {
        if (!this.nova("slot_pocao", r.x, r.y, r.w, r.h) && !this.hud.desenhar(ctx, "slot_pocao_vazio", r.x, r.y, r.w, r.h)) strokeRect(ctx, r.x, r.y, r.w, r.h, C.mist);
        continue;
      }
      const def = this.app.content.potions[id]!;
      const active = game.hoverPotion === i || game.selectedPotion === i;
      if (!this.nova("slot_pocao", r.x, r.y, r.w, r.h, active ? "hover" : undefined)) { outlined(ctx, r.x, r.y, r.w, r.h, C.slate); if (active) strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, C.gold); }
      this.iconeDePocao(id, r.x + (r.w - 16) / 2, r.y + (r.h - 16) / 2, 16);
      text(ctx, (POTION_KEYS[i] ?? "").toUpperCase(), r.x + r.w / 2, r.y + r.h + 2, { align: "center", color: C.mist });
    }
  }

  /** Botão de menu (três risquinhos) no canto superior direito. */
  private menuButton(): void {
    const { ctx, game } = this;
    const r = OPCOES_COMBAT_BUTTON;
    const hover = this.app.hoverBotaoOpcoes && !game.busy;
    if (!this.nova("botao_menu", r.x, r.y, r.w, r.h)) {
      if (!this.hud.desenhar(ctx, hover ? "botao_quadrado_hover" : "botao_quadrado_normal", r.x, r.y, r.w, r.h)) outlined(ctx, r.x, r.y, r.w, r.h, hover ? C.green : C.teal);
      for (let i = 0; i < 3; i++) rect(ctx, r.x + 4, r.y + 4 + i * 3, r.w - 8, 1, C.snow);
    }
    if (hover) { ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(r.x, r.y, r.w, r.h); }
    this.hotspots.push({ key: "menu", rect: r, title: "Menu e opções (O)", body: `Semente ${game.seed}${this.app.opcoes.reduzirMovimento ? ". Movimento reduzido." : ""}`, color: C.teal });
    if (this.app.telaCheiaDisponivel) {
      // Tela cheia: ao lado do menu, no mesmo canto (as poções ficam à esquerda dos dois).
      const t = TELA_CHEIA_BUTTON, cor = C.snow;
      if (!this.nova("botao_tela_cheia", t.x, t.y, t.w, t.h)) {
        if (!this.hud.desenhar(ctx, this.app.hoverTelaCheia ? "botao_quadrado_hover" : "botao_quadrado_normal", t.x, t.y, t.w, t.h)) outlined(ctx, t.x, t.y, t.w, t.h, this.app.hoverTelaCheia ? C.green : C.teal);
        // Quatro cantos (o ícone de tela cheia).
        for (const [x, y, dx, dy] of [[t.x + 4, t.y + 4, 1, 1], [t.x + t.w - 5, t.y + 4, -1, 1], [t.x + 4, t.y + t.h - 5, 1, -1], [t.x + t.w - 5, t.y + t.h - 5, -1, -1]] as const) {
          rect(ctx, dx > 0 ? x : x - 3, y, 4, 1, cor); rect(ctx, x, dy > 0 ? y : y - 3, 1, 4, cor);
        }
      }
      if (this.app.hoverTelaCheia) { ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(t.x, t.y, t.w, t.h); }
      this.hotspots.push({ key: "tela-cheia", rect: t, title: "Tela cheia (F)", body: "Liga e desliga a tela cheia.", color: C.teal });
    }
  }

  /** Barra de Poderes ativos: um ícone de 16 unidades (32 pixels internos) por Poder, sob o contador de turno. */
  private powerBar(): void {
    const { ctx, game } = this;
    const icons = powerIcons(this.app.content, game.view.powers, game.view.player.statuses);
    icons.forEach((p, i) => {
      const r = powerRect(i);
      rect(ctx, r.x, r.y, r.w, r.h, p.style.color);
      rect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, C.ink);
      this.glyph(p.style.glyph, r.x + 4, r.y + 4, p.style.color);
      const count = powerCounter(p);
      if (count !== null) text(ctx, `${count}`, r.x + r.w - 1, r.y + r.h - 8, { align: "right", color: C.snow });
      this.hotspots.push({ key: `w:${p.card}`, rect: r, title: p.name, body: this.game.cardText(p.card), color: p.style.color });
    });
  }

  /** Ícone de relíquia: quadrado na cor da raridade com a inicial (ou o sprite, se existir). */
  /** A arte da relíquia (84 px) reduzida uma vez, com média de área, para o tamanho do ícone na tela: não serrilha como o vizinho mais próximo. */
  private reliquiaReduzida(caminho: string, img: HTMLImageElement, px: number): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    const chave = `reliquia|${caminho}|${px}`;
    let c = this.simbolosTingidos.get(chave);
    if (!c) {
      c = document.createElement("canvas");
      c.width = px; c.height = px;
      const g = c.getContext("2d");
      if (!g) return null;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, px, px);
      this.simbolosTingidos.set(chave, c);
    }
    return c;
  }

  /** O espaço da relíquia (o mesmo das poções) com a joia da raridade no canto superior direito. */
  private joiaDaRelic(def: RelicDef, x: number, y: number): void {
    this.nova(`joia_${JOIA_DA_RARIDADE[def.rarity]}`, x, y, 5, 5);
  }

  private relicChip(r: Rect, def: RelicDef, hover: boolean, comEspaco = true): void {
    const { ctx } = this;
    if (comEspaco && !this.nova("slot_pocao", r.x, r.y, r.w, r.h, hover ? "hover" : undefined)) outlined(ctx, r.x, r.y, r.w, r.h, C.slate);
    // O ícone de 32 px (16 u) centrado no espaço.
    const ic = { x: r.x + (r.w - 16) / 2, y: r.y + (r.h - 16) / 2, w: 16, h: 16 };
    const slot = r;
    r = r.w <= 17 ? ic : r;
    const img = this.sprites.get(def.sprite ?? (r.w === 16 ? caminhoDaRelic32(def) : caminhoDaRelic(def)));
    // O ícone só é desenhado quando o tamanho dele é múltiplo (ou divisor) inteiro do espaço: sem suavização, outra razão serrilha.
    const alvoPx = r.w * UNIT;
    const razaoInteira = !!img && (img.naturalWidth % alvoPx === 0 || alvoPx % img.naturalWidth === 0) && r.w === r.h;
    const reduzida = img && !razaoInteira && r.w === r.h ? this.reliquiaReduzida(def.sprite ?? (r.w === 16 ? caminhoDaRelic32(def) : caminhoDaRelic(def)), img, Math.max(1, Math.round(r.w * UNIT * this.scale))) : null;
    if (img && razaoInteira) ctx.drawImage(img, pxInterno(r.x), pxInterno(r.y), pxInterno(r.w), pxInterno(r.h));
    else if (reduzida) ctx.drawImage(reduzida, r.x, r.y, r.w, r.h);
    else text(ctx, def.name.charAt(0), r.x + r.w / 2, r.y + Math.floor((r.h - 8) / 2), { bold: true, align: "center", color: C.ink, shadow: false });
    if (hover && !comEspaco) this.destaqueDaImagem(img ?? new Image(), r.x, r.y, r.w, r.h); // sem espaço: a silhueta do próprio ícone
    if (comEspaco) this.joiaDaRelic(def, slot.x + slot.w - 5.5, slot.y + 0.5);
  }

  /** A fileira das relíquias da run (ícones de 32 px) abaixo da barra de cima; com mais de RELIC_ROW_MAX, o resto vira "+N". Passar o mouse mostra nome e descrição. */
  private relicBar(): void {
    const { app, ctx } = this;
    const ids = app.run.relics;
    if (ids.length === 0) return;
    ids.slice(0, RELIC_ROW_MAX).forEach((id, i) => this.relicChip(relicBarRect(i), app.content.relics[id]!, app.hoverRelic === i));
  }

  /** Nome e descrição da relíquia da fileira sob o mouse, por cima da tela. */
  private dicaDaRelicDaRun(): void {
    const { app } = this;
    if (!app.telaDeRunComOpcoes || app.mode !== null) return;
    const h = app.hoverRelic;
    const def = h >= 0 ? app.content.relics[app.run.relics[h] ?? ""] : undefined;
    if (def) { this.caixaDeItem(relicBarRect(h), { nome: def.name, sub: RARIDADE_DA_RELIC[def.rarity], corSub: RELIC_COLOR[def.rarity], descricao: def.description ?? "" }, "baixo"); return; }
    const p = app.hoverPotion;
    const pot = p >= 0 ? app.content.potions[app.run.potions[p] ?? ""] : undefined;
    if (pot && app.screen !== "combat") this.caixaDeItem(potionChipRect(p, "reward", potionSlotsOf(app.content, app.run)), { nome: pot.name, sub: "Poção", corSub: C.teal, descricao: pot.description ?? "" }, "baixo");
  }

  /** Uma caixinha (a mesma das palavras-chave das cartas): moldura pequena, o nome em dourado (com `sub`, a raridade, ao lado na cor dela) e o texto embaixo. Devolve a altura. */
  private caixinha(x: number, y: number, w: number, nome: string, desc: string, sub?: { texto: string; cor: string }): number {
    const { ctx } = this;
    const px = 5.5, passo = 6.5;
    const linhas = wrapLines(measurer(ctx, 8, false, px), desc, w - 12, 99);
    const h = 15 + linhas.length * passo;
    this.painelPequeno({ x, y, w, h }, "");
    const nomeW = larguraMista(ctx, nome, 8, true, 7);
    text(ctx, nome, x + 6, y + 4, { size: 8, px: 7, bold: true, color: C.gold });
    if (sub) text(ctx, sub.texto, x + 6 + nomeW + 4, y + 4, { size: 8, px: 7, bold: true, color: sub.cor });
    linhas.forEach((l, i) => text(ctx, l, x + 6, y + 13 + i * passo, { size: 8, px, color: C.snow }));
    return h;
  }

  /**
   * A dica de uma relíquia ou poção: a caixinha com o nome, a raridade e a descrição inteira, e embaixo as caixinhas das palavras-chave que a descrição
   * cita. Fica ao lado do item (`lado`: à direita, à esquerda ou embaixo; se não couber de um lado tenta os outros), nunca sobre o próprio item, e
   * dentro de `regiao` (a tela, por padrão).
   */
  private caixaDeItem(item: Rect, d: { nome: string; sub: string; corSub: string; descricao: string }, lado: "dir" | "esq" | "baixo", regiao: Rect = { x: 2, y: 2, w: W - 4, h: H - 4 }): void {
    const BW = 132, GAP = 4;
    const termos = termosDoTexto(d.descricao);
    const alturaDe = (t: string) => 15 + wrapLines(measurer(this.ctx, 8, false, 5.5), t, BW - 12, 99).length * 6.5;
    const alturaPrincipal = alturaDe(d.descricao);
    const cabe = (l: "dir" | "esq" | "baixo"): boolean => (l === "dir" ? item.x + item.w + GAP + BW <= regiao.x + regiao.w : l === "esq" ? item.x - GAP - BW >= regiao.x : item.y + item.h + GAP + alturaPrincipal <= regiao.y + regiao.h);
    const ordem = [lado, ...(["dir", "esq", "baixo"] as const).filter((l) => l !== lado)];
    const escolhido = ordem.find(cabe) ?? lado;
    let x: number, y: number;
    if (escolhido === "baixo") { x = item.x; y = item.y + item.h + GAP; }
    else { x = escolhido === "dir" ? item.x + item.w + GAP : item.x - GAP - BW; y = item.y; }
    x = Math.max(regiao.x, Math.min(x, regiao.x + regiao.w - BW));
    const fim = regiao.y + regiao.h;
    // Sobe a pilha, se preciso, para caber inteira (a principal e as das palavras-chave) antes do fim da região.
    const pilha = [alturaPrincipal, ...termos.map((t) => alturaDe(t.desc))];
    let total = 0, cabem = 0;
    for (const h of pilha) { if (cabem > 0 && regiao.y + total + h > fim) break; total += h + 2; cabem++; }
    y = Math.max(regiao.y, Math.min(y, fim - (total - 2)));
    y += this.caixinha(x, y, BW, d.nome, d.descricao, { texto: d.sub, cor: d.corSub }) + 2;
    for (const t of termos.slice(0, cabem - 1)) y += this.caixinha(x, y, BW, t.nome, t.desc) + 2;
  }

  /** A dica de um item (relíquia ou poção) sob o mouse: painel azul-marinho com borda dourada, logo abaixo do item; só enquanto o mouse está nele. */
  private dicaDeItem(r: Rect, nome: string, sub: string, corSub: string, descricao: string): void {
    const { ctx } = this;
    const maxW = 150;
    const corpo = wrapLines(measurer(ctx, 8, false, 8), descricao, maxW - 14);
    const alt = 30 + corpo.length * 9;
    const x = Math.max(4, Math.min(r.x, W - maxW - 4)), y = r.y + r.h + 3;
    if (!this.painelFino(x, y, maxW, alt, 1)) outlined(ctx, x, y, maxW, alt, C.night);
    text(ctx, nome, x + 7, y + 7, { size: 8, px: 9, bold: true, color: C.gold });
    text(ctx, sub, x + 7, y + 17, { size: 8, px: 8, bold: true, color: corSub });
    corpo.forEach((l, i) => text(ctx, l, x + 7, y + 27 + i * 9, { size: 8, px: 8, color: C.snow }));
  }

  private entities(): void {
    const { ctx, game } = this;
    const { view, state, content } = game;
    const now = game.time;
    const n = view.enemies.length;
    const ids = this.game.idsDosInimigos();
    this.sobre = [];

    // Aliados da fileira de trás: antes do herói (ele fica na frente deles).
    this.prepararAliados(now);
    this.desenharAliados(now, "tras");
    // Herói (a barra de vida vai embaixo dos pés, por cima de todos os corpos)
    if (this.heroAnim) this.heroAnimado(now);
    else this.sprite(this.offset("p", HERO, now, false), C.blue, game.heroName, game.heroSprite, false);
    // O Combo aparece junto dos status do herói (primeiro), mas só para quem joga com Combo e quando ele passa de 0.
    const statusDoHeroi = game.usaCombo && view.combo > 0 ? { combo: view.combo, ...view.player.statuses } : view.player.statuses;
    this.sobre.push(() => this.barraDoTopo(BARRA_HEROI.x + BARRA_HEROI.w / 2, { ...view.player, statuses: statusDoHeroi, bw: BARRA_HEROI.w, inimigo: false, owner: "p", armadura: view.player.statuses["armadura"] ?? 0, espaco: 0 }));
    this.rostoDoHeroi(now);

    // Inimigos: de trás para a frente (a fileira de trás primeiro).
    const ordem = view.enemies.map((_, i) => i).sort((a, b) => enemyPlace(a, n, ids).feet - enemyPlace(b, n, ids).feet || a - b);
    for (const i of ordem) {
      const en = view.enemies[i]!;
      const r = this.game.areaDoInimigo(i);
      const lugar = enemyPlace(i, n, ids);
      const def = content.enemies[en.defId]!;
      const arte = SPRITES_INIMIGOS[en.defId];
      if (en.dead) {
        if (arte) this.inimigoMorto(en, lugar, arte, now);
        else {
          ctx.globalAlpha = 0.25;
          this.sprite(r, C.slate, en.name, def.sprite, false);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      const pos = this.offset(`e${i}`, r, now, true);
      const golpe = this.impactos.get(`e${i}`);
      const anim = arte ? this.animDoInimigo(en, arte) : null;
      if (arte && anim) {
        this.inimigoComArte(pos, lugar, arte, anim, golpe !== undefined && emFlash(now - golpe.t0, golpe.peso), r, game.isTargetable(i) ? this.contornoDeMira(game.mira === i) : undefined, (en.statuses["frozen"] ?? 0) > 0, en.uid);
      } else {
        const color = ENEMY_COLORS[(en.defId.length + en.defId.charCodeAt(0)) % ENEMY_COLORS.length]!;
        this.sprite(pos, color, en.name, def.sprite, game.isTargetable(i), game.mira === i);
        if (lugar.fileira === "tras") rect(ctx, pos.x, pos.y, pos.w, pos.h - 2, "rgba(10,12,28,0.22)"); // a fileira de trás, levemente escurecida
        if (golpe && emFlash(now - golpe.t0, golpe.peso)) rect(ctx, pos.x, pos.y, pos.w, pos.h - 2, "rgba(255,255,255,0.9)"); // flash branco de 80 ms
      }
      this.bib?.desenhar(ctx, this.escalaDosEfeitos(), UNIT, "frente", { livre: true, pixelFisico: this.scale, inimigo: en.uid }); // os cristais do Congelado: na frente das pernas, atrás da barra e dos status
      this.numeroDeMira(pos, game.numeroDoAlvo(i), game.mira === i);
      this.sobre.push(() => {
        const espaco = Math.min(...view.enemies.map((_, k) => (k === i ? Infinity : Math.abs(enemyPlace(k, n, ids).cx - lugar.cx))));
        const hud = hudDoInimigo(i, n, en.defId, ids); // a barra de 141 px (90 px no mínimo), o selo e os status; o chefe, ao lado do corpo
        this.barraDoTopo(hud.cx, { ...en, bw: hud.barra.w, inimigo: true, owner: `e${i}`, espaco, rect: hud.barra, chipsY: hud.chipsY });
        if ((en.statuses["frozen"] ?? 0) > 0) return; // congelado: sem intenção; o aviso é o ícone na fileira de status (com dica)
        if (!en.intentHidden) this.intent(intentRect(i, n, en.defId, ids), intentInfo(content, state, i));
        else { const ir = intentRect(i, n, en.defId, ids); this.seloDeIntencao(ir); this.hud.desenhar(ctx, "intencao_desconhecido", ir.x + ir.w / 2 - 4.5, ir.y + (ir.h - 9) / 2, 9, 9); } // intenção escondida: só com arte
      });
    }

    this.bib?.desenhar(ctx, this.escalaDosEfeitos(), UNIT, "meio", { livre: true, pixelFisico: this.scale }); // a lápide: na frente do herói, atrás dos aliados
    this.desenharAliados(now, "frente");
    this.vidaBaixa();
    for (const f of this.sobre) f();
    this.sobre = [];
  }

  // ---------- Vida baixa: aura e manchas ----------

  private vbAura: HTMLCanvasElement | null = null;
  private vbVivas: ManchaViva[] = [];
  /** Onde nasceu a última mancha de cada tamanho (a próxima nasce longe dela). */
  private vbUltimas: Partial<Record<"p" | "m" | "g", { x: number; y: number }>> = {};
  private vbSorteio = criarSorteio((Date.now() ^ 0x5bd1e995) >>> 0); // só visual: nunca o gerador da partida
  /** Os estágios de erosão de cada imagem de mancha (gerados quando a imagem chega). */
  private vbEstagios = new Map<string, HTMLCanvasElement[]>();

  /** A aura de bordas, gerada uma vez em 240x135 (ampliada sem suavizar ao desenhar). */
  private auraDeBordas(): HTMLCanvasElement | null {
    if (this.vbAura) return this.vbAura;
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = AURA_W; c.height = AURA_H;
    const x = c.getContext("2d");
    if (!x) return null;
    const dados = gerarAura();
    x.putImageData(new ImageData(dados as unknown as Uint8ClampedArray<ArrayBuffer>, AURA_W, AURA_H), 0, 0);
    this.vbAura = c;
    return c;
  }

  /** Os estágios (da inteira à quase apagada) de uma imagem de mancha; null enquanto ela não chegou (ou se não existe). */
  private estagiosDaMancha(a: ArquivoDeMancha): HTMLCanvasElement[] | null {
    const feitos = this.vbEstagios.get(a.nome);
    if (feitos) return feitos;
    const img = this.sprites.get(a.caminho);
    if (!img || typeof document === "undefined") return null;
    const w = img.naturalWidth, h = img.naturalHeight;
    const base = document.createElement("canvas");
    base.width = w; base.height = h;
    const bx = base.getContext("2d", { willReadFrequently: true });
    if (!bx) return null;
    bx.drawImage(img, 0, 0);
    const rgba = bx.getImageData(0, 0, w, h).data;
    const lim = limiaresDeErosao(rgba, w, h, criarSorteio(1000 + a.indice * 37 + a.px));
    const estagios = CORTES_DA_EROSAO.map((corte) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d")!.putImageData(new ImageData(estagioDaErosao(rgba, lim, corte) as unknown as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
      return c;
    });
    this.vbEstagios.set(a.nome, estagios);
    return estagios;
  }

  /** As áreas da tela que as manchas nunca tocam: cartas, herói, inimigos, aliados, intenções, barras, números e botões (posições reais). */
  private areasDaInterface(): Rect[] {
    const { game } = this;
    const r: Rect[] = [];
    const n = game.state.enemies.length, ids = game.idsDosInimigos();
    game.state.enemies.forEach((e, i) => {
      if (e.hp <= 0) return;
      r.push(game.areaDoInimigo(i), intentRect(i, n, e.defId, ids));
      const hud = hudDoInimigo(i, n, e.defId, ids);
      r.push({ x: hud.barra.x - 4, y: hud.barra.y - 4, w: hud.barra.w + 8, h: hud.chipsY + 20 - hud.barra.y }, hud.selo);
    });
    r.push(game.areaDoHeroi(), { x: BARRA_HEROI.x - 6, y: BARRA_HEROI.y - 4, w: BARRA_HEROI.w + 12, h: 48 });
    const aliados = game.state.allies;
    aliados.forEach((a, i) => {
      if (a.hp <= 0) return;
      const q = allyRect(i, aliados.length, alturaDoAliado(a.defId, fatorDoAliado(a.stage, a.noGrowth)), game.esqDosInimigos());
      r.push({ x: q.x - 4, y: q.y - 22, w: q.w + 8, h: q.h + 22 });
    });
    r.push(...handRects(game.view.hand.length, -1));
    r.push(END_TURN, DRAW_PILE, DISCARD_PILE, EXHAUST_PILE, OPCOES_COMBAT_BUTTON, TELA_CHEIA_BUTTON);
    r.push({ x: ENERGY_ORB.cx - ENERGY_ORB.r - 2, y: ENERGY_ORB.cy - ENERGY_ORB.r - 2, w: 2 * ENERGY_ORB.r + 4, h: 2 * ENERGY_ORB.r + 4 });
    r.push({ x: 40, y: 3, w: 56, h: 15 }); // "Turno N"
    r.push({ x: CONTADOR.x - 3, y: CONTADOR.y - 3, w: 92, h: 26 }); // contadores do herói (Luas, Almas, frascos...)
    for (let i = 0; i < game.state.potionSlots; i++) r.push(potionSlotRect(i, game.state.potionSlots));
    game.state.relics.forEach((_, i) => r.push(relicCombatRect(i)));
    const poderes = Object.keys(game.view.player.statuses).length;
    for (let i = 0; i < Math.max(poderes, 0); i++) r.push(powerRect(i));
    return r.filter((q) => q.w > 0 && q.h > 0);
  }

  /**
   * Aura vermelha nas bordas e manchas de sangue, por cima de cenário e personagens e por baixo de barras, intenções, números, botões e cartas.
   * Não recebe clique. Com "reduzir movimento": aura fixa e fraca, sem pulso e sem manchas.
   */
  private vidaBaixa(): void {
    const fx = this.app.vidaBaixaFx;
    const { ctx } = this;
    const reduzir = this.app.opcoes.reduzirMovimento;
    const batidas = fx.consumirBatidas();
    if (!fx.visivel) { this.vbVivas = []; this.vbUltimas = {}; return; }
    const aura = this.auraDeBordas();
    const suave = ctx.imageSmoothingEnabled, alfa = ctx.globalAlpha;
    ctx.imageSmoothingEnabled = false;
    if (aura) {
      ctx.globalAlpha = fx.nivel * opacidadeDaAura(fx.perigo, fx.pulso, reduzir);
      ctx.drawImage(aura, 0, 0, W, H);
    }
    // Quem nasce: uma ou mais manchas por batida (nenhuma com "reduzir movimento", nem sem arte).
    if (reduzir) { this.vbVivas = []; this.vbUltimas = {}; }
    else if (fx.ligado && batidas > 0) {
      const disponiveis = ARQUIVOS_DAS_MANCHAS.filter((a) => this.sprites.get(a.caminho) !== null);
      if (disponiveis.length > 0) {
        const proibidas = this.areasDaInterface();
        const novas = manchasDaBatida({ t: fx.tVisual, perigo: fx.perigo, sorteio: this.vbSorteio, W, H, vivas: this.vbVivas, proibidas, disponiveis, ultimas: this.vbUltimas });
        this.vbVivas.push(...novas);
      }
    }
    const t = fx.tVisual;
    this.vbVivas = this.vbVivas.filter((m) => faseDaMancha(m, t).viva);
    const unidadeFisica = 1 / (this.scale * UNIT); // um pixel físico, em unidades do jogo
    for (const m of this.vbVivas) {
      const f = faseDaMancha(m, t);
      if (!f.nascida) continue;
      const arq = ARQUIVOS_DAS_MANCHAS.find((a) => a.tamanho === m.tamanho && a.indice === m.indice)!;
      const estagios = this.estagiosDaMancha(arq);
      if (!estagios) continue;
      const espirro = 0.55 + 0.45 * (1 - (1 - f.espirra) ** 3);
      const lado = Math.max(unidadeFisica, Math.round((m.lado * espirro) / unidadeFisica) * unidadeFisica);
      const px = Math.round(m.x / unidadeFisica) * unidadeFisica;
      const py = Math.round((m.y + f.some * ESCORRE_UNIDADES) / unidadeFisica) * unidadeFisica;
      ctx.globalAlpha = fx.nivel * 0.95 * Math.min(1, f.espirra * 2) * (1 - 0.35 * f.some);
      ctx.save();
      ctx.translate(px, py);
      if (m.espelhada) ctx.scale(-1, 1);
      ctx.drawImage(estagios[f.estagio]!, -lado / 2, -lado / 2, lado, lado);
      ctx.restore();
    }
    ctx.globalAlpha = alfa;
    ctx.imageSmoothingEnabled = suave;
  }

  /**
   * Os aliados: à frente do herói, em duas fileiras alternadas (ver `allyPlace`), desenhados de trás para a frente. Quem tem arte
   * (Esqueleto, Cavaleiro Ossudo, Espírito do Véu) é um sprite animado; os demais (os do Guardião) são formas simples. Acima de cada
   * um ficam o ataque, a vida e a barra (e, no Espírito, os turnos que restam). Também marca quem cada inimigo vai acertar.
   */
  private prepararAliados(now: number): void {
    const { ctx, game } = this;
    const { view, state, content } = game;
    this.campoDeAliados = null;
    if (view.allies.length === 0 && this.fantasmas.length === 0) return;
    const total = view.allies.length;
    const dt = Math.max(0, Math.min(100, now - this.aliadosT));
    this.aliadosT = now;
    // Quem cada ataque anunciado vai acertar: o herói, o aliado com Provocação ou todos.
    const visados = new Map<number, number>();
    let miraNoHeroi = 0;
    const setas: { de: Rect; para: Rect }[] = [];
    view.enemies.forEach((en, i) => {
      if (en.dead || en.intentHidden) return;
      const info = intentInfo(content, state, i);
      if (info.kind !== "attack") return;
      const de = this.game.areaDoInimigo(i);
      if (info.alvo === "aliado" && info.allyUid !== null) {
        const k = view.allies.findIndex((a) => a.uid === info.allyUid);
        if (k >= 0) { visados.set(info.allyUid, (visados.get(info.allyUid) ?? 0) + 1); setas.push({ de, para: allyRect(k, total, this.alturaDoAliadoNaTela(view.allies[k]), this.game.esqDosInimigos()) }); }
      } else if (info.alvo === "todos") {
        miraNoHeroi++;
        setas.push({ de, para: this.game.areaDoHeroi() });
        view.allies.forEach((a, k) => { visados.set(a.uid, (visados.get(a.uid) ?? 0) + 1); setas.push({ de, para: allyRect(k, total, this.alturaDoAliadoNaTela(a), this.game.esqDosInimigos()) }); });
      } else {
        miraNoHeroi++;
        setas.push({ de, para: this.game.areaDoHeroi() });
      }
    });
    // Os que morreram: com arte, tocam o "morrer" inteiro e só então somem; sem arte, somem em 0,5 s.
    for (const f of this.fantasmas) if (f.anim && f.anim.terminou && f.fimT === undefined) f.fimT = game.time;
    this.fantasmas = this.fantasmas.filter((f) => (f.anim ? f.fimT === undefined || game.time - f.fimT < 140 : game.time - f.t0 < 500));
    for (const u of [...this.posAliados.keys()]) {
      if (!view.allies.some((a) => a.uid === u) && !this.fantasmas.some((f) => f.ally.uid === u)) this.posAliados.delete(u);
    }
    type Item = ItemDeAliado;
    const itens: Item[] = view.allies.map((a, i) => ({ ally: a, lugar: this.lugarSuave(a.uid, allyPlace(i, total, this.game.esqDosInimigos()), dt), indice: i }));
    for (const f of this.fantasmas) itens.push({ ally: f.ally, lugar: this.posAliados.get(f.ally.uid) ?? allyPlace(f.index, f.total, this.game.esqDosInimigos()), indice: -1, fantasma: f });
    itens.sort((x, y) => x.lugar.feet - y.lugar.feet || x.lugar.cx - y.lugar.cx); // de trás para a frente
    this.campoDeAliados = { itens, visados, total, miraNoHeroi, setas };
  }

  /**
   * Desenha os aliados de uma fileira: a de trás vem antes do herói (ele fica na frente dela e nada cobre o rosto dele); a da frente depois dele
   * e dos inimigos, junto das setas de mira.
   */
  private desenharAliados(now: number, fase: "tras" | "frente"): void {
    const { ctx, game } = this;
    const c = this.campoDeAliados;
    if (!c) return;
    const { itens, visados, total, miraNoHeroi, setas } = c;
    if (fase === "frente") {
      // Setas finas do inimigo ao alvo (pontilhadas, na cor da intenção de ataque).
      ctx.globalAlpha = 0.55;
      for (const s of setas) {
        const x0 = s.de.x + 4, y0 = s.de.y + s.de.h - 8, x1 = s.para.x + s.para.w / 2 + 2, y1 = s.para.y + Math.min(s.para.h, 22) - 4;
        const passos = 14;
        for (let p = 1; p < passos; p += 2) rect(ctx, Math.round(x0 + ((x1 - x0) * p) / passos), Math.round(y0 + ((y1 - y0) * p) / passos), 1, 1, C.coral);
      }
      ctx.globalAlpha = 1;
    }
    for (const it of itens) {
      if ((it.lugar.fileira === "tras") !== (fase === "tras")) continue;
      if (it.fantasma) {
        const f = it.fantasma;
        if (!f.anim) ctx.globalAlpha = Math.max(0, 1 - (game.time - f.t0) / 500);
        this.aliado(it.ally, it.lugar, now, 0, false, -1, f.anim ?? null, total);
        ctx.globalAlpha = 1;
      } else this.aliado(it.ally, it.lugar, now, visados.get(it.ally.uid) ?? 0, true, it.indice, this.animDoAliado(it.ally), total);
    }
    ctx.globalAlpha = 1;
    if (fase === "frente") {
      if (miraNoHeroi > 0 && game.view.allies.length > 0) this.hotspots.push({ key: "alvo-heroi", rect: { x: HERO.x, y: HERO.y + HERO.h - 12, w: HERO.w, h: 12 }, title: "Alvo dos ataques", body: `${miraNoHeroi} ataque${miraNoHeroi > 1 ? "s" : ""} inimigo${miraNoHeroi > 1 ? "s" : ""} vai${miraNoHeroi > 1 ? "o" : ""} acertar você.`, color: C.coral });
    }
  }

  /** Fator de escala do campo (1; 0,85; 0,75) embutido na escala do lugar: o sprite e os efeitos presos a ele o aplicam, os números de dano não. */
  private campoDe(lugar: AllyPlace): number {
    return lugar.escala / (lugar.fileira === "tras" ? ESCALA_TRAS : 1);
  }

  /** A posição do aliado desliza até o lugar novo (quando um colega some ou entra, o campo se reorganiza sem pulo). */
  private lugarSuave(uid: number, alvo: AllyPlace, dtMs: number): AllyPlace {
    const atual = this.posAliados.get(uid);
    if (!atual) { this.posAliados.set(uid, { ...alvo }); return alvo; }
    const f = this.app.opcoes.reduzirMovimento ? 1 : 1 - Math.exp(-dtMs / 90);
    atual.cx += (alvo.cx - atual.cx) * f;
    atual.feet += (alvo.feet - atual.feet) * f;
    atual.escala += (alvo.escala - atual.escala) * f;
    atual.fileira = alvo.fileira;
    return atual;
  }

  /** Altura (pixels da arte) com que o aliado é desenhado agora: a do sprite no tamanho do estágio dele (para a área do mouse). */
  private alturaDoAliadoNaTela(a: ViewAlly | undefined): number {
    return alturaDoAliado(a?.defId, a ? fatorDoAliado(a.stage, a.noGrowth) : 1);
  }

  /**
   * O tamanho do aliado do Guardião agora: 100% recém-invocado, 110%, 120% e 120% de Adulto. Quando o estágio muda, o tamanho
   * vai de um valor ao outro em ~0,3 s (sem pulo; com "reduzir movimento", na hora). Os aliados que não crescem ficam em 1.
   */
  private fatorAnimado(a: ViewAlly, now: number): number {
    const alvo = fatorDoAliado(a.stage, a.noGrowth);
    const e = this.aliadoFatores.get(a.uid);
    if (!e) { this.aliadoFatores.set(a.uid, { de: alvo, para: alvo, t0: now }); return alvo; }
    if (e.para !== alvo) {
      const atual = this.valorDoFator(e, now);
      e.de = this.app.opcoes.reduzirMovimento ? alvo : atual;
      e.para = alvo;
      e.t0 = now;
    }
    return this.valorDoFator(e, now);
  }

  private valorDoFator(e: { de: number; para: number; t0: number }, now: number): number {
    const t = Math.max(0, Math.min(1, (now - e.t0) / DURACAO_CRESCIMENTO_MS));
    const suave = t * t * (3 - 2 * t); // sobe e assenta devagar nas pontas
    return e.de + (e.para - e.de) * suave;
  }

  /** O sprite animado do aliado (null se ele não tem arte ou se a folha ainda está carregando). Cada aliado tem o seu, com o relógio próprio. */
  private animDoAliado(a: ViewAlly): SpriteAnimado | null {
    const arte = SPRITES_ALIADOS[a.defId];
    if (!arte) return null;
    const feito = this.aliadoAnims.get(a.uid);
    if (feito) return feito;
    if (!this.aliadoPedidos.has(a.uid)) {
      this.aliadoPedidos.set(a.uid, this.game.time);
      this.carregar(arte.folha).then((s) => {
        if (!this.aliadoPedidos.has(a.uid)) return; // o combate acabou ou o aliado já se foi
        s.tocar("parado");
        this.aliadoAnims.set(a.uid, s);
      }).catch(() => { /* sem a arte, ficam as formas simples */ });
    }
    return null;
  }

  /** Um aliado: sprite animado (ou forma simples), barra de vida, ataque e ícones acima, e a dica ao passar o mouse. */
  private aliado(a: ViewAlly, lugar: AllyPlace, now: number, visado: number, comDica: boolean, indice: number, anim: SpriteAnimado | null, total: number): void {
    const arte = SPRITES_ALIADOS[a.defId];
    if (arte && anim) { this.aliadoComArte(a, lugar, now, visado, comDica, indice, anim, arte.altura, this.fatorAnimado(a, now)); }
    else if (arte && comDica && this.game.time - (this.aliadoPedidos.get(a.uid) ?? -1e9) < 800) { /* carregando a folha: nada a mostrar por um instante */ }
    else this.aliadoForma(a, lugar, now, visado, comDica, indice);
    if (comDica) {
      const def = this.app.content.allies[a.defId];
      const cor = def?.cor ?? C.green;
      const estagio = a.noGrowth ? "Não cresce" : a.stage >= 3 ? "Adulto" : `crescimento ${a.stage}/3`;
      const extras = [a.turns !== undefined ? `Some em ${a.turns} turno${a.turns > 1 ? "s" : ""} (sem dar Alma).` : "", a.ignoresBlock ? "O ataque ignora bloqueio." : "", a.taunt ? "Provocação: os ataques inimigos de alvo único vão nele." : "", a.thorns > 0 ? `Espinhos ${a.thorns}: quem o atacar leva ${a.thorns} de dano.` : "", def?.description && !a.taunt && a.thorns === 0 && a.turns === undefined && !a.ignoresBlock && !a.noGrowth ? def.description : ""].filter(Boolean);
      this.hotspots.push({
        key: `a:${a.uid}`, rect: allyRect(indice, total, this.alturaDoAliadoNaTela(a), this.game.esqDosInimigos()), title: a.name,
        body: [`Vida ${a.hp}/${a.maxHp}. Ataque ${a.attack}. ${estagio}.`, ...extras, "Ataca o primeiro inimigo no fim do seu turno."].join(" "), color: cor,
      });
    }
  }

  /** O selo dos pés do aliado. */
  private barraDoAliado(a: ViewAlly, lugar: AllyPlace, visado: number, _fator = 1): void {
    this.seloDoAliado(a, lugar, visado);
  }

  /** O destaque e o número de quem pode ser sacrificado (carta do Necromante), sobre o corpo do aliado (`h` = altura do corpo, em unidades). */
  private miraDoAliado(lugar: AllyPlace, h: number, indice: number, semContorno = false): void {
    const { ctx } = this;
    if (indice < 0 || !this.game.mirando || !this.game.miraEmAliados) return;
    const destacado = this.game.mira === indice;
    if (semContorno) this.contornoEmRetangulo({ x: lugar.cx - 15, y: lugar.feet - h, w: 30, h }, this.contornoDeMira(destacado)); // aliado sem sprite: o retângulo
    const n = this.game.numeroDoAliado(indice);
    if (n > 0) {
      outlined(ctx, lugar.cx - 5, lugar.feet - h / 2 - 6, 10, 11, destacado ? C.gold : C.ink);
      text(ctx, `${n}`, lugar.cx, lugar.feet - h / 2 - 4, { align: "center", color: destacado ? C.ink : C.snow, shadow: false });
    }
  }

  /** O aliado com arte: sprite no chão do lugar (escurecido na fileira de trás), a barra embaixo, o "!" de quem vai ser atacado e a mira de sacrifício. */
  /** Aliado Adulto do Guardião: um brilho verde leve em volta do corpo, que pulsa devagar (um ciclo a cada ~2,4 s). */
  private brilhoDoAdulto(cx: number, feet: number, h: number, larg: number, now: number): void {
    const { ctx } = this;
    const pulso = 0.5 + 0.5 * Math.sin((now / 2400) * Math.PI * 2);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const cy = feet - h * 0.5;
    for (const [k, forca] of [[1.0, 0.07], [0.82, 0.08], [0.64, 0.09]] as const) {
      ctx.fillStyle = `rgba(110,230,130,${forca * (0.6 + 0.8 * pulso)})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, larg * (0.8 + 0.25 * k) * (1 + 0.04 * pulso), h * 0.5 * (0.7 + 0.35 * k) * (1 + 0.04 * pulso), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private aliadoComArte(a: ViewAlly, lugar: AllyPlace, now: number, visado: number, comDica: boolean, indice: number, anim: SpriteAnimado, altura: number, fator = 1): void {
    const { ctx } = this;
    const esc = this.escalaDoAliado(a.defId, lugar.fileira) * fator * this.campoDe(lugar);
    const h = (altura * esc) / UNIT; // altura do corpo, em unidades
    const larg = Math.round(h * 0.5);
    this.sombraOval(lugar.cx, lugar.feet, larg * 1.3, lugar.fileira);
    const golpe = this.impactos.get(`a${a.uid}`);
    if (a.stage >= 3 && !a.noGrowth) this.brilhoDoAdulto(lugar.cx, lugar.feet, h, larg, now);
    this.bib?.desenhar(ctx, this.escalaDosEfeitosNoLugar(lugar, esc), UNIT, "frente", { livre: true, pixelFisico: this.scale, atrasDe: a.uid }); // os ossos que se erguem ficam atrás dele
    const escuro = lugar.fileira === "tras" && "filter" in ctx;
    if (comDica && indice >= 0 && this.game.mirando && this.game.miraEmAliados) {
      ctx.filter = "none";
      anim.desenhar(ctx, lugar.cx, lugar.feet, esc, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, contorno: { ...this.contornoDeMira(this.game.mira === indice), soContorno: true } });
    }
    if (escuro) ctx.filter = "brightness(0.85)";
    anim.desenhar(ctx, lugar.cx, lugar.feet, esc, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, flash: comDica && !!golpe && emFlash(now - golpe.t0, golpe.peso) });
    if (escuro) ctx.filter = "none";
    this.bib?.desenhar(ctx, this.escalaDosEfeitosNoLugar(lugar, esc), UNIT, "frente", { livre: true, pixelFisico: this.scale, frenteDe: a.uid }); // a camada da frente da invocação
    if (!comDica) return;
    this.sobre.push(() => this.barraDoAliado(a, lugar, visado, fator));
    if (visado > 0) text(ctx, `!${visado > 1 ? visado : ""}`, lugar.cx, lugar.feet - h - 10, { bold: true, align: "center", color: C.coral });
    this.miraDoAliado(lugar, h, indice);
  }

  /** A forma simples (aliados sem arte): o corpo é o desenho-base ampliado (2x na frente), com ícones e pontos de crescimento; a barra vai embaixo. */
  private aliadoForma(a: ViewAlly, lugar: AllyPlace, now: number, visado: number, comDica: boolean, indice: number): void {
    const { ctx } = this;
    const fk = ALLY_FORMA_ESCALA * lugar.escala; // razão de ampliação do desenho-base
    const W_ = ALLY_FORMA_W;
    this.bib?.desenhar(ctx, this.escalaArte(lugar.fileira) * this.campoDe(lugar), UNIT, "frente", { livre: true, pixelFisico: this.scale, atrasDe: a.uid }); // a camada de trás da invocação
    // O desenho-base é feito em coordenadas de antes; a ampliação é em torno do pé (cx, feet). O corpo (21 unidades) apoia no chão.
    ctx.save();
    ctx.translate(lugar.cx, lugar.feet);
    ctx.scale(fk, fk);
    ctx.translate(-lugar.cx, -lugar.feet);
    const base: Rect = { x: Math.round(lugar.cx - W_ / 2), y: Math.round(lugar.feet - 21), w: W_, h: 21 };
    const r = comDica ? this.offset(`a${a.uid}`, base, now, false) : base;
    const cor = this.app.content.allies[a.defId]?.cor ?? C.green;
    this.sombraOval(lugar.cx, lugar.feet, W_, lugar.fileira);
    outlined(ctx, r.x + 2, r.y + 3, W_ - 4, 16, cor);
    const golpe = this.impactos.get(`a${a.uid}`);
    if (comDica && golpe && emFlash(now - golpe.t0, golpe.peso)) rect(ctx, r.x + 2, r.y + 3, W_ - 4, 16, "rgba(255,255,255,0.9)");
    if (lugar.fileira === "tras") rect(ctx, r.x + 2, r.y + 3, W_ - 4, 16, "rgba(10,12,28,0.15)");
    text(ctx, a.name.charAt(0), r.x + W_ / 2, r.y + 6, { bold: true, align: "center", color: C.ink, shadow: false });
    // Crescimento: três pontos no pé do corpo (cheios = passos já dados; os três cheios = Adulto).
    if (!a.noGrowth) for (let k = 0; k < 3; k++) rect(ctx, r.x + 4 + k * 3, r.y + 16, 2, 2, k < a.stage ? C.gold : C.slate);
    ctx.restore();
    this.bib?.desenhar(ctx, this.escalaArte(lugar.fileira) * this.campoDe(lugar), UNIT, "frente", { livre: true, pixelFisico: this.scale, frenteDe: a.uid }); // e a da frente
    if (!comDica) return;
    this.sobre.push(() => this.barraDoAliado(a, lugar, visado));
    const h = 22 * fk;
    if (visado > 0) text(ctx, `!${visado > 1 ? visado : ""}`, lugar.cx, lugar.feet - h - 10, { bold: true, align: "center", color: C.coral });
    this.miraDoAliado(lugar, h, indice, true);
  }

  /** O herói atual tem rosto de combate para o HUD? */
  private temRosto(): boolean {
    return !!this.retratos.get(this.game.heroId)?.temRostoDeCombate;
  }

  /** Quanto o contador de turno e os poderes se afastam da borda para não cobrir o rosto (unidades; 0 sem rosto). */
  private recuoDoRosto(): number {
    return 0; // o "Turno N" e os poderes têm lugar fixo (a tela de combate nova)
  }

  /** Onde fica o rosto no HUD (sem a moldura): canto superior esquerdo, a 8 px das bordas + 2 px de moldura; 48x48 px = 24 unidades. */
  rostoRect(): Rect {
    return { x: ROSTO_X + ROSTO_BORDA, y: ROSTO_Y + ROSTO_BORDA, w: ROSTO_LADO, h: ROSTO_LADO };
  }

  /** O rosto com expressão no canto superior esquerdo: neutro, dano (~600 ms depois de perder vida) ou vitória. Pixel art em 1x. */
  private rostoDoHeroi(now: number): void {
    const ret = this.retratos.get(this.game.heroId);
    if (!ret?.temRostoDeCombate) return;
    this.desenharRosto(ret, expressaoAgora({ vitoria: this.rostoVenceu, morto: this.rostoMorto, msDesdeODano: now - this.rostoDanoT0 }));
  }

  /** O rosto (com a moldura dourada) no canto superior esquerdo, com a expressão dada. */
  private desenharRosto(ret: Retratos, expressao: ReturnType<typeof expressaoAgora>): void {
    const r = this.rostoRect();
    // Moldura dourada nova (65x65 px): o rosto de 48 px fica na janela dela, sobre um fundo escuro.
    const nova = this.novaPeca("moldura_retrato") !== null;
    const moldura = !nova && this.hud.tem("retrato_moldura");
    this.ctx.fillStyle = nova ? C.ink : C.gold; // (sem arredondar: o rosto cai em meias unidades = pixels internos inteiros)
    if (nova) this.ctx.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    else if (!moldura) this.ctx.fillRect(r.x - ROSTO_BORDA, r.y - ROSTO_BORDA, r.w + 2 * ROSTO_BORDA, r.h + 2 * ROSTO_BORDA);
    ret.desenharRostoDeCombate(this.ctx, expressao, r.x, r.y, 1, UNIT);
    if (nova) this.nova("moldura_retrato", ROSTO_X, ROSTO_Y);
    else if (moldura) this.hud.desenhar(this.ctx, "retrato_moldura", r.x - ROSTO_BORDA, r.y - ROSTO_BORDA, r.w + 2 * ROSTO_BORDA, r.h + 2 * ROSTO_BORDA);
  }

  /** O herói animado: pés no chão do herói, olhando para a direita, com flash e tremor quando toma dano. */
  private heroAnimado(now: number): void {
    const { ctx } = this;
    const s = this.heroAnim!;
    this.sombraOval(HERO_CX, CHAO_Y, 56);
    const reduzir = this.app.opcoes.reduzirMovimento;
    const tremor = !reduzir && now < this.tremorAte ? (Math.floor(now / 40) % 2 === 0 ? 1 : -1) * (TREMOR_DANO_PX / UNIT) : 0;
    const impacto = this.impactos.get("p");
    const recuo = impacto ? recuoDoAlvo(now - impacto.t0, impacto.dir, reduzir, impacto.peso) / UNIT : 0;
    const chao = { x: HERO.x + HERO.w / 2 + tremor + recuo, y: HERO.y + HERO.h - 2 };
    // A camada de trás da aura vem antes do sprite; a da frente é desenhada depois, junto dos demais efeitos (`entities` → `bib.desenhar`).
    const esc = this.escalaDosEfeitos();
    this.bib?.desenhar(ctx, esc, UNIT, "tras", { livre: true, pixelFisico: this.scale });
    const escHeroi = this.escalaDoHeroi();
    // A fumaça da capa do Assassino, atrás do corpo: o nível vem da Sombra; ao gastar Sombra num golpe ela estoura e volta ao nível novo.
    const sombra = this.game.view.player.statuses["umbra"] ?? 0;
    const nivel = nivelDaSombra(sombra), antes = this.nivelDaCapa;
    if (antes.nivel !== nivel) this.nivelDaCapa = { ...antes, nivel, de: antes.nivel, desde: this.game.time };
    if (sombra < antes.sombra) this.nivelDaCapa.estouro = { nivel: nivelDaSombra(antes.sombra), desdeMs: this.game.time };
    this.nivelDaCapa.sombra = sombra;
    this.sombraNaCapa(this.app.run.character, s, chao.x, chao.y, escHeroi, { nivel, de: this.nivelDaCapa.de, desdeMs: this.nivelDaCapa.desde, estouro: this.nivelDaCapa.estouro, tempoMs: this.game.time });
    // As runas da Carga Arcana do Espadachim: a metade que passa atrás do corpo vem antes do sprite, a da frente depois.
    const carga = this.game.view.player.statuses["arcaneCharge"] ?? 0;
    const runas = this.runasDaVez(this.app.run.character, s, this.laminaEmCombate, chao.x, chao.y, escHeroi, { ...this.mudancaDaCarga(carga), sobrecarga: sobrecarregada(carga), tempoMs: this.game.time });
    this.desenharRunasDoHeroi(runas, false);
    s.desenhar(ctx, chao.x, chao.y, escHeroi, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, flash: now < this.flashAte });
    this.desenharRunasDoHeroi(runas, true);
    // A lua da Bruxa, na mão (a folha nova vem sem ela): a fase de agora; ao trocar, a antiga some e a nova aparece (~0,3 s).
    const fase = this.game.view.fase ?? FASE_FORA_DO_COMBATE;
    if (this.faseDaLua.fase !== fase) this.faseDaLua = { fase, de: this.faseDaLua.fase, desde: this.game.time };
    this.luaNaMao(this.app.run.character, s, chao.x, chao.y, escHeroi, {
      fase, de: this.faseDaLua.de, desdeMs: this.faseDaLua.desde, eclipse: (this.game.view.player.statuses["eclipseTotal"] ?? 0) > 0, flash: now < this.flashAte, tempoMs: this.game.time,
    });
    this.brilhoDaLanterna();
    // Escudos da defesa: na frente do herói, com a mesma âncora dele.
    this.escudos = this.escudos.filter((t0) => now - t0 < s.duracaoEscudoMs);
    for (const t0 of this.escudos) s.desenharEscudo(ctx, chao.x, chao.y, escHeroi * this.fatorDoHeroi(), now - t0, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale });
  }

  private offset(key: string, r: Rect, now: number, enemy: boolean): Rect {
    let dx = 0, dy = 0;
    const reduzir = this.app.opcoes.reduzirMovimento;
    const shakeEnd = this.shakes.get(key);
    if (shakeEnd !== undefined && now < shakeEnd) dx += Math.round(Math.sin(now / 18) * 2);
    // Recuo do golpe: o alvo é empurrado 4 px para longe de quem bateu e volta.
    const impacto = this.impactos.get(key);
    if (impacto) dx += recuoDoAlvo(now - impacto.t0, impacto.dir, reduzir, impacto.peso) / UNIT;
    const lunge = this.lunges.get(key);
    if (lunge !== undefined && now - lunge < 420 && !reduzir) {
      const t = (now - lunge) / 420;
      dx += Math.round(-Math.sin(t * Math.PI) * 14 * (enemy ? 1 : -1));
    }
    return { ...r, x: r.x + dx, y: r.y + dy };
  }

  /** Número do alvo no modo de mirar (teclas 1-N): pastilha no canto de baixo do corpo, longe da intenção (em cima) e da vida (embaixo). */
  private numeroDeMira(r: Rect, n: number, destacado: boolean): void {
    if (n <= 0) return;
    const { ctx } = this;
    const x = r.x + r.w - 10; // canto direito: o bloqueio fica no esquerdo
    const y = r.y + r.h - 16;
    outlined(ctx, x, y, 11, 12, destacado ? C.gold : C.ink);
    text(ctx, `${n}`, x + 5, y + 2, { align: "center", color: destacado ? C.ink : C.snow });
  }

  /** O sprite animado do inimigo (null se ele não tem arte ou se a folha ainda está carregando). Cada inimigo tem o seu, com o relógio próprio. */
  private animDoInimigo(en: ViewEnemy, arte: SpriteDeInimigo): SpriteAnimado | null {
    const feito = this.inimigoAnims.get(en.uid);
    if (feito) return feito;
    if (!this.inimigoPedidos.has(en.uid)) {
      this.inimigoPedidos.add(en.uid);
      this.carregar(arte.folha).then((s) => {
        if (!this.inimigoPedidos.has(en.uid)) return; // o combate acabou
        s.tocar("parado");
        this.inimigoAnims.set(en.uid, s);
      }).catch(() => { /* sem a arte, fica a caixa */ });
    }
    return null;
  }

  /** Toca `nome` (atacar, dano) no inimigo `i`, se ele tem arte carregada e não está morrendo. */
  private tocarDoInimigo(i: number, nome: string): void {
    const en = this.game.view.enemies[i];
    const anim = en ? this.inimigoAnims.get(en.uid) : undefined;
    if (!en || !anim || !anim.tem(nome) || this.inimigoMorrendo.has(en.uid) || anim.nome === "morrer") return;
    anim.tocar(nome);
  }

  /** O inimigo com arte: sombra no chão, o sprite na escala única do jogo (pés na linha do chão; a fileira de trás escurecida) e o flash do golpe. */
  private inimigoComArte(pos: Rect, lugar: Lugar, arte: SpriteDeInimigo, anim: SpriteAnimado, flash: boolean, base: Rect, contorno?: ContornoDeMira, congelado = false, uid = -1): void {
    const { ctx } = this;
    const esc = this.escalaDoInimigo(arte, lugar.fileira);
    const dx = pos.x - base.x; // tremor, recuo e investida
    // A caixa do corpo no mundo (unidades), para a faixa de luz do reflexo no gelo (a mesma que passa pelos cristais da base).
    const kc = esc / UNIT, cw = arte.largura * kc, ch = arte.altura * kc, pesY = lugar.feet - (arte.baixo ?? 0) * kc;
    if (congelado) this.caixasDoCorpo.set(uid, { x0: lugar.cx + dx - cw / 2, x1: lugar.cx + dx + cw / 2, y0: pesY - ch, y1: pesY });
    const banda = congelado ? this.bandaDoCongelado(uid) : null;
    const gelo = congelado ? { pulso: 0.5 + 0.5 * Math.sin(this.game.time / 450), ...(banda ? { banda } : {}) } : undefined;
    const larg = Math.round(arte.largura * esc / UNIT);
    this.sombraOval(lugar.cx + dx, lugar.feet, larg * 1.1, lugar.fileira);
    if (contorno) anim.desenhar(ctx, lugar.cx + dx, lugar.feet, esc, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, ...(arte.espelhar ? { espelhar: true } : {}), contorno: { ...contorno, soContorno: true } }); // por baixo do sprite, sem o escurecimento da fileira de trás
    const escuro = lugar.fileira === "tras" && "filter" in ctx;
    const flocos = this.flocosDoInimigo(uid, arte, lugar, esc, dx);
    for (const f of flocos) if (f.atras) this.desenharFloco(f, lugar, arte, esc, dx); // os de trás, atrás do sprite (mais apagados)
    if (escuro) ctx.filter = "brightness(0.8)";
    const queimando = !congelado && (this.game.view.enemies.find((e) => e.uid === uid)?.statuses["burn"] ?? 0) > 0;
    anim.desenhar(ctx, lugar.cx + dx, lugar.feet, esc, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, ...(arte.espelhar ? { espelhar: true } : {}), flash, ...(gelo ? { gelo } : {}), ...(queimando ? { quente: 0.15 } : {}) }); // queimando: tom quente na metade de baixo
    if (escuro) ctx.filter = "none";
    for (const f of flocos) if (!f.atras) this.desenharFloco(f, lugar, arte, esc, dx);
    this.desenharRaiosDoInimigo(uid, arte, lugar, esc, dx);
  }

  private caixasDoCorpo = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();

  /** A faixa de luz agora sobre o inimigo congelado `uid` (ou null): a passada imediata e forte ao congelar, depois uma a cada 2-3 s. Sem "reduzir movimento". */
  private bandaDoCongelado(uid: number): Banda | null {
    const f = this.flocos.get(uid), caixa = this.caixasDoCorpo.get(uid);
    if (!f || f.fim !== undefined || !caixa || this.app.opcoes.reduzirMovimento) return null;
    const passada = passadaDoReflexo(this.game.time - f.t0, uid);
    return passada ? bandaNoCorpo(passada.p, passada.forca, caixa) : null;
  }

  /** Os flocos de neve de cada inimigo congelado: quando congelou e quando descongelou (para a dispersão). */
  private flocos = new Map<number, { t0: number; fim?: number }>();

  private sincronizarFlocos(): void {
    const t = this.game.time;
    const vivos = new Set<number>();
    for (const en of this.game.view.enemies) {
      const congelado = !en.dead && (en.statuses["frozen"] ?? 0) > 0;
      const f = this.flocos.get(en.uid);
      if (congelado) { vivos.add(en.uid); if (!f) this.flocos.set(en.uid, { t0: t }); else if (f.fim !== undefined) { f.t0 = t; delete f.fim; } }
      else if (f) { if (f.fim === undefined && !en.dead) f.fim = t; if (!en.dead && t - (f.fim ?? t) < DISPERSAO_MS) vivos.add(en.uid); }
    }
    for (const uid of [...this.flocos.keys()]) if (!vivos.has(uid)) this.flocos.delete(uid);
  }

  /** Os acúmulos que o inimigo tinha no último quadro e as rajadas em andamento (tique da Brasa, Choque consumido, reação). */
  private elementais = new Map<number, { burn: number; shock: number; reacaoT?: number; rajadas: Rajada[] }>();

  private sincronizarElementais(): void {
    const t = this.game.time;
    const vivos = new Set<number>();
    for (const en of this.game.view.enemies) {
      if (en.dead) continue;
      vivos.add(en.uid);
      const burn = en.statuses["burn"] ?? 0, shock = en.statuses["shock"] ?? 0;
      const e = this.elementais.get(en.uid) ?? { burn, shock, rajadas: [] };
      const reagiu = e.reacaoT !== undefined && t - e.reacaoT < 500;
      if (!reagiu && burn < e.burn) e.rajadas.push({ elementos: ["burn"], t0: t }); // o tique de dano da Brasa no fim do turno
      if (!reagiu && e.shock > 0 && shock < e.shock) e.rajadas.push({ elementos: ["shock"], t0: t, piscar: true }); // o Choque consumido pelo golpe extra
      e.burn = burn; e.shock = shock;
      e.rajadas = e.rajadas.filter((r) => t - r.t0 < 700);
      this.elementais.set(en.uid, e);
    }
    for (const uid of [...this.elementais.keys()]) if (!vivos.has(uid)) this.elementais.delete(uid);
  }

  /** Uma reação elemental consumiu os acúmulos: rajada nas cores dos dois elementos (em todos os inimigos vivos se a reação acerta todos). */
  private rajadaDeReacao(id: string, alvo: FxTarget): void {
    const def = this.app.content.reactions[id];
    if (!def) return;
    const elementos = def.elements.filter((e): e is Elemento => e === "burn" || e === "shock" || e === "chill");
    const t = this.game.time;
    this.game.view.enemies.forEach((en, i) => {
      if (en.dead || !(def.target === "allEnemies" || alvo === i)) return;
      const e = this.elementais.get(en.uid) ?? { burn: en.statuses["burn"] ?? 0, shock: en.statuses["shock"] ?? 0, rajadas: [] };
      e.reacaoT = t;
      e.rajadas.push({ elementos, t0: t });
      this.elementais.set(en.uid, e);
    });
  }

  /** Os flocos do Congelado e as partículas de Brasa, Choque e Gelado do inimigo (o mesmo sistema, juntos). */
  private flocosDoInimigo(uid: number, arte: SpriteDeInimigo, lugar: Lugar, esc: number, dx: number): FlocoDesenhado[] {
    const en = this.game.view.enemies.find((e) => e.uid === uid);
    const t = this.game.time;
    const reduzido = this.app.opcoes.reduzirMovimento;
    const f = this.flocos.get(uid);
    const lista: FlocoDesenhado[] = [];
    if (f) {
      const chefe = !!en && this.app.content.acts.some((a) => a.boss === en.defId);
      lista.push(...flocosDoGelo(configDoGelo(arte.altura, chefe), uid, (f.fim ?? t) - f.t0, {
        reduzido,
        ...(f.fim !== undefined ? { desdeDescongelar: t - f.fim } : {}),
      }));
    }
    if (en && !en.dead) {
      const congelado = (en.statuses["frozen"] ?? 0) > 0;
      lista.push(...particulasDeStatus(
        { brasa: en.statuses["burn"] ?? 0, choque: en.statuses["shock"] ?? 0, gelado: congelado ? 0 : en.statuses["chill"] ?? 0 },
        uid, t, arte.altura, { reduzido, rajadas: this.elementais.get(uid)?.rajadas ?? [] },
      ));
    }
    return lista;
  }

  /**
   * Os raios do Choque do inimigo, desenhados por código em 3 camadas na grade de pixels da arte (linha pixelada, sem suavizar):
   * brilho amarelo largo (5 px, ~35%), traço dourado (2 px) e núcleo branco (1 px); no primeiro quadro, um clarão na origem.
   */
  private desenharRaiosDoInimigo(uid: number, arte: SpriteDeInimigo, lugar: Lugar, esc: number, dx: number): void {
    const en = this.game.view.enemies.find((e) => e.uid === uid);
    if (!en || en.dead) return;
    const raios = raiosDoChoque(en.statuses["shock"] ?? 0, uid, this.game.time, { largura: arte.largura, altura: arte.altura }, { reduzido: this.app.opcoes.reduzirMovimento, rajadas: this.elementais.get(uid)?.rajadas ?? [] });
    if (raios.length === 0) return;
    const { ctx } = this;
    const k = esc / UNIT; // unidades por pixel da arte
    const base = lugar.feet - (arte.baixo ?? 0) * k;
    const snap = (v: number) => Math.round(v * UNIT * this.scale) / (UNIT * this.scale);
    const pixel = (p: PontoPx, lado: number, cor: string, alfa: number) => { // um quadrado de `lado` pixels da arte centrado no pixel p
      ctx.globalAlpha = alfa;
      ctx.fillStyle = cor;
      const x0 = snap(lugar.cx + dx + (p.x - Math.floor(lado / 2)) * k), y0 = snap(base - (p.y + Math.ceil(lado / 2)) * k);
      ctx.fillRect(x0, y0, snap(lado * k) || lado * k, snap(lado * k) || lado * k);
    };
    const linha = (pts: PontoPx[], lado: number, cor: string, alfa: number) => {
      for (let i = 0; i + 1 < pts.length; i++) { // Bresenham entre os vértices, pixel a pixel
        let x = pts[i]!.x, y = pts[i]!.y;
        const x1 = pts[i + 1]!.x, y1 = pts[i + 1]!.y;
        const dxl = Math.abs(x1 - x), dyl = -Math.abs(y1 - y), sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
        let err = dxl + dyl;
        for (let guarda = 0; guarda < 400; guarda++) {
          pixel({ x, y }, lado, cor, alfa);
          if (x === x1 && y === y1) break;
          const e2 = 2 * err;
          if (e2 >= dyl) { err += dyl; x += sx; }
          if (e2 <= dxl) { err += dxl; y += sy; }
        }
      }
    };
    const antes = ctx.globalAlpha;
    for (const r of raios) {
      const partes = r.ramo ? [r.tronco, r.ramo] : [r.tronco];
      for (const pts of partes) linha(pts, 5, "#ffe45c", 0.35 * antes); // o brilho largo
      for (const pts of partes) linha(pts, 2, "#ffc92e", antes); // o traço dourado
      for (const pts of partes) linha(pts, 1, "#ffffff", antes); // o núcleo branco
      if (r.clarao > 0) { // o clarão na origem, só no primeiro quadro
        pixel(r.origem, 9, "#fff2a0", 0.35 * r.clarao * antes);
        pixel(r.origem, 5, "#ffe45c", 0.7 * r.clarao * antes);
        pixel(r.origem, 3, "#ffffff", antes);
      }
    }
    ctx.globalAlpha = antes;
  }

  /** Um floco, 1 pixel da arte por pixel (sem borrar), centrado no ponto; gira em passos para não suavizar. */
  private desenharFloco(f: { tipo: string; x: number; y: number; alfa: number; giro: number; quadro?: number; escala?: number }, lugar: Lugar, arte: SpriteDeInimigo, esc: number, dx: number): void {
    const d = this.hdDe(`${PASTA_DOS_FLOCOS}${f.tipo}.png`);
    if (!d || d.img.naturalWidth === 0) return;
    const { ctx } = this;
    const k = esc / UNIT; // unidades por pixel da arte do inimigo
    const larguraDoCorpo = arte.largura * k, alturaDoCorpo = arte.altura * k, base = lugar.feet - (arte.baixo ?? 0) * k;
    const snap = (v: number) => Math.round(v * UNIT * this.scale) / (UNIT * this.scale);
    const w = d.img.naturalWidth / d.f / UNIT, x = snap(lugar.cx + dx + f.x * larguraDoCorpo), y = snap(base - f.y * alturaDoCorpo);
    if (f.tipo.startsWith("chama_queimando") || f.tipo === "fumaca_rala") { this.desenharChama(f, d, x, y); return; }
    const antes = ctx.globalAlpha, suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = antes * Math.max(0, Math.min(1, f.alfa));
    ctx.save();
    ctx.translate(x, y);
    const passo = (Math.PI / 8);
    ctx.rotate(Math.round((f.giro * Math.PI) / 180 / passo) * passo);
    ctx.drawImage(d.img, -w / 2, -w / 2, w, w);
    ctx.restore();
    ctx.imageSmoothingEnabled = suave;
    ctx.globalAlpha = antes;
  }

  /**
   * Uma língua de fogo (folha de quadros lado a lado: quadros quadrados se a folha for 2x ou mais larga que alta, senão 4) ou um sopro de fumaça rala:
   * a chama pela BASE (centro de baixo) no ponto de `x, y`, subindo, no tamanho da arte (1 px por pixel) vezes `escala`; a fumaça, centrada.
   */
  private desenharChama(f: { tipo: string; alfa: number; quadro?: number; escala?: number }, d: { img: HTMLImageElement; f: number }, x: number, y: number): void {
    const { ctx } = this;
    const iw = d.img.naturalWidth, ih = d.img.naturalHeight;
    const chama = f.tipo !== "fumaca_rala";
    const n = chama ? (iw % ih === 0 && iw / ih >= 2 ? iw / ih : 4) : 1;
    const fw = iw / n, esc = f.escala ?? 1;
    const w = (fw / d.f / UNIT) * esc, h = (ih / d.f / UNIT) * esc;
    const q = n > 1 ? (((f.quadro ?? 0) % n) + n) % n : 0;
    const antes = ctx.globalAlpha, suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = esc === 1 ? false : true;
    ctx.globalAlpha = antes * Math.max(0, Math.min(1, f.alfa));
    ctx.drawImage(d.img, q * fw, 0, fw, ih, chama ? x - w / 2 : x - w / 2, chama ? y - h : y - h / 2, w, h);
    ctx.imageSmoothingEnabled = suave;
    ctx.globalAlpha = antes;
  }

  /** O inimigo com arte que morreu: toca o "morrer" inteiro (e segura o último quadro por um instante) e só então some. Se fugiu, some na hora. */
  private inimigoMorto(en: ViewEnemy, lugar: Lugar, arte: SpriteDeInimigo, now: number): void {
    const anim = this.inimigoAnims.get(en.uid);
    const t0 = this.sublimados.get(en.uid);
    if (t0 !== undefined && anim) {
      const alfa = 1 - (this.game.time - t0) / SUBLIMAR_MS;
      if (alfa <= 0) return;
      const { ctx } = this;
      ctx.globalAlpha = alfa;
      anim.desenhar(ctx, lugar.cx, lugar.feet - Math.round((1 - alfa) * 6), this.escalaDoInimigo(arte, lugar.fileira), { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, ...(arte.espelhar ? { espelhar: true } : {}) });
      ctx.globalAlpha = 1;
      return;
    }
    const estado = this.inimigoMorrendo.get(en.uid);
    if (!estado || !anim) return;
    if (anim.terminou && estado.fimT === undefined) estado.fimT = now;
    if (estado.fimT !== undefined && now - estado.fimT >= 140) return;
    const { ctx } = this;
    const esc = this.escalaDoInimigo(arte, lugar.fileira);
    const escuro = lugar.fileira === "tras" && "filter" in ctx;
    if (escuro) ctx.filter = "brightness(0.8)";
    anim.desenhar(ctx, lugar.cx, lugar.feet, esc, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, ...(arte.espelhar ? { espelhar: true } : {}) });
    if (escuro) ctx.filter = "none";
  }

  /**
   * O contorno de quem pode ser mirado: fino (1 px) e pulsando devagar em todo alvo válido; forte (2 px) e firme no que está sob o
   * mouse/dedo. Sempre na cor de destaque das cartas (dourado), para qualquer carta que peça alvo.
   */
  private contornoDeMira(destacado: boolean): ContornoDeMira {
    if (destacado) return { cor: C.gold, px: 2, alfa: 1 };
    const pulso = 0.5 + 0.5 * Math.sin((this.game.time / 1400) * Math.PI * 2);
    return { cor: C.gold, px: 1, alfa: 0.55 + 0.45 * pulso };
  }

  /** O mesmo contorno em retângulo (quem não tem sprite animado). */
  private contornoEmRetangulo(r: Rect, c: ContornoDeMira): void {
    const { ctx } = this;
    const antes = ctx.globalAlpha;
    ctx.globalAlpha = antes * c.alfa;
    strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, c.cor);
    if (c.px >= 2) strokeRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, c.cor);
    ctx.globalAlpha = antes;
  }

  private sprite(r: Rect, color: string, name: string, path: string | undefined, targetable: boolean, destacado = false): void {
    const { ctx } = this;
    this.sombraOval(r.x + r.w / 2, r.y + r.h - 1, r.w);
    const img = this.sprites.get(path);
    if (img) {
      const ix = r.x + Math.floor((r.w - img.naturalWidth) / 2), iy = r.y + r.h - img.naturalHeight;
      if (targetable) this.destaqueDaImagem(img, ix, iy, img.naturalWidth, img.naturalHeight, destacado ? "selecionado" : "alvo"); // a silhueta do sprite, por trás
      ctx.drawImage(img, ix, iy);
    } else {
      outlined(ctx, r.x, r.y, r.w, r.h - 2, color);
      const lines = wrapLines(measurer(ctx, 8, false), name, r.w - 4, 4);
      const top = r.y + Math.floor((r.h - 2 - lines.length * 9) / 2);
      lines.forEach((l, i) => text(ctx, l, r.x + r.w / 2, top + i * 9, { align: "center", color: C.snow }));
    }
    if (targetable && !img) this.contornoEmRetangulo({ x: r.x, y: r.y, w: r.w, h: r.h - 2 }, this.contornoDeMira(destacado)); // sem arte nenhuma: a caixa do marcador
  }

  /**
   * A barra de vida de um herói ou inimigo, no andar de cima, alinhada à coluna dele: o número dentro da barra, o bloqueio e a Armadura
   * (ícone + número) colados ao lado dela e, logo abaixo, a fileira de ícones de status. `espaco` é a distância até a coluna vizinha:
   * com pouco espaço, o bloqueio e a Armadura vão para o começo da fileira de baixo (para as barras vizinhas não se tocarem).
   */
  private barraDoTopo(cx: number, o: {
    hp: number; maxHp: number; block: number; statuses: Record<string, number>; bw: number; inimigo: boolean; owner: string;
    armadura?: number; espaco?: number; rect?: Rect; chipsY?: number;
  }): void {
    const { ctx } = this;
    const heroi = !o.inimigo;
    const y = heroi ? BARRA_HEROI.y : (o.rect?.y ?? BARRA_Y);
    const bh = heroi ? BARRA_HEROI.h : (o.rect?.h ?? (BARRA_H * o.bw) / BARRA_INIMIGO_W); // a do inimigo encolhe junto com a largura
    const chipsY = heroi ? CHIPS_Y_HEROI : (o.chipsY ?? CHIPS_Y);
    const bx = heroi ? BARRA_HEROI.x : (o.rect?.x ?? Math.round((cx - o.bw / 2) * UNIT) / UNIT);
    // Arte nova: barra vazia de fundo e a parte colorida até a fração da vida; sem ela, as faixas de antes.
    if (!this.barraDeVida(bx, y, o.bw, bh, heroi ? "barra_vida_heroi" : "barra_vida_inimigo", o.hp, o.maxHp)) {
      const comMoldura = this.hud.tem("barra_moldura");
      if (!comMoldura) rect(ctx, bx - 1, y - 1, o.bw + 2, bh + 2, o.block > 0 ? C.ice : C.ink);
      rect(ctx, bx, y, o.bw, bh, C.plum);
      const cheio = Math.round((o.bw * Math.max(0, o.hp)) / o.maxHp);
      rect(ctx, bx, y, cheio, bh, o.inimigo ? C.red : C.green);
      if (cheio > 0) this.hud.desenhar(ctx, "barra_brilho", bx, y, cheio, bh); // a faixa de brilho por cima do preenchimento
      if (comMoldura) this.hud.desenhar(ctx, "barra_moldura", bx - 1, y - 1, o.bw + 2, bh + 2);
    }
    // O número da vida, grande e com contorno, no meio da barra. Se não couber, só a vida atual; se ainda não couber, o corpo menor.
    const vidaInteira = `${o.hp}/${o.maxHp}`;
    const vida = larguraMista(ctx, vidaInteira, 8, true) > o.bw - 8 ? `${o.hp}` : vidaInteira;
    text(ctx, vida, bx + o.bw / 2, y + bh / 2 - 4.5, { size: 8, align: "center", bold: true, color: C.snow, contorno: true, maxW: o.bw - 4 });
    this.hotspots.push({ key: `vida:${o.owner}`, rect: { x: bx, y, w: o.bw, h: bh }, title: `Vida ${o.hp}/${o.maxHp}`, body: o.block > 0 ? `Bloqueio ${o.block}.` : "", color: o.inimigo ? C.red : C.green });
    // Bloqueio e Armadura: ícone + número.
    const medir = measurer(ctx, 8, false);
    const itens: { w: number; desenhar: (x: number, y: number) => void }[] = [];
    if (o.block > 0) {
      const w = Math.ceil(medir(String(o.block))) + 11;
      itens.push({ w, desenhar: (x, yy) => {
        outlined(ctx, x, yy, w, 9, C.blue);
        this.glyph("shield", x + 1, yy + 1, C.snow);
        text(ctx, `${o.block}`, x + 9, yy + 1, { color: C.snow });
        this.hotspots.push({ key: `bloqueio:${o.owner}`, rect: { x, y: yy, w, h: 9 }, title: `Bloqueio ${o.block}`, body: "Absorve o dano dos ataques até acabar. Some no começo do próximo turno.", color: C.blue });
      } });
    }
    if ((o.armadura ?? 0) > 0) {
      const w = Math.ceil(medir(String(o.armadura))) + 11;
      itens.push({ w, desenhar: (x, yy) => {
        outlined(ctx, x, yy, w, 9, C.slate);
        this.glyph("shield", x + 1, yy + 1, ARMADURA_COR);
        text(ctx, `${o.armadura}`, x + 9, yy + 1, { color: C.snow });
        this.hotspots.push({ key: "armadura", rect: { x, y: yy, w, h: 9 }, title: `Armadura ${o.armadura}`, body: STATUSES["armadura"]!.description, color: ARMADURA_COR });
      } });
    }
    const largura = itens.reduce((n, it) => n + it.w + 2, 0);
    const aoLado = itens.length > 0 && (o.espaco === undefined || o.espaco >= o.bw + largura + 6);
    if (aoLado) { let x = bx + o.bw + 3; for (const it of itens) { it.desenhar(x, y); x += it.w + 2; } }
    // Status: ícones pequenos (símbolo na cor do tipo) com o número ao lado; a dica completa vem ao passar o mouse.
    // A Sombra e a Fúria têm caixa própria (junto da barra do herói) e a Armadura fica colada à barra: não repetem como ícone.
    const { umbra: _sombra, ...semSombra } = o.statuses;
    const { furia: _furia, armadura: _armadura, ...semGuerreiro } = o.statuses;
    const { mira: _mira, ...semElfa } = o.statuses;
    const { resonance: _resso, ...semMaga } = o.statuses;
    const dosChips = o.owner === "p" && this.temFuria() ? semGuerreiro : o.owner === "p" && this.temSombras() ? semSombra : o.owner === "p" && this.temMira() ? semElfa : o.owner === "p" && this.temRessonancia() ? semMaga : o.statuses;
    const desloc = !aoLado && itens.length > 0 ? largura : 0; // sem espaço ao lado: bloqueio e Armadura abrem a fileira de baixo
    if (desloc > 0) { let x = Math.round(cx - (largura + this.larguraDosChips(dosChips)) / 2); for (const it of itens) { it.desenhar(x, chipsY); x += it.w + 2; } }
    const todos = layoutChips(dosChips, cx + desloc / 2, chipsY, medir, o.owner === "p" ? 92 : Math.max(60, Math.min(110, (o.espaco ?? 110) - 4)));
    // Os inimigos têm uma fileira só (a de baixo é da intenção) e o herói duas (os Poderes ocupam o andar seguinte): o que não cabe
    // vira "+N", com os nomes na dica.
    const chips = todos.filter((c) => c.rect.y === chipsY); // uma fileira só: o resto vira "+N"
    for (const chip of chips) this.statusChip(chip.rect, chip.id, chip.n, o.owner);
    const escondidos = todos.filter((c) => !chips.includes(c));
    if (escondidos.length > 0 && chips.length > 0) {
      const ultimo = chips[chips.length - 1]!.rect;
      const w = Math.ceil(medir(`+${escondidos.length}`)) + 2, r = { x: ultimo.x + ultimo.w + 2, y: ultimo.y, w, h: CHIP_H };
      text(ctx, `+${escondidos.length}`, r.x + 1, r.y + 2, { color: C.mist });
      this.hotspots.push({ key: `s:${o.owner}:mais`, rect: r, title: "Mais status", body: escondidos.map((c) => `${statusNameEm(c.id, o.owner !== "p")} ${c.n}`).join(", "), color: C.mist });
    }
  }

  private larguraDosChips(statuses: Record<string, number>): number {
    const medir = measurer(this.ctx, 8, false);
    return Object.entries(statuses).filter(([, n]) => n !== 0).reduce((w, [, n]) => w + 9 + 2 + Math.ceil(medir(String(n))) + 2, 0);
  }

  /**
   * O selo compacto do aliado, numa linha só ("♥14 ⚔5") centrado embaixo dele; a largura máxima é a do passo entre aliados. Se não couber,
   * só a vida (o ataque vai na dica). Os da fileira de trás ficam acima dos da frente. Os ícones de Provocação, Espinhos e os turnos só entram se sobrar largura.
   */
  private seloDoAliado(a: ViewAlly, lugar: AllyPlace, visado: number): void {
    const { ctx } = this;
    const medir = measurer(ctx, 8, true);
    const total = this.game.view.allies.length;
    const largMax = Math.max(14, Math.floor(passoDosAliados(total, this.game.esqDosInimigos()) - 1));
    const coracao = ["01010", "11111", "11111", "01110", "00100"];
    const vida = { w: 6 + Math.ceil(medir(String(a.hp))), desenhar: (x: number, y: number) => {
      coracao.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === "1") rect(ctx, x + rx, y + 1 + ry, 1, 1, C.red); }));
      text(ctx, `${a.hp}`, x + 6, y, { bold: true, color: C.snow });
    } };
    const ataque = { w: 8 + Math.ceil(medir(String(a.attack))), desenhar: (x: number, y: number) => {
      this.glyph("up", x, y, C.gold);
      text(ctx, `${a.attack}`, x + 8, y, { bold: true, color: C.gold });
    } };
    const extras: { w: number; desenhar: (x: number, y: number) => void }[] = [];
    if (a.turns !== undefined) { const t = `${a.turns}t`; extras.push({ w: Math.ceil(medir(t)), desenhar: (x, y) => text(ctx, t, x, y, { bold: true, color: ESPECTRAL }) }); }
    if (a.taunt) extras.push({ w: 7, desenhar: (x, y) => { rect(ctx, x, y + 1, 7, 7, C.blue); this.glyph("shield", x, y + 1, C.snow); } });
    if (a.thorns > 0) extras.push({ w: 7, desenhar: (x, y) => { rect(ctx, x, y + 1, 7, 7, C.red); this.glyph("spikes", x, y + 1, C.snow); } });
    // Do mais completo ao mais enxuto: o que couber na largura do passo.
    const opcoes = [[vida, ataque, ...extras], [vida, ataque], [vida]];
    const partes = opcoes.find((o) => o.reduce((n, p) => n + p.w, 0) + 3 * (o.length - 1) + 4 <= largMax) ?? [vida];
    const largura = partes.reduce((n, p) => n + p.w, 0) + 3 * (partes.length - 1);
    const x0 = Math.round(lugar.cx - largura / 2), y = lugar.feet - (lugar.fileira === "tras" ? 15 : 10); // os de trás ficam 5 unidades acima dos da frente: nunca se tocam
    outlined(ctx, x0 - 2, y - 1, largura + 4, 10, visado > 0 ? C.coral : C.night);
    let x = x0;
    for (const p of partes) { p.desenhar(x, y); x += p.w + 3; }
  }

  /** Um ícone de status: moldura e símbolo na cor do tipo, fundo escuro (contraste), o número em branco ao lado. */
  private statusChip(r: Rect, id: string, n: number, owner: string): void {
    const { ctx } = this;
    const style = statusStyle(id);
    rect(ctx, r.x, r.y, CHIP_ICON, CHIP_H, style.color);
    rect(ctx, r.x + 1, r.y + 1, CHIP_ICON - 2, CHIP_H - 2, C.ink);
    this.glyph(style.glyph, r.x + 2, r.y + 2, style.color);
    text(ctx, `${n}`, r.x + CHIP_ICON + 2, r.y + 2, { color: C.snow });
    const def = STATUSES[id];
    this.hotspots.push({
      key: `s:${owner}:${id}`, rect: r, title: `${statusNameEm(id, owner !== "p")} ${n}`, body: statusDescEm(id, owner !== "p"), color: style.color,
    });
  }

  /** Símbolo de 7x7 pixels na posição dada. */
  private glyph(name: string, x: number, y: number, color: string): void {
    const rows = GLYPHS[name] ?? GLYPHS["star"]!;
    rows.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === "1") rect(this.ctx, x + rx, y + ry, 1, 1, color); }));
  }

  /** O selo da intenção (selo_intencao.png, 61x26 px): o fundo da espada/escudo e do número, centrado em `r`. */
  private seloDeIntencao(r: Rect): void {
    if (!this.nova("selo_intencao", r.x, r.y, r.w, r.h) && this.hud.tem("painel")) this.hud.desenhar(this.ctx, "painel", r.x, r.y, r.w, r.h);
  }

  private intent(r: Rect, info: ReturnType<typeof intentInfo>): void {
    const { ctx } = this;
    const color = INTENT_COLOR[info.kind];
    const cx = r.x + r.w / 2;
    // Texto longo não é cortado: vira ícone + número (as letras vão para a dica, que tem o texto por extenso). O número é grande (12) se cabe no selo.
    const livre = r.w - 6;
    let label = info.label;
    const tam = 8;
    const medir = measurer(ctx, tam, true);
    if (10 + Math.ceil(medir(label)) > livre) label = label.split(" ").map((t) => t.replace(/[^0-9x+-]/g, "")).filter((t) => /\d/.test(t)).join(" ") || label;
    const tw = Math.ceil(medir(label));
    const total = 10 + tw;
    const x = Math.round((cx - total / 2) * UNIT) / UNIT, y = r.y + (r.h - 9) / 2;
    const icon = {
      attack: ["0000011", "0000110", "0001100", "1011000", "0110000", "1111000", "1001100"],
      defend: ["1111111", "1111111", "1111111", "0111110", "0011100", "0001000", "0000000"],
      buff: ["0001000", "0011100", "0111110", "1011101", "0001000", "0001000", "0001000"],
      debuff: ["0001000", "0001000", "0001000", "1011101", "0111110", "0011100", "0001000"],
    }[info.kind];
    // Com arte da HUD, a peça da intenção (ataque, ataque múltiplo, defesa, reforço, enfraquecimento, invocar, atordoado) toma o lugar do ícone.
    const peca = info.label === "Congelado" ? "intencao_atordoado"
      : info.kind === "attack" ? (/\d+x\d+/.test(info.label) ? "intencao_ataque_multiplo" : "intencao_ataque")
      : /invoca/.test(info.description ?? "") ? "intencao_invocar"
      : info.kind === "defend" ? "intencao_defesa" : info.kind === "buff" ? "intencao_buff" : "intencao_debuff";
    // O selo (arte nova) atrás da intenção; o ícone e o número ficam por cima.
    this.seloDeIntencao(r);
    if (!this.hud.desenhar(ctx, peca, x, y, 9, 9) && !(peca === "intencao_ataque_multiplo" && this.hud.desenhar(ctx, "intencao_ataque", x, y, 9, 9))) {
      icon.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === "1") rect(ctx, x + rx, y + 1 + ry, 1, 1, color); }));
    }
    text(ctx, label, x + 10, r.y + r.h / 2 - 4.5, { size: tam, bold: true, color: C.snow, contorno: true });
    const dica = {
      attack: ["Ataque", "O inimigo vai atacar no fim do turno (o número é o dano)."],
      defend: ["Defesa", "O inimigo vai ganhar bloqueio."],
      buff: ["Reforço", "O inimigo vai se fortalecer."],
      debuff: ["Enfraquecimento", "O inimigo vai aplicar um efeito negativo."],
    }[info.kind];
    this.hotspots.push({ key: `int:${Math.round(cx)}`, rect: r, title: dica[0]!, body: `${info.description ? info.description.charAt(0).toUpperCase() + info.description.slice(1) : info.label}. ${dica[1]!}`, color });
  }

  /**
   * Para o dedo parado (celular): se há uma dica sob o ponto, fica nele; se não, o ponto vai para o centro da dica mais próxima
   * dentro de `folga` unidades (barras, ícones de status e intenções são pequenos para um dedo).
   */
  pontoDaDica(x: number, y: number, folga: number): { x: number; y: number; achou: boolean } {
    const dentro = (r: Rect, m: number) => x >= r.x - m && x < r.x + r.w + m && y >= r.y - m && y < r.y + r.h + m;
    if (this.hotspots.some((h) => dentro(h.rect, 0))) return { x, y, achou: true };
    let melhor: Hotspot | null = null, dist = Infinity;
    for (const h of this.hotspots) {
      if (!dentro(h.rect, folga)) continue;
      const d = Math.hypot(h.rect.x + h.rect.w / 2 - x, h.rect.y + h.rect.h / 2 - y);
      if (d < dist) { dist = d; melhor = h; }
    }
    return melhor ? { x: Math.round(melhor.rect.x + melhor.rect.w / 2), y: Math.round(melhor.rect.y + melhor.rect.h / 2), achou: true } : { x, y, achou: false };
  }

  private drawFloats(): void {
    const { ctx, game } = this;
    this.floats = this.floats.filter((f) => game.time - f.t0 < 900);
    for (const f of this.floats) {
      const t = (game.time - f.t0) / 900;
      ctx.globalAlpha = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      const y = Math.round(f.y - t * 18);
      // Com o rosto no canto, o texto flutuante não passa por cima dele: encosta à direita da moldura.
      let x = f.x;
      if (this.temRosto() && y < ROSTO_Y + ROSTO_LADO + 2 * ROSTO_BORDA) x = Math.max(x, ROSTO_X + ROSTO_LADO + 2 * ROSTO_BORDA + 2 + measurer(ctx, 8, true)(f.text) / 2);
      // Dano (vermelho) e cura/veneno (verde): números na fonte de títulos; os outros avisos ficam no texto comum.
      const numero = f.tipo === "damage" || f.tipo === "heal" || f.tipo === "poison";
      if (numero) tituloEmFonte(ctx, f.text, x, y - 4, { size: 16, align: "center", color: f.tipo === "damage" ? C.rose : C.lime });
      else text(ctx, f.text, x, y, { bold: true, align: "center", color: f.color });
      // Dano que não vem de um ataque: o ícone da origem à esquerda do texto.
      const largura = numero ? larguraDoTitulo(ctx, f.text, 19.5) : measurer(ctx, 8, true)(f.text);
      if (f.icone) this.glyph(f.icone.glyph, Math.round(x - largura / 2 - 9), y, f.icone.color);
    }
    ctx.globalAlpha = 1;
  }

  private piles(): void {
    const { game } = this;
    const v = game.view;
    this.pile(DRAW_PILE, "Compra", v.drawCount, C.blue, "icone_compra");
    this.pile(DISCARD_PILE, "Descarte", v.discardCount, C.slate, "icone_descarte");
    this.pile(EXHAUST_PILE, "Exaur.", v.exhaustCount, C.plum, "icone_exaustao");
  }

  /** Um montinho de cartas (até 3 camadas, conforme a quantidade) com o número no topo. */
  private pile(r: Rect, label: string, count: number, color: string, peca?: string): void {
    const { ctx } = this;
    ctx.globalAlpha = count > 0 || label === "Compra" ? 1 : 0.7;
    const nova = label === "Compra" ? "icone_monte" : label === "Descarte" ? "icone_descarte" : "icone_exaustao";
    if (this.novaPeca(nova)) {
      if (label === "Compra") {
        // O monte de compra: o ícone de cartas empilhadas e o número grande ao lado (ouro e energia ao lado, no mesmo canto).
        this.nova(nova, r.x, r.y);
        text(ctx, `${count}`, r.x + 24, r.y + 8 - 6.75, { size: 12, bold: true, color: C.snow, contorno: true });
      } else {
        this.nova(nova, r.x, r.y);
        if (count > 0) text(ctx, `${count}`, r.x + r.w / 2, r.y + r.h - 8, { size: 8, bold: true, align: "center", color: C.snow, contorno: true });
      }
    } else {
      const camadas = count >= 10 ? 3 : count >= 3 ? 2 : 1;
      const lado = r.w <= 22; // o ícone menor do exaurido
      const w = r.w - 2 * (camadas - 1), h = r.h - 2 * (camadas - 1);
      // Com arte, a peça inteira ocupa o espaço da pilha (a altura do montinho fica por conta da arte); o número vai por cima.
      const comArte = peca !== undefined && this.hud.desenhar(ctx, peca, r.x, r.y, r.w, r.h);
      if (!comArte) for (let k = camadas - 1; k >= 0; k--) outlined(ctx, r.x + 2 * (camadas - 1 - k), r.y + 2 * (camadas - 1 - k), w, h, k === 0 ? color : C.ink);
      const topo = { x: r.x + 2 * (camadas - 1), y: r.y + 2 * (camadas - 1) };
      text(ctx, `${count}`, topo.x + w / 2, topo.y + Math.floor((h - (lado ? 8 : 12)) / 2), { size: lado ? 8 : 12, bold: true, align: "center", color: C.snow });
    }
    ctx.globalAlpha = 1;
    this.hotspots.push({ key: `pilha:${label}`, rect: r, title: label, body: `${count} carta${count === 1 ? "" : "s"}`, color });
  }

  private energy(): void {
    const { ctx, game } = this;
    const { cx, cy, r } = ENERGY_ORB;
    const comArte = this.nova(game.view.energy > 0 ? "orbe_energia" : "orbe_energia_vazio", cx - r, cy - r, 2 * r, 2 * r)
      || this.hud.desenhar(ctx, game.view.energy > 0 ? "orbe_energia_cheio" : "orbe_energia_vazio", cx - r - 1, cy - r - 1, 2 * r + 2, 2 * r + 2);
    if (!comArte) {
      disc(ctx, cx, cy, r + 1, C.ink);
      disc(ctx, cx, cy, r, C.gold);
      disc(ctx, cx, cy, r - 3, C.coral);
    }
    // Sobre a esfera da arte (laranja ou cinza), o número claro com sombra lê melhor que o escuro.
    text(ctx, `${game.view.energy}/${game.view.maxEnergy}`, cx, cy - 4.5, { size: 8, bold: true, align: "center", color: comArte ? C.snow : C.ink, contorno: comArte });
    // Ouro: moedinha e número, logo acima da energia.
    const o = OURO_POS;
    if (!this.nova("icone_ouro", o.x, o.y) && !this.hud.desenhar(ctx, "icone_ouro", o.x, o.y, 8, 8)) {
      disc(ctx, o.x + 4, o.y + 4, 4, C.ink);
      disc(ctx, o.x + 4, o.y + 4, 3, C.gold);
      rect(ctx, o.x + 3, o.y + 2, 1, 4, C.ink);
    }
    text(ctx, `${this.app.run.gold}`, o.x + 15, o.y + 0.5, { size: 12, bold: true, color: C.gold, contorno: true });
    this.hotspots.push({ key: "ouro", rect: { x: o.x - 1, y: o.y - 1, w: 38, h: 14 }, title: "Ouro", body: `${this.app.run.gold} de ouro. Baralho: ${this.app.run.deck.length} cartas.`, color: C.gold });
  }

  /**
   * As três luas do HUD (Bruxa Astral): Crescente, Cheia e Minguante em pixel art de 24x24 pixels internos, desenhadas em
   * código. A fase de agora tem brilho dourado e moldura; as outras ficam apagadas. Fica logo acima da energia.
   */
  private luas(): void {
    const { ctx, game } = this;
    const fase = game.view.fase;
    if (fase === null) return;
    const lado = LUA_PX / UNIT; // 12 unidades
    const x0 = CONTADOR.x, y0 = CONTADOR.y;
    const eclipse = (game.view.player.statuses["eclipseTotal"] ?? 0) > 0;
    for (let f = 0; f < 3; f++) {
      const x = x0 + f * (lado + 4);
      const ativa = f === fase || eclipse;
      if (ativa) {
        ctx.fillStyle = "rgba(255,205,117,0.35)"; // brilho
        ctx.fillRect(x - 2.5, y0 - 2.5, lado + 5, lado + 5);
        ctx.fillStyle = C.gold;
        ctx.fillRect(x - 1, y0 - 1, lado + 2, lado + 2);
      }
      ctx.fillStyle = C.ink;
      ctx.fillRect(x - (ativa ? 0.5 : 0), y0 - (ativa ? 0.5 : 0), lado + (ativa ? 1 : 0), lado + (ativa ? 1 : 0));
      ctx.globalAlpha = ativa ? 1 : 0.4;
      pixelsDaLua(f).forEach((linha, py) => {
        for (const [px, n, tipo] of trechosDaLinha(linha)) {
          ctx.fillStyle = CORES_DA_LUA[tipo]!;
          ctx.fillRect(x + px / UNIT, y0 + py / UNIT, n / UNIT, 1 / UNIT);
        }
      });
      ctx.globalAlpha = 1;
    }
    const dica = dicaDaLua(fase, game.view.player.statuses);
    this.hotspots.push({ key: "lua", rect: { x: x0 - 3, y: y0 - 3, w: 3 * lado + 8 + 6, h: lado + 6 }, title: dica.title, body: dica.body, color: C.gold });
  }

  /**
   * Indicador de Instabilidade (Alquimista Errante): 5 frascos em fila, no lugar das luas. Os cheios (laranja) são os pontos
   * atuais; ao chegar no último, o próximo ponto Detona. Com a Pedra Filosofal o 5º já aparece como limite perigoso.
   */
  private frascos(): void {
    const { ctx, game } = this;
    const inst = game.view.instabilidade;
    if (inst === null) return;
    const limite = (game.view.player.statuses["philosopherStone"] ?? 0) > 0 ? 4 : 5;
    const lado = 9, x0 = CONTADOR.x, y0 = CONTADOR.y;
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * (lado + 3);
      const cheio = i < inst;
      const perigo = cheio && inst >= limite - 1;
      ctx.fillStyle = C.ink;
      ctx.fillRect(x - 1, y0 - 1, lado + 2, lado + 5);
      ctx.fillStyle = i >= limite ? C.slate : cheio ? (perigo ? C.coral : C.gold) : "rgba(168,202,218,0.25)";
      ctx.fillRect(x, y0 + 3, lado, lado - 1); // corpo
      ctx.fillStyle = C.ink;
      ctx.fillRect(x + 3, y0 - 1, 3, 4); // gargalo
      ctx.fillStyle = cheio ? C.snow : C.slate;
      ctx.fillRect(x + 3, y0 - 2, 3, 1); // rolha
    }
    this.hotspots.push({
      key: "instabilidade",
      rect: { x: x0 - 3, y: y0 - 4, w: 5 * (lado + 3) + 3, h: lado + 10 },
      title: `Instabilidade ${inst}/${limite}`,
      body: `Cada Poção jogada soma 1. Ao chegar em ${limite}, Detona: 10 de dano em todos os inimigos (+5 com a Pedra Filosofal) e zera. "Volátil" vale com 3 ou mais.`,
      color: C.gold,
    });
  }

  /**
   * Contador de Almas (Necromante), no lugar das luas e dos frascos: uma chama espectral e o número. Sobe com aliados mortos ou
   * sacrificados (+1) e inimigos derrotados (+2); a dica explica o gasto ("Almas X:").
   */
  private almas(): void {
    const { ctx, game } = this;
    const almas = game.view.almas;
    if (almas === null) return;
    const x0 = CONTADOR.x, y0 = CONTADOR.y, h = 16;
    const numero = `${almas}`;
    const larguraDoNumero = Math.ceil(measurer(ctx, 12, true)(numero)), larguraDaPalavra = Math.ceil(measurer(ctx, 8, false)("Almas"));
    // Chama, número e palavra lado a lado (como o contador de frascos do Alquimista): a caixa cresce com o número.
    const w = 14 + larguraDoNumero + 3 + larguraDaPalavra + 4;
    this.painel(x0, y0, w, h, ROXO_ESCURO);
    // Chama espectral em pixels: base larga, ponta fina.
    const chama = ["...#...", "..##...", "..###..", ".#####.", ".#####.", ".#####.", "..###.."];
    chama.forEach((linha, py) => {
      for (let px = 0; px < linha.length; px++) if (linha[px] === "#") rect(ctx, x0 + 3 + px, y0 + 4 + py, 1, 1, py < 3 ? ESPECTRAL : ESPECTRAL_FORTE);
    });
    rect(ctx, x0 + 6, y0 + 8, 1, 2, ROXO_ESCURO); // olho
    text(ctx, numero, x0 + 12, y0 + 3, { size: 12, bold: true, color: ESPECTRAL });
    text(ctx, "Almas", x0 + 12 + larguraDoNumero + 3, y0 + 5, { color: C.mist, shadow: false });
    this.hotspots.push({
      key: "almas", rect: { x: x0 - 2, y: y0 - 2, w: w + 4, h: h + 4 }, title: `Almas: ${almas}`,
      body: "Sobem 1 quando um aliado seu morre ou é sacrificado e 2 quando um inimigo morre. Cartas com \"Almas X:\" gastam X Almas para um efeito extra; sem Almas suficientes, fazem só o efeito base.",
      color: ESPECTRAL,
    });
  }

  /** O herói tem contador de classe (Almas, Fúria, Sombra, Mira, luas, frascos)? Então a faixa dele, ao lado da barra do herói, é reservada. */
  private temContador(): boolean {
    const ch = this.app.content.characters[this.game.heroId];
    return !!ch && (ch.furia === true || ch.sombras === true || ch.mira === true || ch.ressonancia === true || ch.almas === true || ch.fasesDaLua === true || ch.instabilidade === true);
  }

  /** O herói joga com Fúria (Guerreiro)? Então a caixa de Fúria fica no canto, no lugar das luas e dos frascos. */
  private temFuria(): boolean {
    return this.app.content.characters[this.game.heroId]?.furia === true;
  }

  /**
   * Contador de Fúria (Guerreiro), como a caixa de Almas: uma chama, o número e dez marcas (de 0 a 10) que acendem em brasa. A Fúria
   * sobe com o dano de ataque que o bloqueio e a Armadura absorvem (1 a cada 3), não some no fim do turno e zera no fim do combate.
   */
  private furia(): void {
    const { ctx, game } = this;
    if (!this.temFuria()) return;
    const n = game.view.player.statuses["furia"] ?? 0;
    const x0 = CONTADOR.x, y0 = CONTADOR.y, h = 16;
    const numero = `${n}`;
    const larguraDoNumero = Math.ceil(measurer(ctx, 12, true)(numero)), larguraDaPalavra = Math.ceil(measurer(ctx, 8, false)("Fúria"));
    const w = 14 + larguraDoNumero + 3 + larguraDaPalavra + 4;
    this.painel(x0, y0, w, h, FURIA_ESCURA);
    const chama = ["...#...", "..##...", "..###..", ".#####.", ".#####.", ".#####.", "..###.."];
    chama.forEach((linha, py) => {
      for (let px = 0; px < linha.length; px++) if (linha[px] === "#") rect(ctx, x0 + 3 + px, y0 + 3 + py, 1, 1, py < 3 ? C.gold : FURIA_VIVA);
    });
    text(ctx, numero, x0 + 12, y0 + 2, { size: 12, bold: true, color: n > 0 ? FURIA_VIVA : C.mist });
    text(ctx, "Fúria", x0 + 12 + larguraDoNumero + 3, y0 + 4, { color: C.mist, shadow: false });
    // Dez marcas finas embaixo: acendem uma por ponto de Fúria.
    const mw = Math.floor((w - 6) / 10);
    for (let i = 0; i < 10; i++) rect(ctx, x0 + 3 + i * mw, y0 + h - 4, Math.max(1, mw - 1), 2, i < n ? FURIA_VIVA : FURIA_APAGADA);
    this.hotspots.push({
      key: "furia", rect: { x: x0 - 2, y: y0 - 2, w: w + 4, h: h + 4 }, title: `Fúria: ${n}`,
      body: STATUSES["furia"]!.description,
      color: FURIA_VIVA,
    });
  }

  /** O herói joga com Mira (Elfa)? Então a caixa de Mira fica no canto, no lugar das luas e dos frascos. */
  private temMira(): boolean {
    return this.app.content.characters[this.game.heroId]?.mira === true;
  }

  /**
   * Contador de Mira (Elfa), como a caixa de Fúria: uma mira, o número e dez marcas (ou quinze com Mira Máxima) que acendem em verde.
   * A Mira sobe 1 por carta com Reter na mão no fim do turno, dura o combate e o próximo ataque a gasta toda (+3 de dano por ponto).
   */
  private miraDaElfa(): void {
    const { ctx, game } = this;
    if (!this.temMira()) return;
    const n = game.view.player.statuses["mira"] ?? 0;
    const maximo = n > 10 || game.state.modifiers.some((m) => m.type === "talent" && m.id === "mira-maxima") ? 15 : 10;
    const x0 = CONTADOR.x, y0 = CONTADOR.y, h = 16;
    const numero = `${n}`;
    const larguraDoNumero = Math.ceil(measurer(ctx, 12, true)(numero)), larguraDaPalavra = Math.ceil(measurer(ctx, 8, false)("Mira"));
    const w = 14 + larguraDoNumero + 3 + larguraDaPalavra + 4;
    this.painel(x0, y0, w, h, MIRA_ESCURA);
    const alvo = ["..###..", ".#...#.", "#..#..#", "#.###.#", "#..#..#", ".#...#.", "..###.."];
    alvo.forEach((linha, py) => {
      for (let px = 0; px < linha.length; px++) if (linha[px] === "#") rect(ctx, x0 + 3 + px, y0 + 3 + py, 1, 1, MIRA_VIVA);
    });
    text(ctx, numero, x0 + 12, y0 + 2, { size: 12, bold: true, color: n > 0 ? MIRA_VIVA : C.mist });
    text(ctx, "Mira", x0 + 12 + larguraDoNumero + 3, y0 + 4, { color: C.mist, shadow: false });
    const mw = Math.max(1, Math.floor((w - 6) / maximo));
    for (let i = 0; i < maximo; i++) rect(ctx, x0 + 3 + i * mw, y0 + h - 4, Math.max(1, mw - 1), 2, i < n ? MIRA_VIVA : MIRA_APAGADA);
    this.hotspots.push({
      key: "mira", rect: { x: x0 - 2, y: y0 - 2, w: w + 4, h: h + 4 }, title: `Mira: ${n}`,
      body: `${STATUSES["mira"]!.description} Marca (nos inimigos): ${STATUSES["mark"]!.description}`,
      color: MIRA_VIVA,
    });
  }

  /** O herói joga com Ressonância (Maga)? Então a caixa de Ressonância fica no canto, ao lado da barra de vida. */
  private temRessonancia(): boolean {
    return this.app.content.characters[this.game.heroId]?.ressonancia === true;
  }

  /**
   * Contador de Ressonância (Maga), como a caixa de Mira: uma espiral, o número e dez marcas que acendem em azul. Cada reação elemental
   * dá 2; cartas "Ressonância X:" gastam X. Dura o combate.
   */
  private ressonanciaDaMaga(): void {
    const { ctx, game } = this;
    if (!this.temRessonancia()) return;
    const n = game.view.player.statuses["resonance"] ?? 0;
    const maximo = 10;
    const x0 = CONTADOR.x, y0 = CONTADOR.y, h = 16;
    const numero = `${n}`;
    const larguraDoNumero = Math.ceil(measurer(ctx, 12, true)(numero)), larguraDaPalavra = Math.ceil(measurer(ctx, 8, false)("Ressonância"));
    const larguraNatural = 14 + larguraDoNumero + 3 + larguraDaPalavra + 4;
    const comPainel = this.novaPeca("painel_poder") !== null;
    const w = comPainel ? 99 : larguraNatural; // o painel do poder ativo (198x32 px)
    if (comPainel) this.nova("painel_poder", x0, y0, w, h);
    else this.painel(x0, y0, w, h, RESSO_ESCURA);
    const espiral = ["..###..", ".#...#.", "#..#..#", "#.###.#", "#.....#", ".#...#.", "..###.."];
    espiral.forEach((linha, py) => {
      for (let px = 0; px < linha.length; px++) if (linha[px] === "#") rect(ctx, x0 + 3 + px, y0 + 3 + py, 1, 1, RESSO_VIVA);
    });
    text(ctx, numero, x0 + 12, y0 + 2, { size: 12, bold: true, color: n > 0 ? RESSO_VIVA : C.mist });
    text(ctx, "Ressonância", x0 + 12 + larguraDoNumero + 3, y0 + 4, { color: C.mist, shadow: false });
    const mw = Math.max(1, Math.floor((w - 6) / maximo));
    for (let i = 0; i < maximo; i++) rect(ctx, x0 + 3 + i * mw, y0 + h - 4, Math.max(1, mw - 1), 2, i < n ? RESSO_VIVA : RESSO_APAGADA);
    this.hotspots.push({
      key: "ressonancia", rect: { x: x0 - 2, y: y0 - 2, w: w + 4, h: h + 4 }, title: `Ressonância: ${n}`,
      body: STATUSES["resonance"]!.description,
      color: RESSO_VIVA,
    });
  }

  /** O herói joga com Sombra (Assassino)? Então a caixa de Sombra fica no canto, no lugar das luas e dos frascos. */
  private temSombras(): boolean {
    return this.app.content.characters[this.game.heroId]?.sombras === true;
  }

  /**
   * Contador de Sombra (Assassino), como a caixa de Almas: três losangos (quatro com Olhos na Escuridão) que acendem em roxo e o
   * número. A Sombra não some no fim do turno; um ataque jogado com ela consome 1 e causa +50% de dano.
   */
  private sombras(): void {
    const { ctx, game } = this;
    if (!this.temSombras()) return;
    const n = game.view.player.statuses["umbra"] ?? 0;
    const x0 = CONTADOR.x, y0 = CONTADOR.y, h = 16;
    const numero = `${n}`;
    const larguraDoNumero = Math.ceil(measurer(ctx, 12, true)(numero)), larguraDaPalavra = Math.ceil(measurer(ctx, 8, false)("Sombra"));
    const w = 6 + larguraDoNumero + 3 + larguraDaPalavra + 4 + 3 * 8;
    this.painel(x0, y0, w, h, SOMBRA_ESCURA);
    for (let i = 0; i < 3; i++) {
      const cx = x0 + 6 + i * 8, cy = y0 + 8;
      const cor = i < n ? SOMBRA_VIVA : SOMBRA_APAGADA;
      rect(ctx, cx - 1, cy - 3, 3, 7, cor);
      rect(ctx, cx - 3, cy - 1, 7, 3, cor);
    }
    const nx = x0 + 6 + 3 * 8 + 1;
    text(ctx, numero, nx, y0 + 3, { size: 12, bold: true, color: SOMBRA_VIVA });
    text(ctx, "Sombra", nx + larguraDoNumero + 3, y0 + 5, { color: C.mist, shadow: false });
    this.hotspots.push({
      key: "sombras", rect: { x: x0 - 2, y: y0 - 2, w: w + 4, h: h + 4 }, title: `Sombra: ${n}`,
      body: "Máximo 3. Um ataque jogado com Sombra consome 1 e causa +50% de dano (arredondado para cima); cartas com \"Emboscada:\" só fazem o efeito extra se gastarem Sombra. Cada esquiva dá 1 Sombra. Não some no fim do turno.",
      color: SOMBRA_VIVA,
    });
  }

  private endButton(): void {
    const { ctx, game } = this;
    const off = game.busy || game.result !== null;
    const estado = off ? "desligado" : game.pressEnd ? "pressionado" : game.hoverEnd ? "hover" : "normal";
    if (!this.nova(`botao_encerrar_${estado}`, END_TURN.x, END_TURN.y, END_TURN.w, END_TURN.h) && !this.hud.desenhar(ctx, `botao_grande_${estado}`, END_TURN.x, END_TURN.y, END_TURN.w, END_TURN.h)) {
      outlined(ctx, END_TURN.x, END_TURN.y, END_TURN.w, END_TURN.h, off ? C.slate : game.hoverEnd ? C.green : C.teal);
    }
    if (game.contandoAutoFim) {
      // Contagem para encerrar sozinho: "Encerrando..." e a barra enchendo (em passos de 25% com "reduzir movimento").
      const p = game.autoFimProgresso;
      const preenchido = this.app.opcoes.reduzirMovimento ? Math.floor(p * 4) / 4 : p;
      const bx = END_TURN.x + 3, by = END_TURN.y + END_TURN.h - 5, bw = END_TURN.w - 6;
      rect(ctx, bx, by, bw, 3, C.ink);
      rect(ctx, bx, by, Math.floor(bw * preenchido), 3, C.gold);
      text(ctx, "Encerrando...", END_TURN.x + END_TURN.w / 2, END_TURN.y + 3, { align: "center", color: C.gold });
    } else {
      // O texto sempre cabe no botão: se a fonte for larga, diminui o corpo e, por fim, usa a forma curta.
      const largura = END_TURN.w - 6;
      const grande = measurer(ctx, 12, true)("Encerrar") <= largura;
      text(ctx, "Encerrar", END_TURN.x + END_TURN.w / 2, END_TURN.y + END_TURN.h / 2 - (grande ? 6.75 : 4.5), { align: "center", bold: true, color: off ? C.mist : C.snow, size: grande ? 12 : 8, contorno: true });
    }
  }

  /** Tela de Opções: duas linhas que ligam e desligam (a primeira é guardada no perfil, a segunda no aparelho). */
  private opcoesScreen(): void {
    const { ctx, app } = this;
    rect(ctx, 0, 0, W, H, C.sky1);
    tituloEmFonte(ctx, "OPÇÕES", 16, 6, { size: 12, color: C.gold });
    this.button(BACK_BUTTON, "Voltar (Esc)", app.hoverBack ? "hover" : "normal");
    const linhas: { nome: string; ligado: boolean; ajuda: string; acao?: string }[] = [
      { nome: "Encerrar turno automaticamente", ligado: app.encerrarTurnoAuto, ajuda: "Sem carta jogável, termina o turno em ~0,5 s (clique no botão cancela)" },
      { nome: "Reduzir movimento", ligado: app.opcoes.reduzirMovimento, ajuda: "Sem tremor de tela, recuo dos golpes e barra suave (tecla M)" },
      { nome: "Efeitos de cenário", ligado: app.opcoes.efeitosDeCenario !== false, ajuda: "Poeira, folhas, névoa, fagulhas e brasas ao fundo do combate" },
    ];
    if (app.linhasDasOpcoes > 3) {
      const hasSave = app.titleButtons.find((b) => b.id === "export")!.enabled;
      const podeImportar = app.titleButtons.find((b) => b.id === "import")!.enabled;
      linhas.push(
        { nome: "Exportar save", ligado: false, ajuda: "Entrega o JSON do save, para guardar ou levar a outro navegador", acao: hasSave ? "EXPORTAR" : "SEM SAVE" },
        { nome: "Importar save", ligado: false, ajuda: "Carrega um save exportado (só sem run em andamento)", acao: podeImportar ? "IMPORTAR" : "RUN ATIVA" },
      );
    }
    linhas.forEach((l, i) => {
      const r = unlockRowRect(i);
      outlined(ctx, r.x, r.y, r.w, r.h, l.ligado ? C.night : C.ink);
      if (app.hoverOpcao === i) strokeRect(ctx, r.x, r.y, r.w, r.h, C.gold);
      text(ctx, `${i + 1}. ${l.nome}`, r.x + 6, r.y + 3, { color: l.ligado ? C.gold : C.snow, maxW: 330 });
      text(ctx, l.acao ?? (l.ligado ? "LIGADO" : "DESLIGADO"), r.x + r.w - 6, r.y + 3, { align: "right", color: l.ligado ? C.lime : C.mist });
      text(ctx, l.ajuda, r.x + 6, r.y + 14, { color: C.mist, maxW: r.w - 12 });
    });
    // Som: Mudo e os três volumes (a barra marca o ponto; clicar ao lado dela soma ou tira 10%).
    const v = volumesDe(app.opcoes);
    const somLinhas: { nome: string; valor?: number; ligado?: boolean; nota?: string }[] = [
      { nome: "Mudo", ligado: v.mudo },
      { nome: "Volume geral", valor: v.geral },
      { nome: "Volume de efeitos", valor: v.efeitos },
      { nome: "Volume de música", valor: v.musica },
      { nome: "Eco e efeitos de ambiente", ligado: app.opcoes.ecoEAmbiente !== false },
    ];
    somLinhas.forEach((l, i) => {
      const r = opcSomRect(app.linhasDasOpcoes, i);
      outlined(ctx, r.x, r.y, r.w, r.h, C.ink);
      text(ctx, l.nome, r.x + 6, r.y + 3, { color: C.snow });
      if (l.valor === undefined) { text(ctx, l.ligado ? "LIGADO" : "DESLIGADO", r.x + r.w - 6, r.y + 3, { align: "right", color: l.ligado ? C.lime : C.mist }); return; }
      const b = opcSomBarra(app.linhasDasOpcoes, i);
      rect(ctx, b.x, b.y, b.w, b.h, C.night);
      rect(ctx, b.x, b.y, Math.round(b.w * l.valor), b.h, v.mudo ? C.slate : C.gold);
      strokeRect(ctx, b.x, b.y, b.w, b.h, C.slate);
      text(ctx, `${Math.round(l.valor * 100)}%`, b.x + b.w + 8, r.y + 3, { color: C.mist });
      if (l.nota) text(ctx, l.nota, r.x + r.w - 6, r.y + 3, { align: "right", color: C.mist });
    });
    if (app.podeEncerrarRun) {
      const b = OPCOES_ENCERRAR_RUN;
      outlined(ctx, b.x, b.y, b.w, b.h, app.confirmEncerrarRun ? C.coral : C.ink);
      if (app.hoverEncerrarRun) strokeRect(ctx, b.x, b.y, b.w, b.h, C.gold);
      text(ctx, app.confirmEncerrarRun ? "Confirmar: encerrar a run (conta como derrota)" : "Encerrar run", b.x + b.w / 2, b.y + 7, { align: "center", color: app.confirmEncerrarRun ? C.snow : C.coral });
    }
    text(ctx, `Semente ${app.run.seed}`, W / 2, app.linhasDasOpcoes > 3 ? 259 : 233, { align: "center", color: C.mist }); // no menu o bloco de som desce até ~245
    if (app.notice) text(ctx, app.notice, W / 2, 247, { align: "center", color: C.gold });
  }

  private info(): void {
    // Com uma carta da mão sob o mouse, a carta ampliada já mostra o texto dela.
    if (this.game.hoverCard >= 0 && !this.game.busy && this.game.discardPending === 0) return;
    // Sobre um inimigo ou o herói (sem mira nem descarte) não escreve "Nome 55/55 PV" no meio da tela: a barra de vida já mostra, e a intenção e os status têm dica própria.
    const g = this.game;
    if ((g.hoverEnemy >= 0 || g.hoverHero) && g.hoverCard < 0 && g.hoverPotion < 0 && g.hoverRelic < 0 && g.selected === null && g.selectedPotion === null && !g.mirando && g.discardPending === 0) return;
    this.infoAt(100, 172, 140); // no céu entre o herói e os inimigos, acima dos aliados
  }

  /**
   * Texto que sempre cabe em `maxW`: diminui a fonte (de `px` até `min`), depois quebra em duas linhas (centradas em `y`); nunca corta nem abrevia.
   * `y` é o topo da linha única; com duas linhas elas ficam acima e abaixo dele. Devolve a largura ocupada.
   */
  private textoQueCabe(t: string, x: number, y: number, o: { maxW: number; px: number; min?: number; align?: "left" | "center" | "right"; color: string; bold?: boolean }): number {
    const { ctx } = this;
    const min = o.min ?? 7;
    const alinhar = o.align ?? "left";
    for (let px = o.px; px >= min; px -= 0.5) {
      const w = larguraMista(ctx, t, 8, o.bold ?? false, px);
      if (w <= o.maxW) { text(ctx, t, x, y, { size: 8, px, bold: o.bold, align: alinhar, color: o.color }); return w; }
    }
    const linhas = wrapLines(measurer(ctx, 8, o.bold ?? false, min), t, o.maxW, 3);
    linhas.forEach((l, i) => text(ctx, l, x, y - 4 + (i - (linhas.length - 1) / 2) * (min + 1.5) + 4, { size: 8, px: min, bold: o.bold, align: alinhar, color: o.color }));
    return o.maxW;
  }

  private infoAt(y: number, cx: number, maxW = W - 12, n = 2): void {
    const lines = this.app.infoLines();
    lines.slice(0, n).forEach((l, i) => {
      this.textoQueCabe(l, cx, y + i * 9, { align: "center", color: i === 0 ? C.gold : C.snow, maxW, px: 9, min: 7, bold: i === 0 });
    });
  }

  // ---------- Cartas ----------

  private hand(dt: number): void {
    const { game } = this;
    const hand = game.view.hand;
    const rects = handRects(hand.length); // posições de base; a ampliada é desenhada à parte
    const k = Math.min(1, dt * 0.02);
    hand.forEach((card, i) => {
      const target = rects[i]!;
      const cur = this.cardPos.get(card.uid) ?? { x: DRAW_PILE.x, y: DRAW_PILE.y };
      const nx = Math.abs(target.x - cur.x) < 0.5 ? target.x : cur.x + (target.x - cur.x) * k;
      const ny = Math.abs(target.y - cur.y) < 0.5 ? target.y : cur.y + (target.y - cur.y) * k;
      this.cardPos.set(card.uid, { x: nx, y: ny });
    });
    // Progresso da ampliação de cada carta (0 a 1, ~100 ms; sem animação com "reduzir movimento").
    const alvo = game.busy ? -1 : game.hoverCard;
    const reduzir = this.app.opcoes.reduzirMovimento;
    const progresso = hand.map((card, i) => {
      const atual = this.zoomT.get(card.uid) ?? 0;
      const t = i === alvo ? (reduzir ? 1 : Math.min(1, atual + dt / ZOOM_MS)) : (reduzir ? 0 : Math.max(0, atual - dt / ZOOM_MS));
      if (t > 0) this.zoomT.set(card.uid, t); else this.zoomT.delete(card.uid);
      return t;
    });
    for (const uid of this.zoomT.keys()) if (!hand.some((c) => c.uid === uid)) this.zoomT.delete(uid);
    // As vizinhas se afastam para os lados enquanto a carta ampliada cresce.
    const foco = progresso.reduce((best, t, i) => (t > (progresso[best] ?? 0) ? i : best), alvo >= 0 ? alvo : 0);
    const afasta = ease(progresso[foco] ?? 0) * ZOOM_AFASTA;
    // Quem está mais ampliado desenha por último (à frente).
    const order = hand.map((_, i) => i).sort((a, b) => progresso[a]! - progresso[b]! || a - b);
    let chipsDesenhados = false;
    const chipsPorCima = () => { if (!chipsDesenhados) { chipsDesenhados = true; for (const f of this.sobreMao) f(); } };
    for (const i of order) {
      if (progresso[i]! > 0) chipsPorCima(); // a carta ampliada passa por cima dos ícones
      const card = hand[i]!;
      const p = this.cardPos.get(card.uid)!;
      const def = game.cardDef(card.id);
      const cost = cardCostFor(def, game.view.player);
      const discarding = game.discardPending > 0 && !game.busy;
      const playable = !game.busy && cost <= game.view.energy && !def.keywords?.includes("unplayable");
      const o: OpcoesDaCarta = { dim: !playable && !discarding, selected: game.selected === i || (discarding && game.hoverCard === i), index: i, cost };
      const t = ease(progresso[i]!);
      // Contorno: selecionada/mirando = forte e pulsando; sob o mouse = dourado; jogável = fino; sem energia/injogável = nenhum.
      if (this.cartaNova()) { const c: ContornoDaCarta | undefined = o.selected ? "selecionada" : t > 0 ? "hover" : playable ? "jogavel" : undefined; if (c) o.contorno = c; }
      const lado = i === foco || afasta === 0 ? 0 : Math.sign(i - foco) * afasta;
      // Carta que vai causar o efeito dela no fim do turno: treme por ~0,5 s antes de o dano entrar.
      const piscou = this.cartasPiscando.get(card.uid);
      // Início no futuro = marca de outro combate (o relógio voltou): vale como vencida.
      const tremendo = piscou !== undefined && game.time >= piscou && game.time - piscou < 520;
      const tremor = tremendo ? Math.round(Math.sin((game.time - piscou!) / 28) * 2) : 0;
      if (piscou !== undefined && !tremendo) this.cartasPiscando.delete(card.uid);
      const base: Rect = { x: p.x + lado + tremor, y: p.y - (tremor !== 0 ? 2 : 0), w: HAND_CARD_W, h: HAND_CARD_H };
      if (t <= 0) {
        this.cartaNaMao(def, Math.round(base.x), Math.round(base.y), o);
        continue;
      }
      const fim = previewRect(rects[i]!);
      const de = (a: number, b: number) => a + (b - a) * t;
      const r = { x: de(base.x, fim.x), y: de(base.y, fim.y), w: de(base.w, fim.w), h: de(base.h, fim.h) };
      const imgs = this.cartaNova() ? true : this.montagem(def);
      if (!imgs && t < 1) {
        this.cartaNaMao(def, Math.round(base.x), Math.round(base.y), o);
        continue;
      }
      const sil = imgs && imgs !== true ? silhuetasDaMoldura(def.rarity, imgs) : null;
      this.sombraDaCarta(r, t, sil);
      if (imgs) this.card(def, r.x, r.y, { ...o, escala: r.w / CARD_COMBATE_W });
      else this.previewAntigo(def, fim, cost);
      if (!o.selected && !this.cartaNova()) this.brilhoDaCarta(r, t, !o.dim, sil); // (a carta nova tem o contorno dela, atrás)
    }
    chipsPorCima();
  }

  /** A carta na mão: a 80% do tamanho cheio (montada ou no desenho antigo). */
  private cartaNaMao(def: CardDef, x: number, y: number, o: OpcoesDaCarta): void {
    this.card(def, x, y, { ...o, escala: 1 }); // 1 = o tamanho da carta de combate (106x155 px)
  }

  /** Desenha uma imagem pré-calculada da carta (132x184 com 2 pixels de margem) na posição e escala dela, sem suavização. */
  private desenharSilhueta(img: HTMLCanvasElement, r: Rect, dx: number, dy: number, alpha: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(Math.round(r.x * UNIT) / UNIT, Math.round(r.y * UNIT) / UNIT);
    const z = r.w / CARD_W;
    ctx.scale(z / UNIT, z / UNIT);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, dx - MARGEM_SILHUETA, dy - MARGEM_SILHUETA);
    ctx.restore();
  }

  /**
   * Sombra da carta erguida: a silhueta dela (moldura + orbe) deslocada para baixo, em duas camadas chapadas, sem desfoque.
   * Sem silhueta (carta sem moldura nova), um retângulo no mesmo esquema.
   */
  private sombraDaCarta(r: Rect, t: number, sil: Silhuetas | null): void {
    if (sil) {
      this.desenharSilhueta(sil.sombra, r, 2, 7, 0.16 * t);
      this.desenharSilhueta(sil.sombra, r, 1, 4, 0.3 * t);
      return;
    }
    const { ctx } = this;
    const a = (v: number) => Math.round(v * UNIT) / UNIT;
    ctx.save();
    ctx.fillStyle = `rgba(10,11,22,${0.22 * t})`;
    ctx.fillRect(a(r.x - 1), a(r.y + 3), a(r.w + 3), a(r.h + 3));
    ctx.fillStyle = `rgba(10,11,22,${0.3 * t})`;
    ctx.fillRect(a(r.x + 1), a(r.y + 3), a(r.w + 1), a(r.h + 2));
    ctx.restore();
  }

  /**
   * Contorno de 1 pixel em volta da carta erguida: dourado com pulso lento e discreto; cinza se não dá para jogá-la.
   * Segue a silhueta da moldura (cantos recortados, orbe, volutas); só o retângulo das cartas sem moldura nova.
   */
  private brilhoDaCarta(r: Rect, t: number, jogavel: boolean, sil: Silhuetas | null): void {
    const { ctx } = this;
    const pulso = this.app.opcoes.reduzirMovimento ? 1 : 0.7 + 0.3 * Math.sin((this.game.time / 2400) * Math.PI * 2);
    const alpha = t * (jogavel ? pulso : 0.85);
    if (sil) {
      this.desenharSilhueta(jogavel ? sil.dourado : sil.cinza, r, 0, 0, alpha);
      return;
    }
    const px = 1 / UNIT;
    const x = Math.round(r.x * UNIT) / UNIT - px, y = Math.round(r.y * UNIT) / UNIT - px;
    const w = Math.round(r.w * UNIT) / UNIT + 2 * px, h = Math.round(r.h * UNIT) / UNIT + 2 * px;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = jogavel ? C.gold : C.slate;
    ctx.fillRect(x, y, w, px);
    ctx.fillRect(x, y + h - px, w, px);
    ctx.fillRect(x, y, px, h);
    ctx.fillRect(x + w - px, y, px, h);
    ctx.restore();
  }

  /** Cartas em viagem (jogadas, descartadas, exauridas): do lugar onde estavam até o destino, em `dur` ms. */
  private drawFlying(): void {
    const { game } = this;
    this.flying = this.flying.filter((f) => game.time - f.t0 < f.dur);
    for (const f of this.flying) {
      const k = ease((game.time - f.t0) / f.dur);
      const x = f.from.x + (f.to.x - f.from.x) * k;
      const y = f.from.y + (f.to.y - f.from.y) * k;
      const scale = 1 - f.shrink * k; // a carta que vira Poder encolhe até o tamanho do ícone
      const def = game.cardDef(f.card.id);
      const cw = this.app.screen === "combat" ? CARD_COMBATE_W : CARD_W, ch = this.app.screen === "combat" ? CARD_COMBATE_H : CARD_H;
      if (scale >= 0.999) this.card(def, Math.round(x), Math.round(y), { dim: false, selected: false });
      else this.bigCard(def, Math.round(x + (cw * (1 - scale)) / 2), Math.round(y + (ch * (1 - scale)) / 2), scale, { dim: false, selected: false });
    }
  }

  /** A carta ampliada das classes sem ilustração: o desenho de antes, com o texto inteiro. */
  private previewAntigo(def: CardDef, r: Rect, cost: number): void {
    const { ctx, game } = this;
    rect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, C.ink);
    rect(ctx, r.x, r.y, r.w, r.h, RARITY[def.rarity]);
    rect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, TYPE_COLOR[def.type]);
    // Cabeçalho: custo e nome
    disc(ctx, r.x + 11, r.y + 12, 8, C.ink);
    disc(ctx, r.x + 11, r.y + 12, 7, C.gold);
    text(ctx, `${cost}`, r.x + 11, r.y + 8, { bold: true, align: "center", color: C.ink, shadow: false });
    wrapLines(measurer(ctx, 8, true), def.name, r.w - 26, 2).forEach((l, k) =>
      text(ctx, l, r.x + 22, r.y + 5 + k * 10, { bold: true, color: C.snow }));
    text(ctx, `${TYPE_NAME[def.type]}  ${RARITY_NAME[def.rarity]}`, r.x + 5, r.y + 27, { color: C.mist, maxW: r.w - 8 });
    // Texto da carta
    rect(ctx, r.x + 3, r.y + 38, r.w - 6, r.h - 42, C.ink);
    const body = game.cardTextMarcado(def.id);
    const kws = (def.keywords ?? []).map((k) => KEYWORD_NAMES[k]).join(", ");
    const medida = measurer(ctx, 8, false);
    const lines = wrapLines((t) => medida(semMarcas(t)), kws && !semMarcas(body).includes(kws) ? `${body} [${kws}]` : body, r.w - 12, 8);
    // "Crescente:", "Cheia:" e "Minguante:" ganham destaque quando a fase de agora é a da carta.
    const trechos = partirMarcas(destacarFases(lines, game.view.fase, game.view.player.statuses, game.view.instabilidade));
    trechos.forEach((partes, k) => {
      let px = r.x + 6;
      for (const p of partes) {
        text(ctx, p.texto, px, r.y + 42 + k * 9, { color: p.verde ? C.lime : p.destaque ? C.gold : C.snow });
        px += medida(p.texto);
      }
    });
  }

  /** Dica do elemento sob o mouse: aparece depois de um pequeno atraso e some sozinha; nunca cobre personagens nem intenções. */
  private tooltip(): void {
    const { ctx, game } = this;
    const { x, y } = game.mouse;
    const hot = this.hotspots.find((h) => x >= h.rect.x && x < h.rect.x + h.rect.w && y >= h.rect.y && y < h.rect.y + h.rect.h);
    if (!this.tip.update(hot?.key ?? null, game.time) || !hot) return;
    const bold = measurer(ctx, 8, true);
    const plain = measurer(ctx, 8, false);
    const body = wrapLines(plain, hot.body, 132, 6);
    const width = Math.ceil(Math.max(bold(hot.title), ...body.map((l) => plain(l)))) + 10;
    const height = 8 + 9 * (1 + body.length) + 2;
    const avoid: Rect[] = [
      game.areaDoHeroi(), ...(this.heroAnim ? [this.areaDoSprite()] : []),
      ...(this.temRosto() ? [this.rostoRect()] : []), ...game.state.enemies.flatMap((_, i) => [game.areaDoInimigo(i), intentRect(i, game.state.enemies.length, game.state.enemies[i]!.defId, game.idsDosInimigos())]),
      // A barra de Poderes e as relíquias também ficam à vista.
      ...powerIcons(this.app.content, game.view.powers, game.view.player.statuses).map((_, i) => powerRect(i)),
      ...game.state.relics.map((_, i) => relicCombatRect(i)),
    ];
    const box = placeTooltip(hot.rect, { w: width, h: height }, avoid);
    if (!this.hud.desenhar(ctx, "painel", box.x - 1, box.y - 1, box.w + 2, box.h + 2)) {
      rect(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, hot.color);
      rect(ctx, box.x, box.y, box.w, box.h, C.ink);
    }
    text(ctx, hot.title, box.x + 5, box.y + 4, { bold: true, color: hot.color });
    body.forEach((l, k) => text(ctx, l, box.x + 5, box.y + 4 + 9 * (k + 1), { color: C.snow }));
  }

  /**
   * Prévia de melhoria, no padrão de duas cartas grandes: a atual à esquerda, a melhorada à direita,
   * setas entre elas, e Cancelar / Confirmar. Os números que mudaram (e o custo, no orbe) saem em verde.
   */
  private previaDeMelhoria(): void {
    const { ctx, app } = this;
    const i = app.upgradeAlvo;
    if (i === null) return;
    const inst = app.run.deck[i];
    const base = inst ? app.content.cards[inst.id] : undefined;
    if (!base) return;
    const remocao = app.screen === "shop";
    const upId = remocao ? null : upgradedId(app.content, base.id);
    const up = upId ? app.content.cards[upId] : undefined;
    if (!remocao && !up) return;
    rect(ctx, 0, 0, W, H, "rgba(10,12,28,0.85)");
    const P = UPGRADE_PAINEL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h, true)) outlined(ctx, P.x, P.y, P.w, P.h, C.night);
    this.placaTitulo({ x: P.x + P.w / 2 - 80, y: P.y - 8, w: 160, h: 32 }, remocao ? "Remover carta" : "Melhorar carta", "ouro", 11);
    const esc = remocao ? 1.8 : UPGRADE_SCALE;
    const cw = CARD_COMBATE_W * esc, ch = CARD_COMBATE_H * esc, gap = 52;
    const y0 = P.y + 34;
    if (remocao) {
      this.bigCard(base, Math.round(W / 2 - cw / 2), y0, esc, { dim: false, selected: false });
      const preco = removalPrice(app.content, app.run);
      text(ctx, `${preco} de ouro`, W / 2, y0 + ch + 8, { size: 12, bold: true, align: "center", color: app.run.gold >= preco ? C.gold : C.coral, contorno: true });
    } else if (up) {
      const x0 = Math.round((W - (cw * 2 + gap)) / 2);
      this.bigCard(base, x0, y0, esc, { dim: false, selected: false });
      this.copiasNoBaralho(base.id, x0 + cw / 2, y0 + ch + 3);
      this.setasDeMelhoria(x0 + cw + gap / 2 - 11, y0 + ch / 2);
      this.bigCard(up, Math.round(x0 + cw + gap), y0, esc, {
        dim: false, selected: false, custoVerde: up.cost !== base.cost,
        texto: textoDaMelhoria(base, up, app.run.modifiers),
      });
    }
    this.botaoLargo(UPGRADE_CANCEL, "Voltar", app.hoverUpgrade === "cancel" ? "hover" : "normal");
    this.botaoLargo(UPGRADE_CONFIRM, remocao ? "Remover" : "Melhorar", app.hoverUpgrade === "confirm" ? "hover" : "normal");
  }

  /** Três chevrons dourados apontando para a carta melhorada. */
  private setasDeMelhoria(x: number, cy: number): void {
    const { ctx } = this;
    const y0 = Math.round(cy) - 4;
    for (let i = 0; i < 3; i++) {
      const x0 = Math.round(x + i * 8);
      for (let row = 0; row < 9; row++) {
        const dx = row < 5 ? row : 8 - row;
        rect(ctx, x0 + dx, y0 + row, 2, 1, C.gold);
      }
    }
  }

  /** Desenha a carta ampliada (1,5x: cada pixel dela vira 3 pixels internos, ainda inteiros). */
  private bigCard(def: CardDef, x: number, y: number, scale: number, o: OpcoesDaCarta): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    this.card(def, 0, 0, o);
    ctx.restore();
  }

  /** Desenha a carta (66x92 unidades): montada com as molduras prontas se tem ilustração; senão, o desenho de antes, centrado. */
  private card(def: CardDef, x: number, y: number, o: OpcoesDaCarta): void {
    if (this.cartaNova()) return this.cartaDeCombate(def, x, y, o); // o formato novo (moldura + círculo de custo) em todas as telas
    if (this.app.screen === "combat") {
      // Sem a arte nova ainda (carregando): a carta de antes, reduzida ao tamanho da de combate.
      const k = (o.escala ?? 1) * (CARD_COMBATE_W / CARD_W);
      if (this.montagem(def)) return this.cardMontada(def, this.montagem(def)!, x, y, { ...o, escala: k });
      const { ctx } = this;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      this.cardAntiga(def, 0, 0, o);
      ctx.restore();
      return;
    }
    const imgs = this.montagem(def);
    if (imgs) this.cardMontada(def, imgs, x, y, o);
    else this.cardAntiga(def, x + (CARD_W - LEGADO_W) / 2, y + (CARD_H - LEGADO_H) / 2, o);
  }

  /** A arte nova da carta de combate (moldura e círculo de custo) já carregou? */
  private cartaNova(): boolean {
    return this.novaPeca("moldura_carta") !== null && this.novaPeca("circulo_custo") !== null;
  }

  /**
   * A carta de combate: 106x155 px, 1 pixel da carta = 1 pixel interno (`o.escala` a amplia: a carta sob o mouse). A ilustração atual
   * (recortada ao meio) aparece na janela x 7-98, y 8-68; por cima, a moldura e o círculo de custo (26x26, no canto superior esquerdo,
   * sobrepondo a borda); depois o nome na faixa dourada e a descrição na caixa azul-marinho.
   */
  private cartaDeCombate(def: CardDef, x: number, y: number, o: OpcoesDaCarta): void {
    const { ctx } = this;
    const moldura = this.hdDe("/assets/hud/combate/moldura_carta.png")!, circulo = this.hdDe(circuloDoTipo(def.type)) ?? this.hdDe("/assets/hud/combate/circulo_custo.png")!;
    const z = o.escala ?? 1;
    ctx.save();
    ctx.translate(Math.round(x * UNIT) / UNIT, Math.round(y * UNIT) / UNIT);
    ctx.scale(z / UNIT, z / UNIT); // daqui em diante, 1 = 1 pixel da carta
    ctx.imageSmoothingEnabled = false;
    this.contornoDaCarta(moldura, circulo, o.contorno ?? (o.selected ? "hover" : undefined)); // atrás da carta: só aparece pelas bordas e cantos recortados
    // Janela da ilustração: o fundo escuro e a arte atual, cortada ao meio (92x60) ou esticada se for menor.
    // A ilustração vai ANTES da moldura (a moldura fica por cima): cobre a janela inteira mais 3 px de sangria, recortada na silhueta interna da moldura.
    const arte = this.sprites.get(arteDaCarta(def));
    const pronta = arte ? arteRecortadaDaCarta(arte, moldura.img, circulo.img, moldura.f) : null;
    if (!pronta) { ctx.fillStyle = "#101226"; ctx.fillRect(7, 8, 92, 60); } // sem a arte (ainda): o fundo escuro da janela
    else {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pronta, 0, 0, moldura.img.naturalWidth / moldura.f, moldura.img.naturalHeight / moldura.f);
    }
    // A moldura e o círculo de custo em HD (2x) quando existem: suavizados ao reduzir, nítidos ao ampliar em inteiro.
    ctx.imageSmoothingEnabled = this.suavizarHd(moldura.img.naturalWidth, (moldura.img.naturalWidth / moldura.f / UNIT) * z);
    ctx.drawImage(moldura.img, 0, 0, moldura.img.naturalWidth / moldura.f, moldura.img.naturalHeight / moldura.f);
    ctx.drawImage(circulo.img, -4, -4, circulo.img.naturalWidth / circulo.f, circulo.img.naturalHeight / circulo.f);
    ctx.imageSmoothingEnabled = false;
    this.textoDaCarta(def, o, { orbe: { x: 9, y: 9 }, fita: { x: 11, y: 67, w: 84 }, caixa: { x: 9, y: 86, w: 88, h: 58 } });
    ctx.textBaseline = "top";
    if (o.dim) {
      ctx.fillStyle = "rgba(26,28,44,0.55)";
      ctx.fillRect(0, 0, 106, 155);
    }
    if (o.index !== undefined && o.index < 9) {
      ctx.textAlign = "right";
      ctx.font = fonteDaCarta(TAMANHO_BASE_DAS_CARTAS, true);
      ctx.fillStyle = C.ink;
      ctx.fillText(`${o.index + 1}`, 101, 146);
      ctx.fillStyle = C.mist;
      ctx.fillText(`${o.index + 1}`, 100, 145);
    }
    ctx.restore();
  }

  /** Desenha o contorno de destaque atrás da carta (o contexto já está em pixels da carta): fino se jogável; dourado com brilho no hover; mais forte e pulsando se selecionada. */
  private contornoDaCarta(moldura: { img: HTMLImageElement; f: number }, circulo: { img: HTMLImageElement; f: number }, estado: ContornoDaCarta | undefined): void {
    if (!estado) return;
    const chave = `${moldura.img.src}|${moldura.f}`;
    let c = contornosPorMoldura.get(chave);
    if (c === undefined) { c = calcularContorno(moldura.img, circulo.img, moldura.f); contornosPorMoldura.set(chave, c); }
    if (!c) return;
    const { ctx } = this;
    const m = c.margem, w = 106 + 2 * m, h = 155 + 2 * m;
    const pulso = estado === "selecionada" && !this.app.opcoes.reduzirMovimento ? 0.85 + 0.15 * Math.sin(this.app.time / 220) : 1;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (estado === "jogavel") {
      ctx.globalAlpha = 0.85;
      ctx.drawImage(c.fino, -m, -m, w, h);
    } else {
      ctx.globalAlpha = (estado === "selecionada" ? 0.55 : 0.3) * pulso; // o brilho suave por fora
      ctx.drawImage(c.brilho, -m, -m, w, h);
      if (estado === "selecionada") { ctx.globalAlpha = 0.35 * pulso; ctx.drawImage(c.brilho, -m, -m, w, h); }
      ctx.globalAlpha = 1;
      ctx.drawImage(c.nucleo, -m, -m, w, h);
    }
    ctx.restore();
  }

  /** As três imagens da carta montada (ilustração, moldura, sobreposição), se já carregaram com o tamanho certo. */
  private montagem(def: CardDef): { arte: HTMLImageElement; moldura: HTMLImageElement; sobre: HTMLImageElement } | null {
    const arte = this.sprites.get(arteDaCarta(def));
    if (!arte) return null;
    const moldura = this.sprites.get(molduraDaCarta(def.rarity, false));
    const sobre = this.sprites.get(molduraDaCarta(def.rarity, true));
    const ok = (i: HTMLImageElement | null, w: number, h: number): i is HTMLImageElement => !!i && i.naturalWidth === w && i.naturalHeight === h;
    return ok(arte, MONTADA.arte.w, MONTADA.arte.h) && ok(moldura, MONTADA.w, MONTADA.h) && ok(sobre, MONTADA.w, MONTADA.h) ? { arte, moldura, sobre } : null;
  }

  /**
   * Monta a carta: ilustração na janela, moldura por cima, sobreposição (orbe de custo) por cima de tudo, depois os textos.
   * Tudo em pixels da imagem (1 pixel = 1 pixel interno), sem suavização; a fonte é a do jogo no tamanho nativo dela (8 px) ou 16 px.
   */
  private cardMontada(
    def: CardDef, img: { arte: HTMLImageElement; moldura: HTMLImageElement; sobre: HTMLImageElement },
    x: number, y: number, o: OpcoesDaCarta,
  ): void {
    const { ctx } = this;
    const M = MONTADA;
    // Carta selecionada: contorno dourado forte de 2 pixels, fixo, seguindo a silhueta da moldura (atrás da carta)
    if (o.selected) {
      const sil = silhuetasDaMoldura(def.rarity, img);
      const zs = o.escala ?? 1;
      if (sil) this.desenharSilhueta(sil.selecao, { x, y, w: CARD_W * zs, h: CARD_H * zs }, 0, 0, 1);
    }
    ctx.save();
    ctx.translate(Math.round(x * UNIT) / UNIT, Math.round(y * UNIT) / UNIT);
    const z = o.escala ?? 1; // 1 = tamanho normal; a ampliada da mão passa de 1 (vizinho mais próximo, sem suavização)
    ctx.scale(z / UNIT, z / UNIT); // daqui em diante, 1 = 1 pixel da carta
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img.arte, M.arte.x, M.arte.y);
    const camadas = camadasDoTipo(def, img);
    ctx.drawImage(camadas.moldura, 0, 0);
    ctx.drawImage(camadas.sobre, 0, 0);
    this.textoDaCarta(def, o, M);
    ctx.textBaseline = "top";
    if (o.dim) {
      ctx.fillStyle = "rgba(26,28,44,0.55)";
      ctx.fillRect(0, 0, M.w, M.h);
    }
    if (o.index !== undefined && o.index < 9) {
      ctx.textAlign = "right";
      ctx.font = fonteDaCarta(TAMANHO_BASE_DAS_CARTAS, true);
      ctx.fillStyle = C.ink;
      ctx.fillText(`${o.index + 1}`, M.w - 5, M.h - 9);
      ctx.fillStyle = C.mist;
      ctx.fillText(`${o.index + 1}`, M.w - 6, M.h - 10);
    }
    ctx.restore();
  }

  /**
   * Os textos da carta em pixels dela (1 = 1 pixel interno): o custo no orbe, o nome na fita e a descrição na caixa azul, centrada.
   * `g` diz onde ficam o orbe, a fita e a caixa (a carta montada de antes e a de combate têm medidas diferentes).
   */
  private textoDaCarta(def: CardDef, o: OpcoesDaCarta, g: { orbe: { x: number; y: number }; fita: { x: number; y: number; w: number }; caixa: { x: number; y: number; w: number; h: number } }): void {
    const { ctx } = this;
    const M = g;
    // Custo, no orbe (fonte do jogo em negrito, branco com sombra)
    const custo = `${o.cost ?? def.cost}`;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.font = fonteDaCarta(TAMANHO_DO_CUSTO, true);
    // Centro da tinta do número no centro do orbe (medido pelo contorno real das letras)
    const mt = ctx.measureText(custo);
    const esq = mt.actualBoundingBoxLeft ?? 0, dir = mt.actualBoundingBoxRight ?? mt.width;
    const subida = mt.actualBoundingBoxAscent ?? 10, descida = mt.actualBoundingBoxDescent ?? 0;
    const cx = Math.round(M.orbe.x - (dir - esq) / 2), cy = Math.round(M.orbe.y + (subida - descida) / 2);
    ctx.fillStyle = C.ink;
    ctx.fillText(custo, cx + 1, cy + 1);
    ctx.fillStyle = o.custoVerde ? C.lime : C.snow;
    ctx.fillText(custo, cx, cy);
    // Nome (700) e descrição (400): Heroi Texto, com a base das letras num pixel inteiro (baseline alfabética)
    ctx.textBaseline = "alphabetic";
    const T = TAMANHO_BASE_DAS_CARTAS;
    let tDesc = T; // tamanho da descrição: encolhe até o texto inteiro caber (nunca abrevia)
    const medirMisto = (negrito: boolean) => (t: string) => {
      ctx.font = fonteDaCarta(negrito ? T : tDesc, negrito);
      return ctx.measureText(t).width;
    };
    const escreverMisto = (t: string, x0: number, base: number, negrito: boolean, cor: string) => {
      ctx.font = fonteDaCarta(negrito ? T : tDesc, negrito);
      ctx.fillStyle = cor;
      ctx.fillText(t, Math.round(x0), base);
    };
    const medirNome = medirMisto(true);
    const medirTexto = medirMisto(false);
    // Nome na fita (negrito, caixa mista), sempre inteiro: se não couber, só esse nome ganha uma fonte um pouco menor; se nem a menor couber,
    // quebra em duas linhas (equilibradas) dentro da fita.
    ctx.textAlign = "left";
    const larguraDoNome = (t: string, px: number) => { ctx.font = fonteDaCarta(px, true); return ctx.measureText(t).width; };
    const tamanhos = [T, T - 1, T - 2, T - 3];
    const tam = tamanhos.find((px) => larguraDoNome(def.name, px) <= M.fita.w);
    const escreverNome = (t: string, px: number, base: number) => {
      ctx.font = fonteDaCarta(px, true);
      ctx.fillStyle = C.ink;
      ctx.fillText(t, Math.round(M.fita.x + M.fita.w / 2 - larguraDoNome(t, px) / 2), base);
    };
    if (tam !== undefined) escreverNome(def.name, tam, M.fita.y + 12 - (T - tam) / 2 | 0);
    else {
      const palavras = def.name.split(" ");
      let melhor = [def.name, ""] as [string, string], menor = Infinity;
      for (let k = 1; k < palavras.length; k++) {
        const l1 = palavras.slice(0, k).join(" "), l2 = palavras.slice(k).join(" ");
        const m = Math.max(larguraDoNome(l1, T - 3), larguraDoNome(l2, T - 3));
        if (m < menor) { menor = m; melhor = [l1, l2]; }
      }
      escreverNome(melhor[0], T - 3, M.fita.y + 8);
      escreverNome(melhor[1], T - 3, M.fita.y + 15);
    }
    // Descrição na caixa azul, centrada: inteira se couber em 5 linhas, senão o resumo
    const emCombate = this.app.screen === "combat";
    const kws = (def.keywords ?? []).map((k) => KEYWORD_NAMES[k]).join(", ");
    // Status e maldição que agem no fim do turno: um aviso curto no lugar do texto longo ("Fim do turno: 2 de dano").
    const aviso = avisoDeFimDeTurno(def);
    const corpo = aviso ?? this.app.textoMarcadoDaCarta(def);
    // Na prévia de melhoria o texto já vem pronto, com as marcas verdes do que mudou.
    const texto = o.texto ?? (kws && !semMarcas(corpo).includes(kws) ? `${corpo} ${kws}.` : corpo);
    const larg = M.caixa.w - 8;
    const medirSemMarcas = (t: string, px: number) => { ctx.font = fonteDaCarta(px, false); return ctx.measureText(semMarcas(t)).width; };
    // Texto longo: fonte menor (e linhas mais juntas) até caber na caixa azul; o texto fica sempre inteiro.
    const ajuste = ajustarDescricao(medirSemMarcas, texto, larg, M.caixa.h - 4, T);
    tDesc = ajuste.px;
    const PASSO = ajuste.passo;
    const linhas = ajuste.linhas;
    const altura = (linhas.length - 1) * PASSO + tDesc; // do topo das maiúsculas à base da última linha
    const base0 = Math.round(M.caixa.y + (M.caixa.h - altura) / 2) + tDesc;
    const trechos = partirMarcas(emCombate ? destacarFases(linhas, this.game.view.fase, this.game.view.player.statuses, this.game.view.instabilidade) : linhas.map((l) => [{ texto: l, destaque: false }]));
    ctx.textAlign = "left";
    trechos.forEach((partes, i) => {
      let px = M.caixa.x + M.caixa.w / 2 - partes.reduce((t, p) => t + medirTexto(p.texto), 0) / 2;
      for (const p of partes) {
        escreverMisto(p.texto, px, base0 + i * PASSO, false, p.verde ? C.lime : p.destaque ? C.gold : C.snow);
        px += medirTexto(p.texto);
      }
    });
  }

  private cardAntiga(def: CardDef, x: number, y: number, o: OpcoesDaCarta): void {
    const { ctx } = this;
    const border = o.selected ? C.gold : RARITY[def.rarity];
    rect(ctx, x - 1, y - 1, LEGADO_W + 2, LEGADO_H + 2, C.ink);
    rect(ctx, x, y, LEGADO_W, LEGADO_H, border);
    rect(ctx, x + 1, y + 1, LEGADO_W - 2, LEGADO_H - 2, TYPE_COLOR[def.type]);
    // Arte: usa o sprite se existir, senão um retângulo com o nome
    const art = { x: x + 2, y: y + 14, w: LEGADO_W - 4, h: 20 };
    rect(ctx, art.x, art.y, art.w, art.h, C.ink);
    const img = this.sprites.get(def.sprite);
    if (img) ctx.drawImage(img, pxInterno(art.x), pxInterno(art.y), pxInterno(art.w), pxInterno(art.h));
    else {
      rect(ctx, art.x + 1, art.y + 1, art.w - 2, art.h - 2, C.dusk);
      const nomePx = [8, 7, 6.5, 6].find((p) => def.name.split(" ").every((w) => measurer(ctx, 8, false, p)(w) <= art.w - 2)) ?? 6;
      const lines = wrapLines(measurer(ctx, 8, false, nomePx), def.name, art.w - 2, 3);
      const top = art.y + Math.floor((art.h - lines.length * 9) / 2) + 1;
      lines.forEach((l, i) => text(ctx, l, x + LEGADO_W / 2, top + i * 9, { size: 8, px: nomePx, align: "center", color: C.snow }));
    }
    // Custo e tipo
    // O orbe do custo também leva a cor do tipo (e o roxo de Exaurir no contorno).
    const [or, og, ob] = corDaFita(corDoTipo(def.type));
    disc(ctx, x + 8, y + 7, 6, def.keywords?.includes("exhaust") ? "rgb(186,120,255)" : C.ink);
    disc(ctx, x + 8, y + 7, 5, `rgb(${or},${og},${ob})`);
    text(ctx, `${o.cost ?? def.cost}`, x + 8, y + 3, { bold: true, align: "center", color: o.custoVerde ? C.lime : C.ink, shadow: false });
    text(ctx, TYPE_LABEL[def.type], x + LEGADO_W - 4, y + 3, { align: "right", color: C.snow });
    // Resumo dos efeitos
    // Sem a arte nova carregada: o texto inteiro da carta (nunca o resumo abreviado), com a fonte diminuindo até as palavras caberem inteiras.
    const corpo = o.texto ?? this.app.textoMarcadoDaCarta(def);
    let pxD = 8, fit = measurer(ctx, 8, false, pxD), linhas = wrapLines((t) => fit(semMarcas(t)), corpo, LEGADO_W - 4, 99);
    for (const p of [7.5, 7, 6.5, 6]) {
      if (linhas.every((l) => !l.endsWith("-") || corpo.includes(l))) break;
      pxD = p; fit = measurer(ctx, 8, false, pxD); linhas = wrapLines((t) => fit(semMarcas(t)), corpo, LEGADO_W - 4, 99);
    }
    const trechos = partirMarcas(linhas.map((l) => [{ texto: l, destaque: false }]));
    trechos.forEach((partes, i) => {
      let px = x + LEGADO_W / 2 - partes.reduce((t, p) => t + fit(p.texto), 0) / 2;
      for (const p of partes) {
        text(ctx, p.texto, px, y + 37 + i * (pxD + 1), { size: 8, px: pxD, color: p.verde ? C.lime : C.snow });
        px += fit(p.texto);
      }
    });
    if (o.dim) rect(ctx, x, y, LEGADO_W, LEGADO_H, "rgba(26,28,44,0.55)");
    if (o.index !== undefined && o.index < 9) text(ctx, `${o.index + 1}`, x + 3, y + LEGADO_H - 10, { color: C.mist });
  }

  // ---------- Mapa, recompensa e fogueira ----------

  /**
   * Fundo das telas fora do combate. `cenario`: o tipo de sala (fogueira, loja, evento) cuja imagem fica por baixo da interface,
   * escurecida para os textos continuarem legíveis; sem imagem, a cor lisa de antes.
   */
  private plainBackground(cenario?: TipoDeCenario, arquivo?: string, recuar = false): void {
    const { ctx } = this;
    const run0 = this.app.run;
    const caminho = arquivo ?? (cenario ? escolherCenario(run0.act, cenario, run0.seed + run0.fights) : null);
    const img = caminho ? this.imagemHd(caminho) : null;
    rect(ctx, 0, 0, W, H, C.sky1);
    if (img) {
      const suave = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = this.suavizarHd(img.naturalWidth, W);
      // O fundo do mapa novo recua: brilho ~70% e saturação ~75% (sem filtro no contexto, uma camada escura), mais a vinheta nas bordas.
      ctx.drawImage(img, 0, 0, W, H);
      ctx.imageSmoothingEnabled = suave;
      if (recuar) { // sem filtro (caro a cada quadro): uma camada escura e uma de "saturação" cinza
        rect(ctx, 0, 0, W, H, "rgba(0,0,0,0.3)");
        ctx.save();
        ctx.globalCompositeOperation = "saturation";
        rect(ctx, 0, 0, W, H, "rgba(128,128,128,0.25)");
        ctx.restore();
        this.vinheta();
      }
      if (!arquivo) { // o mapa já vem com a arte pronta: sem escurecer
        rect(ctx, 0, 0, W, H, cenario ? "rgba(10,12,28,0.2)" : "rgba(10,12,28,0.38)"); // fogueira, loja e evento: o elemento central fica mais claro
        this.vinheta();
      }
    }
    this.barraDoTopoDaRun();
  }

  /**
   * A barra do topo, igual em todas as telas da run: retrato, vida, ouro ao lado da vida, as relíquias, três espaços de poção, tela cheia e menu.
   * Sem a arte nova carregada, volta às faixas de texto de antes.
   */
  private barraDoTopoDaRun(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const ret = this.retratos.get(run.character);
    const comArte = this.novaPeca("moldura_retrato") !== null && this.novaPeca("barra_vida_heroi") !== null;
    if (!comArte) {
      rect(ctx, 0, 0, W, 16, C.ink);
      text(ctx, `PV ${run.hp}/${run.maxHp}`, 6, 4, { color: C.lime });
      text(ctx, `Ouro ${run.gold}   Poções ${run.potions.length}/${potionSlotsOf(content, run)}`, W / 2, 4, { align: "center", color: C.gold });
    } else {
      if (ret?.temRostoDeCombate) this.desenharRosto(ret, expressaoAgora({ vitoria: false, morto: false, msDesdeODano: 1e9 }));
      else this.nova("moldura_retrato", ROSTO_X, ROSTO_Y);
      const b = { ...BARRA_HEROI, y: 9.5 }; // nas telas da run a barra sobe: o ouro fica ao lado dela, na mesma linha
      this.barraDeVida(b.x, b.y, b.w, b.h, "barra_vida_heroi", run.hp, run.maxHp);
      text(ctx, `${run.hp}/${run.maxHp}`, b.x + b.w / 2, b.y + b.h / 2 - 4, { size: 8, px: 8.5, align: "center", bold: true, color: C.snow, contorno: true, maxW: b.w - 4 });
      // Ouro ao lado da vida: a moeda e o número.
      this.nova("icone_ouro", b.x + b.w + 7, b.y - 0.5);
      text(ctx, `${run.gold}`, b.x + b.w + 7 + 15, b.y + b.h / 2 - 4.5, { size: 12, px: 11.5, bold: true, color: C.gold, contorno: true });
      // Os espaços de poção (a inicial de cada poção que o herói leva).
      const slots = potionSlotsOf(content, run);
      for (let i = 0; i < slots; i++) {
        const r = potionSlotRect(i, slots);
        this.nova("slot_pocao", r.x, r.y, r.w, r.h, app.hoverPotion === i ? "hover" : undefined);
        const id = run.potions[i];
        if (id) this.iconeDePocao(id, r.x + (r.w - 16) / 2, r.y + (r.h - 16) / 2, 16);
      }
      // Tela cheia (quando existe) e menu.
      if (app.telaCheiaDisponivel) {
        const t = TELA_CHEIA_BUTTON;
        this.nova("botao_tela_cheia", t.x, t.y, t.w, t.h, app.hoverTelaCheia ? "hover" : undefined);
      }
      const m = OPCOES_RUN_BUTTON;
      if (app.telaDeRunComOpcoes) {
        this.nova("botao_menu", m.x, m.y, m.w, m.h, app.hoverBotaoOpcoes ? "hover" : undefined);
      }
    }
    if (!comArte && app.telaDeRunComOpcoes) this.botaoDeOpcoesDaRun();
    this.relicBar();
  }

  /** Botão de menu (três risquinhos) na barra de cima do mapa, da loja e da fogueira. */
  private botaoDeOpcoesDaRun(): void {
    const { ctx } = this;
    const r = OPCOES_RUN_BUTTON, hover = this.app.hoverBotaoOpcoes;
    if (!this.hud.desenhar(ctx, hover ? "botao_quadrado_hover" : "botao_quadrado_normal", r.x, r.y, r.w, r.h)) outlined(ctx, r.x, r.y, r.w, r.h, hover ? C.green : C.teal);
    for (let i = 0; i < 3; i++) rect(ctx, r.x + 4, r.y + 3 + i * 3, r.w - 8, 1, C.snow);
  }

  private button(r: Rect, label: string, state: "normal" | "hover" | "off" | "active"): void {
    const fill = state === "off" ? C.slate : state === "active" ? C.gold : state === "hover" ? C.green : C.teal;
    const peca = { normal: "normal", hover: "hover", active: "pressionado", off: "desligado" }[state];
    const comArte = this.hud.desenhar(this.ctx, `botao_grande_${peca}`, r.x, r.y, r.w, r.h);
    if (!comArte) outlined(this.ctx, r.x, r.y, r.w, r.h, fill);
    const escuro = state === "active" && !comArte; // o dourado do desenho antigo pede texto escuro; a arte "pressionado" é escura
    text(this.ctx, label, r.x + r.w / 2, r.y + Math.floor((r.h - 8) / 2), {
      align: "center", bold: true, color: escuro ? C.ink : C.snow, maxW: r.w - 4, shadow: !escuro,
    });
  }

  /** Botão para pegar a poção oferecida e as poções que o herói já carrega. */
  private potionUi(screen: "reward" | "campfire" | "shop"): void {
    const { ctx, app } = this;
    const content = app.content;
    const offered = app.run.reward?.potion;
    if (false as boolean && screen === "reward" && offered && !app.run.reward!.potionTaken) {
      const name = content.potions[offered]!.name;
      const full = app.run.potions.length >= potionSlotsOf(content, app.run);
      this.button(REWARD_POTION, `Pegar: ${name} (P)`, full ? "off" : app.hoverButton === "potion" ? "hover" : "normal");
    }
    // As poções já estão nos espaços da barra do topo, que têm o destaque pela silhueta (hover).
  }

  /** Fundo animado, herói sorteado de pé à esquerda e, por cima, o que a tela de título e o menu têm de seu. */
  private cenaDoTitulo(): void {
    const { app } = this;
    this.fundoDaTelaInicial();
    this.animarHeroiDeTela(app.heroiDoTitulo);
    this.heroiGrande(app.heroiDoTitulo, TITULO_HEROI_X, TITULO_HEROI_PES, 226);
  }

  /** Logotipo do jogo (uma imagem pronta; reduzida com suavização, pois não é pixel art na escala da tela). */
  private logotipo(r: Rect): void {
    const { ctx } = this;
    const img = this.sprites.get("/assets/hud/logo.png");
    if (!img || img.naturalWidth === 0) {
      text(ctx, "CARDS OF THE HERO", r.x + r.w / 2, r.y + r.h / 2 - 8, { size: r.w > 100 ? 24 : 12, bold: true, align: "center", color: C.gold, maxW: r.w + 40 });
      return;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  /**
   * A tela de título (ao abrir o jogo): o herói sorteado, o logotipo e "Clique para começar" piscando devagar. Depois dela vem o menu:
   * Continuar (ou Nova jornada), Abandonar run, Salão dos Heróis e Diário, a engrenagem das Opções e a Conta.
   */
  private titleScreen(): void {
    const { ctx, app } = this;
    this.cenaDoTitulo();
    if (app.splash) {
      this.logotipo(LOGO_TITULO);
      const pisca = app.opcoes.reduzirMovimento ? 1 : 0.55 + 0.45 * Math.sin(app.time / 450);
      ctx.globalAlpha = pisca;
      text(ctx, "Clique para começar", LOGO_TITULO.x + LOGO_TITULO.w / 2, 222, { size: 14, align: "center", color: C.snow });
      ctx.globalAlpha = 1;
      return;
    }
    this.logotipo(LOGO_CANTO);
    // Engrenagem (Opções) e conta.
    const g = OPCOES_TITLE_BUTTON;
    this.hud.desenhar(ctx, `botao_quadrado_${app.hoverBotaoOpcoes ? "hover" : "normal"}`, g.x, g.y, g.w, g.h) || outlined(ctx, g.x, g.y, g.w, g.h, app.hoverBotaoOpcoes ? C.green : C.teal);
    this.pixelArt(["..#.#..", ".#####.", "##...##", ".#...#.", "##...##", ".#####.", "..#.#.."], g.x + g.w / 2 - 5.25, g.y + g.h / 2 - 5.25, 1.5, C.gold);
    if (app.conta) this.button(CONTA_BUTTON, app.conta.rotuloDoBotao, app.hoverConta ? "hover" : "normal");
    // Botões do menu.
    const botoes = app.titleButtons;
    const aparece = (id: string) => botoes.findIndex((b) => b.id === id && b.visible);
    const grande = botoes.findIndex((b) => (b.id === "continue" || b.id === "new") && b.visible);
    if (grande >= 0) {
      const r = titleButtonRect(grande), b = botoes[grande]!;
      const estado = app.hoverTitle === grande ? "hover" : "normal";
      if (!this.hud.desenhar(ctx, `botao_grande_${estado}`, r.x, r.y, r.w, r.h)) outlined(ctx, r.x, r.y, r.w, r.h, estado === "hover" ? C.green : C.teal);
      strokeRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, C.gold);
      text(ctx, b.label, r.x + r.w / 2, r.y + r.h / 2 - 9, { size: 14, bold: true, align: "center", color: C.gold, maxW: r.w - 14 });
    }
    const ab = aparece("abandon");
    if (ab >= 0) {
      const r = titleButtonRect(ab), b = botoes[ab]!;
      const cor = app.confirmAbandon ? C.coral : app.hoverTitle === ab ? C.gold : C.mist;
      text(ctx, b.label, r.x + r.w / 2, r.y, { align: "center", color: cor, maxW: r.w + 20 });
      const larg = Math.min(r.w + 20, Math.ceil(measurer(ctx, 8, false)(b.label)));
      rect(ctx, r.x + r.w / 2 - larg / 2, r.y + 11, larg, 1, cor);
    }
    botoes.forEach((b, i) => {
      if (!b.visible || i === grande || i === ab) return;
      this.button(titleButtonRect(i), b.label, app.hoverTitle === i ? "hover" : "normal");
    });
    // Faixa com o nome e a frase do herói sorteado (da lore).
    const lore = app.lore.herois[app.heroiDoTitulo];
    if (lore) {
      const F = MENU_FRASE;
      this.painel(F.x, F.y, F.w, F.h, C.night);
      const cab = wrapLines(measurer(ctx, 8, true), nomeDoHeroi(app.lore, app.heroiDoTitulo ?? "") ?? lore.nome, F.w - 16, 2);
      cab.forEach((l, k) => text(ctx, l, F.x + 8, F.y + 4 + k * 10, { bold: true, color: C.gold }));
      const yl = F.y + 5 + cab.length * 10;
      rect(ctx, F.x + 8, yl, F.w - 16, 1, "#a9791f");
      wrapLines(measurer(ctx, 8, false), `"${lore.frase}"`, F.w - 16, cab.length > 1 ? 2 : 3).forEach((l, k) => text(ctx, l, F.x + 8, yl + 3 + k * 10, { color: C.mist, shadow: false }));
    }
    if (app.notice) text(ctx, app.notice, 300, 257, { align: "center", color: C.gold, maxW: 330 });
  }

  /** Aviso discreto da nuvem ("Salvo na nuvem", "Sem conexão") no canto de baixo, em qualquer tela. */
  private avisoDaNuvem(): void {
    const aviso = this.app.conta?.avisoAgora();
    if (!aviso) return;
    const { ctx } = this;
    ctx.setTransform(this.scale * UNIT, 0, 0, this.scale * UNIT, 0, 0);
    ctx.globalAlpha = 1;
    const erro = this.app.conta!.estadoNuvem === "sem-conexao" || this.app.conta!.estadoNuvem === "erro";
    text(ctx, aviso, W - 4, H - 10, { align: "right", color: erro ? C.coral : C.lime });
  }

  /** Telas de conta: Entrar, Criar conta, Esqueci a senha, Nova senha, Conta e o conflito de save. */
  private contaScreen(): void {
    const { ctx } = this;
    const c = this.app.conta!;
    this.fundoDaTelaInicial();
    const titulos: Record<string, string> = {
      entrar: "ENTRAR", criar: "CRIAR CONTA", esqueci: "ESQUECI A SENHA", novaSenha: "SENHA NOVA", apelido: "APELIDO", conta: "CONTA", conflito: "SAVES DIFERENTES",
      carregando: "CARDS OF THE HERO", indisponivel: "CARDS OF THE HERO", primeiroLogin: "PROGRESSO DESTE APARELHO",
    };
    // No portão (login obrigatório) a tela de login leva o nome do jogo; as outras telas de conta mantêm o título delas.
    const portao = c.bloqueado && (c.tela === "entrar" || c.tela === "criar" || c.tela === "esqueci");
    if (portao) {
      tituloEmFonte(ctx, "CARDS OF THE HERO", W / 2, 3, { size: 16, align: "center", color: C.gold });
      if (c.tela !== "criar") text(ctx, titulos[c.tela]!, W / 2, 21, { align: "center", color: C.mist });
    } else tituloEmFonte(ctx, titulos[c.tela]!, W / 2, 8, { size: 16, align: "center", color: C.gold });
    if (c.tela === "carregando") {
      text(ctx, "Verificando sua sessão...", W / 2, 120, { align: "center", color: C.mist });
      return;
    }
    if (c.tela === "indisponivel") {
      text(ctx, "Servidor indisponível, tente novamente em instantes", W / 2, 90, { align: "center", color: C.coral, maxW: W - 20 });
      text(ctx, "Verifique sua conexão com a internet.", W / 2, 104, { align: "center", color: C.mist, maxW: W - 20 });
    }
    if (c.tela === "primeiroLogin") {
      ["Encontramos progresso salvo só neste navegador.", "Quer enviá-lo para a sua conta?", "Nada será apagado sem a sua confirmação."].forEach((linha, i) =>
        text(ctx, linha, W / 2, 40 + i * 12, { align: "center", color: i === 2 ? C.mist : C.snow, maxW: W - 20 }));
    }
    const l = c.layout;
    c.campos.forEach((campo, i) => {
      const r = l.campos[i]!;
      text(ctx, campo.rotulo, r.x, r.y - 11, { color: C.mist, maxW: r.w });
      outlined(ctx, r.x, r.y, r.w, r.h, C.ink);
      if (c.campoFocado(i)) strokeRect(ctx, r.x, r.y, r.w, r.h, C.gold);
      // Texto comprido rola na horizontal para o cursor continuar à vista.
      const medir = (t: string) => larguraMista(ctx, t, 8, false);
      c.medirTexto = medir;
      const { inicio, texto: visivel } = c.trechoVisivel(campo, r.w, medir);
      text(ctx, visivel, r.x + 4, r.y + 4, { color: C.snow, shadow: false });
      if (c.campoFocado(i) && Math.floor(this.app.time / 400) % 2 === 0) {
        const mostrado = campo.senha ? "*".repeat(campo.valor.length) : campo.valor;
        const cx = r.x + 4 + medir(mostrado.slice(inicio, Math.max(inicio, campo.cursor)));
        rect(ctx, cx, r.y + 3, 0.5, r.h - 6, C.snow);
      }
    });
    if (l.links && l.aceite) {
      outlined(ctx, l.aceite.x, l.aceite.y, l.aceite.w, l.aceite.h, C.ink);
      if (c.aceite) rect(ctx, l.aceite.x + 3, l.aceite.y + 3, l.aceite.w - 6, l.aceite.h - 6, C.gold);
      if (c.aceiteFocado) strokeRect(ctx, l.aceite.x - 1, l.aceite.y - 1, l.aceite.w + 2, l.aceite.h + 2, C.gold);
      text(ctx, "Li e aceito os", l.aceite.x + 18, l.aceite.y + 2, { color: C.snow });
      const link = (r: Rect, rotulo: string) => {
        text(ctx, rotulo, r.x, r.y, { color: C.sky, maxW: r.w });
        rect(ctx, r.x, r.y + 10, Math.min(r.w, measurer(ctx, 8, false)(rotulo)), 1, C.sky);
      };
      link(l.links.termos, "Termos de Uso");
      link(l.links.privacidade, "Política de Privacidade");
    }
    if (l.textoDePrivacidade && l.aceite) {
      TEXTO_DE_PRIVACIDADE.forEach((linha, i) => text(ctx, linha, l.textoDePrivacidade!.x, l.textoDePrivacidade!.y + i * 10, { color: C.mist, maxW: l.textoDePrivacidade!.w }));
      outlined(ctx, l.aceite.x, l.aceite.y, l.aceite.w, l.aceite.h, C.ink);
      if (c.aceite) rect(ctx, l.aceite.x + 3, l.aceite.y + 3, l.aceite.w - 6, l.aceite.h - 6, C.gold);
      if (c.aceiteFocado) strokeRect(ctx, l.aceite.x - 1, l.aceite.y - 1, l.aceite.w + 2, l.aceite.h + 2, C.gold);
      text(ctx, "Li e aceito a privacidade", l.aceite.x + 18, l.aceite.y + 2, { color: C.snow });
    }
    if (c.tela === "conta") {
      text(ctx, `Apelido: ${c.usuario?.apelido ?? "(não definido)"}`, 130, 36, { color: C.gold });
      text(ctx, `E-mail: ${c.usuario?.email ?? ""}`, 130, 46, { color: C.snow, maxW: 220 });
      const estados: Record<string, string> = { inativo: "Nuvem: desligada", salvando: "Nuvem: salvando...", salvo: "Nuvem: salvo", "sem-conexao": "Nuvem: sem conexão", erro: "Nuvem: erro ao salvar", conflito: "Nuvem: conflito" };
      text(ctx, estados[c.estadoNuvem]!, 130, 56, { color: c.estadoNuvem === "salvo" ? C.lime : C.mist });
    }
    if (c.tela === "conflito" && c.conflito) {
      text(ctx, "O save deste aparelho e o da nuvem são diferentes.", W / 2, 30, { align: "center", color: C.snow, maxW: W - 20 });
      const coluna = (x: number, titulo: string, d: { atualizadoEm: string | null; nivelOficina: number | null; temRun: boolean }) => {
        text(ctx, titulo, x, 44, { color: C.gold, bold: true });
        text(ctx, `Data: ${formatarData(d.atualizadoEm)}`, x, 56, { color: C.snow });
        text(ctx, `Santuário do Herói: nível ${d.nivelOficina ?? "?"}`, x, 66, { color: C.snow });
        text(ctx, d.temRun ? "Com run em andamento" : "Sem run em andamento", x, 76, { color: C.mist });
      };
      coluna(40, "ESTE APARELHO", c.conflito.local);
      coluna(250, "NUVEM", c.conflito.nuvem);
      text(ctx, "Escolha qual manter. O outro será substituído.", W / 2, 96, { align: "center", color: C.coral, maxW: W - 20 });
    }
    c.botoes.forEach((b, i) => {
      this.button(l.botoes[i]!, b.label, c.ocupado ? "off" : c.hoverBotao === i ? "hover" : "normal");
      if (c.botaoFocado === i) strokeRect(ctx, l.botoes[i]!.x - 1, l.botoes[i]!.y - 1, l.botoes[i]!.w + 2, l.botoes[i]!.h + 2, C.gold);
    });
    const y = l.linhasY;
    if (c.tela === "entrar" && c.googleAtivo) text(ctx, "Ao entrar com o Google você aceita a privacidade e os termos", W / 2, y + 12, { align: "center", color: C.mist, maxW: W - 16 });
    if (c.ocupado) text(ctx, "Aguarde...", W / 2, y, { align: "center", color: C.mist });
    else if (c.mensagem) text(ctx, c.mensagem.texto, W / 2, y, { align: "center", color: c.mensagem.tipo === "erro" ? C.coral : C.lime, maxW: W - 16 });
  }

  /** Marcos de desbloqueio: nome, estado, o que falta e a recompensa. */
  private unlocksScreen(): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    rect(ctx, 0, 0, W, H, C.sky1);
    tituloEmFonte(ctx, "FEITOS DO HERÓI", 16, 6, { size: 12, color: C.gold });
    if (app.feitosDeOndeVeio === "select") this.seletorDeFeitos([feitosSeletorTelaRect(0), feitosSeletorTelaRect(1)], 1);
    this.button(BACK_BUTTON, "Voltar (Esc)", app.hoverBack ? "hover" : "normal");
    this.rolavel(LIST_VIEW, content.unlocks.length * LIST_ROW_H, app.listScroll, () => content.unlocks.forEach((u, i) => {
      const r = unlockRowRect(i, app.listScroll);
      const done = profile.unlocked.includes(u.id);
      outlined(ctx, r.x, r.y, r.w, r.h, done ? C.night : C.ink);
      if (app.hoverUnlock === i) strokeRect(ctx, r.x, r.y, r.w, r.h, C.gold);
      text(ctx, u.name, r.x + 6, r.y + 3, { color: done ? C.gold : C.snow, maxW: 290 });
      const progress = unlockProgress(profile, u);
      text(ctx, done ? "CONCLUÍDO" : progress ? `${progress}` : "EM ABERTO", r.x + r.w - 6, r.y + 3, {
        align: "right", color: done ? C.lime : C.mist,
      });
      if (u.reward.type === "card") this.recompensaDeCartas(u.reward.ids, r);
      else text(ctx, `${u.reward.type === "event" ? "" : "Recompensa: "}${unlockRewardText(content, u.reward)}`, r.x + 6, r.y + 14, { color: C.mist, maxW: r.w - 12 });
    }));
    this.dicaDaCartaDoMarco();
    this.infoAt(244, W / 2);
  }

  /** Rosto do herói (ou, sem arte, a inicial na cor da classe) num quadro de `lado` unidades, em (x, y). */
  private rostoNoQuadro(id: string, x: number, y: number, lado: number): void {
    const { ctx, app } = this;
    rect(ctx, x - 1, y - 1, lado + 2, lado + 2, C.gold);
    rect(ctx, x, y, lado, lado, C.night);
    const ret = this.retratos.get(id);
    if (ret?.temRostoDeCombate) {
      const esc = Math.max(1, Math.floor((lado * UNIT) / ret.rostoDeCombate.largura));
      const l = (ret.rostoDeCombate.largura * esc) / UNIT;
      ret.desenharRostoDeCombate(ctx, "neutro", x + Math.floor((lado - l) / 2), y + Math.floor((lado - l) / 2), esc, UNIT);
    } else {
      const cor = app.content.characters[id]?.cor ?? C.slate;
      rect(ctx, x + 4, y + 4, lado - 8, lado - 8, cor);
      text(ctx, (app.content.characters[id]?.name ?? "?").charAt(0).toUpperCase(), x + lado / 2, y + lado / 2 - 8, { size: 16, bold: true, align: "center", color: C.ink, shadow: false });
    }
  }

  /** A fala antes do chefe: caixa embaixo (a HUD continua visível por baixo), com o rosto de quem fala. */
  private caixaDeFala(): void {
    const { ctx, app } = this;
    const f = app.falas;
    if (!f || app.mode !== null) return;
    const [quem, linha] = f.linhas[f.indice]!;
    ctx.fillStyle = "rgba(10,12,24,0.45)";
    ctx.fillRect(0, 0, W, H);
    const B = FALA_BOX;
    outlined(ctx, B.x, B.y, B.w, B.h, C.night);
    strokeRect(ctx, B.x, B.y, B.w, B.h, C.gold);
    const lado = 56, px = B.x + 8, py = B.y + 10;
    const heroi = quem === "heroi";
    const nome = heroi ? (app.lore.herois[f.heroi]?.nome ?? app.content.characters[f.heroi]?.name ?? "") : f.chefeNome;
    if (heroi) this.rostoNoQuadro(f.heroi, px, py, lado);
    else if (!this.recorteDoChefe(f.chefe, px, py, lado)) {
      rect(ctx, px - 1, py - 1, lado + 2, lado + 2, C.coral);
      rect(ctx, px, py, lado, lado, C.ink);
      text(ctx, nome.charAt(0).toUpperCase(), px + lado / 2, py + lado / 2 - 12, { size: 24, bold: true, align: "center", color: C.coral, shadow: false });
    }
    text(ctx, nome, px + lado / 2, py + lado + 4, { align: "center", bold: true, color: heroi ? C.gold : C.coral, maxW: lado + 8 });
    const tx = px + lado + 12, tw = B.x + B.w - tx - 10;
    wrapLines(measurer(ctx, 8, false), linha, tw, 5).forEach((l, k) => text(ctx, l, tx, B.y + 22 + k * 11, { color: C.snow }));
    text(ctx, `${f.indice + 1}/${f.linhas.length}`, tx, B.y + 6, { color: C.slate });
    this.button(FALA_PULAR, "Pular", app.hoverPular ? "hover" : "normal");
    text(ctx, f.indice + 1 >= f.linhas.length ? "Clique ou Enter para lutar" : "Clique ou Enter para continuar", B.x + B.w - 10, B.y + B.h - 12, { align: "right", color: C.mist });
  }

  /** Recorte da cabeça e do tronco do chefe (o sprite dele, ao vivo) num quadro de `lado` unidades; false se ele ainda não tem arte carregada. */
  private recorteDoChefe(chefe: string, x: number, y: number, lado: number): boolean {
    const { ctx } = this;
    const en = this.app.game.view.enemies.find((e) => e.defId === chefe);
    const arte = SPRITES_INIMIGOS[chefe];
    const anim = en ? this.inimigoAnims.get(en.uid) : undefined;
    if (!en || !arte || !anim) return false;
    rect(ctx, x - 1, y - 1, lado + 2, lado + 2, C.coral);
    rect(ctx, x, y, lado, lado, C.ink);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, lado, lado);
    ctx.clip();
    const parte = 0.55; // a parte de cima do corpo
    const esc = (lado * UNIT) / (arte.altura * parte);
    const pes = y + (arte.altura * esc) / UNIT;
    anim.desenhar(ctx, x + lado / 2, pes, esc, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale, ...(arte.espelhar ? { espelhar: true } : {}) });
    ctx.restore();
    return true;
  }

  /** Epílogo depois de vencer o dragão: o texto do herói e, em seguida, a linha final. */
  private epilogoScreen(): void {
    const { ctx, app } = this;
    const e = app.epilogo;
    rect(ctx, 0, 0, W, H, C.ink);
    const cenario = this.sprites.get(caminhoDoCenario(3, "chefe", 1)); // o cume do dragão, escurecido
    if (cenario) {
      const suave = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(cenario, 0, 0, W, H);
      ctx.imageSmoothingEnabled = suave;
      rect(ctx, 0, 0, W, H, "rgba(6,7,16,0.6)");
      this.vinheta();
    }
    if (!e) return;
    const p = e.passos[e.indice]!;
    if (p.destaque) {
      wrapLines(measurer(ctx, 12, true), p.texto, 380, 4).forEach((l, k, a) => text(ctx, l, W / 2, 110 - ((a.length - 1) * 16) / 2 + k * 16, { size: 12, bold: true, align: "center", color: C.gold }));
    } else {
      const id = app.run.character;
      this.rostoNoQuadro(id, W / 2 - 28, 28, 56);
      tituloEmFonte(ctx, "EPÍLOGO", W / 2, 10, { size: 12, align: "center", color: C.mist });
      tituloEmFonte(ctx, p.titulo, W / 2, 92, { size: 12, align: "center", color: C.gold, maxW: 400 });
      wrapLines(measurer(ctx, 8, false), p.texto, 340, 7).forEach((l, k) => text(ctx, l, W / 2, 116 + k * 12, { align: "center", color: C.snow }));
    }
    text(ctx, "Clique ou Enter para continuar", W / 2, 248, { align: "center", color: C.slate });
  }

  /** Diário: aba Heróis (frase e epílogos vistos) e aba Bestiário (monstros derrotados e vitórias). */
  private diarioScreen(): void {
    const { ctx, app } = this;
    rect(ctx, 0, 0, W, H, C.sky1);
    tituloEmFonte(ctx, "DIÁRIO", 16, 6, { size: 12, color: C.gold });
    this.button(BACK_BUTTON, "Voltar (Esc)", app.hoverBack ? "hover" : "normal");
    ["Heróis", "Bestiário"].forEach((nome, i) => this.button(DIARIO_ABAS[i]!, nome, app.diarioAba === i ? "active" : "normal"));
    const V = DIARIO_VIEW;
    const plain = measurer(ctx, 8, false);
    if (app.diarioAba === 0) {
      const herois = app.heroisDoDiario;
      this.rolavel(V, herois.length * DIARIO_HEROI_H, app.listScroll, () => herois.forEach((h, i) => {
        const y = V.y + i * DIARIO_HEROI_H - app.listScroll;
        outlined(ctx, V.x, y, V.w, DIARIO_HEROI_H - 2, C.night);
        text(ctx, `${h.nome}`, V.x + 6, y + 3, { bold: true, color: C.gold, maxW: 300 });
        text(ctx, h.classe, V.x + V.w - 6, y + 3, { align: "right", color: C.mist });
        wrapLines(plain, `"${h.frase}"`, V.w - 14, 2).forEach((l, k) => text(ctx, l, V.x + 6, y + 14 + k * 9, { color: C.snow }));
        text(ctx, h.vistoEm.length > 0 ? `Visto em: ${h.vistoEm.join(", ")}` : "Visto em: ainda não encontrado", V.x + 6, y + 34, { color: h.vistoEm.length > 0 ? C.ice : C.slate, maxW: V.w - 14 });
        const vistos = h.epilogos;
        if (vistos.length === 0) text(ctx, "Epílogo: ainda não visto", V.x + 6, y + 45, { color: C.slate });
        else {
          text(ctx, `Epílogos vistos: ${vistos.map((e) => `cap. ${e.capitulo}`).join(", ")}`, V.x + 6, y + 45, { color: C.lime });
          wrapLines(plain, vistos[vistos.length - 1]!.texto, V.w - 14, 2).forEach((l, k) => text(ctx, l, V.x + 6, y + 55 + k * 9, { color: C.mist }));
        }
      }));
    } else {
      const lista = app.bestiario;
      if (lista.length === 0) text(ctx, "Nenhum monstro derrotado ainda. Vença uma luta para registrá-lo aqui.", W / 2, 110, { align: "center", color: C.mist, maxW: W - 40 });
      this.rolavel(V, lista.length * DIARIO_BICHO_H, app.listScroll, () => lista.forEach((m, i) => {
        const y = V.y + i * DIARIO_BICHO_H - app.listScroll;
        outlined(ctx, V.x, y, V.w, DIARIO_BICHO_H - 2, C.night);
        text(ctx, m.nome, V.x + 6, y + 3, { color: C.snow, maxW: 250 });
        text(ctx, `Ato ${m.ato}`, V.x + 280, y + 3, { color: C.mist });
        text(ctx, `Vitórias: ${m.vitorias}`, V.x + V.w - 6, y + 3, { align: "right", color: C.gold });
      }));
    }
    this.infoAt(246, W / 2);
  }

  /** Cartas da recompensa de um marco (só as do desenho atual): o retângulo de cada uma, para a dica ao passar o mouse. */
  private cartasDoMarco: { id: string; rect: Rect }[] = [];

  /** "Recompensa: carta: [■] Nome (Personagem), ..." com o quadradinho na cor do personagem (cinza para carta incolor). */
  private recompensaDeCartas(ids: string[], r: Rect): void {
    const { ctx, app } = this;
    const medir = measurer(ctx, 8, false);
    const y = r.y + 14;
    let x = r.x + 6;
    const rotulo = ids.length > 1 ? "Recompensa: cartas: " : "Recompensa: carta: ";
    text(ctx, rotulo, x, y, { color: C.mist });
    x += Math.ceil(medir(rotulo));
    ids.forEach((id, k) => {
      const def = app.content.cards[id];
      const dono = def?.character ? app.content.characters[def.character] : undefined;
      const nome = `${def?.name ?? id}${dono ? ` (${dono.name})` : ""}${k < ids.length - 1 ? "," : ""}`;
      const w = Math.ceil(medir(nome));
      rect(ctx, x, y + 1, 5, 5, dono?.cor ?? C.slate);
      text(ctx, nome, x + 8, y, { color: C.snow });
      this.cartasDoMarco.push({ id, rect: { x, y: y - 1, w: w + 9, h: 10 } });
      x += w + 12;
    });
  }

  /** Dica da carta da recompensa sob o mouse: nome, personagem e o texto da carta. */
  private dicaDaCartaDoMarco(): void {
    const { ctx, app } = this;
    const { x, y } = app.pointer;
    const hot = inside(LIST_VIEW, x, y) ? this.cartasDoMarco.find((c) => inside(c.rect, x, y)) : undefined;
    this.cartasDoMarco = [];
    if (!hot) return;
    const def = app.content.cards[hot.id]!;
    const dono = def.character ? app.content.characters[def.character] : undefined;
    const cor = dono?.cor ?? C.gold;
    const bold = measurer(ctx, 8, true), plain = measurer(ctx, 8, false);
    const titulo = `${def.name}${dono ? ` (${dono.name})` : ""} - custo ${def.cost}`;
    const corpo = wrapLines(plain, app.textoDaCarta(def), 150, 5);
    const w = Math.ceil(Math.max(bold(titulo), ...corpo.map((l) => plain(l)))) + 10, h = 8 + 9 * (1 + corpo.length) + 2;
    const box = placeTooltip(hot.rect, { w, h }, []);
    rect(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, cor);
    rect(ctx, box.x, box.y, box.w, box.h, C.ink);
    text(ctx, titulo, box.x + 5, box.y + 4, { bold: true, color: cor });
    corpo.forEach((l, k) => text(ctx, l, box.x + 5, box.y + 4 + 9 * (k + 1), { color: C.snow }));
  }

  /** A página do herói: retratos no alto, o herói grande à esquerda e, à direita, o painel de bronze com as abas Baralho, Talentos e Feitos. */
  private selectScreen(): void {
    const { ctx, app } = this;
    this.fundoDaTelaInicial();
    const chars = app.characters;
    chars.forEach((c, i) => this.retratoDaFaixa(c, i, i === app.selected, app.hoverCharacter === i));
    const ch = chars[app.selected];
    if (ch) {
      this.animarHeroiDeTela(ch.id);
      const livre = personagemLiberado(app.content, app.profile, ch.id);
      this.heroiGrande(ch.id, 82, 229, 172, !livre);
      if (!livre) this.cadeado(82, 150);
      this.painelDoHeroi(ch);
    }
    this.rodapeDaSelecao(ch);
    this.dicaDaSelecao(ch);
    if (app.cartaAmpliada) this.cartaGrande(app.cartaAmpliada);
    if (app.notice) {
      // O aviso quebra em linhas (até 3) na coluna do herói, encostado nos botões de baixo.
      const avisos = wrapLines(measurer(ctx, 8, false), app.notice, 146, 3);
      avisos.forEach((l, k) => text(ctx, l, 8, 241 - (avisos.length - k) * 13, { color: C.gold }));
    }
  }

  /** O herói do título e das páginas: o sprite "parado" animado (escala inteira em pixels de tela, pés no chão) ou, sem sprite, o card de seleção. */
  private heroiGrande(id: string, cx: number, pes: number, altMax: number, silhueta = false, real: boolean | number = false): void {
    const { ctx } = this;
    ctx.fillStyle = "rgba(8,10,24,0.42)";
    ctx.beginPath();
    ctx.ellipse(cx, pes - 0.5, 30, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    if (silhueta) (ctx as unknown as { filter: string }).filter = "brightness(0) opacity(0.78)";
    const s = this.heroiDeTela(id);
    if (s) {
      // Todos os heróis com a mesma altura na tela: a escala (inteira, em pixels de tela por pixel da arte) sai da altura visível do desenho.
      const vis = ALTURA_VISIVEL_HEROI[this.app.content.characters[id]?.spriteAnimado ?? ""] ?? s.def.ancora.y - 8;
      const k = Math.max(1, Math.min(Math.floor((altMax * UNIT * this.scale) / vis), Math.round((ALTURA_HEROI_TELA * UNIT * this.scale) / vis)));
      const escala = real ? this.escalaDoHeroi() * (real === true ? 1 : real) : k / this.scale;
      this.sombraNaCapa(id, s, cx, pes, escala, { nivel: 0, tempoMs: this.app.time }); // fora do combate: fumaça pequena
      const runas = this.runasDaVez(id, s, this.laminaDeTela, cx, pes, escala, { n: RUNAS_FORA_DO_COMBATE, sobrecarga: false, tempoMs: this.app.time }); // fora do combate: 3 runas
      this.desenharRunasDoHeroi(runas, false);
      s.desenhar(ctx, cx, pes, escala, { pixelsPorUnidade: UNIT, escalaLivre: true, pixelFisico: this.scale });
      this.desenharRunasDoHeroi(runas, true);
      this.luaNaMao(id, s, cx, pes, escala, { fase: FASE_FORA_DO_COMBATE, tempoMs: this.app.time }); // fora do combate: lua cheia
    } else {
      const ret = this.retratos.get(id);
      if (ret) {
        const w = (ret.card.largura * ret.escalaDoCard) / UNIT, h = (ret.card.altura * ret.escalaDoCard) / UNIT;
        ret.desenharCard(ctx, Math.round(cx - w / 2), Math.round(pes - h), ret.escalaDoCard, UNIT);
      } else if (!silhueta) {
        const cor = this.app.content.characters[id]?.cor ?? C.slate;
        rect(ctx, cx - 24, pes - 70, 48, 70, cor);
        text(ctx, (this.app.content.characters[id]?.name ?? "?").charAt(0).toUpperCase(), cx, pes - 46, { size: 24, bold: true, align: "center", color: C.ink, shadow: false });
      }
    }
    ctx.restore();
  }

  /** O sprite animado do herói para as telas de título e de seleção (carrega na primeira vez; null enquanto não chega ou se não tem). */
  private heroiDeTela(id: string): SpriteAnimado | null {
    const url = caminhosDoSprite(this.app.content.characters[id]?.spriteAnimado)?.folha;
    if (!url) return null;
    const pronto = this.heroisDeTela.get(url);
    if (pronto) return pronto;
    if (!this.heroisDeTelaPedidos.has(url)) {
      this.heroisDeTelaPedidos.add(url);
      this.carregarSpriteDoHeroi(url).then((s) => { s.tocar("parado"); this.heroisDeTela.set(url, s); })
        .catch((e) => console.warn(`Sprite do herói indisponível: ${e instanceof Error ? e.message : String(e)}`));
    }
    return null;
  }

  /** Anda a animação do herói das telas de fora do combate (o tempo é o do relógio da tela). */
  private animarHeroiDeTela(id: string): void {
    const s = this.heroiDeTela(id);
    const dt = this.heroiTelaT === null ? 0 : this.app.time - this.heroiTelaT;
    this.heroiTelaT = this.app.time;
    if (s && !this.app.opcoes.reduzirMovimento) s.atualizar(Math.max(0, Math.min(100, dt)));
  }

  /** Um quadrado da faixa de retratos: o rosto em moldura de bronze; dourado se selecionado; bloqueado vira silhueta com cadeado. */
  private retratoDaFaixa(ch: CharacterDef, i: number, selecionado: boolean, hover: boolean): void {
    const { ctx, app } = this;
    const r = characterTileRect(i);
    const locked = !personagemLiberado(app.content, app.profile, ch.id);
    rect(ctx, r.x, r.y, r.w, r.h, hover && !selecionado ? C.dusk : C.night);
    const ret = this.retratos.get(ch.id);
    if (ret?.temRostoDeCombate) {
      const lado = (ret.rostoDeCombate.largura * 2) / UNIT;
      ret.desenharRostoDeCombate(ctx, "neutro", r.x + Math.floor((r.w - lado) / 2), r.y + Math.floor((r.h - lado) / 2), 2, UNIT);
    } else if (ret && ret.tamanhosDeIcone.includes("48")) {
      this.iconeDe(ch.id, "48", r.x + Math.floor((r.w - 24) / 2), r.y + Math.floor((r.h - 24) / 2));
    } else {
      rect(ctx, r.x + 8, r.y + 8, r.w - 16, r.h - 16, ch.cor ?? C.slate);
      text(ctx, ch.name.charAt(0).toUpperCase(), r.x + r.w / 2, r.y + r.h / 2 - 8, { size: 16, bold: true, align: "center", color: C.ink, shadow: false });
    }
    if (locked) {
      rect(ctx, r.x, r.y, r.w, r.h, "rgba(10,12,26,0.93)"); // a silhueta: só o contorno escuro do rosto
      this.cadeado(r.x + r.w / 2, r.y + 8);
      // O marco que libera o herói, direto no retrato (em até 3 linhas curtas).
      const marco = app.content.unlocks.find((u) => u.reward.type === "character" && u.reward.ids.includes(ch.id));
      const linhas = wrapLines(measurer(ctx, 8, false), marco?.curta ?? marco?.description ?? "", r.w - 2, 4);
      linhas.forEach((l, k) => text(ctx, l, r.x + r.w / 2, r.y + 15 + k * 8, { align: "center", color: C.mist, shadow: false }));
    }
    if (!this.hud.desenhar(ctx, "retrato_moldura", r.x - 2, r.y - 2, r.w + 4, r.h + 4)) strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, "#a9791f");
    if (selecionado) {
      strokeRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, C.gold);
      strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, C.gold);
    } else if (hover) strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, locked ? C.slate : C.mist);
  }

  /** Cadeado em pixel art simples, centrado em (cx, cy). */
  private cadeado(cx: number, cy: number): void {
    const { ctx } = this;
    rect(ctx, cx - 5, cy - 8, 10, 3, C.mist); // arco
    rect(ctx, cx - 5, cy - 8, 2, 7, C.mist);
    rect(ctx, cx + 3, cy - 8, 2, 7, C.mist);
    rect(ctx, cx - 7, cy - 2, 14, 10, C.gold); // corpo
    rect(ctx, cx - 1, cy + 1, 2, 4, C.ink); // fechadura
  }

  /** Losango cheio ou só o contorno, centrado em (cx, cy), de raio `r`. */
  private diamante(cx: number, cy: number, r: number, cheio: boolean): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath();
    ctx.fillStyle = cheio ? C.gold : C.dusk;
    ctx.fill();
    ctx.strokeStyle = cheio ? C.gold : C.slate;
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  /** Desenha um ícone de pixel art (`#` = pixel pintado) com células de `k` unidades, canto de cima à esquerda em (x, y). */
  private pixelArt(linhas: readonly string[], x: number, y: number, k: number, cor: string): void {
    linhas.forEach((l, r) => [...l].forEach((c, q) => { if (c === "#") rect(this.ctx, x + q * k, y + r * k, k, k, cor); }));
  }

  /**
   * O painel à direita, na moldura nova dos painéis: o nome da classe em destaque, "Nome, título", as abas, a linha de atributos (vida, energia,
   * relíquia e dificuldade), a mecânica (duas ou três linhas, sem cortar) e o conteúdo da aba (o baralho inicial em cartas reais, ou os feitos).
   */
  private painelDoHeroi(ch: CharacterDef): void {
    const { ctx, app } = this;
    const { content } = app;
    const P = SELECT_DETAIL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h)) this.painel(P.x, P.y, P.w, P.h, C.night);
    const L = P.x + SELECT_PAD, R = P.x + P.w - SELECT_PAD; // a área de dentro da moldura nova
    const locked = !personagemLiberado(content, app.profile, ch.id);
    // Faixa com o nome da classe e, na mesma fileira à direita dela, "Nome, título" (da lore), sempre inteiro.
    const nome = ch.name;
    const larguraNome = Math.min(R - L, Math.ceil(measurer(ctx, 12, true)(nome)) + 24);
    const faixa = { x: L, y: P.y + SELECT_PAD, w: larguraNome, h: 16 };
    rect(ctx, faixa.x, faixa.y, faixa.w, faixa.h, locked ? C.dusk : "#5b1f2c");
    strokeRect(ctx, faixa.x, faixa.y, faixa.w, faixa.h, locked ? C.slate : C.gold);
    tituloEmFonte(ctx, nome, faixa.x + faixa.w / 2, faixa.y + 0.5, { size: 12, align: "center", color: locked ? C.mist : C.gold, maxW: faixa.w - 6 });
    const lore = locked ? "" : nomeDoHeroi(app.lore, ch.id);
    const loreX = faixa.x + faixa.w + 8;
    if (lore) this.textoQueCabe(lore, loreX, faixa.y + 4, { maxW: R - loreX, px: 7.2, min: 5.5, bold: true, color: C.snow });
    if (locked) {
      this.painelBloqueadoDaSelecao(ch);
      return;
    }
    // Abas.
    const nomes = ["Baralho", "Talentos", "Feitos", "Santuário"];
    nomes.forEach((n, t) => {
      const r = selectTabRect(t);
      const sel = app.heroTab === t;
      rect(ctx, r.x, r.y, r.w, r.h, sel ? C.teal : C.ink);
      strokeRect(ctx, r.x, r.y, r.w, r.h, sel ? C.gold : "#a9791f");
      text(ctx, n, r.x + r.w / 2, r.y + 1.5, { align: "center", color: sel ? C.gold : C.snow, maxW: r.w - 4, shadow: false });
    });
    // Atributos: vida, energia, relíquia inicial (dica completa ao passar o mouse ou tocar) e dificuldade.
    const ay = P.y + 50, x0 = L;
    this.pixelArt(["..#.#..", ".#####.", ".#####.", "..###..", "...#..."], x0, ay + 3, 1.5, C.rose);
    text(ctx, `${ch.maxHp}`, x0 + 14, ay + 1.5, { color: C.lime });
    rect(ctx, x0 + 38, ay + 1, 1, 12, C.slate);
    this.pixelArt(["...##", "..##.", ".##..", "#####", "..##.", ".##..", ".#..."], x0 + 43, ay + 2, 1.5, C.gold);
    text(ctx, `${ch.maxEnergy}`, x0 + 55, ay + 1.5, { color: C.gold });
    rect(ctx, x0 + 68, ay + 1, 1, 12, C.slate);
    const relic = ch.startingRelic ? content.relics[ch.startingRelic] : undefined;
    const fimDoNome = R - 46;
    if (relic) {
      this.relicChip({ x: x0 + 74, y: ay - 1, w: 16, h: 16 }, relic, app.hoverDica === "relic");
      const nomeRel = wrapLines(measurer(ctx, 8, false), relic.name, fimDoNome - (x0 + 94) - 2, 1);
      nomeRel.forEach((l) => text(ctx, l, x0 + 94, ay + 1.5, { color: C.snow }));
    }
    rect(ctx, fimDoNome + 2, ay + 1, 1, 12, C.slate);
    for (let d = 0; d < 3; d++) this.diamante(R - 38 + d * 13, ay + 7, 5, d < (ch.dificuldade ?? 1));
    // Mecânica: inteira, em até três linhas (a dica repete o texto).
    if (ch.description) wrapLines(measurer(ctx, 8, false), ch.description, R - L, 3).forEach((l, k) => text(ctx, l, L, P.y + 67 + k * 11, { color: C.mist, shadow: false }));
    // Conteúdo da aba.
    const D = SELECT_DECK;
    rect(ctx, D.x - 1, D.y - 1, D.w + 2, D.h + 2, "#a9791f");
    rect(ctx, D.x, D.y, D.w, D.h, C.ink);
    const titulo = app.heroTab === 2 ? "Feitos" : "Baralho inicial";
    const tw = Math.ceil(measurer(ctx, 8, true)(titulo)) + 16;
    rect(ctx, D.x + D.w / 2 - tw / 2, D.y - 7, tw, 13, C.teal);
    strokeRect(ctx, D.x + D.w / 2 - tw / 2, D.y - 7, tw, 13, C.gold);
    text(ctx, titulo, D.x + D.w / 2, D.y - 5.5, { align: "center", bold: true, color: C.gold, shadow: false });
    if (app.heroTab === 2) this.feitosDoHeroi(ch);
    else this.baralhoInicial(ch);
  }

  /** Painel de um herói bloqueado: o que falta para liberar. */
  private painelBloqueadoDaSelecao(ch: CharacterDef): void {
    const { ctx, app } = this;
    const P = SELECT_DETAIL;
    const D = SELECT_DECK;
    tituloEmFonte(ctx, "BLOQUEADO", P.x + SELECT_PAD, P.y + SELECT_PAD + 20, { size: 12, color: C.mist });
    const why = app.content.unlocks.find((u) => u.reward.type !== "ascension" && u.reward.ids.includes(ch.id));
    wrapLines(measurer(ctx, 8, false), why?.description ?? "", P.w - 2 * SELECT_PAD, 5).forEach((l, k) => text(ctx, l, P.x + SELECT_PAD, P.y + SELECT_PAD + 38 + k * 11, { color: C.mist }));
    rect(ctx, D.x, D.y + 24, D.w, D.h - 24, C.ink);
    this.cadeado(D.x + D.w / 2, D.y + 52);
  }

  /** O baralho inicial em mini-cartas de verdade (arte, nome e custo), com "x4" nas repetidas; clicar mostra a carta grande. */
  private baralhoInicial(ch: CharacterDef): void {
    const { ctx, app } = this;
    const contagem = new Map<string, number>();
    for (const id of ch.starterDeck) contagem.set(id, (contagem.get(id) ?? 0) + 1);
    const itens = [...contagem];
    itens.forEach(([id, n], i) => {
      const def = app.content.cards[id];
      if (def) this.miniCarta(def, miniCartaRect(i, itens.length), n);
    });
    void ctx;
  }

  /** Uma mini-carta: a própria carta de combate (moldura e círculo de custo novos, na cor do tipo), reduzida, com o "x4" se repetida. */
  private miniCarta(def: CardDef, r: Rect, qtd: number): void {
    const { ctx } = this;
    this.card(def, r.x, r.y, { dim: false, selected: false, escala: SELECT_CARTA_ESCALA });
    if (qtd > 1) {
      const bx = r.x + r.w - 15, by = r.y + 4;
      rect(ctx, bx, by, 14, 9, C.ink);
      strokeRect(ctx, bx, by, 14, 9, "#a9791f");
      text(ctx, `x${qtd}`, bx + 7, by + 1, { align: "center", color: C.snow, shadow: false, px: 5.8 });
    }
  }

  /** A carta do baralho inicial em tamanho grande, por cima da tela (clique ou Esc fecha). */
  private cartaGrande(id: string): void {
    const { ctx, app } = this;
    const def = app.content.cards[id];
    if (!def) return;
    ctx.fillStyle = "rgba(8,10,24,0.72)";
    ctx.fillRect(0, 0, W, H);
    const esc = 2;
    this.bigCard(def, Math.round((W - CARD_W * esc) / 2), Math.round((H - CARD_H * esc) / 2), esc, { dim: false, selected: false });
    text(ctx, "Clique para fechar", W / 2, H - 14, { align: "center", color: C.mist });
  }

  /** O seletor "Deste herói" | "Todos" (`ativo` é o aceso). */
  private seletorDeFeitos(rects: [Rect, Rect], ativo: 0 | 1): void {
    const { ctx } = this;
    (["Deste herói", "Todos"] as const).forEach((n, i) => {
      const r = rects[i]!, sel = ativo === i;
      rect(ctx, r.x, r.y, r.w, r.h, sel ? C.teal : C.ink);
      strokeRect(ctx, r.x, r.y, r.w, r.h, sel ? C.gold : "#a9791f");
      text(ctx, n, r.x + r.w / 2, r.y + (r.h - 11) / 2 + 0.5, { align: "center", color: sel ? C.gold : C.snow, maxW: r.w - 4, shadow: false });
    });
  }

  /** Aba "Feitos": o progresso do herói (nível, melhor run, vitórias, talentos) e os marcos ligados a ele. */
  private feitosDoHeroi(ch: CharacterDef): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const D = SELECT_DECK;
    const x = D.x + 8;
    this.seletorDeFeitos([feitosSeletorRect(0), feitosSeletorRect(1)], 0);
    let y = D.y + 23;
    const linha = (t: string, cor: string = C.snow) => { text(ctx, t, x, y, { color: cor, maxW: D.w - 16, shadow: false }); y += 10; };
    const p = levelProgress(content, profile.xp[ch.id] ?? 0);
    linha(app.balancedMode ? "Modo Equilibrado: sem nível" : `Nível ${p.level}${p.needed === null ? " (máximo)" : `  ${p.into}/${p.needed} XP`}`, C.gold);
    const best = profile.best[ch.id];
    linha(`Run mais longe: ${best ? `ato ${best.act}${best.won ? " (vitória)" : ""}` : "nenhuma ainda"}  ·  Vitórias: ${profile.wins[ch.id] ?? 0}`);
    const todos = talentsOf(content, ch.id);
    const comprados = todos.filter((t) => talentLevel(profile, ch.id, t.id) > 0).length;
    const pts = talentPoints(content, profile, ch.id);
    linha(`Talentos ${comprados}/${todos.length}${pts.free > 0 ? `  ·  ${pts.free} ponto${pts.free > 1 ? "s" : ""} livre${pts.free > 1 ? "s" : ""}` : ""}`, pts.free > 0 ? C.lime : C.mist);
    const marcos = content.unlocks.filter((u) => u.character === ch.id || (u.reward.type === "character" && u.reward.ids.includes(ch.id)));
    if (marcos.length === 0) linha("Sem marcos próprios ainda.", C.mist);
    for (const u of marcos.slice(0, 2)) {
      const feito = profile.unlocked.includes(u.id);
      linha(`${feito ? "✔" : "·"} ${u.name}${feito ? "" : `: ${u.curta ?? u.description}`}`, feito ? C.lime : C.mist);
    }
  }

  /** Pé da seleção: Voltar, semente (ícone e campo), Equilibrado, Ascensão (- 0 +) e Jogar. */
  private rodapeDaSelecao(ch: CharacterDef | undefined): void {
    const { ctx, app } = this;
    if (app.hasTitle) this.button(SELECT_BACK, "Voltar", app.hoverBack ? "hover" : "normal");
    // Semente: ícone e, ao lado, o campo.
    this.painel(SEED_ICON.x - 1, SEED_ICON.y - 1, SEED_ICON.w + 2, SEED_ICON.h + 2, C.night);
    this.pixelArt(["....##.", "...##..", "..###..", ".#####.", ".#####.", "..###..", "...#..."], SEED_ICON.x + 2, SEED_ICON.y + 2.5, 1.4, C.lime);
    outlined(ctx, SEED_FIELD.x, SEED_FIELD.y, SEED_FIELD.w, SEED_FIELD.h, app.seedFocus ? C.dusk : C.ink);
    if (app.seedFocus) strokeRect(ctx, SEED_FIELD.x, SEED_FIELD.y, SEED_FIELD.w, SEED_FIELD.h, C.gold);
    const pisca = app.seedFocus && Math.floor(app.time / 400) % 2 === 0 ? "_" : "";
    text(ctx, app.seedText ? `${app.seedText}${pisca}` : app.seedFocus ? pisca : "aleatória", SEED_FIELD.x + 3, SEED_FIELD.y + 1.5, {
      color: app.seedText ? C.snow : C.slate, maxW: SEED_FIELD.w - 6, shadow: false,
    });
    this.button(BALANCED_BUTTON, "Equilibrado", app.balancedMode ? "active" : "normal");
    // Ascensão.
    this.painel(ASC_BOX.x, ASC_BOX.y, ASC_BOX.w, ASC_BOX.h, C.night);
    text(ctx, "Ascensão", ASC_BOX.x + 6, ASC_BOX.y + 3.5, { color: C.snow });
    // O seletor é do herói selecionado: "escolha / máximo dele". Apagado: o - em 0, o + no máximo e tudo se o herói está bloqueado.
    const livreAsc = !!ch && personagemLiberado(app.content, app.profile, ch.id);
    const maxAsc = ch && livreAsc ? maxAscension(app.content, app.profile, ch.id) : 0;
    const botao = (r: Rect, rotulo: string, apagado: boolean) => {
      const antes = ctx.globalAlpha;
      if (apagado) ctx.globalAlpha = antes * 0.4;
      this.hud.desenhar(ctx, "botao_quadrado_normal", r.x, r.y, r.w, r.h) || outlined(ctx, r.x, r.y, r.w, r.h, C.teal);
      text(ctx, rotulo, r.x + r.w / 2, r.y + 1.5, { align: "center", color: C.snow });
      ctx.globalAlpha = antes;
    };
    botao(ASC_MINUS, "-", !livreAsc || app.ascensionChoice <= 0);
    text(ctx, `${app.ascensionChoice}/${maxAsc}`, (ASC_MINUS.x + ASC_MINUS.w + ASC_PLUS.x) / 2, ASC_BOX.y + 3.5, { align: "center", color: livreAsc ? C.gold : C.slate, bold: true });
    botao(ASC_PLUS, "+", !livreAsc || app.ascensionChoice >= maxAsc);
    const livre = !!ch && personagemLiberado(app.content, app.profile, ch.id);
    const jogar = SELECT_PLAY_BUTTON;
    const estado = !livre ? "desligado" : app.hoverPlay ? "hover" : "normal";
    if (!this.hud.desenhar(ctx, `botao_grande_${estado}`, jogar.x, jogar.y, jogar.w, jogar.h)) outlined(ctx, jogar.x, jogar.y, jogar.w, jogar.h, livre ? C.teal : C.slate);
    text(ctx, livre ? "Jogar" : "Bloqueado", jogar.x + jogar.w / 2, jogar.y + 3, { size: 12, bold: true, align: "center", color: livre ? C.gold : C.mist, maxW: jogar.w - 8 });
  }

  /** Dica de texto inteiro (relíquia ou mecânica) sob o mouse ou do último toque, e a dica do herói bloqueado sob o mouse. */
  private dicaDaSelecao(ch: CharacterDef | undefined): void {
    const { ctx, app } = this;
    if (!ch) return;
    const hoje = app.hoverDica ?? app.dicaFixa;
    let titulo = "", corpo = "", ancora: Rect | null = null;
    if (hoje === "relic" && ch.startingRelic) {
      const rel = app.content.relics[ch.startingRelic];
      if (rel) { titulo = rel.name; corpo = rel.description ?? ""; ancora = SELECT_RELIC; }
    } else if (hoje === "mecanica" && ch.description) { titulo = "Mecânica"; corpo = ch.description; ancora = SELECT_MECANICA; }
    else if (app.hoverCharacter >= 0) {
      const h = app.characters[app.hoverCharacter];
      if (h && !personagemLiberado(app.content, app.profile, h.id)) {
        titulo = `${h.name} (bloqueado)`;
        corpo = app.content.unlocks.find((u) => u.reward.type === "character" && u.reward.ids.includes(h.id))?.description ?? "";
        ancora = characterTileRect(app.hoverCharacter);
      }
    }
    if (!ancora || !corpo) return;
    const linhas = wrapLines(measurer(ctx, 8, false), corpo, 170, 7);
    const w = 182, h = 18 + linhas.length * 11;
    const box = placeTooltip(ancora, { w, h }, []);
    rect(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, C.gold);
    rect(ctx, box.x, box.y, box.w, box.h, C.ink);
    text(ctx, titulo, box.x + 6, box.y + 4, { bold: true, color: C.gold });
    linhas.forEach((l, k) => text(ctx, l, box.x + 6, box.y + 4 + 11 * (k + 1), { color: C.snow }));
  }

  /** O ícone do personagem (32 ou 48 pixels), se ele tem retratos; devolve o tamanho desenhado em unidades (ou 0). */
  private iconeDe(id: string, tamanho: "32" | "48", x: number, y: number): number {
    const ret = this.retratos.get(id);
    if (!ret || !ret.tamanhosDeIcone.includes(tamanho)) return 0;
    return ret.desenharIcone(this.ctx, tamanho, x, y, 1, UNIT).w;
  }

  /** Resumo da run que acabou: o XP que rendeu (por origem), o que entrou no perfil, e se o personagem subiu de nível. */
  private summaryScreen(): void {
    const { ctx, app } = this;
    const s = app.lastSummary;
    this.plainBackground(undefined, escolherCenario(app.run.act, "chefe", app.run.seed) ?? undefined);
    rect(ctx, 0, 0, W, H, "rgba(10,12,28,0.35)");
    this.barraDoTopoDaRun();
    if (!s) return;
    const P = RESUMO_PAINEL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h, true)) outlined(ctx, P.x, P.y, P.w, P.h, C.night);
    this.placaTitulo(RESUMO_TITULO, s.won ? "Vitória!" : "Derrota", s.won ? "ouro" : "vermelho");
    // O herói, parado (na derrota, escurecido).
    this.animarHeroiDeTela(s.character);
    ctx.save();
    if (!s.won) (ctx as unknown as { filter: string }).filter = "brightness(0.55) saturate(0.6)";
    this.heroiGrande(s.character, 148, 186, 64, false, true);
    ctx.restore();
    // As linhas de estatística (arte: linha_estatistica), com o valor à direita.
    const rows: [string, string][] = [
      ["Andar alcançado", `${s.floors}`], ["Elites", `${s.elites}`], ["Chefes", `${s.bosses}`], ["Ouro", `${app.run.gold}`],
      s.balanced ? ["XP ganho", "sem XP"] : ["XP ganho", `+${s.xp}`],
    ];
    if (s.pointsGained > 0) rows.push(["Pontos de Talento", `+${s.pointsGained}`]);
    rows.forEach(([a, b], k) => {
      const y = 90 + k * 15;
      if (!this.peca("paineis/linha_estatistica", 199, y, 160, 13.5)) outlined(ctx, 199, y, 160, 13.5, C.night);
      text(ctx, a, 208, y + 2.2, { size: 8, px: 9.5, bold: true, color: C.snow, maxW: 110 });
      text(ctx, b, 352, y + 2.2, { size: 8, px: 10, bold: true, align: "right", color: "#ffe7a8" });
    });
    // A barra de XP do herói com o nível.
    const xp = characterXp(app.profile, s.character);
    const lp = levelProgress(app.content, xp);
    const frac = lp.needed ? Math.min(1, lp.into / lp.needed) : 1;
    const bx = 171, by = 189, bw = 189, bh = 13.5;
    this.peca("paineis/linha_estatistica", 119, by, 52, bh);
    this.peca("icones/barra_xp_vazia", bx, by, bw, bh);
    const cheia = this.sprites.get("/assets/hud/telas/icones/barra_xp_cheia.png");
    if (cheia && cheia.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cheia, 0, 0, Math.max(1, Math.round(cheia.naturalWidth * frac)), cheia.naturalHeight, bx, by, bw * frac, bh);
    } else rect(ctx, bx, by, bw * frac, bh, C.gold);
    const subiu = s.levelAfter > s.levelBefore;
    text(ctx, `Nível ${s.levelAfter}`, 145, by + 2.2, { size: 8, px: 9.5, bold: true, align: "center", color: subiu ? C.lime : C.snow, maxW: 48 });
    if (subiu) text(ctx, `+${s.levelAfter - s.levelBefore}`, 364, by + 2.2, { size: 8, px: 9.5, bold: true, color: C.lime, maxW: 20 });
    this.botaoLargo(RESUMO_VOLTAR, "Voltar ao menu", app.hoverButton === "menu" ? "hover" : "normal");
    this.botaoLargo(RESUMO_NOVA, "Nova run", app.hoverButton === "newrun" ? "hover" : "normal");
    // Avisos extras (feitos, relíquia nova, Santuário, teto de XP, pontos de talento) numa linha embaixo do painel.
    const extras: string[] = [];
    if (s.xpCapped) extras.push("O XP máximo para essa ascensão foi alcançado");
    const unlocked = app.lastUnlocked.map((u) => u.name);
    if (unlocked.length > 0) extras.push(`Feito: ${unlocked.join(", ")}`);
    const novas = novasReliquias(app.content, app.lastUnlocked);
    if (novas.length > 0) extras.push(`Nova relíquia: ${novas.join(", ")}`);
    if (app.lastSantuario.length > 0) extras.push(`Santuário: ${app.lastSantuario.join(", ")}`);
    extras.slice(0, 2).forEach((l, k) => text(ctx, l, W / 2, 252 + k * 9, { align: "center", color: C.gold, contorno: true, maxW: W - 24 }));
  }

  /** Painel do personagem bloqueado: o nome e o que falta para liberar. */
  private painelBloqueado(ch: CharacterDef): void {
    const { ctx, app } = this;
    const P = SELECT_DETAIL;
    tituloEmFonte(ctx, ch.name, P.x + 8, P.y + 6, { size: 12, color: C.slate });
    tituloEmFonte(ctx, "BLOQUEADO", P.x + 8, P.y + 24, { size: 12, color: C.mist });
    const why = app.content.unlocks.find((u) => u.reward.type !== "ascension" && u.reward.ids.includes(ch.id));
    wrapLines(measurer(ctx, 8, false), why?.description ?? "", P.w - 16, 8).forEach((l, k) => text(ctx, l, P.x + 8, P.y + 44 + k * 10, { color: C.mist }));
  }

  /** Rolagem num retângulo: o que for desenhado em `fn` fica cortado na área, e a barra de rolagem aparece se não couber. */
  private rolavel(view: Rect, contentH: number, scroll: number, fn: () => void): void {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x - 1, view.y, view.w + 2, view.h);
    ctx.clip();
    fn();
    ctx.restore();
    const barra = barraDeRolagem(view, contentH, scroll);
    if (!barra) return;
    outlined(ctx, barra.trilha.x - 1, barra.trilha.y - 1, barra.trilha.w + 2, barra.trilha.h + 2, C.ink);
    rect(ctx, barra.polegar.x, barra.polegar.y, barra.polegar.w, barra.polegar.h, C.gold);
  }

  /**
   * Tela de talentos (960x540): o nome do herói, o nível e os pontos no alto; a árvore à esquerda (3 colunas, uma por ramo) e o painel
   * do talento selecionado à direita. Tudo cabe sem rolagem. Quem não tem árvore nova (conteúdo antigo) vê a lista simples.
   */
  private talentsScreen(): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const ch = app.viewed;
    rect(ctx, 0, 0, W, H, C.sky1);
    this.arteCentrada(`${ARTE_ARVORE}/arvore_fundo.png`, W / 2, H / 2, W, H);
    this.button(ARV_VOLTAR, "Voltar (Esc)", app.hoverBack ? "hover" : "normal");
    if (!app.viewedLiberado) {
      tituloEmFonte(ctx, "TALENTOS", 8, 6, { size: 12, color: C.gold });
      this.painelBloqueado(ch);
      this.infoAt(246, W / 2);
      return;
    }
    const p = levelProgress(content, profile.xp[ch.id] ?? 0);
    const pts = talentPoints(content, profile, ch.id);
    // Cabeçalho na grade: nome e nível na margem esquerda; "Pontos" e Voltar na direita, partindo do mesmo topo (mesma linha de base) do nome.
    tituloEmFonte(ctx, ch.name, ARV_UTIL.x, ARV_UTIL.y, { size: 12, color: C.gold, maxW: 200 });
    text(ctx, `Nível ${p.level}${p.needed === null ? " (máximo)" : `  ${p.into}/${p.needed} XP`}`, ARV_UTIL.x, ARV_UTIL.y + 15, { color: C.mist, shadow: false });
    text(ctx, `Pontos: ${pts.free} de ${pts.earned}`, ARV_VOLTAR.x - 8, ARV_UTIL.y, { size: 12, bold: true, align: "right", color: pts.free > 0 ? C.lime : C.mist });
    const arvore = treeOf(content, ch.id);
    if (!arvore) { this.talentosEmLista(ch.id, pts.free); return; }
    this.arvoreDeTalentos(ch.id, arvore.branches);
    this.painelDoTalento(ch.id, pts.free);
    if (app.depurarLayout) this.sobreposicaoDaArvore();
  }

  /** Depuração (F9, só no modo dev): as margens da grade e as caixas de cada área, com a distância até a moldura. */
  private sobreposicaoDaArvore(): void {
    const { ctx, app } = this;
    const traco = (r: Rect, cor: string): void => strokeRect(ctx, r.x, r.y, r.w, r.h, cor);
    traco({ x: ARV_MOLDURA, y: ARV_MOLDURA, w: W - 2 * ARV_MOLDURA, h: H - 2 * ARV_MOLDURA }, "#00e5ff"); // borda interna da moldura
    traco(ARV_UTIL, "#ff4df0"); // área útil: 24 px para dentro
    traco(ARVORE_VIEW, "#5dff6a");
    traco(ARVORE_PAINEL, "#ffe14d");
    traco({ x: ARVORE_PAINEL.x + ARV_PAINEL_PAD, y: ARVORE_PAINEL.y + ARV_PAINEL_PAD, w: ARVORE_PAINEL.w - 2 * ARV_PAINEL_PAD, h: ARVORE_PAINEL.h - 2 * ARV_PAINEL_PAD }, "#ff9a3d"); // padding do painel
    traco(ARV_VOLTAR, "#ff4d4d");
    rect(ctx, ARV_UTIL.x, ARV_UTIL.y + 12, ARV_UTIL.w, 1, "#ff4d4d"); // linha de base do cabeçalho
    for (let c = 0; c < 3; c++) {
      const x = app.talentLayout.columns[c]!;
      rect(ctx, x, ARVORE_VIEW.y, 1, ARVORE_VIEW.h, "#5dff6a");
      traco({ x: ARVORE_VIEW.x + Math.round((c * ARVORE_VIEW.w) / 3), y: ARVORE_VIEW.y, w: Math.round(ARVORE_VIEW.w / 3), h: ARVORE_VIEW.h }, "#2e8f3a");
    }
    for (let f = 0; f <= 7; f++) rect(ctx, ARVORE_VIEW.x, arvCentroY(f), ARVORE_VIEW.w, 1, "#2e8f3a"); // centro de cada fileira
    rect(ctx, ARVORE_VIEW.x, ARVORE_VIEW.y + ARV_FAIXA_NOMES_H, ARVORE_VIEW.w, 1, "#2e8f3a");
    text(ctx, "moldura", ARV_MOLDURA + 1, ARV_MOLDURA + 1, { color: "#00e5ff", shadow: false });
    text(ctx, `util ${ARV_UTIL.x - ARV_MOLDURA}u`, ARV_UTIL.x + 40, ARV_UTIL.y - 7, { color: "#ff4df0", shadow: false });
  }

  /** Camadas estáticas da treliça (sulcos, brilhos, núcleos e losangos), pré-renderizadas; só refeitas quando o que está aceso muda. */
  private trelicaEstatica(t: Trelica): void {
    const { ctx } = this;
    const R = { x: ARVORE_VIEW.x - 4, y: ARVORE_VIEW.y - 4, w: ARVORE_VIEW.w + 8, h: ARVORE_VIEW.h + 8 };
    if (typeof document === "undefined") { desenharTrelica(ctx, t); return; }
    const k = UNIT * this.scale;
    const chave = `${t.assinatura}|${this.scale}`;
    if (!this.trelicaCache || this.trelicaCache.chave !== chave) {
      const c = document.createElement("canvas");
      c.width = Math.ceil(R.w * k); c.height = Math.ceil(R.h * k);
      const g = c.getContext("2d")!;
      g.setTransform(k, 0, 0, k, -R.x * k, -R.y * k);
      desenharTrelica(g, t);
      this.trelicaCache = { chave, canvas: c };
    }
    ctx.drawImage(this.trelicaCache.canvas, R.x, R.y, R.w, R.h);
  }

  /** Pulsos de luz correndo do tronco para cima pelos caminhos aprendidos (~1 por segundo por trecho) e faíscas soltas subindo devagar. */
  private trelicaAnimada(t: Trelica): void {
    const { ctx } = this;
    const agora = Date.now() / 1000;
    const antes = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    t.fluxos.forEach((f, n) => {
      const len = comprimento(f.pts);
      if (len < 2) return;
      const espaco = Math.max(len + 6, 60), vel = 60; // unidades por segundo
      const fase = ((agora * vel + n * 17) % espaco);
      for (let d = fase; d < len + 8; d += espaco) {
        const cauda = Math.max(0, d - 9);
        if (cauda > len) continue;
        const passos = 4;
        for (let i = 0; i < passos; i++) {
          const a = pontoEm(f.pts, cauda + ((Math.min(d, len) - cauda) * i) / passos), b = pontoEm(f.pts, cauda + ((Math.min(d, len) - cauda) * (i + 1)) / passos);
          const forca = (i + 1) / passos;
          ctx.strokeStyle = corComAlfa(misturar(f.cor, "#ffffff", 0.75), 0.25 + 0.65 * forca);
          ctx.lineWidth = 1 + forca;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
    });
    for (const [n, f] of t.faiscas.entries()) {
      for (let i = 0; i < 3; i++) {
        const u = (agora / 4 + i / 3 + n * 0.21) % 1;
        const x = f.x + Math.sin(agora * 1.3 + i * 2.1 + n) * 6, y = f.yBase + (f.yTopo - f.yBase) * u;
        ctx.fillStyle = corComAlfa(misturar(f.cor, "#ffffff", 0.6), 0.85 * Math.sin(Math.PI * u));
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
    ctx.globalCompositeOperation = antes;
  }

  /** Relógio dos contornos que pulsam (ms). */
  private pulsoDaArvore(): number {
    return 0.5 + 0.5 * Math.sin((Date.now() / 900) * Math.PI * 2);
  }

  /** A árvore: nomes dos ramos, eixos e ligações (apagados/tracejados ou acesos com brilho) e os nós. */
  private arvoreDeTalentos(character: string, ramos: readonly { id: string; name: string; color?: string }[]): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const talentos = talentsOf(content, character);
    const layout = app.talentLayout;
    const cor = (b: string | undefined) => corDoRamo(content, character, b);
    // Números dos andares, discretos, na lateral.
    for (let f = 0; f <= 7; f++) text(ctx, f === 0 ? "T" : `${f}`, ARV_NUMEROS_X, arvCentroY(f) - 4, { color: "#4a5073", shadow: false });
    // Luz por ramo: uma faixa vertical suave atrás de cada coluna (mais forte no ramo com talentos aprendidos), sob as ligações.
    ramos.forEach((b, c) => {
      const x = layout.columns[c]!, k = cor(b.id);
      const aprendido = talentos.some((q) => q.branch === b.id && talentLevel(profile, character, q.id) > 0);
      const alfa = aprendido ? 0.2 : 0.12;
      const g = ctx.createLinearGradient(x - ARV_COL_W / 2, 0, x + ARV_COL_W / 2, 0);
      if (!g) return;
      g.addColorStop(0, corComAlfa(k, 0)); g.addColorStop(0.5, corComAlfa(k, alfa)); g.addColorStop(1, corComAlfa(k, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - ARV_COL_W / 2, ARVORE_VIEW.y + ARV_FAIXA_NOMES_H, ARV_COL_W, ARVORE_VIEW.h - ARV_FAIXA_NOMES_H);
    });
    // A treliça: sulcos, brilhos e losangos (camadas estáticas em cache) e, por cima, os pulsos e as faíscas (animados).
    const trelica = construirTrelica(content, profile, character, layout.nodes, layout.columns);
    this.trelicaEstatica(trelica);
    if (!app.opcoes.reduzirMovimento) this.trelicaAnimada(trelica);
    ramos.forEach((b, c) => {
      const x = layout.columns[c]!;
      const k = cor(b.id);
      text(ctx, b.name, x, ARVORE_VIEW.y + 1, { bold: true, align: "center", color: k, maxW: ARV_COL_W - 4 });
      rect(ctx, x - 20, ARVORE_VIEW.y + 12, 40, 1, corComAlfa(k, 0.5));
    });
    const pulso = this.pulsoDaArvore();
    talentos.forEach((t, i) => {
      this.noDaArvore(t, layout.nodes[i]!, cor(t.branch), pulso, app.talentFocus === i, app.hoverRow === i);
    });
  }

  /** Um nó: aro, ícone (placeholder com a inicial do símbolo até a arte chegar) e o estado dele. */
  private noDaArvore(t: TalentDef, r: Rect, cor: string, pulso: number, selecionado: boolean, sobre: boolean): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const ch = app.viewed.id;
    const estado = estadoVisual(content, profile, ch, t);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, raio = Math.floor(r.w / 2);
    const final = t.floor === 7, tronco = t.branch === "tronco";
    const apagado = estado === "bloqueado" || estado === "descartado" || estado === "finalBloqueado";
    const corIcone = estado === "aprendido" ? cor : estado === "disponivel" ? corComAlfa(cor, 0.6) : "#a0a6bf";
    // Corpo (fundo escuro). O brilho vem depois, por cima do aro, no formato dele.
    const lado = Math.round(raio * 1.5);
    const icone = simboloDe(t);
    const corpo = estado === "aprendido" ? misturar("#14172a", cor, 0.3) : estado === "disponivel" ? "#232846" : "#14172a";
    const caminhoAro = final ? "arvore_aro_final" : tronco ? "arvore_aro_tronco" : "arvore_aro_no";
    const ladoAro = (raio + (final ? 4 : 3)) * 2;
    disc(ctx, cx, cy, raio - 1, corpo);
    if (final) {
      // O final traz a arte colorida (já recortada em círculo) sob o aro; sem ela, o símbolo tingido ou o placeholder.
      const desenhou = this.arteCentrada(`${ARTE_ARVORE}/finais/${icone}.png`, cx, cy, (raio - 1) * 2, (raio - 1) * 2, apagado ? 0.4 : estado === "aprendido" ? 1 : 0.75);
      if (!desenhou) this.simboloOuLetra(icone, cx, cy, raio, lado, corIcone, apagado);
    } else this.simboloOuLetra(icone, cx, cy, raio, lado, corIcone, apagado);
    // O aro de arte por cima (sem ele, o contorno de discos de antes).
    if (!this.arteCentrada(`${ARTE_ARVORE}/${caminhoAro}.png`, cx, cy, ladoAro, ladoAro, apagado ? 0.6 : 1)) {
      disc(ctx, cx, cy, raio + 1, C.ink);
      disc(ctx, cx, cy, raio, estado === "aprendido" ? cor : estado === "disponivel" ? corComAlfa(cor, 0.45 + 0.55 * pulso) : "#2c3150");
      disc(ctx, cx, cy, raio - 1, corpo);
      this.simboloOuLetra(icone, cx, cy, raio, lado, corIcone, apagado);
    }
    // Brilho por cima do aro (aditivo): selecionado dourado, disponível na cor do ramo (pulsando), aprendido fixo e sutil; bloqueado e descartado sem.
    const brilho = selecionado ? { cor: "#ffe9a0", alfa: 0.4 + 0.3 * pulso } : estado === "disponivel" ? { cor, alfa: 0.25 + 0.3 * pulso } : estado === "aprendido" ? { cor, alfa: 0.38 } : sobre ? { cor: "#cfd6ee", alfa: 0.3 } : null;
    if (brilho) this.brilhoDoAro(caminhoAro, brilho.cor, brilho.alfa, cx, cy, ladoAro);
    // Cadeado pequeno no canto (bloqueado e final exclusivo) e X (alternativa descartada).
    if (estado === "bloqueado" || estado === "finalBloqueado") {
      const lc = final ? 8 : 7, ox = cx + raio - 3, oy = cy + raio - 3;
      if (!this.arteCentrada(`${ARTE_ARVORE}/arvore_cadeado.png`, ox, oy, lc)) this.pixelArt(CADEADO, Math.round(ox - 3.5), Math.round(oy - 3.5), 1, "#8a90b0");
    } else if (estado === "descartado") this.pixelArt(XIS, Math.round(cx - 3.5), Math.round(cy - 3.5), 1, "#c4506a");
    // Selo de suporte (talento de outro ramo): no canto superior direito.
    if (ehSuporte(content, profile, ch, t) && !this.arteCentrada(`${ARTE_ARVORE}/arvore_selo_suporte.png`, cx + raio - 1, cy - raio + 1, 10)) this.pixelArt(SELO, Math.round(cx + raio - 4), Math.round(cy - raio - 1), 1, C.gold);
    // Níveis do tronco (1/3).
    if (tronco && t.costs.length > 1) {
      // O contador fica ao lado do nó (para fora), longe da moldura de baixo.
      const esq = cx < ARVORE_VIEW.x + ARVORE_VIEW.w / 2;
      text(ctx, `${talentLevel(profile, ch, t.id)}/${t.costs.length}`, esq ? cx - raio - 5 : cx + raio + 5, cy - 4, { align: esq ? "right" : "left", color: C.mist, shadow: false });
    }
  }

  /** Brilho no formato do aro: o alfa da peça dilatado, pintado e desenhado em modo aditivo por cima dele. */
  private brilhoDoAro(aro: string, cor: string, alfa: number, cx: number, cy: number, lado: number): void {
    const img = this.sprites.get(`${ARTE_ARVORE}/${aro}.png`);
    if (!img || typeof document === "undefined") return;
    const k = UNIT * this.scale;
    const px = Math.max(1, Math.round(lado * k));
    const dil = Math.max(2, Math.round(2.5 * this.scale)); // dilatação em pixels da tela
    const tam = px + dil * 2;
    const chave = `brilho|${aro}|${cor}|${px}`;
    let c = this.simbolosTingidos.get(chave);
    if (!c) {
      c = document.createElement("canvas");
      c.width = tam; c.height = tam;
      const g = c.getContext("2d")!;
      g.imageSmoothingEnabled = false;
      for (let dy = -dil; dy <= dil; dy++) for (let dx = -dil; dx <= dil; dx++) if (dx * dx + dy * dy <= dil * dil) g.drawImage(img, dil + dx, dil + dy, px, px);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = cor;
      g.fillRect(0, 0, tam, tam);
      this.simbolosTingidos.set(chave, c);
    }
    const { ctx } = this;
    const antes = ctx.globalAlpha, op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = antes * Math.min(1, alfa);
    ctx.drawImage(c, cx - tam / 2 / k, cy - tam / 2 / k, tam / k, tam / k);
    ctx.globalAlpha = antes;
    ctx.globalCompositeOperation = op;
  }

  /** O símbolo tingido do talento ou, sem a arte, o placeholder (círculo com a inicial). */
  private simboloOuLetra(icone: string, cx: number, cy: number, raio: number, lado: number, cor: string, apagado: boolean): void {
    const { ctx } = this;
    const arte = this.simboloTingido(icone, cor, lado);
    if (arte) {
      const antes = ctx.globalAlpha;
      if (apagado) ctx.globalAlpha = antes * 0.35; // bloqueado/descartado: o símbolo aparece, escurecido (cinza a ~35%)
      ctx.drawImage(arte, Math.round(cx - lado / 2), Math.round(cy - lado / 2), lado, lado);
      ctx.globalAlpha = antes;
    } else {
      disc(ctx, cx, cy, Math.round(raio * 0.62), apagado ? "#1c2038" : misturar("#14172a", cor, 0.4));
      text(ctx, letraDoSimbolo(icone), cx, cy - 4, { bold: true, align: "center", color: cor, shadow: false });
    }
  }

  /** Desenha a imagem esticada em 9 fatias (cantos intactos, `canto` unidades), para a moldura não deformar em qualquer tamanho. */
  private noveFatias(caminho: string, r: Rect, canto: number): boolean {
    const img = this.sprites.get(caminho);
    if (!img) return false;
    const { ctx } = this;
    const iw = img.width, ih = img.height, c = canto * 2; // c: pixels do canto na imagem (a arte vem a 2 px por unidade)
    const xs = [0, c, iw - c, iw], ys = [0, c, ih - c, ih];
    const dx = [r.x, r.x + canto, r.x + r.w - canto, r.x + r.w], dy = [r.y, r.y + canto, r.y + r.h - canto, r.y + r.h];
    ctx.imageSmoothingEnabled = false;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) ctx.drawImage(img, xs[i]!, ys[j]!, xs[i + 1]! - xs[i]!, ys[j + 1]! - ys[j]!, dx[i]!, dy[j]!, dx[i + 1]! - dx[i]!, dy[j + 1]! - dy[j]!);
    return true;
  }

  /** Desenha uma imagem (se já carregada) centrada em (cx, cy) com o tamanho dado, em unidades. Devolve se desenhou. */
  private arteCentrada(caminho: string, cx: number, cy: number, w: number, h = w, alfa = 1): boolean {
    const img = this.sprites.get(caminho);
    if (!img) return false;
    const { ctx } = this;
    const antes = ctx.globalAlpha;
    ctx.globalAlpha = antes * alfa;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    ctx.globalAlpha = antes;
    return true;
  }

  /** Símbolo branco com contorno escuro, pintado com `cor` (multiplicado, para o contorno escuro continuar escuro). Null sem arte ou sem DOM. */
  private simboloTingido(icone: string, cor: string, lado: number): HTMLCanvasElement | null {
    const img = this.sprites.get(caminhoDoSimbolo(icone));
    if (!img || typeof document === "undefined") return null;
    const px = Math.max(1, Math.round(lado * UNIT * this.scale));
    const chave = `${icone}|${cor}|${px}`;
    let c = this.simbolosTingidos.get(chave);
    if (!c) {
      c = document.createElement("canvas");
      c.width = px; c.height = px;
      const g = c.getContext("2d")!;
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, px, px);
      g.globalCompositeOperation = "multiply";
      g.fillStyle = cor;
      g.fillRect(0, 0, px, px);
      g.globalCompositeOperation = "destination-in";
      g.drawImage(img, 0, 0, px, px);
      this.simbolosTingidos.set(chave, c);
    }
    return c;
  }

  /** O painel de detalhe do talento selecionado: ícone grande, nome, ramo, andar e custo, descrição, a alternativa do andar, o motivo e os botões. */
  private painelDoTalento(character: string, livres: number): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const P = ARVORE_PAINEL;
    const t = talentsOf(content, character)[app.talentFocus];
    const cor = corDoRamo(content, character, t?.branch);
    if (!this.noveFatias(`${ARTE_ARVORE}/arvore_painel.png`, P, 7)) {
      outlined(ctx, P.x, P.y, P.w, P.h, "#10132a");
      strokeRect(ctx, P.x, P.y, P.w, P.h, corComAlfa(cor, 0.7));
    }
    if (!t) return;
    const plain = measurer(ctx, 8, false), bold = measurer(ctx, 8, true);
    const estado = estadoVisual(content, profile, character, t);
    const lv = talentLevel(profile, character, t.id);
    const proximo = t.costs[lv];
    // Tudo parte do padding (20 px): ícone, título e linha de informações alinhados no topo; texto à esquerda pelo mesmo padding.
    const X0 = P.x + ARV_PAINEL_PAD, Y0 = P.y + ARV_PAINEL_PAD, LARG = P.w - 2 * ARV_PAINEL_PAD;
    const icone = simboloDe(t);
    const R = 15, ix = X0 + R, iy = Y0 + R;
    disc(ctx, ix, iy, R + 1, C.ink);
    disc(ctx, ix, iy, R, estado === "aprendido" ? cor : corComAlfa(cor, 0.5));
    disc(ctx, ix, iy, R - 2, estado === "aprendido" ? misturar("#14172a", cor, 0.3) : "#14172a");
    const arte = this.simboloTingido(icone, estado === "aprendido" ? cor : corComAlfa(cor, 0.6), 20);
    if (arte) ctx.drawImage(arte, ix - 10, iy - 10, 20, 20);
    else text(ctx, letraDoSimbolo(icone), ix, iy - 8, { size: 16, bold: true, align: "center", color: estado === "aprendido" ? cor : corComAlfa(cor, 0.7), shadow: false });
    const TX = X0 + 2 * R + 6, TW = LARG - 2 * R - 6;
    const nome = wrapLines(bold, t.name, TW, 2);
    nome.forEach((l, k) => text(ctx, l, TX, Y0 + k * 9, { bold: true, color: C.snow }));
    let y = Y0 + nome.length * 9;
    const ramo = t.branch === "tronco" ? "Tronco" : treeOf(content, character)?.branches.find((b) => b.id === t.branch)?.name ?? "";
    const pts = (n: number): string => `${n} pt${n > 1 ? "s" : ""}`;
    const custo = proximo === undefined ? "" : ` · ${pts(proximo)}`;
    text(ctx, ramo, TX, y, { color: cor, maxW: TW, shadow: false });
    y += 9;
    text(ctx, t.branch === "tronco" ? `Nv ${lv}/${t.costs.length}${custo}` : `Andar ${t.floor}${estado === "aprendido" ? "" : custo}`, TX, y, { color: C.gold, maxW: TW, shadow: false });
    const DIV = Y0 + Math.max(2 * R + 5, (nome.length + 2) * 9 + 3);
    rect(ctx, X0, DIV, LARG, 1, corComAlfa(cor, 0.4));
    // Descrição.
    const desc = wrapLines(plain, t.description, LARG, 9);
    desc.forEach((l, k) => text(ctx, l, X0, DIV + 5 + k * 9, { color: C.snow, shadow: false }));
    // A alternativa do mesmo andar: nome e uma linha; nos finais, os outros finais.
    const alts = alternativasDe(content, character, t);
    const ay = DIV + 5 + desc.length * 9 + 5;
    if (alts.length > 0) {
      if (t.floor === 7) {
        text(ctx, "Outros finais", X0, ay, { color: C.gold, shadow: false });
        text(ctx, alts.map((a) => a.name).join(" · "), X0, ay + 9, { color: C.mist, maxW: LARG, shadow: false });
      } else {
        text(ctx, `Alternativa: ${alts[0]!.name}`, X0, ay, { color: C.gold, maxW: LARG, shadow: false });
        text(ctx, alts[0]!.description, X0, ay + 9, { color: C.mist, maxW: LARG, shadow: false });
      }
    }
    // O motivo (ou o aviso do último clique) logo acima dos botões.
    const motivo = app.notice
      || (estado === "aprendido" ? "" : estado === "disponivel" ? (proximo !== undefined && livres < proximo ? (proximo - livres === 1 ? "Falta 1 ponto" : `Faltam ${proximo - livres} pontos`) : "") : treeBlock(content, profile, character, t) ?? "");
    const corMotivo = estado === "aprendido" ? C.lime : estado === "disponivel" ? C.coral : C.rose;
    wrapLines(plain, estado === "aprendido" && !app.notice ? "Aprendido" : motivo, LARG, 3).forEach((l, k, todas) =>
      text(ctx, l, X0, APRENDER_BUTTON.y - 5 - (todas.length - k) * 9, { color: app.notice ? C.gold : corMotivo, shadow: false }));
    this.botoesDosTalentos();
  }

  /** Aprender (só quando dá) e Refazer (reseta; o primeiro clique pede confirmação). */
  private botoesDosTalentos(): void {
    const { app } = this;
    const t = talentsOf(app.content, app.viewed.id)[app.talentFocus];
    const completo = t !== undefined && talentLevel(app.profile, app.viewed.id, t.id) >= t.costs.length;
    if (!completo) this.button(APRENDER_BUTTON, "Aprender", !app.podeAprender(app.talentFocus) ? "off" : app.hoverAction === 2 ? "hover" : "normal");
    this.button(REFAZER_BUTTON, app.confirmReset ? "Confirmar?" : "Refazer", app.confirmReset ? "active" : app.hoverAction === 1 ? "hover" : "normal");
  }

  /** A lista simples de talentos (personagem sem árvore nova), numa área que rola. */
  private talentosEmLista(character: string, livres: number): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const talentos = talentsOf(content, character);
    const layout = app.talentLayout;
    const dy = -app.talentScroll;
    this.rolavel(TALENT_VIEW, layout.height, app.talentScroll, () => {
      talentos.forEach((t, i) => {
        const r = { ...layout.nodes[i]!, y: layout.nodes[i]!.y + dy };
        if (r.y + r.h < TALENT_VIEW.y || r.y > TALENT_VIEW.y + TALENT_VIEW.h) return;
        const lv = talentLevel(profile, character, t.id);
        const next = t.costs[lv];
        const estado = talentState(content, profile, character, t);
        const afford = next !== undefined && livres >= next;
        outlined(ctx, r.x, r.y, r.w, r.h, estado === "owned" ? C.night : estado === "available" ? C.dusk : C.ink);
        if (estado === "available" && afford) strokeRect(ctx, r.x, r.y, r.w, r.h, C.lime);
        else if (estado === "owned") strokeRect(ctx, r.x, r.y, r.w, r.h, C.gold);
        if (app.talentFocus === i) strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, C.snow);
        text(ctx, t.name, r.x + 3, r.y + 2, { color: estado === "owned" ? C.gold : estado === "available" ? C.snow : C.slate, maxW: 130, shadow: false });
        text(ctx, estado === "owned" ? "COMPRADO" : `${next ?? ""} ponto${(next ?? 0) > 1 ? "s" : ""}`, r.x + 3, r.y + 11, { color: estado === "owned" ? C.lime : C.mist, maxW: 130, shadow: false });
        wrapLines(measurer(ctx, 8, false), t.description, r.w - 140, 2).forEach((l, k) => text(ctx, l, r.x + 134, r.y + 3 + k * 8, { color: C.mist, maxW: r.w - 138, shadow: false }));
      });
    });
    this.botoesDosTalentos();
    if (app.notice) text(ctx, app.notice, 8, 250, { color: C.gold, maxW: 390, shadow: false });
  }


  /**
   * Santuário do Herói (960x540, a moldura e o painel da árvore de talentos): à esquerda o altar com o fogo e os 7 emblemas em arco,
   * cada um no pedestal e com os níveis em pontinhos; à direita o painel do emblema selecionado.
   */
  private workshopScreen(): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const lista = content.progression.workshop;
    rect(ctx, 0, 0, W, H, C.sky1);
    if (!this.arteCentrada(`${ARTE_SANT}/santuario_fundo.png`, W / 2, H / 2, W, H)) this.arteCentrada(`${ARTE_ARVORE}/arvore_fundo.png`, W / 2, H / 2, W, H);
    // Cabeçalho na grade: título e subtítulo na margem esquerda; Voltar à direita, partindo do mesmo topo.
    tituloEmFonte(ctx, "Santuário do Herói", ARV_UTIL.x, ARV_UTIL.y, { size: 12, color: C.gold, maxW: 260 });
    if (!app.notice) text(ctx, "Clique de novo ou Enter: liga/desliga", ARV_UTIL.x, ARV_UTIL.y + 15, { color: C.mist, shadow: false, maxW: SANT_VOLTAR.x - ARV_UTIL.x - 6 });
    this.button(SANT_VOLTAR, "Voltar (Esc)", app.hoverBack ? "hover" : "normal");
    const tot = totalDoSantuario(content, profile);
    if (app.notice) text(ctx, app.notice, ARV_UTIL.x, ARV_UTIL.y + 15, { color: C.gold, shadow: false, maxW: SANT_VOLTAR.x - ARV_UTIL.x - 6 });
    this.altarComFogo(escalaDoFogo(tot.liberados, tot.total));
    lista.forEach((w, i) => this.emblemaNoArco(w, i, lista.length));
    this.painelDoEmblema(lista[app.santuarioFoco], tot);
  }

  /** O braseiro e, por cima, o fogo (8 quadros em loop): cresce com os níveis liberados e tem a base na boca do braseiro. */
  private altarComFogo(escala: number): void {
    const { ctx, app } = this;
    const A = SANT_ALTAR;
    const altar = this.sprites.get(`${ARTE_SANT}/santuario_altar.png`);
    ctx.imageSmoothingEnabled = false;
    if (altar) ctx.drawImage(altar, A.x, A.y, A.w, A.h);
    else { rect(ctx, A.x + 8, A.y + 30, A.w - 16, A.h - 30, "#3a3f5c"); rect(ctx, A.x, A.y + 8, A.w, 22, "#8a6a2a"); }
    const fogo = this.sprites.get(`${ARTE_SANT}/santuario_fogo.png`);
    const k = escala * 0.9; // 0,7 a 1,2 do tamanho de referência (a chama mais alta ainda cabe sob o emblema do alto)
    const fw = 64 * k, fh = 80 * k, cx = SANT_CENTRO_X, base = SANT_BOCA_Y;
    const topo = base - fh * (137 / 160); // a base da chama fica a ~137 px do alto do quadro de 160
    const g = ctx.createRadialGradient?.(cx, base - fh * 0.3, 2, cx, base - fh * 0.3, 46 * k);
    if (g) {
      g.addColorStop(0, "rgba(255,170,60,0.32)");
      g.addColorStop(1, "rgba(255,120,20,0)");
      const op = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g;
      ctx.fillRect(cx - 50 * k, base - fh * 0.3 - 50 * k, 100 * k, 100 * k);
      ctx.globalCompositeOperation = op;
    }
    if (!fogo) return;
    const quadros = Math.max(1, Math.floor(fogo.width / 128));
    const q = app.opcoes.reduzirMovimento ? 0 : Math.floor(app.time / 100) % quadros; // 10 quadros por segundo
    ctx.drawImage(fogo, q * 128, 0, 128, fogo.height, cx - fw / 2, topo, fw, fh);
  }

  /** O emblema (por baixo) e o aro do pedestal (por cima), com `escala` em relação à arte de 2 px por unidade. */
  private emblemaComAro(w: WorkshopDef, cx: number, cy: number, escala: number, estado: EstadoDoEmblema): void {
    const { ctx } = this;
    const em = emblemaDe(w.id);
    const lado = 64 * escala, aro = 56 * escala;
    const img = this.sprites.get(`${ARTE_SANT}/${em.arquivo}.png`);
    const px = Math.max(1, Math.round(lado * UNIT * this.scale));
    ctx.imageSmoothingEnabled = false;
    if (img) {
      const fonte = estado === "vazio" ? this.dessaturada(img, `dessat|${em.arquivo}|${px}`, px) : null;
      ctx.drawImage(fonte ?? img, cx - lado / 2, cy - lado / 2, lado, lado);
    } else {
      disc(ctx, cx, cy, aro * 0.36, estado === "vazio" ? "#3a3f55" : misturar("#14172a", em.cor, 0.6));
      text(ctx, w.name.charAt(0), cx, cy - 4, { bold: true, align: "center", color: estado === "vazio" ? C.slate : em.cor, shadow: false });
    }
    const ped = this.sprites.get(`${ARTE_SANT}/santuario_pedestal.png`);
    if (ped) {
      if (estado === "completo") this.brilhoDeImagem("brilho|santuario_pedestal", ped, aro, "#ffd24a", app_pulso(this.app), cx, cy);
      ctx.drawImage(ped, cx - aro / 2, cy - aro / 2, aro, aro);
    } else {
      ctx.strokeStyle = estado === "completo" ? C.gold : "#a9791f";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, aro / 2 - 1, 0, Math.PI * 2); ctx.stroke();
    }
  }

  /** Cópia do emblema com a cor a 40% (e um pouco mais escura): o do herói que ainda não liberou nenhum nível. */
  private dessaturada(img: HTMLImageElement, chave: string, px: number): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    let c = this.simbolosTingidos.get(chave);
    if (!c) {
      c = document.createElement("canvas");
      c.width = px; c.height = px;
      const g = c.getContext("2d");
      if (!g) return null;
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, px, px);
      const d = g.getImageData(0, 0, px, px);
      for (let i = 0; i < d.data.length; i += 4) {
        const r = d.data[i]!, gg = d.data[i + 1]!, b = d.data[i + 2]!;
        const l = 0.3 * r + 0.59 * gg + 0.11 * b;
        d.data[i] = (l + (r - l) * 0.4) * 0.85;
        d.data[i + 1] = (l + (gg - l) * 0.4) * 0.85;
        d.data[i + 2] = (l + (b - l) * 0.4) * 0.85;
      }
      g.putImageData(d, 0, 0);
      this.simbolosTingidos.set(chave, c);
    }
    return c;
  }

  /** Brilho no formato da peça: o alfa dela dilatado, pintado e somado por cima (mesma técnica do brilho dos aros da árvore). */
  private brilhoDeImagem(chave: string, img: HTMLImageElement, lado: number, cor: string, alfa: number, cx: number, cy: number): void {
    if (typeof document === "undefined") return;
    const k = UNIT * this.scale;
    const px = Math.max(1, Math.round(lado * k));
    const dil = Math.max(2, Math.round(2.5 * this.scale));
    const tam = px + dil * 2;
    const id = `${chave}|${cor}|${px}`;
    let c = this.simbolosTingidos.get(id);
    if (!c) {
      c = document.createElement("canvas");
      c.width = tam; c.height = tam;
      const g = c.getContext("2d");
      if (!g) return;
      g.imageSmoothingEnabled = false;
      for (let dy = -dil; dy <= dil; dy++) for (let dx = -dil; dx <= dil; dx++) if (dx * dx + dy * dy <= dil * dil) g.drawImage(img, dil + dx, dil + dy, px, px);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = cor;
      g.fillRect(0, 0, tam, tam);
      this.simbolosTingidos.set(id, c);
    }
    const { ctx } = this;
    const antes = ctx.globalAlpha, op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = antes * Math.min(1, alfa);
    ctx.drawImage(c, cx - tam / 2 / k, cy - tam / 2 / k, tam / k, tam / k);
    ctx.globalAlpha = antes;
    ctx.globalCompositeOperation = op;
  }

  /** Um emblema do arco: no pedestal, com os níveis em pontinhos embaixo (cheio = liberado) e o aro de seleção. */
  private emblemaNoArco(w: WorkshopDef, i: number, n: number): void {
    const { ctx, app } = this;
    const c = santEmblemaCentro(i, n);
    const lv = workshopLevel(app.profile, w.id), max = workshopMaxLevel(w);
    const estado = estadoDoEmblema(lv, max);
    const cor = emblemaDe(w.id).cor;
    this.emblemaComAro(w, c.x, c.y, SANT_ESCALA, estado);
    const sel = app.santuarioFoco === i, hover = app.hoverRow === i;
    if (sel || hover) {
      ctx.strokeStyle = sel ? C.gold : "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(c.x, c.y, SANT_PEDESTAL / 2 + 2, 0, Math.PI * 2); ctx.stroke();
    }
    const total = max * 4 + (max - 1) * 3;
    const y = c.y + SANT_PEDESTAL / 2 + 4;
    const desligada = workshopDesligado(app.profile, w.id);
    for (let d = 0; d < max; d++) {
      const x = Math.round(c.x - total / 2 + d * 7);
      rect(ctx, x - 1, y - 1, 6, 6, "#0c0e1c");
      rect(ctx, x, y, 4, 4, d < lv ? (desligada ? C.slate : estado === "completo" ? C.gold : cor) : "#2a2f4a");
    }
    // Número (atalho) e, na melhoria liberada, se ela está ligada ou desligada.
    text(ctx, String(i + 1), c.x, c.y - SANT_PEDESTAL / 2 - 10, { align: "center", color: C.mist, shadow: false });
    if (lv > 0) {
      const rot = desligada ? "DESLIGADA" : "LIGADA";
      text(ctx, rot, c.x, y + 7, { align: "center", color: desligada ? C.rose : C.lime, shadow: true });
    }
  }

  /**
   * Painel do emblema selecionado: emblema grande, nome, "Nível X de Y", o efeito por nível, a lista dos marcos (o concluído com a marca
   * verde, o próximo com barra e os heróis que já contam, os seguintes apagados) e, embaixo, o total liberado com barra.
   */
  private painelDoEmblema(w: WorkshopDef | undefined, tot: { liberados: number; total: number }): void {
    const { ctx, app } = this;
    const { content, profile } = app;
    const P = SANT_PAINEL;
    if (!this.noveFatias(`${ARTE_ARVORE}/arvore_painel.png`, P, 7)) {
      outlined(ctx, P.x, P.y, P.w, P.h, "#10132a");
      strokeRect(ctx, P.x, P.y, P.w, P.h, C.gold);
    }
    if (!w) return;
    const plain = measurer(ctx, 8, false), bold = measurer(ctx, 8, true);
    const X0 = P.x + ARV_PAINEL_PAD, Y0 = P.y + ARV_PAINEL_PAD, LARG = P.w - 2 * ARV_PAINEL_PAD, FIM = P.y + P.h - ARV_PAINEL_PAD;
    const lv = workshopLevel(profile, w.id), max = workshopMaxLevel(w);
    const estado = estadoDoEmblema(lv, max);
    const em = emblemaDe(w.id);
    const desligada = workshopDesligado(profile, w.id);
    const L = 28; // o aro do emblema grande (a arte a 0,5)
    this.emblemaComAro(w, X0 + L / 2, Y0 + L / 2, 0.5, estado);
    const TX = X0 + L + 6, TW = LARG - L - 6;
    const nome = wrapLines(bold, w.name, TW, 2);
    nome.forEach((l, k) => text(ctx, l, TX, Y0 + k * 13, { bold: true, color: C.snow }));
    text(ctx, `Nível ${lv} de ${max}`, TX, Y0 + nome.length * 13, { color: C.gold, shadow: false });
    let y = Y0 + Math.max(L, (nome.length + 1) * 13) + 3;
    rect(ctx, X0, y, LARG, 1, corComAlfa(em.cor, 0.45));
    y += 5;
    const efeito = wrapLines(plain, w.description, LARG, 4);
    efeito.forEach((l, k) => text(ctx, l, X0, y + k * 13, { color: desligada ? C.slate : C.snow, shadow: false }));
    y += efeito.length * 13;
    y += 4;
    // Rodapé: "Total liberado: X de N níveis" e a barra, encostados na base do painel.
    const frase = `Total liberado: ${tot.liberados} de ${tot.total} níveis`;
    const frases = plain(frase) <= LARG ? [frase] : ["Total liberado:", `${tot.liberados} de ${tot.total} níveis`];
    const barraY = FIM - 5;
    rect(ctx, X0, barraY, LARG, 5, "#0c0e1c");
    rect(ctx, X0 + 1, barraY + 1, Math.round((LARG - 2) * (tot.total > 0 ? tot.liberados / tot.total : 0)), 3, C.gold);
    frases.forEach((l, k) => text(ctx, l, X0, barraY - 3 - (frases.length - k) * 13, { color: C.mist, shadow: false }));
    let limite = barraY - 3 - frases.length * 13 - 6;
    // Liga/Desliga: botão acima do total na melhoria liberada; a bloqueada mostra que ainda não dá para mexer.
    {
      const B = SANT_ALTERNAR;
      if (lv > 0) {
        outlined(ctx, B.x, B.y, B.w, B.h, desligada ? "#3a1f2a" : "#1d3a26");
        strokeRect(ctx, B.x, B.y, B.w, B.h, app.hoverToggle ? C.gold : desligada ? C.rose : C.lime);
        text(ctx, desligada ? "DESLIGADA" : "LIGADA", B.x + B.w / 2, B.y + 3, { align: "center", color: desligada ? C.rose : C.lime, shadow: false, maxW: B.w - 4 });
      } else {
        text(ctx, "BLOQUEADA", B.x + B.w / 2, B.y + 3, { align: "center", color: C.slate, shadow: false, maxW: B.w });
      }
      limite = Math.min(limite, B.y - 4);
    }
    rect(ctx, X0, limite + 1, LARG, 1, corComAlfa(em.cor, 0.3));
    // Os marcos, nesta ordem; se não couberem, somem primeiro os bloqueados do fim e depois os concluídos viram uma linha só.
    type Bloco = { h: number; desenhar: (yy: number) => void };
    const marcos = marcosDoSantuario(content, profile, w);
    const concluido = (rotulo: string): Bloco => ({ h: 16, desenhar: (yy) => { this.pixelArt(CHECK, X0, yy + 3, 1, C.lime); text(ctx, rotulo, X0 + 10, yy, { color: C.lime, shadow: false, maxW: LARG - 10 }); } });
    const feitos = marcos.filter((m) => m.estado === "concluido");
    const proximo = marcos.find((m) => m.estado === "proximo");
    let bloqueados = marcos.filter((m) => m.estado === "bloqueado");
    const blocoProximo = (heroiLinhas: number, prefixo: boolean, semBarra = false): Bloco | null => {
      if (!proximo) return null;
      const desc = wrapLines(plain, prefixo ? `Nível ${proximo.nivel}: ${proximo.descricao}` : proximo.descricao, LARG, 4);
      const medido = proximo.alvo !== undefined && !semBarra;
      const quem = medido ? wrapLines(plain, `${proximo.atual}/${proximo.alvo}${proximo.herois && proximo.herois.length > 0 ? `: ${proximo.herois.join(", ")}` : ""}`, LARG, heroiLinhas) : [];
      return {
        h: desc.length * 13 + (medido ? 9 + quem.length * 13 : 0) + 3,
        desenhar: (yy) => {
          desc.forEach((l, k) => text(ctx, l, X0, yy + k * 13, { color: C.gold, shadow: false }));
          if (!medido) return;
          const by = yy + desc.length * 13 + 1;
          rect(ctx, X0, by, LARG, 5, "#0c0e1c");
          rect(ctx, X0 + 1, by + 1, Math.round((LARG - 2) * Math.min(1, proximo.alvo! > 0 ? proximo.atual! / proximo.alvo! : 0)), 3, em.cor);
          quem.forEach((l, k) => text(ctx, l, X0, by + 8 + k * 13, { color: C.mist, shadow: false }));
        },
      };
    };
    const montar = (heroiLinhas: number, agrupar: boolean, prefixo = true, semBarra = false): Bloco[] => {
      const out: Bloco[] = [];
      if (agrupar && feitos.length > 1) out.push(concluido(`Níveis 1 a ${feitos.length} liberados`));
      else feitos.forEach((m) => out.push(concluido(`Nível ${m.nivel} liberado`)));
      const p = blocoProximo(heroiLinhas, prefixo, semBarra);
      if (p) out.push(p);
      bloqueados.forEach((m) => out.push({ h: 16, desenhar: (yy) => text(ctx, `Nível ${m.nivel}: ${m.descricao}`, X0, yy, { color: C.slate, shadow: false, maxW: LARG }) }));
      return out;
    };
    const altura = (bs: Bloco[]) => bs.reduce((t, b) => t + b.h, 0);
    let blocos = montar(2, false);
    while (altura(blocos) > limite - y && bloqueados.length > 0) { bloqueados = bloqueados.slice(0, -1); blocos = montar(2, false); }
    if (altura(blocos) > limite - y) blocos = montar(2, true);
    if (altura(blocos) > limite - y) blocos = montar(1, true);
    if (altura(blocos) > limite - y) blocos = montar(1, true, false);
    if (altura(blocos) > limite - y) blocos = montar(1, true, false, true); // sem a barra de progresso do próximo marco
    for (const b of blocos) { b.desenhar(y); y += b.h; }
    if (!proximo && lv >= max && blocos.length === 0) text(ctx, "Tudo liberado", X0, y, { color: C.lime, shadow: false });
  }

  /** Lista das cartas do baralho, aberta na hora de escolher uma carta (reward e Herança). */
  private deckScreen(): void {
    const { app } = this;
    const run = app.run;
    this.plainBackground();
    this.moldeDaLista(`Seu baralho (${run.deck.length})`, "Fechar", app.hoverButton === "skip");
    this.gradeDoBaralho(() => true);
  }

  /**
   * O quadro das listas de cartas (baralho, melhorar, remover): o cenário escurecido, o painel grande com a placa do título, a barra de rolagem
   * discreta na lateral e, no rodapé, o botão (Cancelar/Fechar; sem ele quando a escolha é obrigatória). Cobre tudo o que estava por baixo.
   */
  private moldeDaLista(titulo: string, botao: string | null, hover: boolean): void {
    const { ctx, app } = this;
    rect(ctx, 0, 0, W, H, "rgba(10,12,28,0.78)");
    this.barraDoTopoDaRun();
    const P = LISTA_PAINEL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h, true)) outlined(ctx, P.x, P.y, P.w, P.h, C.night);
    this.placaTitulo({ x: P.x + P.w / 2 - 105, y: 18, w: 210, h: 36 }, titulo, "ouro", 11);
    const rolagem = barraDeRolagem(LISTA_VISAO, Math.ceil(app.run.deck.length / GRID.cols) * GRID.dy, app.scroll * GRID.dy);
    if (rolagem) {
      rect(ctx, rolagem.trilha.x, rolagem.trilha.y, rolagem.trilha.w, rolagem.trilha.h, "rgba(255,255,255,0.12)");
      rect(ctx, rolagem.polegar.x, rolagem.polegar.y, rolagem.polegar.w, rolagem.polegar.h, "#b98b3e");
    }
    if (botao) this.botaoLargo(DECK_CLOSE, botao, hover ? "hover" : "normal");
  }

  /**
   * As cartas visíveis do baralho na grade do painel; as que `pickable` recusa ficam apagadas (sem hover). Em `melhoria`, a carta sob o mouse
   * vira a versão melhorada, no mesmo lugar (zoom leve e borda dourada), com o que muda em verde.
   */
  private gradeDoBaralho(pickable: (id: string) => boolean, melhoria = false): void {
    const { app } = this;
    const visible = GRID.cols * GRID.rows;
    for (let slot = 0; slot < visible; slot++) {
      const index = app.scroll * GRID.cols + slot;
      const card = app.run.deck[index];
      if (!card) break;
      const r = gridRect(slot), def = app.content.cards[card.id]!;
      if (!pickable(card.id)) { this.card(def, r.x, r.y, { dim: true, selected: false }); continue; }
      const hover = app.hoverCard === index;
      const upId = melhoria && hover ? upgradedId(app.content, def.id) : null;
      const up = upId ? app.content.cards[upId] : undefined;
      if (up) this.cartaComHover(up, r, true, { texto: textoDaMelhoria(def, up, app.run.modifiers), custoVerde: up.cost !== def.cost });
      else this.cartaComHover(def, r, hover);
    }
  }

  /** Herança: escolher 1 entre algumas cartas no início da run. */
  private heritageScreen(): void {
    aplicarLayoutDaRecompensa({ potion: true, relic: true, relicasNaRun: 0 }); // zera o deslocamento do painel da recompensa (o botão do baralho é compartilhado)
    const { ctx, app } = this;
    const cards = app.run.heritage!;
    this.plainBackground(undefined, escolherCenario(app.run.act, "combate", app.run.seed) ?? undefined);
    rect(ctx, 0, 0, W, H, "rgba(10,12,28,0.3)");
    this.barraDoTopoDaRun();
    this.placaTitulo({ x: 145, y: 24, w: 190, h: 38 }, "Herança", "ouro", 17);
    this.painelPequeno({ x: 179, y: 71, w: 122, h: 17 }, "Escolha 1 carta");
    // O herói, parado, à esquerda.
    this.animarHeroiDeTela(app.run.character);
    this.heroiGrande(app.run.character, 83, 226, 120, false, true);
    cards.forEach((id, i) => {
      const r = rewardCardRect(i, cards.length, "heranca");
      this.cartaComHover(app.content.cards[id]!, r, app.hoverCard === i, { escala: HERANCA_SCALE });
      this.copiasNoBaralho(id, r.x + r.w / 2, r.y + r.h + 4);
    });
  }

  /** "◆ Escolha 1 carta ◆" com filetes dourados dos lados (a tela de recompensa, de herança e de evento). */
  private cabecalhoDeEscolha(cx: number, y: number, _n: number, titulo = "Escolha 1 carta", px = 13, cor: string = C.snow): void {
    const { ctx } = this;
    const larg = larguraMista(ctx, titulo, 8, true, px);
    text(ctx, titulo, cx, y, { size: 8, px, bold: true, align: "center", color: cor });
    for (const lado of [-1, 1]) {
      const x0 = cx + lado * (larg / 2 + 7);
      const lf = titulo === "Escolha 1 carta" ? 62 : 34;
      const x1 = cx + lado * (larg / 2 + 7 + lf);
      rect(ctx, Math.min(x0, x1), y + 6.5, lf, 0.5, C.gold);
      ctx.fillStyle = C.gold;
      const dx = cx + lado * (larg / 2 + 5);
      ctx.beginPath(); ctx.moveTo(dx, y + 4); ctx.lineTo(dx + 2, y + 6.75); ctx.lineTo(dx, y + 9.5); ctx.lineTo(dx - 2, y + 6.75); ctx.fill();
    }
  }

  /** Um painel de 9 fatias com um título pequeno (ou, sem a arte, uma caixa lisa). */
  private painelPequeno(r: Rect, titulo: string, faixa = false): void {
    const { ctx } = this;
    if (!this.painelFino(r.x, r.y, r.w, r.h, 1)) outlined(ctx, r.x, r.y, r.w, r.h, C.night);
    text(ctx, titulo, r.x + r.w / 2, r.y + r.h / 2 - (faixa ? 5 : 4.5), { size: 8, px: faixa ? 11 : undefined, bold: true, align: "center", color: faixa ? "#ffe7a8" : C.snow, maxW: r.w - 10 });
  }

  /** Quanto a placa cresce (`extra`, unidades) e a fonte (`tam`) para o título caber entre os louros com folga, sem passar da largura máxima. */
  private medirPlaca(larguraMin: number, titulo: string, px: number): { tam: number; extra: number; w: number } {
    const { ctx } = this;
    const d = this.hdDe("/assets/hud/telas/paineis/painel_titulo_ouro.png");
    const arteW = d ? d.img.naturalWidth / d.f : 220;
    const folga = 8, innerBase = ((288 - 152) / 440) * arteW * (larguraMin / arteW); // o miolo entre os louros
    const extraMax = LARGURA_MAX_DA_PLACA - larguraMin;
    let tam = px;
    const larg = (t: number) => larguraMista(ctx, titulo, 12, true, t);
    while (tam > 7 && larg(tam) + 2 * folga > innerBase + extraMax) tam -= 0.5;
    const extra = Math.max(0, larg(tam) + 2 * folga - innerBase);
    return { tam, extra, w: larguraMin + extra };
  }

  /**
   * A placa do título (dourada ou vermelha) com o texto dentro. Em 9 fatias na horizontal: as pontas com os louros (e a joia do meio) ficam
   * fixas e só o miolo escuro estica, então a placa cresce com o texto, sempre com folga entre os louros. `r.w` é a largura mínima (a da arte
   * na escala do chamador), centrada em `r`; passando de `LARGURA_MAX_DA_PLACA` a fonte diminui. Devolve a placa desenhada.
   */
  private placaTitulo(r: Rect, titulo: string, tipo: "ouro" | "vermelho", px = 15): Rect {
    const { ctx } = this;
    const cor = tipo === "ouro" ? "#ffe6a0" : C.snow;
    const d = this.hdDe(`/assets/hud/telas/paineis/painel_titulo_${tipo}.png`);
    const L = 152 / 440, M0 = 200 / 440, M1 = 240 / 440, R0 = 288 / 440; // fatias da arte (fração da largura): ponta esquerda, [esticável], joia, [esticável], ponta direita
    const arteW = d ? d.img.naturalWidth / d.f : 220;
    const kx = r.w / arteW; // unidades por pixel da arte
    const { tam, extra } = this.medirPlaca(r.w, titulo, px);
    const w = r.w + extra, x = Math.max(2, Math.min(r.x + r.w / 2 - w / 2, W - 2 - w));
    const placa = { x, y: r.y, w, h: r.h };
    if (d && d.img.naturalWidth > 0) {
      const img = d.img, iw = img.naturalWidth, ih = img.naturalHeight;
      const corte = [0, L, M0, M1, R0, 1].map((f) => Math.round(f * iw));
      const fixoU = (i: number) => (corte[i + 1]! - corte[i]!) / d.f * kx; // largura destino das fatias fixas
      const larguras = [fixoU(0), fixoU(1) + extra / 2, fixoU(2), fixoU(3) + extra / 2, fixoU(4)];
      const suave = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = this.suavizarHd(iw, r.w);
      let dx = x;
      larguras.forEach((lw, k) => { ctx.drawImage(img, corte[k]!, 0, corte[k + 1]! - corte[k]!, ih, dx, r.y, lw, r.h); dx += lw; });
      ctx.imageSmoothingEnabled = suave;
    } else outlined(ctx, x, r.y, w, r.h, tipo === "ouro" ? C.dusk : C.coral);
    const grande = tam >= 11;
    text(ctx, titulo, x + w / 2, r.y + r.h / 2 - (grande ? tam * 0.5 : 4.5), { size: grande ? 12 : 8, px: grande ? tam : undefined, bold: true, align: "center", color: cor, contorno: true });
    return placa;
  }

  /** Botão largo (4 estados) com o texto no meio. */
  private botaoLargo(r: Rect, label: string, estado: "normal" | "hover" | "off" | "active"): void {
    const nome = { normal: "normal", hover: "hover", active: "pressionado", off: "desligado" }[estado];
    if (!this.pecaComDestaque(`botoes/botao_largo_${nome}`, r.x, r.y, r.w, r.h, estado === "hover" ? "hover" : undefined)) { this.button(r, label, estado); return; }
    text(this.ctx, label, r.x + r.w / 2, r.y + r.h / 2 - 4.5, { size: 8, bold: true, align: "center", color: estado === "off" ? C.mist : C.snow, maxW: r.w - 8 });
  }

  private rewardScreen(): void {
    const { ctx, app } = this;
    const reward = app.run.reward!;
    aplicarLayoutDaRecompensa({ potion: !!reward.potion, relic: !!(reward.relic && relicPending(reward)), relicasNaRun: app.run.relics.length });
    const boss = currentRoom(app.run)?.type === "boss";
    const luta = this.cenarioDaUltimaLuta();
    this.plainBackground(undefined, luta ?? undefined);
    rect(ctx, 0, 0, W, H, "rgba(10,12,28,0.45)"); // o cenário da luta, escurecido
    this.barraDoTopoDaRun();
    const P = REWARD_PAINEL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h, true)) outlined(ctx, P.x, P.y, P.w, P.h, C.night);
    this.placaTitulo(REWARD_TITULO, boss ? "Chefe derrotado!" : "Vitória!", "ouro");
    this.cabecalhoDeEscolha(REWARD_CARTAS_CX.v - 1.5, 72, 1);
    rect(ctx, REWARD_DIVISOR.x, REWARD_DIVISOR.y, 1, REWARD_DIVISOR.h, C.gold); // a divisória entre as recompensas e as cartas
    // Os itens à esquerda: ouro (já entra na bolsa), poção e relíquia (clique para pegar).
    const linha = (i: number, icone: string, label: string, estado: "normal" | "hover" | "off", desenhar?: (r: Rect) => void) => {
      const r = rewardItemRect(i);
      this.botaoLargo(r, "", estado);
      if (desenhar) desenhar(r);
      else this.peca(`icones/${icone}`, r.x + 5, r.y + 2.5, 26, 26);
      // O nome sempre inteiro: encolhe a fonte até caber; se nem assim, quebra em duas linhas.
      const maxW = r.w - 46, x0 = r.x + 37; // termina antes da borda interna do botão (~9 unidades da ponta)
      const px = [9, 8.5, 8, 7.5, 7, 6.5].find((p) => larguraMista(ctx, label, 8, true, p) <= maxW);
      if (px !== undefined) text(ctx, label, x0, r.y + r.h / 2 - px * 0.6, { size: 8, px, bold: true, color: C.snow });
      else {
        const l = wrapLines(measurer(ctx, 8, true, 6.5), label, maxW, 2);
        l.forEach((t, k) => text(ctx, t, x0, r.y + r.h / 2 - 8 + k * 8, { size: 8, px: 6.5, bold: true, color: C.snow }));
      }
    };
    linha(0, "ouro_pilha", `Ouro +${reward.gold}`, "off");
    if (reward.potion) {
      const nome = app.content.potions[reward.potion]!.name;
      const cheio = app.run.potions.length >= potionSlotsOf(app.content, app.run);
      linha(1, "pocao_cura", reward.potionTaken ? `${nome} ✓` : nome, reward.potionTaken || cheio ? "off" : app.hoverButton === "potion" ? "hover" : "normal", (r) => this.iconeDePocao(reward.potion!, r.x + 5, r.y + 2.5, 26));
    }
    if (reward.relic && relicPending(reward)) {
      const def = app.content.relics[reward.relic]!;
      linha(2, "reliquia_generica", def.name, app.hoverButton === "relic" ? "hover" : "normal", (r) => this.iconeDeRelic(def, r.x + 18, r.y + 2.5, 26));
    }
    reward.cards.forEach((id, i) => {
      const r = rewardCardRect(i, reward.cards.length);
      this.cartaComHover(app.content.cards[id]!, r, app.hoverCard === i, { escala: REWARD_SCALE });
      this.copiasNoBaralho(id, r.x + r.w / 2, r.y + r.h + 4); // abaixo da carta erguida, que não o cobre
    });
    this.botaoLargo(REWARD_SKIP, "Pular", app.hoverButton === "skip" ? "hover" : "normal");
    this.botaoLargo(REWARD_CONTINUE, "Continuar", app.hoverButton === "continue" ? "hover" : "normal");
    this.potionUi("reward");
    // A dica do item sob o mouse: à direita dele, sobre a área das cartas, dentro do painel.
    if (app.hoverCard < 0 && (app.hoverButton === "relic" || app.hoverButton === "potion")) {
      const regiao = { x: P.x + 12, y: P.y + 12, w: P.w - 24, h: REWARD_SKIP.y - 2 - (P.y + 12) }; // acima dos botões
      if (app.hoverButton === "relic" && reward.relic) {
        const def = app.content.relics[reward.relic]!;
        this.caixaDeItem(rewardItemRect(2), { nome: def.name, sub: RARIDADE_DA_RELIC[def.rarity], corSub: RELIC_COLOR[def.rarity], descricao: def.description ?? "" }, "dir", regiao);
      } else if (app.hoverButton === "potion" && reward.potion) {
        const def = app.content.potions[reward.potion]!;
        this.caixaDeItem(rewardItemRect(1), { nome: def.name, sub: "Poção", corSub: C.teal, descricao: def.description ?? "" }, "dir", regiao);
      }
    }
  }

  /** O cenário da luta que acabou de terminar (a recompensa o mostra escurecido). */
  private cenarioDaUltimaLuta(): string | null {
    const run = this.app.run;
    const tipo = currentRoom(run)?.type === "boss" ? "chefe" : currentRoom(run)?.type === "elite" ? "elite" : "combate";
    return escolherCenario(run.act, tipo, run.seed + run.fights);
  }

  /** Linha reta em pixels entre dois pontos. */
  private line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      rect(this.ctx, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1, color);
    }
  }

  /**
   * Camada HD: a suavização de uma imagem de interface na resolução física da tela. Ao reduzir (menos de 1 pixel da imagem por pixel da tela) ou
   * ampliar fora de inteiro, liga a suavização; ao ampliar em número inteiro, desliga (pixels nítidos). `larguraPx` é a da imagem; `destU` o destino em unidades.
   */
  private suavizarHd(srcPx: number, destU: number): boolean {
    const razao = (destU * UNIT * this.scale) / srcPx;
    return razao < 1 || Math.abs(razao - Math.round(razao)) > 0.01;
  }

  /** A imagem a desenhar: a versão HD (sufixo _hd, 2x) se existir e já tiver carregado; `f` é quantos pixels dela valem 1 pixel da original (1 ou 2). */
  private hdDe(caminho: string): { img: HTMLImageElement; f: number } | null {
    const orig = this.sprites.get(caminho);
    const hd = this.sprites.get(caminho.replace(/(\.\w+)$/, "_hd$1"));
    if (orig && hd && hd.naturalWidth > 0) return { img: hd, f: Math.max(1, Math.round(hd.naturalWidth / orig.naturalWidth)) };
    return orig ? { img: orig, f: 1 } : null;
  }

  private imagemHd(caminho: string): HTMLImageElement | null {
    return this.hdDe(caminho)?.img ?? null;
  }

  /** Desenha uma peça de `/assets/hud/telas/<caminho>.png` (no tamanho dela, ou esticada para `w` x `h`). false se ainda não carregou. */
  private peca(caminho: string, x: number, y: number, w?: number, h?: number): boolean {
    const d = this.hdDe(`/assets/hud/telas/${caminho}.png`);
    if (!d || d.img.naturalWidth === 0) return false;
    const { ctx } = this;
    const suave = ctx.imageSmoothingEnabled;
    const dw = w ?? d.img.naturalWidth / d.f / UNIT, dh = h ?? d.img.naturalHeight / d.f / UNIT;
    ctx.imageSmoothingEnabled = this.suavizarHd(d.img.naturalWidth, dw);
    ctx.drawImage(d.img, x, y, dw, dh);
    ctx.imageSmoothingEnabled = suave;
    return true;
  }

  /**
   * O destaque (hover/seleção) pela silhueta da imagem `img`, desenhada em `x,y,w,h` (unidades): o alfa da própria arte dilatado, dourado, com
   * brilho suave por fora, por trás da peça (chame antes de desenhá-la). Nenhuma caixa retangular.
   */
  private destaqueDaImagem(img: HTMLImageElement, x: number, y: number, w: number, h: number, estado: EstadoDoDestaque = "hover"): void {
    const c = contornoDaImagem(img, img.naturalWidth / (w * UNIT));
    if (!c) return;
    const { ctx } = this;
    const ux = w / img.naturalWidth, uy = h / img.naturalHeight;
    const dx = x - c.margem * ux, dy = y - c.margem * uy, dw = (img.naturalWidth + 2 * c.margem) * ux, dh = (img.naturalHeight + 2 * c.margem) * uy;
    const pulso = estado === "selecionado" && !this.app.opcoes.reduzirMovimento ? 0.85 + 0.15 * Math.sin(this.app.time / 220) : 1;
    const antes = ctx.globalAlpha, suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    if (estado === "alvo") {
      const p = 0.5 + 0.5 * Math.sin((this.app.time / 1400) * Math.PI * 2);
      ctx.globalAlpha = antes * (0.55 + 0.45 * p);
      ctx.drawImage(c.fino, dx, dy, dw, dh);
      ctx.globalAlpha = antes;
      ctx.imageSmoothingEnabled = suave;
      return;
    }
    ctx.globalAlpha = antes * (estado === "selecionado" ? 0.55 : 0.3) * pulso;
    ctx.drawImage(c.brilho, dx, dy, dw, dh);
    ctx.globalAlpha = antes;
    ctx.drawImage(c.nucleo, dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = suave;
  }

  /** Uma peça de `/assets/hud/telas/<caminho>.png` com o destaque pela silhueta por trás (se `estado`). */
  private pecaComDestaque(caminho: string, x: number, y: number, w: number, h: number, estado?: EstadoDoDestaque): boolean {
    if (estado) { const d = this.hdDe(`/assets/hud/telas/${caminho}.png`); if (d) this.destaqueDaImagem(d.img, x, y, w, h, estado); }
    return this.peca(caminho, x, y, w, h);
  }

  /**
   * A moldura grossa dos painéis, em peças que repetem (todas 1:1, em pixels inteiros da tela, sem esticar nem suavizar, com a versão _hd):
   * o fundo (painel_fundo, recortado a 12 px da borda externa), as bordas (topo repetido em cima e espelhado embaixo; lado repetido à
   * esquerda e espelhado à direita; o último trecho é cortado por baixo do canto), os 4 cantos (painel_borda_canto_se espelhado) e, com
   * `placa`, o ornamento do meio da borda de cima (painel_borda_topo_centro), onde a placa de título se apoia.
   * Sem a arte nova carregada, cai na moldura fina.
   */
  private painelGrande(x: number, y: number, w: number, h: number, placa = false): boolean {
    const base = "/assets/hud/telas/paineis/";
    const canto = this.hdDe(`${base}painel_borda_canto_se.png`), topo = this.hdDe(`${base}painel_borda_topo.png`), lado = this.hdDe(`${base}painel_borda_lado.png`);
    const centro = this.hdDe(`${base}painel_borda_topo_centro.png`), fundo = this.hdDe(`${base}painel_fundo.png`);
    if (!canto || !topo || !lado || !centro || !fundo || canto.img.naturalWidth === 0) return this.painelFino(x, y, w, h, 1);
    const { ctx } = this;
    const S = this.scale * UNIT; // pixels da tela por unidade
    const k = Math.max(1, Math.round(this.scale / canto.f)); // pixels da tela por pixel da imagem (1 pixel da arte = 1 pixel interno)
    const X0 = Math.round(x * S), Y0 = Math.round(y * S), X1 = Math.round((x + w) * S), Y1 = Math.round((y + h) * S);
    const A = (n: number) => n * k * canto.f; // `n` pixels da arte em pixels da tela
    const u = (v: number) => v / S;
    const suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(u(X0), u(Y0), u(X1 - X0), u(Y1 - Y0));
    ctx.clip();
    const peca = (d: { img: HTMLImageElement; f: number }, dx: number, dy: number, fx = false, fy = false) => {
      const dw = d.img.naturalWidth * k, dh = d.img.naturalHeight * k;
      ctx.save();
      ctx.translate(u(dx + (fx ? dw : 0)), u(dy + (fy ? dh : 0)));
      ctx.scale(fx ? -1 : 1, fy ? -1 : 1);
      ctx.drawImage(d.img, 0, 0, u(dw), u(dh));
      ctx.restore();
    };
    // o fundo, recortado a 12 px da borda externa
    const m = A(12), fw = fundo.img.naturalWidth * k, fh = fundo.img.naturalHeight * k;
    ctx.save();
    ctx.beginPath();
    ctx.rect(u(X0 + m), u(Y0 + m), u(X1 - X0 - 2 * m), u(Y1 - Y0 - 2 * m));
    ctx.clip();
    for (let yy = Y0 + m; yy < Y1 - m; yy += fh) for (let xx = X0 + m; xx < X1 - m; xx += fw) peca(fundo, xx, yy);
    ctx.restore();
    // as bordas (por baixo dos cantos)
    const tw = topo.img.naturalWidth * k, th = topo.img.naturalHeight * k, lw = lado.img.naturalWidth * k, lh = lado.img.naturalHeight * k;
    for (let xx = X0; xx < X1; xx += tw) { peca(topo, xx, Y0); peca(topo, xx, Y1 - th, false, true); }
    for (let yy = Y0; yy < Y1; yy += lh) { peca(lado, X0, yy); peca(lado, X1 - lw, yy, true, false); }
    if (placa) peca(centro, Math.round((X0 + X1 - centro.img.naturalWidth * k) / 2), Y0);
    // os cantos
    const cw = canto.img.naturalWidth * k, ch = canto.img.naturalHeight * k;
    peca(canto, X0, Y0); peca(canto, X1 - cw, Y0, true, false);
    peca(canto, X0, Y1 - ch, false, true); peca(canto, X1 - cw, Y1 - ch, true, true);
    ctx.restore();
    ctx.imageSmoothingEnabled = suave;
    return true;
  }

  /**
   * Painel de moldura repetida (arte 96x96, borda de 16 px): os 4 cantos ficam 1:1, as laterais REPETEM um trecho do meio da borda (em vez
   * de esticar) e o miolo é preenchido com a cor do fundo. Usa a versão _hd, com cada pixel da arte numa escala inteira de pixels da tela
   * (k = round(esc * escala / f)) e tudo alinhado ao pixel, sem suavização. `esc`: quantos pixels internos vale 1 pixel da arte (2,5 ou 1).
   */
  private painelFino(x: number, y: number, w: number, h: number, esc = 2.5): boolean {
    const d = this.hdDe("/assets/hud/telas/paineis/painel_grande.png");
    if (!d || d.img.naturalWidth === 0) return false;
    const img = d.img, { ctx } = this;
    const S = this.scale * UNIT; // pixels da tela por unidade
    const k = Math.max(1, Math.round((esc * this.scale) / d.f)); // pixels da tela por pixel da imagem
    const b = 16 * d.f, iw = img.naturalWidth, ih = img.naturalHeight;
    const X0 = Math.round(x * S), Y0 = Math.round(y * S), X1 = Math.round((x + w) * S), Y1 = Math.round((y + h) * S);
    const W = X1 - X0, H = Y1 - Y0;
    const cs = Math.min(b * k, Math.floor(Math.min(W, H) / 2)), bs = Math.max(1, Math.floor(cs / k)); // canto na tela e na imagem
    const u = (px: number) => px / S;
    const suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const peca = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) =>
      ctx.drawImage(img, sx, sy, sw, sh, u(dx), u(dy), u(dw), u(dh));
    // o miolo
    ctx.fillStyle = "#080b2a";
    ctx.fillRect(u(X0 + cs), u(Y0), u(W - 2 * cs), u(H));
    ctx.fillRect(u(X0), u(Y0 + cs), u(W), u(H - 2 * cs));
    // o trecho do meio da borda que se repete (96 px da imagem, centrado)
    const L = Math.min(6 * b, iw - 2 * b), t0 = (iw - L) / 2, tl = L * k;
    const lados = (de: number, ate: number, desenha: (ini: number, larg: number) => void) => {
      for (let p = de; p < ate; p += tl) {
        const rest = ate - p;
        if (rest >= tl) desenha(p, tl);
        else desenha(ate - Math.min(tl, ate - de), Math.min(tl, ate - de)); // a última encosta no fim e sobrepõe a anterior (sem emenda nem fresta)
      }
    };
    const larg = (dw: number) => Math.min(L, Math.ceil(dw / k)); // pixels de imagem que cobrem `dw` pixels de tela
    lados(X0 + cs, X1 - cs, (ini, dw) => {
      peca(t0, 0, larg(dw), bs, ini, Y0, dw, cs);
      peca(t0, ih - bs, larg(dw), bs, ini, Y1 - cs, dw, cs);
    });
    lados(Y0 + cs, Y1 - cs, (ini, dh) => {
      peca(0, t0, bs, larg(dh), X0, ini, cs, dh);
      peca(iw - bs, t0, bs, larg(dh), X1 - cs, ini, cs, dh);
    });
    // os cantos
    peca(0, 0, bs, bs, X0, Y0, cs, cs);
    peca(iw - bs, 0, bs, bs, X1 - cs, Y0, cs, cs);
    peca(0, ih - bs, bs, bs, X0, Y1 - cs, cs, cs);
    peca(iw - bs, ih - bs, bs, bs, X1 - cs, Y1 - cs, cs, cs);
    ctx.imageSmoothingEnabled = suave;
    return true;
  }

  /** O medalhão da sala no estado (`normal`, `disponivel` ou `visitado`); o do chefe é o do chefe do ato. */
  private medalhao(tipo: RoomType, estado: "normal" | "disponivel" | "visitado", r: Rect, destaque?: EstadoDoDestaque): boolean {
    const nome = tipo === "boss" ? `medalhao_chefe_${CHEFE_DO_ATO[this.app.run.act] ?? "rei_ogro"}` : `medalhao_${MEDALHAO_DA_SALA[tipo]}_${estado}`;
    return this.pecaComDestaque(`mapa/${nome}`, r.x, r.y, r.w, r.h, destaque);
  }

  /** A trilha entre duas salas: uma estrada grossa de terra com borda escura e curva suave (Bézier); a percorrida, dourada e brilhante por cima. */
  private trilha(de: { x: number; y: number }, para: { x: number; y: number }, ativa: boolean): void {
    const { ctx } = this;
    const dx = (para.x - de.x) / 2;
    const tracar = (larg: number, cor: string) => {
      ctx.beginPath();
      ctx.moveTo(de.x, de.y);
      ctx.bezierCurveTo(de.x + dx, de.y, para.x - dx, para.y, para.x, para.y);
      ctx.lineWidth = larg;
      ctx.strokeStyle = cor;
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    tracar(5, "#2a1a10"); // a borda escura
    tracar(3.6, "#8a5d33"); // a terra
    tracar(2.2, "#b98448"); // o miolo mais claro
    tracar(0.8, "rgba(235,200,140,0.55)"); // o brilho do meio
    if (ativa) {
      ctx.shadowColor = "rgba(255,200,80,0.9)";
      ctx.shadowBlur = 8 * this.scale * UNIT;
      tracar(3.2, "#ffc94a");
      ctx.shadowBlur = 0;
      tracar(1.4, "#fff0a8");
    }
    ctx.restore();
  }

  private mapScreen(): void {
    const { ctx, app } = this;
    const run = app.run;
    const map = run.map;
    const novo = this.mapaNovoDoAto(run.act);
    definirMapaNovo(novo);
    this.plainBackground(undefined, `/assets/hud/telas/mapa/mapa_fundo_ato${run.act}.png`, novo);
    const sizes = map.floors.map((f) => f.length);
    const visited = new Set(run.path.map((p) => `${p.floor}:${p.index}`));
    const here = run.position;
    const reachable = new Set(availableRooms(run).map((n) => `${n.floor}:${n.index}`));
    const inicio = { x: MAPA_INICIO.x - rolagemDoMapa(), y: MAPA_INICIO.y };

    if (novo) this.mapaNovoDesenhar(sizes, visited, here, reachable);
    // Trilhas: as já percorridas e as que saem da sala atual (ou do início) em dourado; as outras, na cor do chão.
    else for (let j = 0; j < sizes[0]!; j++) {
      const para = nodeCenter(1, j, sizes[0]!, sizes.length);
      this.trilha(inicio, para, visited.has(`1:${j}`) || (!here && reachable.has(`1:${j}`)));
    }
    if (!novo) for (const floor of map.floors) {
      for (const node of floor) {
        const from = nodeCenter(node.floor, node.index, sizes[node.floor - 1]!, sizes.length);
        for (const j of node.next) {
          const to = nodeCenter(node.floor + 1, j, sizes[node.floor]!, sizes.length);
          const walked = visited.has(`${node.floor}:${node.index}`) && visited.has(`${node.floor + 1}:${j}`);
          const open = reachable.has(`${node.floor + 1}:${j}`) && (here ? here.floor === node.floor && here.index === node.index : false);
          this.trilha(from, to, walked || open);
        }
      }
    }
    // O início (a bandeira) e as salas.
    if (!novo) {
    const ri = { x: inicio.x - MAPA_INICIO.size / 2, y: inicio.y - MAPA_INICIO.size / 2, w: MAPA_INICIO.size, h: MAPA_INICIO.size };
    if (!this.peca(`mapa/medalhao_inicio_${here ? "visitado" : "normal"}`, ri.x, ri.y, ri.w, ri.h)) outlined(ctx, ri.x, ri.y, ri.w, ri.h, C.green);
    if (!here) this.heroiNoMedalhao(inicio.x, inicio.y);
    for (const floor of map.floors) for (const node of floor) this.mapNode(node, sizes[node.floor - 1]!, visited, here, reachable);
    }

    // Placa do ato e legenda.
    const pl = MAPA_PLACA;
    if (!this.peca("mapa/placa_titulo_ato", pl.x, pl.y, pl.w, pl.h)) outlined(ctx, pl.x, pl.y, pl.w, pl.h, C.gold);
    const titulo = `Ato ${run.act} · ${app.content.acts[run.act - 1]!.name}`;
    const grande = larguraMista(ctx, titulo, 12, true, 14) <= pl.w - 34; // o título grande quando cabe na placa; senão, o menor
    text(ctx, titulo, pl.x + pl.w / 2, pl.y + pl.h / 2 - (grande ? 7 : 4), { size: grande ? 12 : 8, px: grande ? 14 : undefined, bold: true, align: "center", color: "#ffe7a8", contorno: true, maxW: pl.w - 30 });
    this.legendaDoMapa();
    if (app.potionOffered) this.button(MAP_POTION, "Pegar poção (P)", app.hoverButton === "potion" ? "hover" : "normal");
    if (app.relicOffered) this.button(MAP_RELIC, "Pegar relíquia (R)", app.hoverButton === "relic" ? "hover" : "normal");
    // A dica da vez (a escolha da próxima sala etc.), logo acima da legenda.
    if (app.hoverRoom && !novo) text(ctx, app.infoLines()[0] ?? "", W / 2, MAPA_LEGENDA.y - 12, { align: "center", color: C.snow, contorno: true, maxW: W - 20 });
    if (run.phase === "won") this.wonOverlay();
  }

  // ---------- O mapa novo (marcos, trilhas carimbadas, props) ----------

  /** O ato tem as peças do mapa novo (`mapa/ato<N>/marco_combate_ato<N>.png` existe)? Enquanto carrega ou se não existe, vale o mapa de antes. */
  private mapaNovoDoAto(ato: number): boolean {
    return this.sprites.get(`/assets/hud/telas/mapa/ato${ato}/marco_combate_ato${ato}.png`) !== null;
  }

  private pecaDoAto(nome: string): { img: HTMLImageElement; f: number } | null {
    const a = this.app.run.act;
    return this.hdDe(`/assets/hud/telas/mapa/ato${a}/${nome}_ato${a}.png`);
  }

  private cacheDoMapa: { chave: string; trilhas: { de: string; para: string; a: PontoDoMapa; b: PontoDoMapa; pedras: Pedra[]; pegadas: Pegada[] }[]; props: Prop[]; combates: Map<string, 1 | 2 | 3> } | null = null;

  /** Trilhas carimbadas e props do mapa (sorteados pela semente do mapa), recalculados só quando o mapa muda. */
  private construirMapaDoAto(sizes: number[]): NonNullable<typeof this.cacheDoMapa> {
    const { run } = this.app;
    const floors = sizes.length;
    const chave = `${run.seed}|${run.act}|${sizes.join(",")}`;
    if (this.cacheDoMapa?.chave === chave) return this.cacheDoMapa;
    const semente = run.seed + run.act * 131;
    const ini = nodeTrilha({ x: MAPA_INICIO.x, y: MAPA_INICIO.y });
    const noMundo = (f: number, i: number) => nodeTrilha(nodeCenterMundo(f, i, sizes[f - 1]!, floors));
    const arestas: { de: string; para: string; a: PontoDoMapa; b: PontoDoMapa; id: number }[] = [];
    for (let j = 0; j < sizes[0]!; j++) arestas.push({ de: "0:0", para: `1:${j}`, a: ini, b: noMundo(1, j), id: j });
    for (const fl of run.map.floors) for (const n of fl) for (const j of n.next) arestas.push({ de: `${n.floor}:${n.index}`, para: `${n.floor + 1}:${j}`, a: noMundo(n.floor, n.index), b: noMundo(n.floor + 1, j), id: (n.floor * 10 + n.index) * 10 + j + 100 });
    const trilhas = arestas.map((e) => ({ de: e.de, para: e.para, a: e.a, b: e.b, pedras: pedrasDaTrilha(e.id, semente, e.a, e.b), pegadas: pegadasDaTrilha(e.id, semente, e.a, e.b) }));
    // Onde os props NÃO podem cair: os marcos (com folga em cima para o herói flutuando) e a estrada.
    const proibidas: Caixa[] = [];
    // Um prop nunca fica a menos de ~40 px (20 unidades) de uma sala: a caixa do marco (com o herói flutuando em cima) engordada.
    const marco = (c: PontoDoMapa, lado: number): Caixa => ({ x: c.x - lado / 2 - AFASTAMENTO_DO_PROP, y: c.y + MARCO.peDy - lado - 18 - AFASTAMENTO_DO_PROP, w: lado + 2 * AFASTAMENTO_DO_PROP, h: lado + 18 + 2 * AFASTAMENTO_DO_PROP });
    proibidas.push(marco({ x: MAPA_INICIO.x, y: MAPA_INICIO.y }, MARCO.lado));
    for (let f = 1; f <= floors; f++) for (let i = 0; i < sizes[f - 1]!; i++) proibidas.push(marco(nodeCenterMundo(f, i, sizes[f - 1]!, floors), f === floors ? MARCO.chefe : MARCO.lado));
    const pontos: PontoDoMapa[] = [];
    for (const e of arestas) for (let k = 0; k <= 40; k++) pontos.push(pontoDaCurva(e.a, e.b, k / 40));
    const xMax = xDoAndar(floors, floors) + MARCO.chefe / 2 + 20;
    // A área dos props: entre a placa do título e a legenda (faixas fixas da tela), em qualquer x do mundo.
    const area: Caixa = { x: 2, y: MAPA_PLACA.y + MAPA_PLACA.h + 6, w: xMax, h: MAPA_LEGENDA.y - 4 - (MAPA_PLACA.y + MAPA_PLACA.h + 6) };
    const props = propsDoMapa(semente, UNIT, area, proibidas, pontos);
    this.cacheDoMapa = { chave, trilhas, props, combates: variacoesDeCombate(run.map.floors, semente) };
    return this.cacheDoMapa;
  }

  /** Uma peça pequena (pedra, pegada) com o centro em (x, y), girada, 1 pixel da arte por pixel (sem suavizar). */
  private carimbo(nome: string, x: number, y: number, rot: number): void {
    const d = this.pecaDoAto(nome);
    if (!d) return;
    const { ctx } = this;
    const w = d.img.naturalWidth / d.f / UNIT, h = d.img.naturalHeight / d.f / UNIT;
    if (x < -w || x > W + w) return;
    const snap = (v: number) => Math.round(v * UNIT * this.scale) / (UNIT * this.scale);
    ctx.save();
    ctx.translate(snap(x), snap(y));
    if (rot) ctx.rotate(rot);
    ctx.drawImage(d.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  private mapaNovoDesenhar(sizes: number[], visited: Set<string>, here: { floor: number; index: number } | null, reachable: Set<string>): void {
    const { ctx, app } = this;
    const run = app.run;
    const floors = sizes.length;
    const mapa = this.construirMapaDoAto(sizes);
    const rol = rolagemDoMapa();
    const suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    // 1. A estrada: uma borda escura fina de cada lado; as pedras um pouco mais claras que o chão; as que saem da sala atual com um brilho
    // dourado fraco (e pedras ainda mais claras); as percorridas, com pegadas.
    for (const t of mapa.trilhas) {
      if (Math.max(t.a.x, t.b.x) - rol < -20 || Math.min(t.a.x, t.b.x) - rol > W + 20) continue;
      const de = t.de === "0:0" ? (here ? true : false) : visited.has(t.de);
      const andada = (t.de === "0:0" ? visited.has(t.para) : de && visited.has(t.para));
      const aberta = reachable.has(t.para) && (here ? t.de === `${here.floor}:${here.index}` : t.de === "0:0");
      const traco = (pts: { x: number; y: number }[], larg: number, cor: string) => {
        ctx.beginPath();
        pts.forEach((q, k) => (k === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
        ctx.lineWidth = larg; ctx.strokeStyle = cor; ctx.stroke();
      };
      ctx.save();
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (aberta && !andada) { // o brilho dourado fraco no trecho que leva às salas disponíveis
        const pulso = app.opcoes.reduzirMovimento ? 1 : 0.8 + 0.2 * Math.sin(app.time / 600);
        const meio = Array.from({ length: 25 }, (_, k) => { const p = pontoDaCurva(t.a, t.b, k / 24); return { x: p.x - rol, y: p.y }; });
        ctx.globalCompositeOperation = "lighter";
        traco(meio, MEIA_ESTRADA * 2 + 5, `rgba(255,200,90,${0.05 * pulso})`);
        traco(meio, MEIA_ESTRADA * 2 + 1.5, `rgba(255,205,110,${0.09 * pulso})`);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
      for (const p of t.pedras) this.carimbo(`pedra_trilha_${p.tipo}`, p.x - rol, p.y, p.rot);
      // as pedras mais claras que o chão (as das saídas da sala atual, ainda mais): a mesma pedra de novo, somando luz
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = aberta && !andada ? 0.4 : 0.16;
      for (const p of t.pedras) this.carimbo(`pedra_trilha_${p.tipo}`, p.x - rol, p.y, p.rot);
      ctx.restore();
      if (andada) {
        const pulso = app.opcoes.reduzirMovimento ? 1 : 0.85 + 0.15 * Math.sin(app.time / 500);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const g of t.pegadas) {
          const x = g.x - rol;
          if (x < -10 || x > W + 10) continue;
          const grad = ctx.createRadialGradient(x, g.y, 0, x, g.y, 7);
          grad.addColorStop(0, `rgba(255,205,110,${0.2 * pulso})`); grad.addColorStop(1, "rgba(255,205,110,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(x - 7, g.y - 7, 14, 14);
        }
        ctx.restore();
        for (const g of t.pegadas) this.carimbo(`pegada_${g.tipo}`, g.x - rol, g.y, g.rot);
      }
    }
    ctx.imageSmoothingEnabled = suave;
    // 2. Marcos e props juntos, do mais alto para o mais baixo na tela (quem está mais embaixo fica na frente).
    type Item = { y: number; desenhar: () => void };
    const itens: Item[] = mapa.props.map((p) => ({ y: p.y, desenhar: () => { this.pecaNoMundo(p.tipo, p.x - rol, p.y, true); } }));
    const ini = { x: MAPA_INICIO.x - rol, y: MAPA_INICIO.y };
    itens.push({ y: ini.y + MARCO.peDy, desenhar: () => { this.marcoDoMapa("marco_inicio", ini.x, ini.y + MARCO.peDy, "normal"); this.tufosDeFrente("0:0", ini.x, ini.y + MARCO.peDy, MARCO.lado, false); if (!here) this.heroiFlutuando(ini.x, ini.y + MARCO.peDy - MARCO.lado); } }); // a bandeira fica normal depois que o herói saiu
    const hover = app.hoverRoom;
    for (const fl of run.map.floors) for (const node of fl) {
      const c = nodeCenter(node.floor, node.index, sizes[node.floor - 1]!, floors);
      const key = `${node.floor}:${node.index}`;
      const isHere = here?.floor === node.floor && here.index === node.index;
      const chefe = node.floor === floors;
      const estado: "normal" | "disponivel" | "visitado" = reachable.has(key) ? "disponivel" : visited.has(key) && !isHere ? "visitado" : "normal";
      const sobMouse = !!hover && hover.floor === node.floor && hover.index === node.index;
      const nome = chefe ? `marco_chefe_${CHEFE_DO_ATO[run.act] ?? "rei_ogro"}` : node.type === "combat" && mapa.combates.get(key) !== 1 ? `marco_combate_${mapa.combates.get(key) ?? 1}` : `marco_${MEDALHAO_DA_SALA[node.type]}`;
      itens.push({ y: c.y + MARCO.peDy, desenhar: () => {
        const orb = this.orbitasDaSala(`${run.seed}|${run.act}|${key}`, key, estado === "disponivel", chefe ? MARCO.chefe : MARCO.lado);
        this.desenharOrbitas(orb, c.x, c.y + MARCO.peDy, true);
        this.marcoDoMapa(nome, c.x, c.y + MARCO.peDy, estado, sobMouse, isHere);
        this.desenharOrbitas(orb, c.x, c.y + MARCO.peDy, false);
        this.tufosDeFrente(key, c.x, c.y + MARCO.peDy, chefe ? MARCO.chefe : MARCO.lado, estado === "visitado");
        if (isHere) this.heroiFlutuando(c.x, c.y + MARCO.peDy - (chefe ? MARCO.chefe : MARCO.lado));
      } });
    }
    itens.sort((a, b) => a.y - b.y);
    for (const it of itens) it.desenhar();
    // 3. A dica do marco sob o mouse: o tipo da sala.
    if (hover) {
      const node = run.map.floors[hover.floor - 1]?.[hover.index];
      if (node) {
        const r = nodeRect(node.floor, node.index, sizes[node.floor - 1]!, floors);
        const alcance = reachable.has(`${node.floor}:${node.index}`);
        this.dicaDeItem(r, ROOM_NAMES[node.type]!, `Andar ${node.floor}`, ROOM_COLOR[node.type], alcance ? "Clique para entrar." : "Fora de alcance.");
      }
    }
  }

  /** Quando cada sala disponível passou a estar (ini) ou deixou de estar (fim) disponível: as partículas entram e saem com fade. */
  private orbitasPorSala = new Map<string, { ini: number; fim?: number }>();

  /** As partículas desta sala agora (com o fade de entrada/saída); vazio se não está disponível nem saindo. */
  private orbitasDaSala(semente: string, chave: string, disponivel: boolean, lado: number): OrbitaDesenhada[] {
    const agora = this.app.time;
    let e = this.orbitasPorSala.get(chave);
    if (disponivel) {
      if (!e) e = { ini: agora };
      else if (e.fim !== undefined) { e = { ini: agora - Math.min(1, fadeDaOrbita(agora, e.ini, e.fim)) * 450, }; } // voltou: retoma de onde o fade estava
      this.orbitasPorSala.set(chave, e);
    } else if (e && e.fim === undefined) { e.fim = agora; }
    if (!e) return [];
    const fade = fadeDaOrbita(agora, e.ini, e.fim);
    if (e.fim !== undefined && fade <= 0) { this.orbitasPorSala.delete(chave); return []; }
    const hash = semente.split("").reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7);
    return orbitasDoMarco(this.app.run.act, Math.abs(hash) % 100000, agora, { largura: lado, altura: lado }, fade, this.app.opcoes.reduzirMovimento);
  }

  /** As partículas de órbita de um marco com o pé em (cx, pe): as de trás (antes do marco, mais apagadas) ou as da frente; 1 pixel da arte por pixel. */
  private desenharOrbitas(lista: OrbitaDesenhada[], cx: number, pe: number, atras: boolean): void {
    if (lista.length === 0) return;
    const { ctx } = this;
    const antes = ctx.globalAlpha, suave = ctx.imageSmoothingEnabled;
    const snap = (v: number) => Math.round(v * UNIT * this.scale) / (UNIT * this.scale);
    for (const o of lista) {
      if (o.atras !== atras) continue;
      const d = this.pecaDoAto(`orbita_${o.tipo}`);
      if (!d) continue;
      const w = d.img.naturalWidth / d.f / UNIT, h = d.img.naturalHeight / d.f / UNIT;
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = antes * Math.max(0, Math.min(1, o.alfa));
      ctx.drawImage(d.img, snap(cx + o.x - w / 2), snap(pe - o.y - h / 2), w, h);
    }
    ctx.globalAlpha = antes;
    ctx.imageSmoothingEnabled = suave;
  }

  /** Um prop (rocha, toco, carroça...) com o pé em (x, y). */
  private pecaNoMundo(nome: string, x: number, y: number, cenario = false): void {
    const d = this.pecaDoAto(nome);
    if (!d) return;
    const { ctx } = this;
    const w = d.img.naturalWidth / d.f / UNIT, h = d.img.naturalHeight / d.f / UNIT;
    if (x < -w || x > W + w) return;
    const suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = this.suavizarHd(d.img.naturalWidth, w);
    // Os props são cenário: um pouco escurecidos e transparentes (~85%), para não parecerem salas.
    const comFiltro: boolean = "filter" in ctx;
    const alfa = ctx.globalAlpha;
    if (cenario) { ctx.globalAlpha = alfa * 0.85; if (comFiltro) ctx.filter = FILTRO_DO_CENARIO; }
    ctx.drawImage(d.img, Math.round((x - w / 2) * UNIT * this.scale) / (UNIT * this.scale), Math.round((y - h) * UNIT * this.scale) / (UNIT * this.scale), w, h);
    if (cenario) { ctx.globalAlpha = alfa; if (comFiltro) ctx.filter = "none"; }
    ctx.imageSmoothingEnabled = suave;
  }

  /** O contorno escuro fino (1–2 px) da silhueta, em cache por imagem: o `fino` do destaque pintado de escuro. */
  private contornosEscuros = new WeakMap<HTMLImageElement, { canvas: HTMLCanvasElement; margem: number } | null>();
  private contornoEscuro(img: HTMLImageElement, w: number): { canvas: HTMLCanvasElement; margem: number } | null {
    if (this.contornosEscuros.has(img)) return this.contornosEscuros.get(img) ?? null;
    const c = contornoDaImagem(img, img.naturalWidth / (w * UNIT));
    let out: { canvas: HTMLCanvasElement; margem: number } | null = null;
    if (c && typeof document !== "undefined") {
      const cv = document.createElement("canvas");
      cv.width = c.fino.width; cv.height = c.fino.height;
      const g = cv.getContext("2d");
      if (g) {
        g.drawImage(c.fino, 0, 0);
        g.globalCompositeOperation = "source-in";
        g.fillStyle = "rgba(14,9,6,0.92)";
        g.fillRect(0, 0, cv.width, cv.height);
        out = { canvas: cv, margem: c.margem };
      }
    }
    this.contornosEscuros.set(img, out);
    return out;
  }

  /** A base de luz no chão sob o marco: uma elipse achatada, clara e suave, na cor do ato (uma luz de palco). */
  private baseDeLuz(cx: number, pe: number, largura: number, forca: number): void {
    const { ctx } = this;
    const [r, g, b] = LUZ_DO_ATO[this.app.run.act] ?? LUZ_DO_ATO[1]!;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(cx, pe - 1);
    ctx.scale(1, 0.34);
    const rad = largura * 0.78;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    grad.addColorStop(0, `rgba(${r},${g},${b},${0.85 * forca})`);
    grad.addColorStop(0.6, `rgba(${r},${g},${b},${0.4 * forca})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
    ctx.restore();
  }

  /**
   * Um marco com o pé em (cx, pe), em brilho e saturação cheios, com o contorno escuro fino pela silhueta e uma base de luz no chão.
   * Disponível: contorno dourado pulsando, base de luz mais forte e flutuação leve; fora de alcance: normal; visitado: escurecido e dessaturado;
   * sob o mouse: contorno; sala atual: sombra no chão.
   */
  private marcoDoMapa(nome: string, cx: number, pe: number, estado: "normal" | "disponivel" | "visitado", sobMouse = false, atual = false): void {
    const d = this.pecaDoAto(nome);
    if (!d) return;
    const { ctx } = this;
    const w = d.img.naturalWidth / d.f / UNIT, h = d.img.naturalHeight / d.f / UNIT;
    if (cx < -w || cx > W + w) return;
    const sobe = estado === "disponivel" && !this.app.opcoes.reduzirMovimento ? (0.5 + 0.5 * Math.sin(this.app.time / 520 + cx * 0.07)) * 1.4 : 0; // 2–3 px
    const x = cx - w / 2, y = pe - h - sobe;
    this.baseDeLuz(cx, pe, w, estado === "disponivel" ? 1 : estado === "visitado" ? 0.35 : 0.6);
    if (atual) { // a sombra do herói no chão
      ctx.save();
      ctx.translate(cx, pe - 1);
      ctx.scale(1, 0.3);
      ctx.fillStyle = "rgba(6,4,10,0.45)";
      ctx.beginPath(); ctx.arc(0, 0, w * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const escuro = this.contornoEscuro(d.img, w);
    if (escuro) {
      const ux = w / d.img.naturalWidth, uy = h / d.img.naturalHeight;
      ctx.drawImage(escuro.canvas, x - escuro.margem * ux, y - escuro.margem * uy, (d.img.naturalWidth + 2 * escuro.margem) * ux, (d.img.naturalHeight + 2 * escuro.margem) * uy);
    }
    if (estado === "disponivel") this.destaqueDaImagem(d.img, x, y, w, h, "selecionado");
    else if (sobMouse) this.destaqueDaImagem(d.img, x, y, w, h, "hover");
    const suave = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = this.suavizarHd(d.img.naturalWidth, w);
    const temFiltro: boolean = "filter" in ctx;
    if (estado === "visitado") { if (temFiltro) ctx.filter = "grayscale(0.75) brightness(0.62)"; else ctx.globalAlpha = 0.6; }
    ctx.drawImage(d.img, x, y, w, h);
    if (estado === "visitado") { if (temFiltro) ctx.filter = "none"; else ctx.globalAlpha = 1; }
    ctx.imageSmoothingEnabled = suave;
  }

  /**
   * De 2 a 4 tufos de frente (`tufo_frente_1..4`) carimbados por cima da base do marco, só nos ~12 px (6 unidades) de baixo da peça, nunca no símbolo.
   * Posição, quantidade e tipo saem da semente e da sala (não mudam de um quadro para outro). Sem a arte, nada.
   */
  private tufosDeFrente(chave: string, cx: number, pe: number, lado: number, escuro: boolean): void {
    const semente = this.app.run.seed * 31 + this.app.run.act * 131 + chave.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
    const n = 2 + Math.floor(ruidoDoMapa(semente, 1) * 3);
    const { ctx } = this;
    const suave = ctx.imageSmoothingEnabled;
    if (escuro && "filter" in ctx) ctx.filter = "grayscale(0.75) brightness(0.62)";
    for (let k = 0; k < n; k++) {
      const d = this.pecaDoAto(`tufo_frente_${1 + Math.floor(ruidoDoMapa(semente, 10 + k) * 4)}`);
      if (!d) continue;
      let w = d.img.naturalWidth / d.f / UNIT, h = d.img.naturalHeight / d.f / UNIT;
      if (h > 6) { w *= 6 / h; h = 6; } // cobre só os 12 px de baixo
      const x = cx + (k + 0.5 - n / 2) * (lado * 0.62 / n) * 1.6 + (ruidoDoMapa(semente, 30 + k) - 0.5) * 4;
      if (x < -w || x > W + w) continue;
      ctx.imageSmoothingEnabled = this.suavizarHd(d.img.naturalWidth, w);
      ctx.drawImage(d.img, x - w / 2, pe + 1 - h, w, h);
    }
    if (escuro && "filter" in ctx) ctx.filter = "none";
    ctx.imageSmoothingEnabled = suave;
  }

  /** O retrato do herói, pequeno, flutuando acima do marco onde ele está (`topo` = o alto do marco), com moldura dourada e uma sombra no chão. */
  private heroiFlutuando(cx: number, topo: number): void {
    const { ctx } = this;
    const bob = this.app.opcoes.reduzirMovimento ? 0 : Math.sin(this.app.time / 380) * 1.5;
    let cy = topo - 4 + bob;
    const pl = MAPA_PLACA;
    if (cx > pl.x - 12 && cx < pl.x + pl.w + 12) cy = Math.max(cy, pl.y + pl.h + 12); // sob a placa do título, o retrato desce para não ficar atrás dela
    // a moldura: um anel escuro por fora, o dourado e um fio claro por dentro
    ctx.save();
    ctx.strokeStyle = "rgba(14,9,6,0.9)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, 11.2, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    this.heroiNoMedalhao(cx, cy);
    ctx.save();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 10.4, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,240,180,0.7)"; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.arc(cx, cy, 9.6, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // a sombra do retrato no marco, bem pequena
    ctx.save();
    ctx.translate(cx, cy + 14);
    ctx.scale(1, 0.3);
    ctx.fillStyle = "rgba(6,4,10,0.35)";
    ctx.beginPath(); ctx.arc(0, 0, 8 - Math.min(2, Math.max(-2, bob)) * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** A legenda de baixo: o ícone de cada tipo de sala e o nome, em fila, dentro do painel. */
  private legendaDoMapa(): void {
    const { ctx } = this;
    const l = MAPA_LEGENDA;
    if (!this.peca("mapa/painel_legenda", l.x, l.y, l.w, l.h)) outlined(ctx, l.x, l.y, l.w, l.h, C.slate);
    const itens = (["combat", "elite", "rest", "shop", "event", "treasure"] as const).map((t) => ({ t, nome: ROOM_NAMES[t]! }));
    const medir = measurer(ctx, 7, true, 8);
    const icone = 12, folga = 3;
    const larguras = itens.map((i) => icone + folga + Math.ceil(medir(i.nome)));
    const gap = Math.max(3, (l.w - 20 - larguras.reduce((a, b) => a + b, 0)) / (itens.length - 1));
    let x = l.x + 10;
    itens.forEach((it, k) => {
      const r = { x, y: l.y + (l.h - icone) / 2, w: icone, h: icone };
      if (!this.peca(`mapa/legenda_${MEDALHAO_DA_SALA[it.t]}`, r.x, r.y, r.w, r.h)) outlined(ctx, r.x, r.y, r.w, r.h, ROOM_COLOR[it.t]);
      text(ctx, it.nome, x + icone + folga, l.y + l.h / 2 - 4, { size: 7, px: 8, bold: true, color: C.snow, contorno: true });
      x += larguras[k]! + gap;
    });
  }

  /** O rosto do herói dentro do medalhão (a sala onde ele está, ou o início). */
  private heroiNoMedalhao(cx: number, cy: number): void {
    const { ctx, app } = this;
    const ret = this.retratos.get(app.run.character);
    const r = 9.5;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = C.ink;
    ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    if (ret?.temRostoDeCombate) ret.desenharRostoDeCombate(ctx, expressaoAgora({ vitoria: false, morto: false, msDesdeODano: 1e9 }), cx - 12, cy - 12.5, 1, UNIT);
    ctx.restore();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  private mapNode(
    node: MapNode, count: number, visited: Set<string>, here: { floor: number; index: number } | null, reachable: Set<string>,
  ): void {
    const { ctx, app } = this;
    const r = nodeRect(node.floor, node.index, count, app.run.map.floors.length);
    const key = `${node.floor}:${node.index}`;
    const isHere = here?.floor === node.floor && here.index === node.index;
    const done = visited.has(key) && !isHere;
    const open = reachable.has(key);
    const estado = open ? "disponivel" : done ? "visitado" : "normal";
    // A arte "disponível" traz o brilho: ocupa um pouco mais que o medalhão (pulsa devagar).
    const pulso = open && !app.opcoes.reduzirMovimento ? 1 + 0.06 * Math.sin(app.time / 250) : 1;
    const g = { x: r.x - (r.w * (pulso - 1)) / 2, y: r.y - (r.h * (pulso - 1)) / 2, w: r.w * pulso, h: r.h * pulso };
    const hover = app.hoverRoom;
    const sobMouse = !!hover && hover.floor === node.floor && hover.index === node.index;
    const desenhou = this.medalhao(node.type, estado, g, sobMouse ? "hover" : undefined);
    if (!desenhou) {
      ctx.globalAlpha = done ? 0.5 : 1;
      outlined(ctx, r.x, r.y, r.w, r.h, ROOM_COLOR[node.type]);
      text(ctx, ROOM_LETTER[node.type], r.x + r.w / 2, r.y + Math.floor((r.h - 8) / 2), { bold: true, align: "center", color: node.type === "treasure" ? C.ink : C.snow, shadow: node.type !== "treasure" });
      ctx.globalAlpha = 1;
      if (open) strokeRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, C.gold);
    }
    if (isHere) this.heroiNoMedalhao(r.x + r.w / 2, r.y + r.h / 2);
    if (sobMouse && !desenhou) strokeRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, C.ice); // sem a arte do medalhão: a caixa de reserva
  }

  private campfireScreen(): void {
    const { ctx, app } = this;
    const run = app.run;
    this.plainBackground("fogueira");
    // O herói, parado junto ao fogo (ainda não há pose sentada).
    this.animarHeroiDeTela(run.character);
    this.heroiGrande(run.character, 152, 167, 92, false, 0.62);
    const botao = (r: Rect, icone: string, titulo: string, desc: string, estado: "normal" | "hover" | "off" | "active") => {
      const nome = { normal: "normal", hover: "hover", active: "pressionado", off: "desligado" }[estado];
      if (!this.peca(`botoes/botao_grande_fogueira_${nome}`, r.x, r.y, r.w, r.h)) { this.button(r, titulo, estado); return; }
      // A arte nova (fogueira_<ação>) quando existir; até lá, a de antes.
      if (!this.peca(`icones/fogueira_${icone}`, r.x + 12, r.y + r.h / 2 - 23, 46, 46)) this.peca(`icones/${icone}`, r.x + 12, r.y + r.h / 2 - 23, 46, 46);
      rect(ctx, r.x + 62, r.y + 10, 0.6, r.h - 20, "#b98b3e");
      text(ctx, titulo, r.x + 72, r.y + 12, { size: 12, px: 16.5, bold: true, color: "#ffe7a8", maxW: r.w - 78 });
      text(ctx, desc, r.x + 72, r.y + 38, { size: 8, px: 9, bold: true, color: C.snow, maxW: r.w - 78 });
    };
    botao(CAMP_REST, "descansar", "Descansar", `Recupera ${Math.round(campfireHealRate(app.content, app.run) * 100)}% da vida`, app.hoverButton === "rest" ? "hover" : "normal");
    botao(CAMP_UPGRADE, "melhorar", "Melhorar", "Melhora uma carta", app.upgrading ? "active" : app.hoverButton === "upgrade" ? "hover" : "normal");
    this.potionUi("campfire");
    // A lista do baralho só aparece ao escolher Melhorar, num painel que cobre os botões da fogueira.
    if (app.upgrading) {
      this.moldeDaLista("Melhorar uma carta", "Cancelar", app.hoverButton === "skip");
      this.gradeDoBaralho((id) => !!upgradedId(app.content, id), true);
    }
    this.previaDeMelhoria();
  }

  /** "x2": quantas cópias desta carta (a base e a melhorada) já estão no baralho, em letra pequena creme com contorno, centrada em `cx`. Com 0, nada. */
  private copiasNoBaralho(id: string, cx: number, y: number): void {
    const n = this.app.ownedCount(id.replace(/\+$/, ""));
    if (n < 1) return;
    text(this.ctx, `x${n}`, cx, y, { size: 8, px: 7, bold: true, align: "center", color: "#f4e6bd", contorno: true });
  }

  /** A etiqueta de preço (moeda e valor) centrada em `cx`; em vermelho quando o herói não tem ouro. */
  /** A arte da relíquia (sem caixa), centrada em `cx` com o topo em `y` e `tam` unidades de lado; sem arte, o quadradinho de antes. */
  /** O ícone da poção (pocoes/32 nos espaços pequenos, pocoes/ de 64 px nos maiores); sem a arte dela, a poção genérica. */
  private iconeDePocao(id: string, x: number, y: number, tam: number): void {
    const { ctx } = this;
    const caminho = tam <= 20 ? `/assets/pocoes/32/pocao_${id}.png` : `/assets/pocoes/pocao_${id}.png`;
    const img = this.sprites.get(caminho);
    if (img && img.naturalWidth > 0) {
      const suave = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = this.suavizarHd(img.naturalWidth, tam);
      ctx.drawImage(img, x, y, tam, tam);
      ctx.imageSmoothingEnabled = suave;
      return;
    }
    this.peca("icones/pocao_cura", x, y, tam, tam);
  }

  private iconeDeRelic(def: RelicDef, cx: number, y: number, tam: number): void {
    const img = this.sprites.get(def.sprite ?? caminhoDaRelic(def));
    if (img && img.naturalWidth > 0) {
      const px = Math.max(1, Math.round(tam * UNIT * this.scale));
      const c = this.reliquiaReduzida(def.sprite ?? caminhoDaRelic(def), img, px);
      if (c) this.ctx.drawImage(c, cx - tam / 2, y, tam, tam);
      else this.ctx.drawImage(img, cx - tam / 2, y, tam, tam);
      this.joiaDaRelic(def, cx + tam / 2 - 5, y);
      return;
    }
    this.relicChip({ x: cx - 7, y: y + 7, w: 14, h: 14 }, def, false, false);
  }

  private etiquetaDePreco(cx: number, y: number, texto: string, cor: string, w = 38): void {
    const { ctx } = this;
    if (!this.peca("loja/etiqueta_preco", cx - w / 2, y, w, 11.5)) rect(ctx, cx - w / 2, y, w, 11.5, C.ink);
    const moeda = texto !== "VENDIDO";
    if (moeda) this.nova("icone_ouro", cx - w / 2 + 3.5, y + 1, 9.5, 9.5);
    text(ctx, texto, cx + (moeda ? 4 : 0), y + 2.2, { size: 8, px: moeda ? 10.5 : 8, bold: true, align: "center", color: cor, contorno: true, maxW: w - 12 });
  }

  private shopScreen(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const shop = run.shop!;
    this.plainBackground(undefined, `/assets/cenarios/ato${this.app.run.act}/ato${this.app.run.act}_loja_tela.webp`);
    const cor = (preco: number, vendido: boolean) => (vendido ? C.mist : preco > run.gold ? C.coral : C.snow);
    const nomeDoHeroi = content.characters[run.character]?.name ?? "";

    // Um painel centralizado com as cartas do herói e a faixa de título; o preço fica embaixo de cada carta.
    const faixa = (r: Rect, titulo: string, w: number) => {
      const fx = r.x + r.w / 2 - w / 2;
      if (!this.painelGrande(r.x, r.y, r.w, r.h, true)) outlined(ctx, r.x, r.y, r.w, r.h, C.night);
      this.painelPequeno({ x: fx, y: r.y - 2, w, h: 16 }, titulo, true); // centrada na borda de cima (a moldura tem 12 unidades)
    };
    faixa(LOJA_CARTAS, `Cartas ${artigoDoHeroi(nomeDoHeroi)} ${nomeDoHeroi}`, 150);
    shop.cards.forEach((item, i) => {
      const r = shopCardRect(i);
      const hover = app.hoverShop?.kind === "card" && app.hoverShop.index === i;
      if (item.sold) this.card(content.cards[item.id]!, r.x, r.y, { dim: true, selected: false, escala: LOJA_CARTA_SCALE });
      else this.cartaComHover(content.cards[item.id]!, r, hover, { escala: LOJA_CARTA_SCALE });
      this.etiquetaDePreco(r.x + r.w / 2, r.y + r.h + 1.5, item.sold ? "VENDIDO" : `${item.price}`, cor(item.price, item.sold), 37.5);
      if (!item.sold) this.copiasNoBaralho(item.id, r.x + r.w / 2, r.y + r.h + 13.5); // logo abaixo do preço
    });

    // Relíquias e poções, cada uma num pedestal.
    const pedestal = (r: Rect, hover: boolean, sold: boolean, preco: number, icone: (cx: number, y: number) => void) => {
      const cx = r.x + r.w / 2;
      ctx.globalAlpha = sold ? 0.4 : 1;
      this.pecaComDestaque("loja/pedestal", cx - 15, r.y + 21, 30, 25.4, hover && !sold ? "hover" : undefined);
      icone(cx, r.y);
      ctx.globalAlpha = 1;
      this.etiquetaDePreco(cx, r.y + 36, sold ? "VENDIDO" : `${preco}`, cor(preco, sold), 37.5);
    };
    const rl = LOJA_RELIQUIAS, po = LOJA_POCOES;
    for (const [p, t] of [[rl, "Relíquias"], [po, "Poções"]] as const) faixa(p, t, 74);
    shop.relics.forEach((item, i) => {
      const def = content.relics[item.id]!;
      const hover = app.hoverShop?.kind === "relic" && app.hoverShop.index === i;
      pedestal(shopRelicRect(i), hover, item.sold, item.price, (cx, y) => this.iconeDeRelic(def, cx, y - 1, 28));
    });
    shop.potions.forEach((item, i) => {
      const def = content.potions[item.id]!;
      const hover = app.hoverShop?.kind === "potion" && app.hoverShop.index === i;
      const full = run.potions.length >= potionSlotsOf(content, run) && !item.sold;
      pedestal(shopPotionRect(i), hover, item.sold || full, item.price, (cx, y) => {
        this.iconeDePocao(item.id, cx - 13, y + 1, 26);
      });
    });

    // Remover carta e Sair.
    const rm = removalPrice(content, run);
    const esgotada = shopRemovalsLeft(content, run) <= 0;
    const rr = SHOP_REMOVE;
    const semOuro = esgotada || run.gold < rm;
    const hoverRm = app.hoverShop?.kind === "remove" || app.removing;
    if (!this.pecaComDestaque("loja/painel_remover", rr.x, rr.y, rr.w, rr.h, hoverRm ? "hover" : undefined)) { outlined(ctx, rr.x, rr.y, rr.w, rr.h, C.night); if (hoverRm) strokeRect(ctx, rr.x, rr.y, rr.w, rr.h, C.gold); }
    text(ctx, esgotada ? "Remoção esgotada" : "Remover carta", rr.x + rr.w / 2, rr.y + 5.5, { size: 8, px: 9.5, bold: true, align: "center", color: semOuro ? C.mist : C.snow, maxW: rr.w - 8 });
    if (!esgotada) {
      this.nova("icone_ouro", rr.x + rr.w / 2 - 14, rr.y + 17, 10, 10);
      text(ctx, `${rm}`, rr.x + rr.w / 2 - 1, rr.y + 17.5, { size: 8, px: 10.5, bold: true, color: run.gold < rm ? C.coral : C.snow, contorno: true });
    }
    this.botaoLargo(SHOP_LEAVE, "Sair", app.hoverShop?.kind === "leave" ? "hover" : "normal");

    this.potionUi("shop");
    if (run.potions.length > 0) text(ctx, "Suas poções (clique para descartar)", 176, 21, { color: C.mist, contorno: true });
    if (app.removing) this.removeOverlay();
    if (app.hoverShop && app.hoverShop.kind !== "card" && app.hoverShop.kind !== "relic" && app.hoverShop.kind !== "potion") this.infoAt(66, W / 2);
  }

  private shopRow(r: Rect, hover: boolean, sold: boolean): void {
    outlined(this.ctx, r.x, r.y, r.w, r.h, hover && !sold ? C.dusk : C.night);
    if (hover && !sold) strokeRect(this.ctx, r.x, r.y, r.w, r.h, C.gold);
  }

  /** Grade do baralho para escolher a carta a remover (loja). */
  private removeOverlay(): void {
    const { app } = this;
    this.deckPicker("Remover uma carta", () => true, true);
    if (app.upgradeAlvo === null) text(this.ctx, `${removalPrice(app.content, app.run)} de ouro`, LISTA_PAINEL.x + 12, DECK_CLOSE.y + 7, { color: C.gold });
    this.previaDeMelhoria(); // a confirmação, depois do clique numa carta
  }

  /** Grade do baralho para escolher uma carta; as que `pickable` recusa ficam apagadas. */
  private deckPicker(title: string, pickable: (id: string) => boolean, cancelavel = false, melhoria = false): void {
    const { app } = this;
    this.moldeDaLista(title, cancelavel ? "Cancelar" : null, app.hoverButton === "skip");
    this.gradeDoBaralho(pickable, melhoria);
  }

  /** Quebra o texto em linhas que cabem em `maxW` e desenha; devolve quantas linhas saíram. */
  private paragraph(s: string, cx: number, y: number, maxW: number, color: string): number {
    const lines = wrapLines(measurer(this.ctx, 8, false), s, maxW);
    lines.forEach((l, i) => text(this.ctx, l, cx, y + i * 11, { align: "center", color }));
    return lines.length;
  }

  /** Separa a descrição de uma opção em o que ela custa (vermelho) e o que dá (verde). */
  private custoEGanho(desc: string): { custo: string; ganho: string; neutro: string } {
    const m = desc.match(/^(.*?)\s+e\s+(ganha.*)$/i);
    if (m) return { custo: m[1]!, ganho: m[2]!, neutro: "" };
    if (/^(ganha|recebe|cura|ganhe)/i.test(desc)) return { custo: "", ganho: desc, neutro: "" };
    if (/^(perde|paga|sofre|gasta|remove|abre mão)/i.test(desc)) return { custo: desc, ganho: "", neutro: "" };
    return { custo: "", ganho: "", neutro: desc };
  }

  private eventScreen(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const ev = run.event!;
    const def = content.events[ev.id]!;
    this.plainBackground("evento");
    const prompt = ev.prompt;
    if (prompt) restaurarLayoutDoEvento();
    else aplicarLayoutDoEvento(ev.chosen === null
      ? { linhasDoTexto: wrapLines(measurer(ctx, 8, false), def.text, 250).length, opcoes: def.options.length, desfecho: false }
      : { linhasDoTexto: ev.log.length, opcoes: 0, desfecho: true });
    const P = EVENT_PAINEL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h)) outlined(ctx, P.x, P.y, P.w, P.h, C.night);
    // A imagem do cenário de evento do ato no topo do painel (por enquanto, o próprio cenário recortado).
    const im = EVENT_IMAGEM;
    const arq = escolherCenario(run.act, "evento", run.seed + run.fights);
    const img = arq ? this.sprites.get(arq) : null;
    if (img && img.naturalWidth > 0) {
      const sw = img.naturalWidth, sh = Math.min(img.naturalHeight, sw * (im.h / im.w));
      ctx.drawImage(img, 0, Math.round((img.naturalHeight - sh) * 0.3), sw, sh, im.x, im.y, im.w, im.h);
    } else rect(ctx, im.x, im.y, im.w, im.h, C.ink);
    strokeRect(ctx, im.x, im.y, im.w, im.h, C.gold);
    this.cabecalhoDeEscolha(W / 2, EVENT_COLUNA.nomeY, 0, def.name, 14.5, "#ffe7a8");

    if (ev.chosen === null) {
      this.paragraph(def.text, W / 2, EVENT_COLUNA.textoY, 250, C.snow);
      def.options.forEach((o, i) => {
        const r = eventOptionRect(i);
        const blocked = eventOptionBlocked(content, run, o);
        const hover = app.hoverOption === i && !blocked;
        const arte = `botoes/botao_opcao_evento_${blocked ? "desligado" : hover ? "hover" : "normal"}`;
        if (!this.peca(arte, r.x, r.y, r.w, r.h)) outlined(ctx, r.x, r.y, r.w, r.h, blocked ? C.slate : hover ? C.green : C.teal);
        const cy = r.y + r.h / 2 - 5;
        this.textoQueCabe(o.text, r.x + 13, cy, { px: 10.5, bold: true, color: blocked ? C.mist : C.snow, maxW: 110 });
        if (blocked) { this.textoQueCabe(blocked, r.x + r.w - 14, cy + 1, { px: 9, align: "right", color: C.coral, maxW: 130 }); return; }
        const { custo, ganho, neutro } = this.custoEGanho(o.description);
        const curto = (t: string, ganhoDoTexto: boolean) => t.replace(ganhoDoTexto ? /^(ganha|ganhe|recebe)\s+/i : /^(perde|perca|paga|sofre|gasta)\s+/i, ganhoDoTexto ? "+" : "−").replace(/\s+de ouro/i, " ouro").replace(/\.$/, "");
        let x = r.x + r.w - 14;
        if (ganho) { x -= this.textoQueCabe(curto(ganho, true), x, cy + 1, { px: 9.5, bold: true, align: "right", color: C.lime, maxW: 110 }) + 12; }
        if (custo) this.textoQueCabe(curto(custo, false), x, cy + 1, { px: 9.5, bold: true, align: "right", color: C.coral, maxW: Math.max(60, x - (r.x + 13 + 110) - 4) });
        if (neutro) this.textoQueCabe(neutro.replace(/\.$/, ""), x, cy + 1, { px: 9.5, bold: true, align: "right", color: C.mist, maxW: 120 });
      });
    } else if (prompt?.type === "pickCard") {
      this.painelPequeno({ x: 190, y: 114, w: 100, h: 14 }, "Escolha 1 carta");
      prompt.cards.forEach((id, i) => {
        const r = rewardCardRect(i, prompt.cards.length, "evento");
        this.cartaComHover(content.cards[id]!, r, app.hoverCard === i, { escala: 1.1 });
      });
    } else if (prompt) {
      const left = prompt.type === "removeCard" && prompt.left > 1 ? ` (${prompt.left} cartas)` : "";
      const upgradable = prompt.type === "upgradeCard";
      this.deckPicker(upgradable ? "Melhorar uma carta" : `Remover uma carta${left}`, (id) => !upgradable || !!upgradedId(content, id), false, upgradable);
    } else {
      ev.log.forEach((l, i) => text(ctx, l, W / 2, EVENT_COLUNA.textoY + i * 13, { align: "center", color: C.snow, maxW: 250 }));
      this.botaoLargo(EVENT_CONTINUE, "Continuar", app.hoverButton === "skip" ? "hover" : "normal");
    }
    if (prompt?.type === "upgradeCard") this.previaDeMelhoria();
  }

  private treasureScreen(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const t = run.treasure!;
    this.plainBackground("tesouro");
    const c = TREASURE_CHEST;
    // O baú (fecha ou abre, brilhando) e, aberto, a relíquia flutuando acima dele.
    const hoverBau = app.hoverButton === "skip" && !t.opened;
    if (!this.pecaComDestaque(`tesouro/bau_${t.opened ? "aberto_brilhando" : "fechado"}`, c.x, c.y, c.w, c.h, hoverBau ? "hover" : undefined)) {
      rect(ctx, c.x, c.y + 30, c.w, c.h - 30, C.plum);
      rect(ctx, c.x, c.y + 14, c.w, 18, C.red);
    }
    if (t.opened && t.relic) {
      const def = content.relics[t.relic]!;
      const flutua = app.opcoes.reduzirMovimento ? 0 : Math.sin(app.time / 400) * 2;
      const g = ctx.createRadialGradient(c.x + c.w / 2, c.y - 4 + flutua, 4, c.x + c.w / 2, c.y - 4 + flutua, 34);
      g.addColorStop(0, "rgba(255,205,117,0.55)"); g.addColorStop(1, "rgba(255,205,117,0)");
      ctx.fillStyle = g;
      ctx.fillRect(c.x + c.w / 2 - 36, c.y - 42 + flutua, 72, 76);
      this.iconeDeRelic(def, c.x + c.w / 2, c.y - 34 + flutua, 52);
    }
    // O painel à direita: título, a relíquia (ou o ouro) e o botão.
    const relicDef = t.opened && t.relic ? content.relics[t.relic]! : null;
    const M = TESOURO_MEDIDAS;
    const textoDoOuro = `+${t.gold} de ouro!`;
    // Os blocos que existem e a largura de cada um: o painel mede só isso (descrição quebrada na largura máxima, depois na que sobra).
    const linhasMax = relicDef ? wrapLines(measurer(ctx, 8, false), relicDef.description ?? "", M.maxW - 2 * M.lateral) : [];
    const medir8 = measurer(ctx, 8, false);
    const larguraDoTexto = relicDef
      ? Math.max(22 + 4 + larguraMista(ctx, relicDef.name, 8, true, 11), ...linhasMax.map((l) => medir8(l)))
      : t.opened ? 10 + 3 + larguraMista(ctx, textoDoOuro, 12, true) : 0;
    const placaW = this.medirPlaca(160, "Tesouro", 15).w;
    const L = aplicarLayoutDoTesouro({ aberto: t.opened, linhasDaDescricao: linhasMax.length, oferece: app.relicOffered, comRelic: !!relicDef, larguraDaPlaca: placaW, larguraDoTexto });
    const P = TREASURE_PAINEL;
    if (!this.painelGrande(P.x, P.y, P.w, P.h, true)) outlined(ctx, P.x, P.y, P.w, P.h, C.night);
    this.placaTitulo({ x: P.x + P.w / 2 - 80, y: P.y - (34 - M.placaDentro), w: 160, h: 34 }, "Tesouro", "ouro");
    const cx = P.x + P.w / 2;
    if (!t.opened) {
      this.botaoLargo(TREASURE_BUTTON, "Abrir", app.hoverButton === "skip" ? "hover" : "normal");
    } else {
      if (relicDef) {
        const nomeW = larguraMista(ctx, relicDef.name, 8, true, 11), linhaW = 22 + 4 + nomeW, x0 = cx - linhaW / 2;
        this.iconeDeRelic(relicDef, x0 + 11, P.y + L.cabecalhoY, 22);
        text(ctx, relicDef.name, x0 + 26, P.y + L.cabecalhoY + 5, { size: 8, px: 11, bold: true, color: "#ffe7a8" });
        rect(ctx, P.x + M.lateral, P.y + L.regraY, P.w - 2 * M.lateral, 0.5, C.gold);
        this.paragraph(relicDef.description ?? "", cx, P.y + L.textoY, P.w - 2 * M.lateral, C.snow);
      } else {
        // Só ouro: a moeda ao lado do texto.
        const tw = larguraMista(ctx, textoDoOuro, 12, true), total = 10 + 3 + tw, x0 = cx - total / 2;
        this.nova("icone_ouro", x0, P.y + L.ouroY + 1, 10, 10);
        text(ctx, textoDoOuro, x0 + 13, P.y + L.ouroY, { size: 12, bold: true, color: C.gold, contorno: true });
      }
      if (app.relicOffered) {
        this.botaoLargo(TREASURE_TAKE, "Pegar relíquia", app.hoverButton === "relic" ? "hover" : "normal");
        this.botaoLargo(TREASURE_BUTTON, "Seguir sem a relíquia", app.hoverButton === "skip" ? "hover" : "normal");
      } else this.botaoLargo(TREASURE_BUTTON, "Continuar", app.hoverButton === "skip" ? "hover" : "normal");
    }
  }

  private wonOverlay(): void {
    const { ctx, app } = this;
    const run = app.run;
    rect(ctx, 0, 0, W, H, "rgba(26,28,44,0.85)");
    tituloEmFonte(ctx, "VITÓRIA!", W / 2, 80, { size: 24, align: "center", color: C.gold });
    text(ctx, "O Dragão do Cume caiu e a run terminou.", W / 2, 120, { align: "center", color: C.snow });
    text(ctx, `${run.fights} combates, ${run.gold} de ouro, baralho de ${run.deck.length} cartas, ${run.hp}/${run.maxHp} PV`, W / 2, 136, { align: "center", color: C.mist, maxW: W - 12 });
    text(ctx, "Clique ou aperte Enter para uma nova run", W / 2, 160, { align: "center", color: C.gold });
  }

  // ---------- Sobreposições ----------

  private drawBanner(): void {
    const { ctx, game } = this;
    if (!this.banner) return;
    const t = (game.time - this.banner.t0) / 1000;
    if (t >= 1) { this.banner = null; return; }
    ctx.globalAlpha = t < 0.15 ? t / 0.15 : t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    tituloEmFonte(ctx, this.banner.text, W / 2, 96, { size: 16, align: "center", color: C.gold });
    ctx.globalAlpha = 1;
  }

  private resultOverlay(): void {
    const { ctx, game } = this;
    if (!game.result || game.busy) return;
    rect(ctx, 0, 0, W, H, "rgba(26,28,44,0.8)");
    const won = game.result === "won";
    tituloEmFonte(ctx, won ? "VITÓRIA!" : "DERROTA", W / 2, 80, { size: 24, align: "center", color: won ? C.gold : C.rose });
    text(ctx, `${game.state.player.hp}/${game.state.player.maxHp} PV, ${game.state.turn} turnos`, W / 2, 124, { align: "center", color: C.snow });
    text(ctx, `${this.app.resultHint} (ou Enter)`, W / 2, 144, { align: "center", color: C.gold, maxW: W - 12 });
  }
}

// ---------- Primitivas ----------

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** "dd/mm/aaaa hh:mm" (horário local), ou um traço se a data não é conhecida. */
export function formatarData(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function outlined(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  rect(ctx, x - 1, y - 1, w + 2, h + 2, C.ink);
  rect(ctx, x, y, w, h, fill);
}

function strokeRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  rect(ctx, x, y, w, 1, color);
  rect(ctx, x, y + h - 1, w, 1, color);
  rect(ctx, x, y, 1, h, color);
  rect(ctx, x + w - 1, y, 1, h, color);
}

function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5);
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2, 1);
  }
}

/** Fonte do jogo em pixels da carta montada (8 e 16 px ficam nítidos: a fonte é desenhada numa grade de 8). */
/** Fonte do texto das cartas (nome em negrito). */
const fonteDaCarta = (px: number, negrito: boolean) => nunito ? `${negrito ? 900 : 800} ${px}px ${FONTE_NUNITO}` : `${negrito ? "700 " : "400 "}${px}px ${FONTE_DAS_CARTAS}`;
const fontFor = (size: number, bold: boolean, px?: number) => nunito ? `${bold ? 900 : 800} ${px ?? snapSize(size) * 0.9}px ${FONTE_NUNITO}` : `${bold ? "700 " : "400 "}${snapSize(size)}px ${FONTE_DAS_CARTAS}`;

/** Nas telas da run e no combate a fonte é a Nunito (800 e 900, contorno escuro e sombra leve); no resto, a Heroi Texto. */
let nunito = false;
/** Pixels físicos por pixel interno: o texto (e a camada HD) cai na grade da tela, não na de 960x540. */
let escalaFisica = 1;
const snapFis = (v: number): number => Math.round(v * UNIT * escalaFisica) / (UNIT * escalaFisica);
const FONTE_NUNITO = '"Nunito", sans-serif';

/** A arte de 64 px de cada relíquia (public/assets/reliquias/reliquia_<id>.png), se o dado não traz outra. */
const caminhoDaRelic = (def: { id: string }): string => `/assets/reliquias/reliquia_${def.id}.png`;
/** O ícone de 32 px da relíquia (fileira da run e do combate). */
const caminhoDaRelic32 = (def: { id: string }): string => `/assets/reliquias/32/reliquia_${def.id}.png`;

/** "da" ou "do" antes do nome do herói (Cartas da Maga, Cartas do Guerreiro). */
const artigoDoHeroi = (nome: string): string => (/a$/i.test(nome) ? "da" : "do");

/** Medidor de largura de texto no tamanho e peso dados. */
/** Leva uma medida em unidades de tela ao pixel interno inteiro mais próximo (1 unidade = UNIT pixels internos). */
const pxInterno = (v: number): number => Math.round(v * UNIT) / UNIT;

/** Cores do Necromante: roxo-escuro e verde espectral. */
const ROXO_ESCURO = "#3a1d5c";
const ESPECTRAL_ESCURO = "#1f5c46";
const ESPECTRAL = "#5ef2b0";
const ESPECTRAL_FORTE = "#2fc98a";

/** Linhas da descrição de um talento na árvore (a linha de cima é o nome, o nível e o custo). */
export const DESCRICAO_TALENTO_LINHAS = 2;

/**
 * Avanço de cada caractere, em unidades de tela, arredondado ao pixel da fonte (1/11 do corpo nas letras, 1/8 nos
 * dígitos). Assim cada letra cai numa posição inteira da grade, sem os meios-pixels do espaçamento original e sem
 * kerning nem ligaduras (ligaduras como "fi" mudam a largura): o texto é desenhado caractere a caractere.
 */
const AVANCOS = new WeakMap<object, Map<string, number>>();
function avanco(ctx: CanvasRenderingContext2D, ch: string, fonte: string, pixel: number): number {
  let m = AVANCOS.get(ctx);
  if (!m) AVANCOS.set(ctx, (m = new Map()));
  const k = `${fonte}|${ch}`;
  let v = m.get(k);
  if (v === undefined) {
    ctx.font = fonte;
    v = nunito ? ctx.measureText(ch).width : Math.max(pixel, Math.round(ctx.measureText(ch).width / pixel) * pixel);
    m.set(k, v);
  }
  return v;
}

/** Largura do texto (cada caractere avança um número inteiro de pixels da fonte). */
function larguraMista(ctx: CanvasRenderingContext2D, s: string, size: number, bold: boolean, px0?: number): number {
  const px = nunito ? px0 : undefined; // o tamanho exato só vale na Nunito (a fonte pixelada só tem os tamanhos da grade)
  const fonte = fontFor(size, bold, px), pixel = (px ?? snapSize(size) * (nunito ? 0.9 : 1)) / 11;
  let w = 0;
  for (const ch of substituir(s)) w += avanco(ctx, ch, fonte, pixel);
  return w;
}

/** Caracteres que a Heroi Texto não tem e o jogo usa: trocados pelo mais parecido (º e ª viram ° e a). */
const SUBSTITUTOS: Readonly<Record<string, string>> = { "º": "°", "ª": "a" };
const substituir = (s: string): string => s.replace(/[ºª]/g, (c) => SUBSTITUTOS[c]!);

function measurer(ctx: CanvasRenderingContext2D, size: number, bold: boolean, px?: number): Measure {
  return (s) => larguraMista(ctx, s, size, bold, px);
}

/**
 * Texto nítido: fonte pixelada num dos tamanhos permitidos (8, 12, 16 ou 24 unidades = 16, 24, 32 ou 48 px internos),
 * posição em pixel interno inteiro e sombra escura de 1 pixel interno (meia unidade), salvo `shadow: false`
 * (texto escuro sobre peça clara). Se `maxW` não couber, o texto é cortado com "." em vez de encolher.
 */
/**
 * A treliça no contexto dado (em unidades): sulco escuro com reflexo de bronze em tudo; nas ligações aprendidas, brilho largo e médio
 * (desfoque feito com camadas de traço, que funciona em qualquer navegador), núcleo claro e losangos acesos; as disponíveis ficam a ~35%.
 */
function desenharTrelica(g: CanvasRenderingContext2D, t: Trelica): void {
  g.lineCap = "round"; g.lineJoin = "round";
  const linha = (pts: readonly Ponto[], largura: number, cor: string, dx = 0, dy = 0): void => {
    g.strokeStyle = cor; g.lineWidth = largura;
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x + dx, p.y + dy) : g.lineTo(p.x + dx, p.y + dy)));
    g.stroke();
  };
  const losango = (x: number, y: number, r: number, cor: string, borda?: string): void => {
    g.fillStyle = cor;
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill();
    if (borda) { g.strokeStyle = borda; g.lineWidth = 0.5; g.stroke(); }
  };
  // Sulcos gravados na pedra (todos os estados): 2 px quase pretos e 1 px de reflexo de bronze apagado.
  for (const p of t.pecas) { linha(p.pts, 1.2, "#050608"); linha(p.pts, 0.5, "rgba(120,86,48,0.45)", 0.5, 0.5); }
  for (const l of t.losangos) losango(l.x, l.y, 2.6, "#1a120b", "#5a4025");
  // Brilhos, do mais largo ao núcleo; só as aprendidas (cheias) e as disponíveis (35%).
  const camadas: [EstadoLigacao, number][] = [["disponivel", 0.35], ["aprendido", 1]];
  const antes = g.globalCompositeOperation;
  for (const [estado, forca] of camadas) {
    for (const p of t.pecas) {
      if (p.estado !== estado) continue;
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 5; i++) linha(p.pts, 7 - i, corComAlfa(p.cor, 0.07 * forca)); // brilho largo (~14 px), 25% da cor do ramo, "desfocado"
      for (let i = 0; i < 3; i++) linha(p.pts, 3.4 - i * 0.7, corComAlfa(p.cor, 0.22 * forca)); // brilho médio (~6 px), ~60%
      g.globalCompositeOperation = "source-over";
      linha(p.pts, 1, corComAlfa(misturar(p.cor, "#ffffff", 0.82), 0.95 * forca)); // núcleo (2 px) quase branco
    }
    for (const l of t.losangos) {
      if (l.estado !== estado) continue;
      g.globalCompositeOperation = "lighter";
      losango(l.x, l.y, 4.2, corComAlfa(l.cor, 0.3 * forca));
      g.globalCompositeOperation = "source-over";
      losango(l.x, l.y, 2.6, corComAlfa(misturar(l.cor, "#ffffff", 0.7), forca), corComAlfa("#ffffff", 0.8 * forca));
    }
  }
  g.globalCompositeOperation = antes;
}

/** O estilo do título pela cor pedida (ouro, vermelho, verde ou branco). */
function estiloDaCor(cor: string | undefined): EstiloTitulo {
  if (cor === C.rose || cor === C.red || cor === C.coral) return "vermelho";
  if (cor === C.lime || cor === C.green) return "verde";
  if (cor === C.gold || cor === undefined) return "ouro";
  return "branco";
}

/**
 * Título na fonte de títulos (13, 19,5, 26 ou 32,5 unidades): o tamanho pedido na escala antiga (12 vira 13, 16 vira 19,5, 24 vira 26)
 * encolhe para o maior que caiba em `maxW`; se nem o menor couber, cai no texto comum em 700.
 */
function tituloEmFonte(
  ctx: CanvasRenderingContext2D, s: string, x: number, y: number,
  o: { size?: number; color?: string; align?: "left" | "center" | "right"; maxW?: number },
): void {
  const pedido = o.size === undefined || o.size <= 12 ? 13 : o.size <= 16 ? 19.5 : o.size <= 24 ? 26 : 32.5;
  let t: TamanhoTitulo = tamanhoDeTitulo(pedido);
  if (o.maxW !== undefined) {
    const i = TAMANHOS_TITULO.indexOf(t);
    let j = i;
    while (j > 0 && larguraDoTitulo(ctx, s, TAMANHOS_TITULO[j]!) > o.maxW) j--;
    t = TAMANHOS_TITULO[j]!;
    if (larguraDoTitulo(ctx, s, t) > o.maxW) { text(ctx, s, x, y, { size: 12, bold: true, ...(o.align ? { align: o.align } : {}), ...(o.color ? { color: o.color } : {}), maxW: o.maxW }); return; }
  }
  desenharTitulo(ctx, s, x, y, t, estiloDaCor(o.color), o.align ?? "left");
}

/** Os oito deslocamentos (meia unidade = 1 pixel interno) do contorno do texto. */
const CONTORNO: readonly (readonly [number, number])[] = [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];

function text(
  ctx: CanvasRenderingContext2D, s: string, x: number, y: number,
  o: { size?: number; color?: string; align?: CanvasTextAlign; bold?: boolean; shadow?: boolean; maxW?: number; contorno?: boolean; px?: number },
): void {
  if (!s) return;
  const size = o.size ?? 8;
  const px = nunito ? o.px : undefined; // tamanho exato em unidades (só na Nunito)
  const bold = o.bold ?? (nunito ? true : snapSize(size) > 11); // títulos e subtítulos em 700; o texto corrido em 400, salvo pedido
  const str = substituir(o.maxW !== undefined ? ellipsize((t) => larguraMista(ctx, t, size, bold, px), s, o.maxW) : s);
  const total = larguraMista(ctx, str, size, bold, px);
  const sx = nunito ? snapFis(x) : snapPos(x), sy = nunito ? snapFis(y) : snapPos(y);
  const x0 = o.align === "center" ? sx - total / 2 : o.align === "right" || o.align === "end" ? sx - total : sx;
  // Linha de base num pixel interno inteiro: o topo pedido mais um pixel de respiro e as maiúsculas da fonte.
  const base = nunito ? snapFis(sy + (px ?? snapSize(size) * 0.9) * 0.8) : sy + baseDoTexto(snapSize(size) * UNIT) / UNIT;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const fonte = fontFor(size, bold, px), pixel = (px ?? snapSize(size) * (nunito ? 0.9 : 1)) / 11;
  const passe = (dx: number, cor: string, dy = dx, traco = false) => {
    ctx.fillStyle = cor;
    ctx.strokeStyle = cor;
    let cx = x0 + dx;
    ctx.font = fonte;
    for (const ch of str) {
      if (traco) ctx.strokeText(ch, cx, base + dy); else ctx.fillText(ch, cx, base + dy);
      cx += avanco(ctx, ch, fonte, pixel);
    }
  };
  if (nunito) {
    // Sombra leve, contorno escuro de ~2 px e o preenchimento (os traços de todas as letras antes dos preenchimentos).
    ctx.lineJoin = "round";
    ctx.lineWidth = 1;
    if (o.shadow !== false) { ctx.globalAlpha *= 0.35; passe(0.5, "#000000", 1); ctx.globalAlpha /= 0.35; }
    passe(0, C.ink, 0, true);
    passe(0, o.color ?? C.snow);
    return;
  }
  // Contorno escuro de 1 pixel interno em volta das letras (os textos grandes da tela de combate), no lugar da sombra.
  if (o.contorno) for (const [dx, dy] of CONTORNO) passe(dx, C.ink, dy);
  else if (o.shadow !== false) passe(0.5, C.ink);
  passe(0, o.color ?? C.snow);
}
