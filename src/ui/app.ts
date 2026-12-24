// Fluxo da run na tela: mapa → sala (luta ou fogueira) → recompensa → mapa → ... → chefe.
// Cada decisão vira uma chamada às funções puras de `run.ts`; a tela só guarda a seleção.
import { primeiroIncompleto } from "./santuario";
import { personagemLiberado } from "./liberacao";
import { loreData } from "../data";
import {
  EngineError, availableRooms, potionSlotsOf, ascensionLevels, evaluateCombatEnd, evaluateRunEnd, fullProfile, 
  lockedIds, maxAscension, restoreRun, seedFromText, serializeRun, unlockProgress,
  type CardDef, type Modifier, type Profile, type RunSummary, type UnlockDef, activeModifiers, buyTalent, resetTalents, claimHeritage, levelProgress, talentPoints, talentsOf, talentLevel, treeOf, treeBlock, talentState,
  workshopLevel, alternarSantuario, buyCard, buyPotion, buyRelic, buyRemoval, campfireHealAmount, campfireHealRate, chooseEventOption, claimCard,
  claimPotion, claimRelic, relicPending, createRun, discardPotion, enterRoom, eventOptionBlocked, eventPickCard, eventRemoveCard, eventUpgradeCard,
  finishCombat, leaveEvent, leaveShop, leaveTreasure, openChest, removalPrice, shopRemovalsLeft, restCampfire, skipCard, upgradeCard,
  upgradedId, combatOptions, currentRoom,
  type Content, type RunState, encerrarTurnoAuto, comEncerrarTurnoAuto, comUltimoPersonagem,
  CHEFES_COM_FALA, CHEFE_FINAL, comEventoVisto, capituloDaRun, comEpilogoVisto, comMonstrosDerrotados, epilogoDoHeroi, falasDoChefe, nomeDoHeroi, epilogosVistos,
  type Fala, type Lore,
} from "../engine";
import { Game } from "./game";
import { ControladorDeConta, type TelaDeConta } from "./conta";
import type { RepositorioDeSaves, ServicoDeConta } from "../nuvem/tipos";
import {
  CAMP_REST, CAMP_UPGRADE, UPGRADE_CANCEL, UPGRADE_CONFIRM, EVENT_CONTINUE, MAP_POTION, MAP_RELIC, REWARD_POTION, REWARD_RELIC, REWARD_RELIC_TAKE, TREASURE_TAKE, REWARD_SKIP, SHOP_LEAVE, SHOP_REMOVE,
  GRID, ASC_MINUS, ASC_PLUS, BACK_BUTTON, SANT_VOLTAR, SANT_ALTERNAR, santEmblemaAt, CONTA_BUTTON, OPCOES_TITLE_BUTTON, OPCOES_COMBAT_BUTTON, OPCOES_ENCERRAR_RUN, OPCOES_RUN_BUTTON, TELA_CHEIA_BUTTON, OPCOES_LINHAS, opcSomAt, opcSomBarra, DECK_CLOSE, REWARD_DECK, REWARD_CONTINUE, RESUMO_VOLTAR, RESUMO_NOVA, APRENDER_BUTTON, REFAZER_BUTTON, ARV_VOLTAR, BALANCED_BUTTON, SEED_FIELD, SEED_ICON, SELECT_PLAY_BUTTON, SELECT_BACK, SELECT_DECK, MENU_HEROI, selectTabRect, feitosSeletorRect, feitosSeletorTelaRect, miniCartaRect, SELECT_RELIC, SELECT_MECANICA, listRowIndexAt, talentLayout, talentNodeAt, talentMaxScroll, talentNeighbor, TALENT_VIEW, type TalentLayout, LIST_VIEW, LIST_ROW_H, FALA_PULAR, DIARIO_VIEW, DIARIO_HEROI_H, DIARIO_BICHO_H, diarioAbaAt, maxScrollPx, TREASURE_BUTTON, TREASURE_CHEST, characterPanelAt, titleButtonAt, unlockRowRect, eventOptionAt, gridIndexAt,
  inside, type Rect, gridRect, handRects, rewardCardRect, shopCardRect, mapNodeAt, rolagemAlvoDoMapa, rolagemDoMapa, definirRolagemDoMapa, maxScrollRows, potionChipAt, relicBarRect, RELIC_ROW_MAX, relicIndexAt, rewardIndexAt, shopHitAt, type ShopHit,
} from "./layout";
import { EVENTOS_QUE_ABAFAM_A_MUSICA } from "../audio/sons";
import { faixaDoMomento, type MomentoDoJogo, type TipoDeCombate } from "../audio/faixas";
import { MotorDeSom, contextoDoNavegador } from "../audio/motor";
import { MotorDeMusica } from "../audio/musica";
import { EfeitoDeVidaBaixa, intervaloDoPerigo, perigoDaVida, vidaBaixa, volumeDoCoracao } from "../audio/coracao";
import { volumeDosEfeitos } from "../audio/motor";
import { carregarAscensoes, carregarOpcoes, guardarAscensoes, guardarOpcoes, volumesDe, type Opcoes } from "./opcoes";
import { Persistence, type KeyValueStore } from "./storage";
import { eventRewardHint, semMarcas, textoDaCartaComMarcas, unlockRewardText } from "./text";

export type Screen = "title" | "epilogo" | "diario" | "unlocks" | "summary" | "talents" | "workshop" | "conta" | "opcoes" | "select" | "heritage" | "map" | "combat" | "reward" | "campfire" | "shop" | "event" | "treasure" | "won";
export type Button = "skip" | "rest" | "upgrade" | "potion" | "relic" | "deck" | "continue" | "menu" | "newrun" | null;

export const ROOM_NAMES = {
  combat: "Combate", elite: "Elite", rest: "Fogueira", shop: "Loja", event: "Evento", treasure: "Tesouro", boss: "Chefe",
} as const;

export class App {
  run: RunState;
  game!: Game;
  /** No acampamento: escolhendo a carta a melhorar. */
  upgrading = false;
  /** Carta do baralho na prévia de melhoria (fogueira ou evento), esperando Cancelar ou Confirmar. */
  upgradeAlvo: number | null = null;
  /** Botão da prévia de melhoria sob o mouse. */
  hoverUpgrade: "confirm" | "cancel" | null = null;
  /** Na loja: escolhendo a carta a remover. */
  removing = false;
  /** Primeira linha visível do baralho na fogueira (e na escolha de remoção da loja). */
  scroll = 0;
  /** Item da loja (ou botão) sob o mouse. */
  hoverShop: ShopHit | null = null;
  /** Relíquia sob o mouse nas telas fora do combate, ou -1. */
  hoverRelic = -1;
  /** Escolha do evento sob o mouse, ou -1. */
  hoverOption = -1;
  hoverCard = -1;
  hoverButton: Button = null;
  /** Poção carregada sob o mouse (para descartar), ou -1. */
  hoverPotion = -1;
  /** Sala do mapa sob o mouse. */
  hoverRoom: { floor: number; index: number } | null = null;
  /** O primeiro clique em "Resetar" só pede confirmação (na tela de talentos). */
  confirmReset = false;
  /** Na recompensa (ou na Herança): vendo a lista das cartas do baralho. */
  viewingDeck = false;
  /** Textos da história (data/lore.json). */
  lore: Lore = loreData;
  /** Fala antes do chefe, por cima do combate (null: sem fala). A HUD continua por baixo; as ações do combate ficam travadas. */
  falas: { chefe: string; chefeNome: string; heroi: string; linhas: Fala[]; indice: number } | null = null;
  hoverPular = false;
  /** Epílogo depois de vencer o dragão (tela `epilogo`): uma página por passo. */
  epilogo: { passos: { titulo: string; texto: string; destaque: boolean }[]; indice: number } | null = null;
  /** Aba do Diário: 0 = Heróis, 1 = Bestiário. */
  diarioAba = 0;
  /** Aviso curto vindo do motor (ex.: "Espaços de poção cheios"). */
  notice = "";

  /**
   * Tela de fora da run: `title` (Continuar / Nova run / Abandonar run...), `unlocks` ou `select` (escolha do herói,
   * da Ascensão e da semente). null: jogando a run.
   */
  mode: "title" | "epilogo" | "diario" | "unlocks" | "summary" | "talents" | "workshop" | "conta" | "opcoes" | "select" | null;
  /** De onde a tela de Opções foi aberta (e para onde "Voltar" leva): a tela inicial ou o combate. */
  private opcoesVoltaPara: "title" | "summary" | null = null;
  /** Linha da tela de Opções sob o mouse (-1 se nenhuma) e o botão "Opções" (tela inicial e combate) sob o mouse. */
  hoverOpcao = -1;
  hoverBotaoOpcoes = false;
  /** O computador pode pôr a tela em tela cheia: o combate desenha o botão ao lado do menu (`onTelaCheia` alterna). */
  telaCheiaDisponivel = false;
  /** Aparelho de toque (celular): o cenário usa menos partículas. */
  modoToque = false;
  onTelaCheia: (() => void) | null = null;
  hoverTelaCheia = false;
  /** Há uma run em andamento (que "Continuar" retoma). */
  active = true;
  /** Perfil: o que persiste entre runs. */
  profile: Profile;
  /** Marcos liberados desde que a última run começou (mostrados na tela inicial e na vitória). */
  lastUnlocked: UnlockDef[] = [];
  /** Níveis do Santuário liberados na última run ("Bolsa de Viagem 2"). */
  lastSantuario: string[] = [];
  /** Tela de título (logotipo e "Clique para começar"): só na abertura do jogo; ao voltar de uma run o menu vem direto. */
  splash = false;
  /** O herói que aparece grande na tela de título e no menu (sorteado entre os liberados na abertura). */
  heroiDoTitulo = "";
  /** A seleção foi aberta pelo Salão dos Heróis (ver os heróis e os talentos; não começa run com uma em andamento). */
  salao = false;
  /** Aba do painel do herói: 0 = Baralho, 1 = Talentos (abre a árvore), 2 = Feitos. */
  heroTab = 0;
  /** De onde o Santuário foi aberto: da página do Salão dos Heróis (aba Santuário) ou, nos testes, direto do menu. */
  private santuarioVolta: "title" | "select" = "title";
  /** De onde a lista completa de Feitos foi aberta. */
  get feitosDeOndeVeio(): "title" | "select" { return this.feitosVolta; }
  private feitosVolta: "title" | "select" = "title";
  /** Texto da seleção em destaque (relíquia ou mecânica): sob o mouse, ou o último tocado (celular). */
  hoverDica: "relic" | "mecanica" | null = null;
  dicaFixa: "relic" | "mecanica" | null = null;
  /** Carta do baralho inicial mostrada em tamanho grande (clique numa mini-carta; clique ou Esc fecha). */
  cartaAmpliada: string | null = null;
  /** Personagem sob o mouse na escolha, ou -1. */
  hoverCharacter = -1;
  /** O personagem destacado na tela de escolha (o painel da direita mostra ele); Enter ou o botão Jogar começa a run. */
  selected = 0;
  hoverPlay = false;
  /** Botão da tela inicial sob o mouse, ou -1. */
  hoverTitle = -1;
  hoverBack = false;
  /** O mouse está no botão Conta da tela inicial. */
  hoverConta = false;
  /** Linha da tela de desbloqueios sob o mouse, ou -1. */
  hoverUnlock = -1;
  /** Última posição do ponteiro (a tela de desbloqueios acha a carta da recompensa sob ele). */
  pointer = { x: -1, y: -1 };
  /** Nível de Ascensão escolhido para a próxima run. */
  /** Última escolha de Ascensão de cada herói (preferência local; o limite de cada um vem do perfil). */
  private ascensoes: Record<string, number> = {};
  /** O nível de Ascensão do herói selecionado: a escolha dele, já limitada ao máximo liberado (0 se bloqueado). */
  get ascensionChoice(): number {
    return this.ascensaoDe(this.characters[this.selected]?.id);
  }
  /** Texto do campo de semente (vazio: semente aleatória) e se o campo está recebendo teclas. */
  seedText = "";
  seedFocus = false;

  /** Há um campo de texto em foco (o celular abre o teclado)? */
  querTeclado(): boolean {
    return this.seedFocus || (this.mode === "conta" && (this.conta?.campos.length ?? 0) > 0);
  }

  /** O jogador está digitando num campo de texto (conta, semente): teclas como F não são atalhos. */
  digitando(): boolean {
    return this.seedFocus || this.mode === "conta";
  }
  /** O primeiro clique em "Abandonar run" só pede confirmação. */
  confirmAbandon = false;
  /** O mesmo para o "Encerrar run" das Opções abertas durante a run; `hoverEncerrarRun`: o mouse está sobre ele. */
  confirmEncerrarRun = false;
  hoverEncerrarRun = false;
  /** Modo Equilibrado ligado para a próxima run (sem melhorias nem XP). */
  balancedMode = false;
  /** Resumo da última run terminada (XP e nível). */
  lastSummary: RunSummary | null = null;
  /** Personagem aberto nas telas de personagem e de talentos (índice entre TODOS os personagens, como na grade; os bloqueados mostram o requisito). */
  viewIndex = 0;
  /** Rolagem (px) da árvore de talentos e das listas de desbloqueios e do Santuário. */
  talentScroll = 0;
  listScroll = 0;
  /** Talento com o foco do teclado na árvore (Tab muda, Enter compra), ou o sob o mouse. */
  talentFocus = 0;
  /** Sobreposição de depuração da grade da tela de talentos (F9, só no modo dev). */
  depurarLayout = false;
  /** Linha sob o mouse nas telas de talentos e do Santuário do Herói, ou -1. */
  hoverRow = -1;
  hoverToggle = false;
  /** Santuário: o emblema selecionado (o primeiro com nível incompleto ao abrir). */
  santuarioFoco = 0;
  /** Botão sob o mouse nas telas de personagem (0 = talentos, 1 = voltar), ou -1. */
  hoverAction = -1;

  /** Conta e save na nuvem (null se o jogo roda sem nuvem). */
  conta: ControladorDeConta | null = null;

  private persistence: Persistence | null = null;
  /** Opções do jogador (tecla M liga e desliga "reduzir movimento"). */
  opcoes: Opcoes;
  /** O som do jogo (síntese; só toca depois do primeiro clique ou tecla). */
  readonly som = new MotorDeSom(() => volumesDe(this.opcoes), contextoDoNavegador);
  /** A música em loop (sintetizada; segue o Mudo e o volume de Música). */
  readonly musica = new MotorDeMusica(() => this.som.contexto, () => volumesDe(this.opcoes));
  /** Golpe enorme (estrondo), vitória e derrota: a música cai ~5 dB e volta em ~0,8 s. */
  private readonly abafarMusica = (() => { this.som.aoTocar = (e) => { if (EVENTOS_QUE_ABAFAM_A_MUSICA.has(e)) this.musica.abafar(); }; })();
  /** O tipo da luta em andamento (escolhe a faixa de música). */
  /** O tipo do combate em curso (normal, elite ou chefe). */
  tipoDeCombate: TipoDeCombate = "normal";
  private armazenamento: KeyValueStore | null;

  /**
   * `chooseCharacter`: começa (e recomeça, depois de vitória ou derrota) pela tela de escolha do personagem.
   * `title`: começa pela tela inicial, com save no `storage` e perfil guardado nele; sem isso a run já começa com `character`.
   * `profile`: o perfil de partida (padrão: tudo liberado, ou o guardado no `storage`).
   */
  constructor(
    readonly content: Content,
    private opts: {
      seed: number; character: string; chooseCharacter?: boolean; title?: boolean; profile?: Profile; storage?: KeyValueStore;
      /** Entrega o texto do save para o jogador guardar (ex.: baixar um arquivo). */
      exportText?: (text: string) => void;
      /** Pede um arquivo de save ao jogador; ele volta por `importSave`. */
      requestImport?: () => void;
      /** A preferência do sistema por menos movimento (padrão de `opcoes.reduzirMovimento` sem opção guardada). */
      prefereMenosMovimento?: boolean;
      /** Conta (login) e save na nuvem. Sem isto o jogo funciona como antes, só com o save local. */
      nuvem?: { conta: ServicoDeConta; saves: RepositorioDeSaves; agora?: () => string };
      /** Login obrigatório: sem sessão, só a tela de login abre. Desligado nos testes, no simulador e no robô. */
      exigirLogin?: boolean;
      /** Mostra "Entrar com o Google" (padrão: sim). */
      googleAtivo?: boolean;
      /** Abre um endereço (Termos, Privacidade) numa aba nova. */
      abrirLink?: (url: string) => void;
    },
    private nextSeed: () => number = () => Date.now() >>> 0,
  ) {
    definirRolagemDoMapa(0);
    this.armazenamento = opts.storage ?? null;
    this.opcoes = carregarOpcoes(this.armazenamento, opts.prefereMenosMovimento ?? false);
    this.ascensoes = carregarAscensoes(this.armazenamento);
    if (opts.storage) this.persistence = new Persistence(opts.storage, content);
    if (opts.nuvem && opts.storage) {
      this.conta = new ControladorDeConta({
        conta: opts.nuvem.conta, saves: opts.nuvem.saves, store: opts.storage, content, relogio: () => this.time, agora: opts.nuvem.agora,
        exigir: opts.exigirLogin, googleAtivo: opts.googleAtivo, abrirLink: opts.abrirLink,
        aoVoltar: () => {
          if (this.mode !== "conta" || this.conta?.bloqueado) return; // o portão só abre com a sessão
          if (this.modoAntes !== undefined) { this.mode = this.modoAntes; this.modoAntes = undefined; } // depois de reentrar, volta de onde parou
          else this.mode = this.opts.title ? "title" : this.mode;
        },
        aoPedirTela: () => {
          if (this.mode === "title" || this.mode === "conta") this.mode = "conta";
          else if (this.opts.exigirLogin) { this.modoAntes = this.mode; this.mode = "conta"; }
          else this.notice = "Abra Conta na tela inicial";
        },
        aoPerderSessao: () => {
          if (this.mode !== "conta") { this.modoAntes = this.mode; this.mode = "conta"; }
          if (this.active) this.persistence?.saveRun(this.run); // o progresso fica guardado neste aparelho
        },
        aoBaixar: () => this.recarregarDoArmazenamento(),
        aviso: (t) => { this.notice = t; },
      });
      this.persistence!.aoGravar = () => this.conta?.aoMudarLocal();
    }
    this.profile = opts.profile ?? fullProfile(content);
    if (!opts.profile && this.persistence) {
      const loaded = this.persistence.loadProfile();
      this.profile = loaded.profile;
      if (loaded.error) this.notice = loaded.error;
    }
    this.run = createRun(content, { seed: opts.seed, character: opts.character, locked: this.lockedNow() });
    this.heroiDoTitulo = this.viewable[0]?.id ?? opts.character;
    this.mode = opts.title ? "title" : opts.chooseCharacter ? "select" : null;
    if (opts.title) this.carregarRun();
    if (opts.exigirLogin && this.conta) this.mode = "conta"; // o portão: a tela de login vem antes de tudo
  }

  /** De onde o jogador estava quando a sessão acabou (volta para lá depois de entrar de novo). */
  private modoAntes: App["mode"] | undefined = undefined;

  /** Lê o save da run guardado (se há): a tela inicial oferece "Continuar". */
  private carregarRun(): void {
    this.active = false;
    const saved = this.persistence?.loadRun();
    if (saved?.ok) {
      this.run = saved.run;
      this.active = true;
      this.startGameIfCombat();
    } else if (saved) {
      this.notice = saved.message; // o save fica guardado: só avisamos
    }
  }

  /** O save local foi trocado pelo da nuvem: lê de novo o perfil e a run guardados. */
  private recarregarDoArmazenamento(): void {
    if (!this.persistence) return;
    this.persistence.profileLocked = false;
    const loaded = this.persistence.loadProfile();
    this.profile = loaded.profile;
    this.notice = loaded.error ?? "";
    this.upgrading = false;
    this.upgradeAlvo = null;
    this.removing = false;
    if (this.opts.title) this.carregarRun();
  }

  /** Abre a tela de Conta (Entrar, Conta ou o conflito de save pendente). */
  openConta(): void {
    if (!this.conta) { this.notice = "A conta online não está disponível aqui"; return; }
    this.notice = "";
    this.conta.abrir();
    this.mode = "conta";
  }

  /** Ao abrir o jogo: retoma a sessão da conta e sincroniza. */
  iniciarNuvem(): Promise<void> {
    return this.conta?.iniciar() ?? Promise.resolve();
  }

  /** O navegador voltou a ter rede. */
  reconectar(): Promise<void> {
    return this.conta?.reconectar() ?? Promise.resolve();
  }

  /** Texto colado (Ctrl+V) nos campos das telas de conta. */
  colar(texto: string): void {
    if (this.mode === "conta") this.conta?.colar(texto);
    else if (this.mode === "select" && this.seedFocus) for (const ch of texto) if (this.seedText.length < 16 && /[\w-]/.test(ch)) this.seedText += ch;
  }

  /** Ids bloqueados agora, pelo perfil. */
  lockedNow(): string[] {
    return lockedIds(this.content, this.profile);
  }

  /** O jogo tem tela inicial (com menu, save e perfil). */
  get hasTitle(): boolean {
    return this.opts.title ?? false;
  }

  /** Compatibilidade: na tela de escolha do personagem. */
  get selecting(): boolean {
    return this.mode === "select";
  }

  /** Os personagens da escolha, na ordem dos dados. */
  get characters() {
    return Object.values(this.content.characters);
  }

  get screen(): Screen {
    if (this.mode) return this.mode;
    const phase = this.run.phase;
    return phase === "dead" ? "combat" : phase;
  }

  /** Relógio de animação da tela (ms), também fora do combate. */
  time = 0;

  update(dtMs: number): void {
    this.time += dtMs;
    if (this.screen === "map" && this.active) {
      // A rolagem do mapa acompanha a sala atual, devagar (sem animação com "reduzir movimento").
      const alvo = rolagemAlvoDoMapa(this.run.map.floors.length, this.run.position?.floor ?? 0);
      const atual = rolagemDoMapa();
      definirRolagemDoMapa(this.opcoes.reduzirMovimento || Math.abs(alvo - atual) < 0.25 ? alvo : atual + (alvo - atual) * Math.min(1, dtMs * 0.006));
    }
    if (this.screen === "combat") {
      this.game.autoEncerrar = encerrarTurnoAuto(this.profile); // só a interface encerra sozinha; os robôs não passam por aqui
      this.game.update(dtMs);
    }
    const momento = this.momentoDoJogo();
    this.musica.tocar(faixaDoMomento(momento));
    this.ambienteDoSom(momento, dtMs);
    this.musica.atualizar();
  }

  /** Eco do ato, vida baixa e pausa: diz ao som e à música onde o jogo está (tudo neutro com a opção desligada). */
  private ambienteDoSom(momento: MomentoDoJogo, dtMs: number): void {
    const ligado = this.opcoes.ecoEAmbiente !== false;
    const lutando = !!this.game && momento.tela === "combat" && !!momento.combate && momento.combate.resultado === null;
    this.som.configurarAmbiente(ligado, lutando ? this.game.state.act : null);
    this.musica.configurarReacao(ligado);
    this.musica.reagir({ pausa: this.mode === "opcoes" && this.opcoesVoltaPara === null && this.active });
    this.vidaBaixaDoQuadro(dtMs, lutando);
  }

  /** O efeito de vida baixa: coração, aura e manchas (a tela lê `vidaBaixaFx`). */
  readonly vidaBaixaFx = new EfeitoDeVidaBaixa();

  /**
   * Liga e desliga o efeito pela vida MOSTRADA (a da tela, que muda quando o golpe acerta) e leva as batidas ao som: com som, no relógio do
   * áudio (agendadas um pouco à frente); no mudo ou antes do primeiro clique, no tempo do jogo (o visual funciona igual).
   */
  private vidaBaixaDoQuadro(dtMs: number, lutando: boolean): void {
    const fx = this.vidaBaixaFx;
    const p = lutando ? this.game.view.player : null;
    const ativo = !!p && vidaBaixa(p.hp, p.maxHp);
    const ctx = this.som.contexto;
    const comSom = !!ctx && ctx.state !== "suspended" && volumeDosEfeitos(volumesDe(this.opcoes)) > 0;
    const passo = fx.atualizar(dtMs / 1000, {
      ativo, perigo: p ? perigoDaVida(p.hp, p.maxHp) : 0,
      fonte: comSom ? "audio" : "jogo", t: comSom ? ctx!.currentTime : fx.tVisual,
    });
    const bus = this.som.barramento;
    if (comSom) {
      const ambiente = this.opcoes.ecoEAmbiente !== false;
      for (const t of passo.agendadas) {
        this.som.tocar("coracao", { quando: t, volume: volumeDoCoracao(fx.perigo) });
        if (ambiente) bus?.batida(t, fx.perigo, intervaloDoPerigo(fx.perigo));
      }
    }
    // Fim do efeito (cura, morte, vitória, saída do combate), mudo ou opção desligada: o mundo volta a abrir, sem estalo.
    if (bus?.abafando && !(ativo && comSom && this.opcoes.ecoEAmbiente !== false)) bus.abrirMundo();
  }

  /** Onde o jogo está, para a música: as Opções abertas por cima do combate não tiram a faixa do combate. */
  momentoDoJogo(): MomentoDoJogo {
    // As Opções abertas por cima da run (combate, mapa, loja, fogueira) mantêm a faixa da tela de trás.
    const sobreARun = this.mode === "opcoes" && this.opcoesVoltaPara === null && this.active && this.screen !== "combat";
    const tela: Screen = sobreARun ? (this.run.phase === "dead" ? "combat" : (this.run.phase as Screen)) : this.screen;
    if (tela !== "combat" || !this.game) return { tela };
    return { tela, combate: { tipo: this.tipoDeCombate, fase2: this.game.faseDoChefe >= 2, resultado: this.game.result } };
  }

  // ---------- Opções ----------

  /** "Encerrar turno automaticamente" (ligado por padrão, também para perfis antigos). */
  get encerrarTurnoAuto(): boolean {
    return encerrarTurnoAuto(this.profile);
  }

  /** O mapa, a loja e a fogueira: telas da run com o botão de Opções na barra de cima. */
  get telaDeRunComOpcoes(): boolean {
    return this.mode === "summary" || this.mode === null && this.active && (this.screen === "map" || this.screen === "shop" || this.screen === "campfire" || this.screen === "reward" || this.screen === "event" || this.screen === "treasure" || this.screen === "heritage");
  }

  /** A carta sob o mouse (ou sob o dedo parado) e onde ela está na tela: a prévia ampliada sai daqui. */
  cartaSobOMouse(): { def: CardDef; rect: Rect; texto: string; fila: Rect[] } | null {
    type Sel = { def: CardDef; rect: Rect; texto: string; fila: Rect[] };
    const grade = (): Rect[] => Array.from({ length: Math.min(GRID.cols * GRID.rows, this.run.deck.length - this.scroll * GRID.cols) }, (_, k) => gridRect(k));
    const noBaralho = (i: number): Sel | null => {
      const card = this.run.deck[i];
      const def = card ? this.content.cards[card.id] : undefined;
      if (!def) return null;
      return { def, rect: gridRect(i - this.scroll * GRID.cols), texto: this.textoMarcadoDaCarta(def), fila: grade() };
    };
    const com = (id: string | undefined, rect: Rect, fila: Rect[]): Sel | null => {
      const def = id ? this.content.cards[id] : undefined;
      return def ? { def, rect, texto: this.textoMarcadoDaCarta(def), fila } : null;
    };
    const rects = (n: number, tela?: "heranca" | "evento") => Array.from({ length: n }, (_, k) => rewardCardRect(k, n, tela));
    if (this.mode !== null) return null;
    if (this.screen === "combat") {
      const g = this.game;
      if (!g || g.busy || g.hoverCard < 0) return null;
      const card = g.view.hand[g.hoverCard];
      const fila = handRects(g.view.hand.length);
      return card ? com(card.id, fila[g.hoverCard]!, fila) : null;
    }
    const i = this.hoverCard;
    switch (this.screen) {
      case "reward":
        if (this.viewingDeck) return noBaralho(i);
        return i >= 0 ? com(this.run.reward!.cards[i], rewardCardRect(i, this.run.reward!.cards.length), rects(this.run.reward!.cards.length)) : null;
      case "heritage":
        if (this.viewingDeck) return noBaralho(i);
        return i >= 0 ? com(this.run.heritage![i], rewardCardRect(i, this.run.heritage!.length, "heranca"), rects(this.run.heritage!.length, "heranca")) : null;
      case "shop":
        if (this.removing) return noBaralho(i);
        return this.hoverShop?.kind === "card" ? com(this.run.shop!.cards[this.hoverShop.index]?.id, shopCardRect(this.hoverShop.index), this.run.shop!.cards.map((_, k) => shopCardRect(k))) : null;
      case "campfire":
        return this.upgrading && i >= 0 ? noBaralho(i) : null;
      case "event": {
        const prompt = this.run.event?.prompt;
        if (!prompt || i < 0) return null;
        if (prompt.type === "pickCard") return com(prompt.cards[i], rewardCardRect(i, prompt.cards.length, "evento"), rects(prompt.cards.length, "evento"));
        return noBaralho(i);
      }
      default: return null;
    }
  }

  /** Abre a tela de Opções, da tela inicial, do combate (que fica parado até voltar), do mapa, da loja ou da fogueira. */
  abrirOpcoes(): void {
    if (this.mode === "opcoes") return;
    if (this.mode === "title") this.opcoesVoltaPara = "title";
    else if (this.mode === "summary") this.opcoesVoltaPara = "summary";
    else if (this.mode === null && this.screen === "combat" && !this.combatEnded) { this.opcoesVoltaPara = null; }
    else if (this.telaDeRunComOpcoes) { this.opcoesVoltaPara = null; }
    else return;
    this.mode = "opcoes";
    this.notice = "";
  }

  /** Linhas da tela de Opções: no menu entram Exportar e Importar save; no combate, só as três de ligar e desligar. */
  get linhasDasOpcoes(): number {
    return this.opcoesVoltaPara === "title" ? OPCOES_LINHAS : 3;
  }

  /** O botão "Encerrar run" só existe nas Opções abertas no meio da run (não na tela inicial). */
  get podeEncerrarRun(): boolean {
    return this.mode === "opcoes" && this.opcoesVoltaPara === null && this.active;
  }

  /** Encerra a run em andamento (conta como derrota, como "Abandonar run"): o primeiro clique pede confirmação, o segundo encerra. */
  encerrarRun(): void {
    if (!this.podeEncerrarRun) return;
    if (!this.confirmEncerrarRun) {
      this.confirmEncerrarRun = true;
      this.notice = "Encerrar conta como derrota. Clique de novo para confirmar";
      return;
    }
    this.confirmEncerrarRun = false;
    this.hoverEncerrarRun = false;
    this.endRun(this.run, false);
    this.mode = "summary";
    this.opcoesVoltaPara = null;
    this.notice = "Run encerrada (contou como derrota)";
  }

  fecharOpcoes(): void {
    if (this.mode !== "opcoes") return;
    this.confirmEncerrarRun = false;
    this.hoverEncerrarRun = false;
    this.mode = this.opcoesVoltaPara;
    this.hoverOpcao = -1;
    this.notice = "";
  }

  /** Liga ou desliga uma linha da tela de Opções (1: encerrar turno automaticamente; 2: reduzir movimento). */
  alternarOpcao(index: number): void {
    if (index === 0) {
      this.profile = comEncerrarTurnoAuto(this.profile, !this.encerrarTurnoAuto);
      this.savePlayerProfile();
    } else if (index === 1) this.alternarReduzirMovimento();
    else if (index === 2) this.alternarEfeitosDeCenario();
    else if ((index === 3 || index === 4) && this.opcoesVoltaPara === "title") this.pressTitle(this.titleButtons.findIndex((b) => b.id === (index === 3 ? "export" : "import")));
  }

  /** Clique numa linha do bloco de som: Mudo liga e desliga; nos volumes, a barra marca o ponto e os lados somem ou somam 10%. */
  cliqueNoSom(i: number, x: number): void {
    if (i === 0) {
      this.opcoes = { ...this.opcoes, mudo: !(this.opcoes.mudo ?? false) };
    } else if (i === 4) {
      this.opcoes = { ...this.opcoes, ecoEAmbiente: this.opcoes.ecoEAmbiente === false };
    } else {
      const campo = (["volumeGeral", "volumeEfeitos", "volumeMusica"] as const)[i - 1]!;
      const atual = volumesDe(this.opcoes)[(["geral", "efeitos", "musica"] as const)[i - 1]!];
      const barra = opcSomBarra(this.linhasDasOpcoes, i);
      const novo = x < barra.x ? atual - 0.1 : x > barra.x + barra.w ? atual + 0.1 : (x - barra.x) / barra.w;
      this.opcoes = { ...this.opcoes, [campo]: Math.min(1, Math.max(0, Math.round(novo * 20) / 20)) };
    }
    guardarOpcoes(this.armazenamento, this.opcoes);
    this.som.tocar("ui.jogar"); // para ouvir o novo volume
  }

  /** Liga e desliga as partículas do cenário e guarda a escolha. */
  alternarEfeitosDeCenario(): void {
    this.opcoes = { ...this.opcoes, efeitosDeCenario: this.opcoes.efeitosDeCenario === false };
    guardarOpcoes(this.armazenamento, this.opcoes);
    this.notice = `Efeitos de cenário: ${this.opcoes.efeitosDeCenario === false ? "desligado" : "ligado"}`;
  }

  // ---------- Começo e fim da run ----------

  /** Começa uma run nova com o personagem, a Ascensão e a semente escolhidos; o que está bloqueado fica de fora dela. */
  private startRun(character: string): void {
    this.musica.precarregar("combate"); // o primeiro combate toca sem espera
    const typed = seedFromText(this.seedText);
    const seed = typed ?? this.opts.seed;
    this.opts = { ...this.opts, character, seed: this.nextSeed() };
    // Melhorias entre runs: do perfil, pelo mesmo ponto de entrada da Ascensão. O Modo Equilibrado não leva nenhuma.
    const modifiers = this.balancedMode ? [] : activeModifiers(this.content, this.profile, character);
    this.run = createRun(this.content, {
      seed, character, ascension: this.ascensaoDe(character), locked: this.lockedNow(), modifiers, balanced: this.balancedMode,
    });
    this.active = true;
    this.profile = comUltimoPersonagem(this.profile, character);
    this.savePlayerProfile();
    this.lastUnlocked = [];
    this.lastSantuario = [];
    this.lastSummary = null;
    this.hoverRoom = null;
    this.upgrading = false;
    this.upgradeAlvo = null;
    this.removing = false;
    this.notice = "";
    this.mode = null;
    this.persist();
  }

  /** Depois de uma run terminada (derrota, abandono ou vitória): tela inicial; sem ela, escolha do herói ou run nova. */
  private afterRunEnded(): void {
    this.upgrading = false;
    this.upgradeAlvo = null;
    this.removing = false;
    if (this.opts.title) {
      this.active = false;
      this.mode = this.lastSummary ? "summary" : "title";
      return;
    }
    this.opts = { ...this.opts, seed: this.nextSeed() };
    this.run = createRun(this.content, { ...this.opts, locked: this.lockedNow() });
    this.notice = "";
    this.mode = this.opts.chooseCharacter ? "select" : null;
  }

  /** Destaca o personagem `index` na tela de escolha (sem começar a run). */
  selectCharacter(index: number): void {
    if (this.mode !== "select" || index < 0 || index >= this.characters.length) return;
    this.selected = index;
    this.cartaAmpliada = null;
    this.notice = "";
  }

  /** Setas: esquerda e direita andam pela faixa de retratos (param nas pontas). */
  moveSelection(dx: number): void {
    this.selectCharacter(Math.min(this.characters.length - 1, Math.max(0, this.selected + dx)));
  }

  /** Troca a aba do painel do herói; "Talentos" abre a árvore dele (Esc volta para cá). */
  abrirAba(aba: number): void {
    if (this.mode !== "select") return;
    this.cartaAmpliada = null;
    if (aba === 1) {
      if (!personagemLiberado(this.content, this.profile, this.characters[this.selected]?.id ?? "")) { this.notice = "Libere o herói para ver os talentos dele"; return; }
      this.heroTab = 1;
      this.mode = "talents";
      this.viewIndex = this.selected;
      this.talentScroll = 0;
      this.talentFocus = 0;
      this.confirmReset = false;
      return;
    }
    if (aba === 3) { this.abrirSantuario("select"); return; }
    this.heroTab = aba === 2 ? 2 : 0;
  }

  /** Volta do Santuário para a página do herói (ou para o menu, se foi aberto de lá). */
  private sairDoSantuario(): void {
    this.mode = this.santuarioVolta;
    this.santuarioVolta = "title";
    this.heroTab = 0;
    this.confirmReset = false;
    this.notice = "";
  }

  /** Começa a run com o personagem destacado. */
  confirmSelection(): void {
    this.pickCharacter(this.selected);
  }

  /** Escolhe o personagem `index` e começa a run com a vida, o baralho e a relíquia dele. */
  pickCharacter(index: number): void {
    const ch = this.characters[index];
    if (!ch || this.mode !== "select") return;
    if (this.salao && this.active) { this.notice = "Há uma run em andamento: continue ou abandone"; return; }
    if (!personagemLiberado(this.content, this.profile, ch.id)) {
      this.notice = `${ch.name} (bloqueado): ${this.unlockFor(ch.id)?.description ?? ""}`;
      return;
    }
    this.hoverCharacter = -1;
    this.seedFocus = false;
    this.startRun(ch.id);
  }

  /** O marco que dá este personagem (ou outro id). */
  private unlockFor(id: string): UnlockDef | undefined {
    return this.content.unlocks.find((u) => u.reward.type !== "ascension" && u.reward.ids.includes(id));
  }

  /** A Ascensão que `id` leva: a última escolha dele, limitada ao máximo liberado (0 se o herói está bloqueado). */
  private ascensaoDe(id: string | undefined): number {
    if (!id || !personagemLiberado(this.content, this.profile, id)) return 0;
    return Math.max(0, Math.min(maxAscension(this.content, this.profile, id), Math.trunc(this.ascensoes[id] ?? 0)));
  }

  /**
   * Muda a Ascensão do herói selecionado. O limite é o máximo dele; pedir mais mostra como liberar o próximo nível
   * (o botão + só fica apagado, o clique continua valendo para mostrar a dica).
   */
  private setAscension(level: number): void {
    const ch = this.characters[this.selected];
    if (!ch || !personagemLiberado(this.content, this.profile, ch.id)) return;
    const max = maxAscension(this.content, this.profile, ch.id);
    if (level > max) {
      if (max < this.content.ascension.length) {
        this.notice = max === 0 ? `Vença uma run com ${ch.name} para liberar a Ascensão 1` : `Vença uma run em A${max} com ${ch.name} para liberar A${max + 1}`;
      }
      level = max;
    }
    this.ascensoes = { ...this.ascensoes, [ch.id]: Math.max(0, level) };
    guardarAscensoes(this.armazenamento, this.ascensoes);
  }

  /** Grava o save da run: ao entrar no mapa e ao sair de cada sala (a run só está no mapa entre uma sala e outra). */
  private persist(): void {
    if (this.persistence && this.active && this.run.phase === "map") this.persistence.saveRun(this.run);
  }

  private savePlayerProfile(): void {
    this.persistence?.saveProfile(this.profile);
  }

  /** Registra o fim da run no perfil (vitória ou derrota; abandonar é derrota), libera marcos e apaga o save. */
  private endRun(run: RunState, won: boolean): void {
    if (!this.active) return;
    const result = evaluateRunEnd(this.content, this.profile, { run, won });
    this.profile = result.profile;
    this.lastSummary = result.summary;
    if (result.summary.levelAfter > result.summary.levelBefore) this.som.tocar("ui.nivel");
    this.lastUnlocked.push(...result.newly);
    this.lastSantuario.push(...result.santuario);
    this.active = false;
    this.savePlayerProfile();
    this.persistence?.clearRun();
  }

  // ---------- Tela inicial ----------

  /** Botões da tela inicial, na ordem em que aparecem. */
  get titleButtons(): { id: "continue" | "new" | "abandon" | "characters" | "diario" | "export" | "import" | "logout"; label: string; enabled: boolean; visible: boolean }[] {
    const hasSave = this.active || this.persistence?.savedText() != null;
    const ativo = this.active;
    return [
      { id: "continue", label: "Continuar", enabled: ativo, visible: ativo },
      { id: "new", label: "Nova jornada", enabled: !ativo, visible: !ativo },
      { id: "abandon", label: this.confirmAbandon ? "Confirmar abandono" : "Abandonar run", enabled: ativo, visible: ativo },
      { id: "characters", label: "Salão dos Heróis", enabled: true, visible: true },
      { id: "diario", label: "Diário", enabled: true, visible: true },
      // Exportar e Importar vivem nas Opções e "Sair" na Conta; continuam aqui para o resto do código (e as teclas 8 e 9).
      { id: "export", label: "Exportar save", enabled: hasSave, visible: false },
      { id: "import", label: "Importar save", enabled: !ativo, visible: false },
      ...(this.opts.exigirLogin && this.conta ? [{ id: "logout" as const, label: "Sair da conta", enabled: true, visible: false }] : []),
    ];
  }

  /** Abre a lista completa de Feitos (marcos): `volta` diz para onde o Esc leva (o Salão dos Heróis ou o menu). */
  abrirFeitos(volta: "title" | "select" = "title"): void {
    this.mode = "unlocks";
    this.feitosVolta = volta;
    this.listScroll = 0;
    this.notice = "";
  }

  /** Abre o Santuário (melhorias liberadas por marcos); o Salão dos Heróis o abre pela aba "Santuário". */
  abrirSantuario(volta: "title" | "select" = "title"): void {
    this.mode = "workshop";
    this.santuarioVolta = volta;
    this.listScroll = 0;
    this.confirmReset = false;
    this.santuarioFoco = primeiroIncompleto(this.content, this.profile);
  }

  private alternarSantuarioFoco(): void {
    this.alternarMelhoriaDoSantuario(this.santuarioFoco);
  }

  /** Liga ou desliga a melhoria do Santuário (só se já estiver liberada por marco) e guarda a escolha no perfil. */
  private alternarMelhoriaDoSantuario(i: number): void {
    const w = this.content.progression.workshop[i];
    if (!w) return;
    if (workshopLevel(this.profile, w.id) <= 0) { this.notice = w.name + ": bloqueada, libera por marco"; return; }
    this.notice = "";
    this.profile = alternarSantuario(this.profile, w.id);
    this.savePlayerProfile();
  }

  /** Sai da lista completa de Feitos para a aba "Feitos" do herói (ou o menu). */
  private sairDosFeitos(): void {
    this.mode = this.feitosVolta;
    if (this.feitosVolta === "select") this.heroTab = 2;
    this.feitosVolta = "title";
  }

  /** Aperta o botão `index` da tela inicial. */
  pressTitle(index: number): void {
    const button = this.titleButtons[index];
    if (!button) return;
    if (button.id !== "abandon") this.confirmAbandon = false;
    if (!button.enabled) {
      this.notice = button.id === "new" ? "Há uma run em andamento: continue ou abandone" : button.id === "continue" ? "Não há run para continuar"
        : button.id === "abandon" ? "Não há run para abandonar" : button.id === "export" ? "Não há save para exportar"
        : "Abandone a run atual antes de importar um save";
      return;
    }
    this.notice = "";
    switch (button.id) {
      case "logout":
        this.conta?.abrir();
        this.mode = "conta";
        this.conta?.pressionar("sair");
        break;
      case "continue":
        this.mode = null;
        this.startGameIfCombat();
        break;
      case "new":
        this.abrirHeroi(this.characters[this.indiceDoUltimoJogado()]?.id ?? this.opts.character, false);
        break;
      case "abandon":
        if (!this.confirmAbandon) {
          this.confirmAbandon = true;
          this.notice = "Abandonar conta como derrota. Clique de novo para confirmar";
          break;
        }
        this.confirmAbandon = false;
        this.endRun(this.run, false);
        this.notice = "Run abandonada (contou como derrota)";
        this.mode = "summary";
        break;
      case "characters":
        this.abrirHeroi(this.characters[this.indiceDoUltimoJogado()]?.id ?? this.opts.character);
        break;
      case "diario":
        this.mode = "diario";
        this.diarioAba = 0;
        this.listScroll = 0;
        break;
      case "export":
        this.exportSave();
        break;
      case "import":
        if (this.opts.requestImport) this.opts.requestImport();
        else this.notice = "Importar não está disponível aqui";
        break;
    }
  }

  /** Personagens liberados (os das telas de personagem e de talentos). */
  get viewable() {
    return this.characters.filter((c) => personagemLiberado(this.content, this.profile, c.id));
  }

  /** Sorteia o herói da tela de título entre os liberados (`rand` devolve [0, 1)). */
  sortearHeroiDoTitulo(rand: () => number): void {
    const livres = this.viewable;
    if (livres.length > 0) this.heroiDoTitulo = livres[Math.min(livres.length - 1, Math.floor(rand() * livres.length))]!.id;
  }

  /** Abre a página do herói `id` (a seleção, com ele destacado); `salao`: vindo do menu, sem começar run se há uma em andamento. */
  abrirHeroi(id: string, salao = true): void {
    const i = this.characters.findIndex((c) => c.id === id);
    this.mode = "select";
    this.salao = salao;
    this.selected = Math.max(0, i);
    this.heroTab = 0;
    this.cartaAmpliada = null;
  }

  /** O personagem aberto (pode estar bloqueado: aí a tela só mostra o requisito). */
  get viewed() {
    return this.characters[this.viewIndex] ?? this.characters[0]!;
  }

  /** Os talentos que valem para as cartas na tela de agora: os do combate, os da run ou, na página do herói, os dele. */
  private modsDasCartas(): Modifier[] {
    if (this.screen === "combat" && this.game) return this.game.state.modifiers;
    if (this.screen === "select") return this.balancedMode ? [] : activeModifiers(this.content, this.profile, this.viewed.id);
    return this.run.modifiers;
  }

  /** O texto da carta com os talentos aplicados (números novos no lugar dos antigos), com marcas nos que subiram. */
  textoMarcadoDaCarta(def: CardDef): string {
    if (this.screen === "combat" && this.game) return this.game.cardTextMarcado(def.id);
    return textoDaCartaComMarcas(this.content.cards[def.id] ?? def, this.modsDasCartas());
  }

  textoDaCarta(def: CardDef): string {
    return semMarcas(this.textoMarcadoDaCarta(def));
  }

  get viewedLiberado(): boolean {
    return personagemLiberado(this.content, this.profile, this.viewed.id);
  }

  /** Posição, na grade, do último personagem com que uma run foi começada (ou o da run atual; 0 se nenhum). */
  private indiceDoUltimoJogado(): number {
    const id = this.profile.preferencias?.ultimoPersonagem ?? (this.active ? this.run.character : this.opts.character);
    return Math.max(0, this.characters.findIndex((c) => c.id === id));
  }

  /** Volta da árvore de talentos para a página do herói (com o herói que estava aberto na árvore). */
  private sairDosTalentos(): void {
    this.mode = "select";
    this.selected = this.viewIndex;
    this.heroTab = 0;
    this.confirmReset = false;
    this.notice = "";
  }

  /** Abre o personagem `index` da grade: a árvore volta ao topo. */
  verPersonagem(index: number): void {
    if (index < 0 || index >= Math.min(this.characters.length, 9)) return;
    if (index !== this.viewIndex) {
      this.viewIndex = index;
      this.talentFocus = 0;
      this.talentScroll = 0;
      this.confirmReset = false;
      this.notice = "";
      this.focarTalento(0);
    }
  }

  /** Anterior/seguinte (Q/E, PageUp/PageDown), dando a volta. */
  private cycleViewed(step: number): void {
    const n = Math.min(this.characters.length, 9);
    this.verPersonagem((this.viewIndex + step + n) % n);
  }

  /** Os ramos da árvore nova do personagem aberto (null: ele usa a lista simples de talentos). */
  private get ramos(): string[] | null {
    return treeOf(this.content, this.viewed.id)?.branches.map((b) => b.id) ?? null;
  }

  /** Onde cada talento do personagem aberto está na tela (a mesma ordem de `talentsOf`). */
  get talentLayout(): TalentLayout {
    return talentLayout(talentsOf(this.content, this.viewed.id), this.ramos);
  }

  private get talentCount(): number {
    return talentsOf(this.content, this.viewed.id).length;
  }

  private maxTalentScroll(): number {
    return talentMaxScroll(this.talentLayout);
  }

  /** Rola a árvore de talentos (px). */
  private rolarTalentos(px: number): void {
    this.talentScroll = Math.min(this.maxTalentScroll(), Math.max(0, this.talentScroll + px));
  }

  /** Foco do teclado no talento `index`, rolando a tela até ele aparecer inteiro. */
  focarTalento(index: number): void {
    const n = this.talentCount;
    if (n === 0) return;
    this.talentFocus = ((index % n) + n) % n;
    const r = this.talentLayout.nodes[this.talentFocus]!;
    if (r.y - this.talentScroll < TALENT_VIEW.y) this.talentScroll = r.y - TALENT_VIEW.y;
    else if (r.y + r.h - this.talentScroll > TALENT_VIEW.y + TALENT_VIEW.h) this.talentScroll = r.y + r.h - TALENT_VIEW.y - TALENT_VIEW.h;
    this.rolarTalentos(0);
  }

  /** Setas da tela de talentos: passa o foco ao nó vizinho naquela direção. */
  private moverFoco(dx: number, dy: number): void {
    const to = talentNeighbor(this.talentLayout, this.talentFocus, dx, dy);
    if (to >= 0) this.focarTalento(to);
  }

  /** O nó de talento sob o ponto, na rolagem atual (-1 se nenhum). */
  talentAt(x: number, y: number): number {
    return talentNodeAt(this.talentLayout, x, y, this.talentScroll);
  }

  private maxListScroll(): number {
    if (this.mode === "diario") {
      const n = this.diarioAba === 0 ? this.heroisDoDiario.length : this.bestiario.length;
      return maxScrollPx(n, this.diarioLinha, DIARIO_VIEW.h);
    }
    const n = this.mode === "unlocks" ? this.content.unlocks.length : this.content.progression.workshop.length;
    return maxScrollPx(n, LIST_ROW_H, LIST_VIEW.h);
  }

  /** O talento `index` do herói aberto pode ser aprendido agora (regras da árvore, pontos e herói liberado)? */
  podeAprender(index: number): boolean {
    const t = talentsOf(this.content, this.viewed.id)[index];
    if (!t || !this.viewedLiberado) return false;
    const proximo = t.costs[talentLevel(this.profile, this.viewed.id, t.id)];
    return proximo !== undefined && talentState(this.content, this.profile, this.viewed.id, t) === "available" && talentPoints(this.content, this.profile, this.viewed.id).free >= proximo;
  }

  /** Aprende o talento selecionado (botão Aprender ou Enter). */
  aprender(): void {
    this.buyTalentAt(this.talentFocus);
  }

  /** Compra o talento `index` do personagem aberto (a árvore dele, na ordem dos dados). */
  buyTalentAt(index: number): void {
    this.confirmReset = false;
    const talent = talentsOf(this.content, this.viewed.id)[index];
    if (!talent) return;
    if (!this.viewedLiberado) {
      this.notice = `${this.viewed.name} está bloqueado: ${this.unlockFor(this.viewed.id)?.description ?? ""}`;
      return;
    }
    this.tryProfile(() => buyTalent(this.content, this.profile, this.viewed.id, talent.id));
  }

  /** Resetar os talentos do personagem aberto: pede confirmação antes (a devolução é total, mas é um clique a mais). O Santuário do Herói não tem reset: seus níveis vêm de marcos. */
  pressReset(): void {
    if (this.mode !== "talents" || !this.viewedLiberado) return;
    if (!this.confirmReset) {
      this.confirmReset = true;
      this.notice = `Resetar os talentos de ${this.viewed.name} devolve todos os pontos. Clique de novo para confirmar`;
      return;
    }
    this.confirmReset = false;
    const done = this.tryProfile(() => resetTalents(this.content, this.profile, this.viewed.id));
    if (done) this.notice = `Talentos de ${this.viewed.name} resetados: pontos devolvidos`;
  }

  private tryProfile(fn: () => Profile): boolean {
    try {
      this.profile = fn();
      this.notice = "";
      this.savePlayerProfile();
      return true;
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      this.notice = e.message;
      return false;
    }
  }

  /** Texto do save para exportar: o último salvo (início da sala atual); null se não há. */
  exportSave(): string | null {
    const text = this.persistence?.savedText() ?? (this.active && this.run.phase === "map" ? serializeRun(this.run) : null);
    if (text === null) {
      this.notice = "Não há save para exportar";
      return null;
    }
    this.opts.exportText?.(text);
    this.notice = "Save exportado";
    return text;
  }

  /** Importa um save em texto. Só vale sem run em andamento. Devolve se deu certo (senão `notice` diz por quê). */
  importSave(text: string): boolean {
    if (this.active) {
      this.notice = "Abandone a run atual antes de importar um save";
      return false;
    }
    const result = restoreRun(this.content, text);
    if (!result.ok) {
      this.notice = result.message;
      return false;
    }
    this.run = result.run;
    this.active = true;
    this.mode = "title";
    this.persistence?.saveText(serializeRun(result.run));
    this.startGameIfCombat();
    this.notice = "Save importado: clique em Continuar";
    return true;
  }

  private startGameIfCombat(): void {
    if (this.run.phase === "combat") this.iniciarCombate();
  }

  /** Cria o combate da sala atual; se é um chefe com fala, abre a caixa de diálogo antes do primeiro turno. */
  private iniciarCombate(): void {
    const opts = combatOptions(this.content, this.run);
    this.game = new Game(this.content, opts);
    this.game.onSom = (evento, pan) => { this.som.tocar(evento, pan === undefined ? {} : { pan }); };
    this.tipoDeCombate = opts.kind === "boss" ? "boss" : opts.kind === "elite" ? "elite" : "normal";
    this.falas = null;
    const chefe = opts.encounter;
    if (!chefe || !(CHEFES_COM_FALA as readonly string[]).includes(chefe) || opts.kind !== "boss") return;
    const linhas = falasDoChefe(this.lore, chefe, capituloDaRun(this.lore, this.run.ascension).id, this.run.character);
    if (linhas.length === 0) return;
    this.falas = { chefe, chefeNome: this.lore.chefes[chefe]?.nome ?? chefe, heroi: this.run.character, linhas, indice: 0 };
  }

  /** Avança a fala; na última, fecha a caixa e o combate começa. */
  avancarFala(): void {
    const f = this.falas;
    if (!f) return;
    if (f.indice + 1 >= f.linhas.length) this.falas = null;
    else f.indice++;
    this.hoverPular = false;
  }

  pularFalas(): void {
    this.falas = null;
    this.hoverPular = false;
  }

  // ---------- Epílogo e Diário ----------

  /** Depois de vencer o dragão: o epílogo do herói (se há) e a linha final, antes da tela de vitória. */
  private abrirEpilogo(): void {
    const run = this.run;
    const cap = capituloDaRun(this.lore, run.ascension).id;
    const passos: { titulo: string; texto: string; destaque: boolean }[] = [];
    const ep = epilogoDoHeroi(this.lore, cap, run.character);
    if (ep) {
      passos.push({ titulo: nomeDoHeroi(this.lore, run.character) ?? this.content.characters[run.character]?.name ?? "", texto: ep.texto, destaque: false });
      this.profile = comEpilogoVisto(this.profile, run.character, ep.capitulo);
      this.savePlayerProfile();
    }
    passos.push({ titulo: "", texto: this.lore.mundo.linhaFinalEpilogo, destaque: true });
    this.epilogo = { passos, indice: 0 };
    this.mode = "epilogo";
  }

  avancarEpilogo(): void {
    const e = this.epilogo;
    if (this.mode !== "epilogo" || !e) return;
    if (e.indice + 1 >= e.passos.length) { this.epilogo = null; this.mode = null; }
    else e.indice++;
  }

  /** Monstros do Bestiário: derrotados ao menos uma vez, por ato e nome. */
  get bestiario(): { id: string; nome: string; ato: number; vitorias: number }[] {
    return Object.entries(this.profile.bestiario ?? {})
      .filter(([id, n]) => n > 0 && this.content.enemies[id])
      .map(([id, vitorias]) => ({ id, nome: this.content.enemies[id]!.name, ato: this.content.enemies[id]!.act ?? 1, vitorias }))
      .sort((a, b) => a.ato - b.ato || a.nome.localeCompare(b.nome, "pt"));
  }

  /** Os heróis do Diário: os da lore que existem no jogo, na ordem dos personagens. */
  get heroisDoDiario(): { id: string; classe: string; nome: string; frase: string; epilogos: { capitulo: number; texto: string }[]; vistoEm: string[] }[] {
    return this.characters.filter((c) => this.lore.herois[c.id]).map((c) => ({
      id: c.id, classe: c.name, nome: nomeDoHeroi(this.lore, c.id)!, frase: this.lore.herois[c.id]!.frase,
      vistoEm: Object.values(this.content.events)
        .filter((e) => e.heroi === c.id && this.profile.eventosVistos?.includes(e.id)).map((e) => `${e.name} (Ato ${e.ato})`),
      epilogos: epilogosVistos(this.profile, c.id).map((capitulo) => ({ capitulo, texto: this.lore.epilogos[String(capitulo)]?.[c.id] ?? "" })).filter((e) => e.texto),
    }));
  }

  private get diarioLinha(): number { return this.diarioAba === 0 ? DIARIO_HEROI_H : DIARIO_BICHO_H; }

  trocarAbaDoDiario(aba: number): void {
    if (aba < 0 || aba > 1 || aba === this.diarioAba) return;
    this.diarioAba = aba;
    this.listScroll = 0;
  }

  /** Volta ao menu no meio da run (Esc no mapa). A run segue guardada. */
  openMenu(): void {
    if (!this.opts.title || this.mode !== null || this.screen !== "map") return;
    this.mode = "title";
    this.confirmAbandon = false;
  }

  /** Das telas de escolha e de desbloqueios de volta à inicial. */
  private back(): void {
    if (this.opts.title) {
      this.mode = "title";
      this.seedFocus = false;
      this.notice = "";
    }
  }

  /** Depois de qualquer mudança na run: se entrou numa luta, cria o combate. */
  private afterChange(before: RunState["phase"]): void {
    if (this.run.phase === "combat" && before !== "combat") this.iniciarCombate();
    const ev = this.run.phase === "event" ? this.content.events[this.run.event?.id ?? ""] : undefined;
    if (ev?.heroi) { // Diário: o prenúncio visto fica registrado
      this.profile = comEventoVisto(this.profile, ev.id);
      this.savePlayerProfile();
    }
    this.upgrading = false;
    this.upgradeAlvo = null;
    this.removing = false;
    this.scroll = 0;
    this.hoverCard = -1;
    this.hoverShop = null;
    this.hoverRoom = null; // o mapa pode ser outro (novo ato)
    this.viewingDeck = false;
  }

  /** Quantas cartas do baralho da run são esta (a base ou a melhorada). */
  ownedCount(id: string): number {
    return this.run.deck.filter((c) => c.id === id || c.id === `${id}+`).length;
  }

  /** Quantas das cópias desta carta no baralho já estão melhoradas. */
  ownedUpgraded(id: string): number {
    return this.run.deck.filter((c) => c.id === `${id}+`).length;
  }

  /** Reward e Herança têm a lista do baralho; com ela aberta, os cliques e as teclas são dela. */
  private get deckPicker(): boolean {
    return this.screen === "reward" || this.screen === "heritage";
  }

  private attempt(fn: () => RunState): boolean {
    const before = this.run.phase;
    try {
      this.run = fn();
      this.notice = "";
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      this.notice = e.message;
      return false;
    }
    if (this.run.phase !== before) this.afterChange(before);
    this.persist();
    return true;
  }

  // ---------- Combate ----------

  /** O que o clique faz quando o combate já acabou e a animação terminou. */
  get resultHint(): string {
    if (this.game.result === "lost") return this.opts.title ? "Clique para voltar ao menu" : "Clique para uma nova run";
    return this.run.phase === "combat" && currentRoom(this.run)?.type === "boss"
      ? "Clique para ver a recompensa do chefe" : "Clique para ver a recompensa";
  }

  private get combatEnded(): boolean {
    return this.screen === "combat" && this.game.result !== null && !this.game.busy;
  }

  private leaveCombat(): void {
    const next = finishCombat(this.content, this.run, this.game.state);
    // Gancho de fim de combate: os marcos "chefe derrotado", "elites", "cartas por turno" e "reações".
    const hook = evaluateCombatEnd(this.content, this.profile, { run: next, combat: this.game.state });
    this.profile = hook.profile;
    if (this.game.state.phase === "won") { // Bestiário: +1 vitória contra cada monstro desta luta
      this.profile = comMonstrosDerrotados(this.profile, this.game.state.enemies.filter((e) => e.hp <= 0).map((e) => e.defId));
      this.savePlayerProfile();
    }
    this.lastUnlocked.push(...hook.newly);
    this.lastSantuario.push(...hook.santuario);
    if (hook.newly.length > 0) this.savePlayerProfile();
    if (next.phase === "dead") {
      this.endRun(next, false);
      this.afterRunEnded();
      return;
    }
    const before = this.run.phase;
    this.run = next;
    this.afterChange(before);
    if (next.phase === "won") { this.endRun(next, true); this.abrirEpilogo(); }
    this.persist();
  }

  // ---------- Entrada ----------

  pointerMove(x: number, y: number): void {
    const hover = this.assinaturaDeHover();
    this.moverPonteiro(x, y);
    if (this.screen !== "combat" || this.mode !== null) this.somDeHover(hover);
  }

  private moverPonteiro(x: number, y: number): void {
    this.pointer = { x, y };
    if (this.falas && this.mode === null) { this.hoverPular = inside(FALA_PULAR, x, y); return; }
    if (this.mode === "conta") { this.conta?.mover(x, y); return; }
    if (this.mode === "title") {
      this.hoverTitle = this.splash ? -1 : titleButtonAt(this.titleButtons.length, x, y, this.titleButtons.map((b) => b.visible));
      this.hoverBotaoOpcoes = inside(OPCOES_TITLE_BUTTON, x, y);
      this.hoverConta = !!this.conta && inside(CONTA_BUTTON, x, y);
      return;
    }
    if (this.mode === "opcoes") {
      this.hoverBack = inside(BACK_BUTTON, x, y);
      this.hoverOpcao = listRowIndexAt(this.linhasDasOpcoes, x, y);
      this.hoverEncerrarRun = this.podeEncerrarRun && inside(OPCOES_ENCERRAR_RUN, x, y);
      return;
    }
    if (this.mode === "diario") { this.hoverBack = inside(BACK_BUTTON, x, y); return; }
    if (this.mode === "unlocks") {
      this.hoverBack = inside(BACK_BUTTON, x, y);
      this.hoverUnlock = listRowIndexAt(this.content.unlocks.length, x, y, this.listScroll);
      return;
    }
    if (this.mode === "talents" || this.mode === "workshop") {
      this.hoverBack = inside(this.mode === "talents" ? ARV_VOLTAR : BACK_BUTTON, x, y);
      // Árvore: 1 = Refazer, 2 = Aprender (só quando dá para aprender o talento selecionado).
      this.hoverAction = inside(REFAZER_BUTTON, x, y) ? 1 : this.podeAprender(this.talentFocus) && inside(APRENDER_BUTTON, x, y) ? 2 : -1;
      if (this.mode === "workshop") {
        this.hoverBack = inside(SANT_VOLTAR, x, y);
        this.hoverRow = santEmblemaAt(this.content.progression.workshop.length, x, y);
        this.hoverToggle = inside(SANT_ALTERNAR, x, y);
        return;
      }
      this.hoverCharacter = -1;
      this.hoverRow = this.talentAt(x, y); // o clique seleciona; o mouse só destaca
      return;
    }
    if (this.mode === "summary") {
      this.hoverButton = inside(RESUMO_VOLTAR, x, y) ? "menu" : inside(RESUMO_NOVA, x, y) ? "newrun" : null;
      this.hoverBotaoOpcoes = inside(OPCOES_RUN_BUTTON, x, y);
      this.hoverTelaCheia = this.telaCheiaDisponivel && inside(TELA_CHEIA_BUTTON, x, y);
      return;
    }
    if (this.mode === "select") {
      this.hoverCharacter = characterPanelAt(this.characters.length, x, y);
      this.hoverDica = inside(SELECT_RELIC, x, y) ? "relic" : inside(SELECT_MECANICA, x, y) ? "mecanica" : null;
      this.hoverBack = !!this.opts.title && inside(SELECT_BACK, x, y);
      this.hoverPlay = inside(SELECT_PLAY_BUTTON, x, y);
      return;
    }
    this.hoverBotaoOpcoes = this.telaDeRunComOpcoes && inside(OPCOES_RUN_BUTTON, x, y);
    if (this.telaDeRunComOpcoes) this.hoverTelaCheia = this.telaCheiaDisponivel && inside(TELA_CHEIA_BUTTON, x, y);
    this.hoverRelic = this.screen === "combat" ? -1 : relicIndexAt(Math.min(this.run.relics.length, RELIC_ROW_MAX), relicBarRect, x, y);
    switch (this.screen) {
      case "combat":
        this.hoverBotaoOpcoes = inside(OPCOES_COMBAT_BUTTON, x, y);
        this.hoverTelaCheia = this.telaCheiaDisponivel && inside(TELA_CHEIA_BUTTON, x, y);
        this.game.pointerMove(x, y);
        break;
      case "map":
      case "won": {
        const hit = mapNodeAt(this.run.map.floors.map((f) => f.length), x, y);
        this.hoverRoom = hit;
        this.hoverButton = inside(MAP_POTION, x, y) && this.potionOffered ? "potion" : inside(MAP_RELIC, x, y) && this.relicOffered ? "relic" : null;
        break;
      }
      case "heritage":
        if (this.viewingDeck) {
          this.hoverCard = gridIndexAt(this.run.deck.length, this.scroll, x, y);
          this.hoverButton = inside(DECK_CLOSE, x, y) ? "skip" : null;
          break;
        }
        this.hoverCard = rewardIndexAt(this.run.heritage!.length, x, y, "heranca");
        this.hoverButton = inside(REWARD_DECK, x, y) ? "deck" : null;
        break;
      case "reward":
        if (this.viewingDeck) {
          this.hoverCard = gridIndexAt(this.run.deck.length, this.scroll, x, y);
          this.hoverButton = inside(DECK_CLOSE, x, y) ? "skip" : null;
          break;
        }
        this.hoverCard = rewardIndexAt(this.run.reward!.cards.length, x, y);
        this.hoverPotion = potionChipAt(this.run.potions.length, "reward", x, y, potionSlotsOf(this.content, this.run));
        this.hoverButton = inside(REWARD_SKIP, x, y) ? "skip"
          : inside(REWARD_CONTINUE, x, y) ? "continue"
          : inside(REWARD_DECK, x, y) ? "deck"
          : inside(REWARD_POTION, x, y) && this.potionOffered ? "potion"
          : inside(REWARD_RELIC, x, y) && this.relicOffered ? "relic" : null;
        break;
      case "event": {
        const ev = this.run.event!;
        const prompt = ev.prompt;
        if (this.upgradeAlvo !== null) {
          this.hoverOption = -1;
          this.hoverCard = -1;
          this.hoverButton = null;
          this.hoverUpgrade = inside(UPGRADE_CONFIRM, x, y) ? "confirm" : inside(UPGRADE_CANCEL, x, y) ? "cancel" : null;
          break;
        }
        this.hoverUpgrade = null;
        this.hoverOption = ev.chosen === null ? eventOptionAt(this.content.events[ev.id]!.options.length, x, y) : -1;
        this.hoverCard = prompt?.type === "pickCard" ? rewardIndexAt(prompt.cards.length, x, y, "evento")
          : prompt ? gridIndexAt(this.run.deck.length, this.scroll, x, y) : -1;
        this.hoverButton = inside(EVENT_CONTINUE, x, y) ? "skip" : null;
        break;
      }
      case "treasure":
        this.hoverButton = inside(TREASURE_CHEST, x, y) || inside(TREASURE_BUTTON, x, y) ? "skip" : inside(TREASURE_TAKE, x, y) && this.relicOffered ? "relic" : null;
        break;
      case "shop": {
        const shop = this.run.shop!;
        if (this.removing && this.upgradeAlvo !== null) {
          this.hoverShop = null; this.hoverCard = -1; this.hoverButton = null; this.hoverPotion = -1;
          this.hoverUpgrade = inside(UPGRADE_CONFIRM, x, y) ? "confirm" : inside(UPGRADE_CANCEL, x, y) ? "cancel" : null;
          break;
        }
        this.hoverUpgrade = null;
        this.hoverShop = this.removing ? null : shopHitAt({ cards: shop.cards.length, relics: shop.relics.length, potions: shop.potions.length }, x, y);
        this.hoverCard = this.removing ? gridIndexAt(this.run.deck.length, this.scroll, x, y) : -1;
        this.hoverButton = this.removing && inside(DECK_CLOSE, x, y) ? "skip" : null;
        this.hoverPotion = potionChipAt(this.run.potions.length, "shop", x, y, potionSlotsOf(this.content, this.run));
        break;
      }
      case "campfire":
        if (this.upgradeAlvo !== null) {
          this.hoverCard = -1;
          this.hoverPotion = -1;
          this.hoverButton = null;
          this.hoverUpgrade = inside(UPGRADE_CONFIRM, x, y) ? "confirm" : inside(UPGRADE_CANCEL, x, y) ? "cancel" : null;
          break;
        }
        this.hoverUpgrade = null;
        this.hoverCard = this.upgrading ? gridIndexAt(this.run.deck.length, this.scroll, x, y) : -1;
        this.hoverPotion = potionChipAt(this.run.potions.length, "campfire", x, y, potionSlotsOf(this.content, this.run));
        this.hoverButton = this.upgrading ? (inside(DECK_CLOSE, x, y) ? "skip" : null) : inside(CAMP_REST, x, y) ? "rest" : inside(CAMP_UPGRADE, x, y) ? "upgrade" : null;
        break;
    }
  }

  // ---------- Toque (celular) ----------

  /** Zera as dicas de passar o mouse (a carta tocada no combate continua ampliada). */
  private limparHover(): void {
    this.hoverShop = null; this.hoverRelic = -1; this.hoverOption = -1; this.hoverCard = -1; this.hoverButton = null;
    this.hoverPotion = -1; this.hoverRoom = null; this.hoverOpcao = -1; this.hoverBotaoOpcoes = false; this.hoverCharacter = -1;
    this.hoverPlay = false; this.hoverTitle = -1; this.hoverBack = false; this.hoverConta = false; this.hoverUnlock = -1;
    this.hoverRow = -1; this.hoverAction = -1; this.hoverUpgrade = null;
    (this.game as Game | undefined)?.limparHover(); // fora de uma run (menus) ainda não há combate
  }

  /** Áreas tocáveis que não têm dica de mouse (campos e botões pequenos), para a folga do dedo. */
  private areasExtras(): Rect[] {
    if (this.upgradeAlvo !== null) return [UPGRADE_CANCEL, UPGRADE_CONFIRM];
    if (this.mode === "select") return [ASC_MINUS, ASC_PLUS, SEED_FIELD, BALANCED_BUTTON];
    if (this.mode === "conta" && this.conta) { const l = this.conta.layout; return [...l.campos, ...l.botoes]; }
    return [];
  }

  private algoEm(x: number, y: number): boolean {
    this.limparHover();
    this.pointerMove(x, y);
    if (this.areasExtras().some((r) => inside(r, x, y))) return true;
    if (this.mode === "conta") return this.hoverConta;
    return this.hoverUpgrade !== null || this.hoverShop !== null || this.hoverRelic >= 0 || this.hoverOption >= 0 || this.hoverCard >= 0 || this.hoverButton !== null
      || this.hoverPotion >= 0 || this.hoverRoom !== null || this.hoverOpcao >= 0 || this.hoverBotaoOpcoes || this.hoverCharacter >= 0
      || this.hoverPlay || this.hoverTitle >= 0 || this.hoverBack || this.hoverConta || this.hoverUnlock >= 0 || this.hoverRow >= 0
      || this.hoverAction >= 0 || (this.mode === null && !!this.game && this.screen === "combat" && this.game.algoSobre());
  }

  /**
   * Onde o toque vale: o próprio ponto, ou (se ali não há nada) o ponto mais próximo, até `folga` unidades, em que há algo.
   * Assim botões pequenos ficam com ~44 px reais de toque sem mudar o desenho.
   */
  pontoDoToque(x: number, y: number, folga = 0): { x: number; y: number } {
    if (this.algoEm(x, y)) return { x, y };
    for (let r = 3; r <= folga; r += 3) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
        if (this.algoEm(px, py)) return { x: px, y: py };
      }
    }
    return { x, y };
  }

  /** Dedo encostado e parado: mostra a dica do que está sob ele (como o mouse parado). */
  segurar(x: number, y: number, folga = 0): void {
    const antes = this.screen === "combat" ? (this.game as Game | undefined)?.hoverCard ?? -1 : -1;
    const p = this.pontoDoToque(x, y, folga);
    this.limparHover();
    if (antes >= 0 && this.game) this.game.hoverCard = antes; // histerese: parte da carta que já estava em hover
    this.pointerMove(p.x, p.y);
  }

  /** Dedo solto depois de segurar: a dica some. */
  soltar(): void {
    this.limparHover();
    this.pointerMove(-1, -1);
  }

  /** Toque curto: o clique do mouse, sem passar o mouse antes. */
  tocar(x: number, y: number, folga = 0): void {
    const p = this.pontoDoToque(x, y, folga);
    this.pointerMove(p.x, p.y);
    if (this.mode === null && this.screen === "combat" && !this.combatEnded && this.game.toque(p.x, p.y)) return;
    this.pointerDown(p.x, p.y, 0);
    this.limparHover();
    this.pointerMove(-1, -1);
  }

  /** Dedo arrastado `dy` unidades (positivo = para baixo): rola listas, o baralho e a árvore de talentos. */
  arrastar(dy: number): void {
    this.arrasto += dy;
    const passo = this.mode === "talents" ? 20 : this.mode === "unlocks" || this.mode === "workshop" ? LIST_ROW_H : this.mode === "diario" ? this.diarioLinha : GRID.dy;
    while (Math.abs(this.arrasto) >= passo) {
      const sinal = Math.sign(this.arrasto);
      this.wheel(-sinal); // o conteúdo acompanha o dedo: arrastar para cima rola para baixo
      this.arrasto -= sinal * passo;
    }
  }

  private arrasto = 0;
  /** Fim do arrasto. */
  fimDoArrasto(): void { this.arrasto = 0; }

  /** O que a interface de menus mostra: se muda depois de um clique, o clique "fez" algo e ganha som. */
  private marcaDeMenu() {
    return { mode: this.mode, screen: this.screen, profile: this.profile, run: this.run, viewIndex: this.viewIndex, heroTab: this.heroTab, diarioAba: this.diarioAba, opcoes: this.opcoes, ascensoes: this.ascensoes, balanced: this.balancedMode };
  }

  /** Som do clique ou da tecla nos menus: painel que abre ou fecha, aba, página do diário, talento aprendido ou o clique comum. */
  private somDoMenu(antes: ReturnType<App["marcaDeMenu"]>, tocouAntes: number): void {
    if (this.som.camadasIniciadas !== tocouAntes) return; // o próprio gesto já tocou um som (loja, nível...)
    const agora = this.marcaDeMenu();
    if (agora.mode !== antes.mode || agora.screen !== antes.screen) {
      this.som.tocar(agora.mode === null || agora.mode === "title" ? "ui.painel_fechar" : "ui.painel_abrir");
    } else if (agora.diarioAba !== antes.diarioAba) this.som.tocar("ui.pagina");
    else if (agora.heroTab !== antes.heroTab || agora.viewIndex !== antes.viewIndex) this.som.tocar("ui.aba");
    else if (agora.profile !== antes.profile && this.mode === "talents") this.som.tocar("ui.talento");
    else if (Object.keys(agora).some((k) => (agora as Record<string, unknown>)[k] !== (antes as Record<string, unknown>)[k])) this.som.tocar("ui.clique");
  }

  /** Passar o mouse num botão: som bem suave (o motor não deixa repetir em menos de 100 ms). */
  private somDeHover(antes: string): void {
    const agora = this.assinaturaDeHover();
    if (agora !== antes && agora.replace(/-1|false|null|\|/g, "") !== "") this.som.tocar("ui.hover_botao");
  }

  private assinaturaDeHover(): string {
    return [this.hoverTitle, this.hoverBack, this.hoverBotaoOpcoes, this.hoverOpcao, this.hoverCharacter, this.hoverPlay, this.hoverConta, this.hoverUnlock, this.hoverRow, this.hoverAction, this.hoverButton, this.hoverUpgrade, this.hoverTelaCheia, this.hoverToggle, this.hoverPular, JSON.stringify(this.hoverRoom), JSON.stringify(this.hoverShop)].join("|");
  }

  pointerDown(x: number, y: number, button = 0): void {
    this.som.desbloquear(); // o áudio só começa depois do primeiro clique
    const from = this.mode;
    const marca = this.marcaDeMenu();
    const tocou = this.som.camadasIniciadas;
    this.handlePointerDown(x, y, button);
    if (button === 0 && !(this.screen === "combat" && this.mode === null && from === null)) this.somDoMenu(marca, tocou);
    else if (button === 0 && from === null && this.mode !== null) this.som.tocar("ui.painel_abrir");
    // Sair de uma tela de menu leva o aviso dela embora (ex.: "Pontos de Talento insuficientes").
    if (from !== null && from !== "title" && this.mode !== from) this.notice = "";
    if (this.mode !== from) this.confirmReset = false;
  }

  private handlePointerDown(x: number, y: number, button: number): void {
    if (this.falas && this.mode === null && this.screen === "combat") { // a fala trava o combate: um clique avança (ou pula)
      if (button === 0) { if (inside(FALA_PULAR, x, y)) this.pularFalas(); else this.avancarFala(); }
      return;
    }
    if (button === 0 && this.mode === "conta") {
      this.conta?.clicar(x, y);
      return;
    }
    if (button === 0 && this.mode === "opcoes") {
      if (inside(BACK_BUTTON, x, y)) this.fecharOpcoes();
      else if (this.podeEncerrarRun && inside(OPCOES_ENCERRAR_RUN, x, y)) this.encerrarRun();
      else if (opcSomAt(this.linhasDasOpcoes, x, y) >= 0) this.cliqueNoSom(opcSomAt(this.linhasDasOpcoes, x, y), x);
      else this.alternarOpcao(listRowIndexAt(this.linhasDasOpcoes, x, y));
      return;
    }
    if (button === 0 && this.mode === "title") {
      if (this.splash) { this.splash = false; return; } // "Clique para começar"
      if (inside(OPCOES_TITLE_BUTTON, x, y)) { this.abrirOpcoes(); return; }
      if (this.conta && inside(CONTA_BUTTON, x, y)) { this.openConta(); return; }
      const i = titleButtonAt(this.titleButtons.length, x, y, this.titleButtons.map((b) => b.visible));
      if (i >= 0) this.pressTitle(i);
      else if (inside(MENU_HEROI, x, y)) this.abrirHeroi(this.heroiDoTitulo); // clicar no herói abre a página dele
      return;
    }
    if (button === 0 && this.mode === "epilogo") { this.avancarEpilogo(); return; }
    if (button === 0 && this.mode === "diario") {
      if (inside(BACK_BUTTON, x, y)) this.mode = "title";
      else if (diarioAbaAt(x, y) >= 0) this.trocarAbaDoDiario(diarioAbaAt(x, y));
      return;
    }
    if (button === 0 && this.mode === "unlocks") {
      if (inside(BACK_BUTTON, x, y) || (this.feitosVolta === "select" && inside(feitosSeletorTelaRect(0), x, y))) this.sairDosFeitos();
      return;
    }
    if (button === 0 && this.mode === "summary") {
      if (inside(OPCOES_RUN_BUTTON, x, y)) { this.abrirOpcoes(); return; }
      if (this.telaCheiaDisponivel && inside(TELA_CHEIA_BUTTON, x, y)) { this.onTelaCheia?.(); return; }
      if (inside(RESUMO_NOVA, x, y) && this.lastSummary) this.abrirHeroi(this.lastSummary.character, false);
      else if (inside(RESUMO_VOLTAR, x, y)) this.mode = "title";
      return;
    }
    if (button === 0 && this.mode === "talents") {
      if (inside(ARV_VOLTAR, x, y)) this.sairDosTalentos();
      else if (inside(REFAZER_BUTTON, x, y)) this.pressReset();
      else if (inside(APRENDER_BUTTON, x, y) && this.podeAprender(this.talentFocus)) this.aprender();
      else {
        const node = this.talentAt(x, y);
        if (node >= 0) { this.talentFocus = node; this.confirmReset = false; this.notice = ""; } // clique/toque seleciona; "Aprender" compra
      }
      return;
    }
    if (button === 0 && this.mode === "workshop") {
      if (inside(SANT_VOLTAR, x, y)) { this.sairDoSantuario(); return; }
      if (inside(SANT_ALTERNAR, x, y)) { this.alternarSantuarioFoco(); return; }
      const e = santEmblemaAt(this.content.progression.workshop.length, x, y);
      if (e >= 0) {
        // Clique/toque seleciona; clicar de novo no emblema liberado já selecionado liga ou desliga.
        if (e === this.santuarioFoco) this.alternarMelhoriaDoSantuario(e);
        else this.santuarioFoco = e;
      }
      return;
    }
    if (this.mode === "select") {
      if (button !== 0) return;
      if (this.cartaAmpliada) { this.cartaAmpliada = null; return; } // qualquer clique fecha a carta grande
      this.seedFocus = inside(SEED_FIELD, x, y) || inside(SEED_ICON, x, y);
      this.dicaFixa = inside(SELECT_RELIC, x, y) ? "relic" : inside(SELECT_MECANICA, x, y) ? "mecanica" : null; // tocar mostra o texto inteiro
      if (inside(BALANCED_BUTTON, x, y)) this.balancedMode = !this.balancedMode;
      else if (inside(SELECT_BACK, x, y)) this.back();
      else if (inside(ASC_MINUS, x, y)) this.setAscension(this.ascensionChoice - 1);
      else if (inside(ASC_PLUS, x, y)) this.setAscension(this.ascensionChoice + 1);
      else {
        const i = characterPanelAt(this.characters.length, x, y);
        if (i >= 0) { this.selectCharacter(i); return; }
        if (inside(SELECT_PLAY_BUTTON, x, y)) { this.confirmSelection(); return; }
        for (let t = 0; t < 4; t++) if (inside(selectTabRect(t), x, y)) { this.abrirAba(t); return; }
        if (this.heroTab === 2 && inside(feitosSeletorRect(1), x, y)) { this.abrirFeitos("select"); return; }
        const ch = this.characters[this.selected];
        if (ch && this.heroTab === 0 && personagemLiberado(this.content, this.profile, ch.id)) {
          const ids = [...new Set(ch.starterDeck)];
          const k = ids.findIndex((_, n) => inside(miniCartaRect(n, ids.length), x, y));
          if (k >= 0) this.cartaAmpliada = ids[k]!;
        }
      }
      return;
    }
    if (this.mode) return;
    if (this.combatEnded) {
      this.leaveCombat();
      return;
    }
    if (button === 0 && this.telaDeRunComOpcoes && inside(OPCOES_RUN_BUTTON, x, y)) { this.abrirOpcoes(); return; }
    if (button === 0 && this.telaDeRunComOpcoes && this.telaCheiaDisponivel && inside(TELA_CHEIA_BUTTON, x, y)) { this.onTelaCheia?.(); return; }
    switch (this.screen) {
      case "combat":
        if (button === 0 && !this.game.busy && inside(OPCOES_COMBAT_BUTTON, x, y)) { this.abrirOpcoes(); return; }
        if (button === 0 && this.telaCheiaDisponivel && inside(TELA_CHEIA_BUTTON, x, y)) { this.onTelaCheia?.(); return; }
        this.game.pointerDown(x, y, button);
        return;
      case "won":
        if (inside(MAP_POTION, x, y) && this.potionOffered) this.takePotion();
        else if (inside(MAP_RELIC, x, y) && this.relicOffered) this.takeRelic();
        else this.afterRunEnded();
        return;
      case "map": {
        if (inside(MAP_POTION, x, y) && this.potionOffered) {
          this.takePotion();
          return;
        }
        if (inside(MAP_RELIC, x, y) && this.relicOffered) {
          this.takeRelic();
          return;
        }
        const hit = mapNodeAt(this.run.map.floors.map((f) => f.length), x, y);
        if (hit && button === 0) this.visit(hit.floor, hit.index);
        return;
      }
      case "heritage": {
        if (this.deckClick(x, y, button)) return;
        const i = button === 0 ? rewardIndexAt(this.run.heritage!.length, x, y, "heranca") : -1;
        if (i >= 0) this.attempt(() => claimHeritage(this.run, i));
        return;
      }
      case "reward": {
        if (this.deckClick(x, y, button)) return;
        if (button !== 0) return;
        const count = this.run.reward!.cards.length;
        const i = rewardIndexAt(count, x, y);
        const chip = potionChipAt(this.run.potions.length, "reward", x, y, potionSlotsOf(this.content, this.run));
        if (i >= 0) this.attempt(() => claimCard(this.run, i));
        else if (inside(REWARD_SKIP, x, y) || inside(REWARD_CONTINUE, x, y)) this.attempt(() => skipCard(this.run));
        else if (inside(REWARD_POTION, x, y)) this.takePotion();
        else if (inside(REWARD_RELIC_TAKE, x, y)) this.takeRelic();
        else if (chip >= 0) this.dropPotion(chip);
        return;
      }
      case "event":
        if (this.upgradeAlvo !== null && button !== 0) { this.upgradeAlvo = null; return; }
        if (button === 0) this.eventClick(x, y);
        return;
      case "treasure":
        if (button === 0 && inside(TREASURE_TAKE, x, y) && this.relicOffered) this.takeRelic();
        else if (button === 0 && (inside(TREASURE_CHEST, x, y) || inside(TREASURE_BUTTON, x, y))) this.treasureAction();
        return;
      case "shop": {
        if (button !== 0) {
          if (this.upgradeAlvo !== null) this.upgradeAlvo = null; else this.removing = false;
          return;
        }
        if (this.removing && this.upgradeAlvo !== null) {
          // A confirmação da remoção: a carta e o preço; só ao confirmar a carta sai.
          if (inside(UPGRADE_CONFIRM, x, y)) this.confirmarRemocao();
          else if (inside(UPGRADE_CANCEL, x, y)) this.upgradeAlvo = null;
          return;
        }
        if (this.removing) {
          if (inside(DECK_CLOSE, x, y)) { this.removing = false; return; }
          const i = gridIndexAt(this.run.deck.length, this.scroll, x, y);
          if (i >= 0) this.upgradeAlvo = i;
          return;
        }
        const chip = potionChipAt(this.run.potions.length, "shop", x, y, potionSlotsOf(this.content, this.run));
        if (chip >= 0) {
          this.dropPotion(chip);
          return;
        }
        const shop = this.run.shop!;
        const hit = shopHitAt({ cards: shop.cards.length, relics: shop.relics.length, potions: shop.potions.length }, x, y);
        if (hit) this.shopAction(hit);
        return;
      }
      case "campfire": {
        if (this.upgradeAlvo !== null) {
          if (button !== 0) this.upgradeAlvo = null;
          else if (inside(UPGRADE_CONFIRM, x, y)) this.confirmarMelhoria();
          else if (inside(UPGRADE_CANCEL, x, y)) this.upgradeAlvo = null;
          return;
        }
        if (button !== 0) {
          this.upgrading = false;
          return;
        }
        if (this.upgrading && inside(DECK_CLOSE, x, y)) { this.upgrading = false; return; }
        const chip = potionChipAt(this.run.potions.length, "campfire", x, y, potionSlotsOf(this.content, this.run));
        const carta = this.upgrading ? gridIndexAt(this.run.deck.length, this.scroll, x, y) : -1;
        if (carta >= 0) this.escolherMelhoria(carta);
        else if (chip >= 0) this.dropPotion(chip);
        else if (!this.upgrading && inside(CAMP_REST, x, y)) this.rest();
        else if (!this.upgrading && inside(CAMP_UPGRADE, x, y)) { this.upgrading = !this.upgrading; this.upgradeAlvo = null; }
        else {
          const i = gridIndexAt(this.run.deck.length, this.scroll, x, y);
          if (i >= 0 && this.upgrading) this.escolherMelhoria(i);
        }
        return;
      }
    }
  }

  keyDown(key: string, mods: { shiftKey?: boolean } = {}): void {
    if (key === "F9" && (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) { this.depurarLayout = !this.depurarLayout; return; }
    this.som.desbloquear();
    const from = this.mode;
    const marca = this.marcaDeMenu();
    const tocou = this.som.camadasIniciadas;
    this.handleKeyDown(key, mods.shiftKey ?? false);
    if (this.screen !== "combat" || this.mode !== from) this.somDoMenu(marca, tocou);
    if (from !== null && from !== "title" && this.mode !== from) this.notice = "";
    if (this.mode !== from) this.confirmReset = false;
  }

  /** Liga e desliga "reduzir movimento" (tecla M, no menu e no combate) e guarda a escolha. */
  alternarReduzirMovimento(): void {
    this.opcoes = { ...this.opcoes, reduzirMovimento: !this.opcoes.reduzirMovimento };
    guardarOpcoes(this.armazenamento, this.opcoes);
    this.notice = `Reduzir movimento: ${this.opcoes.reduzirMovimento ? "ligado" : "desligado"}`;
  }

  private handleKeyDown(key: string, shift = false): void {
    if (this.falas && this.mode === null && this.screen === "combat") {
      if (key === "Enter" || key === " " || key === "ArrowRight") this.avancarFala();
      else if (key === "Escape" || key.toLowerCase() === "p") this.pularFalas();
      return;
    }
    if (this.mode === "conta") { this.conta?.tecla(key, shift); return; }
    if (this.mode === "title" && this.splash) { this.splash = false; return; } // qualquer tecla passa da tela de título
    if (this.mode === "title" && key.toLowerCase() === "c" && this.conta) { this.openConta(); return; }
    if (this.mode === "opcoes") {
      if (key === "Escape" || key === "Enter") this.fecharOpcoes();
      else if (/^[1-9]$/.test(key)) this.alternarOpcao(Number(key) - 1);
      else if (key.toLowerCase() === "m") this.alternarReduzirMovimento();
      return;
    }
    if (key.toLowerCase() === "o" && !this.seedFocus && (this.mode === "title" || this.telaDeRunComOpcoes || (this.mode === null && this.screen === "combat" && !this.game.busy))) {
      this.abrirOpcoes();
      return;
    }
    if (key.toLowerCase() === "m" && !this.seedFocus && (this.mode === "title" || this.screen === "combat")) {
      this.alternarReduzirMovimento();
      return;
    }
    if (this.mode === "title") {
      if (/^[1-9]$/.test(key)) this.pressTitle(Number(key) - 1);
      else if (key === "Enter") this.pressTitle(this.active ? 0 : 1);
      return;
    }
    if (this.mode === "epilogo") {
      if (key === "Enter" || key === " " || key === "Escape") this.avancarEpilogo();
      return;
    }
    if (this.mode === "diario") {
      if (key === "Escape") this.mode = "title";
      else if (key === "ArrowLeft" || key === "ArrowRight" || key === "Tab") this.trocarAbaDoDiario(1 - this.diarioAba);
      else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
      else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
      return;
    }
    if (this.mode === "unlocks") {
      if (key === "Escape" || key === "Enter") this.sairDosFeitos();
      else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
      else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
      return;
    }
    if (this.mode === "summary") {
      if (key === "Escape" || key === "Enter" || key === " ") this.mode = "title";
      return;
    }
    if (this.mode === "talents") {
      const k = key.toLowerCase();
      if (key.startsWith("Arrow")) this.moverFoco(key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0, key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0);
      else if (k === "q" || key === "PageUp") this.cycleViewed(-1);
      else if (k === "e" || key === "PageDown") this.cycleViewed(1);
      else if (/^[1-9]$/.test(key)) this.verPersonagem(Number(key) - 1);
      else if (key === "Tab") this.focarTalento(this.talentFocus + 1);
      else if (key === "Enter" || key === " ") this.buyTalentAt(this.talentFocus);
      else if (k === "r") this.pressReset();
      else if (key === "Escape") this.sairDosTalentos();
      return;
    }
    if (this.mode === "workshop") {
      const n = this.content.progression.workshop.length;
      if (key === "ArrowRight" || key === "ArrowDown") this.santuarioFoco = Math.min(n - 1, this.santuarioFoco + 1);
      else if (key === "ArrowLeft" || key === "ArrowUp") this.santuarioFoco = Math.max(0, this.santuarioFoco - 1);
      else if (/^[1-9]$/.test(key) && Number(key) <= n) {
        // Número seleciona; o mesmo número de novo na melhoria liberada já selecionada liga ou desliga.
        const i = Number(key) - 1;
        if (i === this.santuarioFoco) this.alternarMelhoriaDoSantuario(i);
        else this.santuarioFoco = i;
      } else if (key === "Enter" || key === " ") this.alternarSantuarioFoco();
      else if (key === "Escape") this.sairDoSantuario();
      return;
    }
    if (this.mode === "select") {
      if (this.seedFocus) {
        if (key === "Enter" || key === "Escape") this.seedFocus = false;
        else if (key === "Backspace") this.seedText = this.seedText.slice(0, -1);
        else if (key.length === 1 && this.seedText.length < 16 && /[\w-]/.test(key)) this.seedText += key;
        return;
      }
      if (this.cartaAmpliada) { this.cartaAmpliada = null; return; }
      if (/^[1-9]$/.test(key)) this.selectCharacter(Number(key) - 1);
      else if (key.toLowerCase() === "t") this.abrirAba(1);
      else if (key.toLowerCase() === "b") this.abrirAba(0);
      else if (key.toLowerCase() === "f") this.abrirAba(2);
      else if (key.toLowerCase() === "a") this.abrirAba(3);
      else if (key === "ArrowLeft") this.moveSelection(-1);
      else if (key === "ArrowRight") this.moveSelection(1);
      else if (key === "Enter") this.confirmSelection();
      else if (key === "-") this.setAscension(this.ascensionChoice - 1);
      else if (key === "+" || key === "=") this.setAscension(this.ascensionChoice + 1);
      else if (key.toLowerCase() === "s") this.seedFocus = true;
      else if (key.toLowerCase() === "e") this.balancedMode = !this.balancedMode;
      else if (key === "Escape") this.back();
      return;
    }
    if (this.combatEnded) {
      if (key === "Enter" || key === " " || key.toLowerCase() === "r") this.leaveCombat();
      return;
    }
    const k = key.toLowerCase();
    switch (this.screen) {
      case "combat":
        this.game.keyDown(key);
        return;
      case "won":
        if (k === "p") this.takePotion();
        else if (k === "r") this.takeRelic();
        else if (key === "Enter" || key === " ") this.afterRunEnded();
        return;
      case "map": {
        if (key === "Escape") this.openMenu();
        else if (k === "p") this.takePotion();
        else if (k === "r") this.takeRelic();
        else if (/^[1-9]$/.test(key)) {
          const room = availableRooms(this.run)[Number(key) - 1];
          if (room) this.visit(room.floor, room.index);
        }
        return;
      }
      case "heritage":
        if (this.deckKey(key)) return;
        if (/^[1-9]$/.test(key) && Number(key) <= this.run.heritage!.length) this.attempt(() => claimHeritage(this.run, Number(key) - 1));
        return;
      case "reward":
        if (this.deckKey(key)) return;
        if (/^[1-9]$/.test(key) && Number(key) <= this.run.reward!.cards.length) this.attempt(() => claimCard(this.run, Number(key) - 1));
        else if (k === "s" || key === "Escape") this.attempt(() => skipCard(this.run));
        else if (k === "p") this.takePotion();
        else if (k === "r") this.takeRelic();
        return;
      case "event":
        this.eventKey(key);
        return;
      case "treasure":
        if (k === "r") this.takeRelic();
        else if (key === "Enter" || key === " ") this.treasureAction();
        return;
      case "shop":
        this.shopKey(key);
        return;
      case "campfire":
        if (this.upgradeAlvo !== null) {
          if (key === "Enter" || key === " ") this.confirmarMelhoria();
          else if (key === "Escape") this.upgradeAlvo = null;
          return;
        }
        if (k === "r") this.rest();
        else if (k === "u") { this.upgrading = !this.upgrading; this.upgradeAlvo = null; }
        else if (key === "Escape") this.upgrading = false;
        else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
        else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
        return;
    }
  }

  /** Rola o baralho (em linhas) na fogueira. */
  wheel(rows: number): void {
    const passo = Math.sign(rows);
    if (this.mode === "talents") { this.rolarTalentos(passo * 20); return; }
    if (this.mode === "unlocks" || this.mode === "workshop") {
      this.listScroll = Math.min(this.maxListScroll(), Math.max(0, this.listScroll + passo * LIST_ROW_H));
      return;
    }
    if (this.mode === "diario") {
      this.listScroll = Math.min(this.maxListScroll(), Math.max(0, this.listScroll + passo * this.diarioLinha));
      return;
    }
    const eventGrid = this.screen === "event" && (this.run.event!.prompt?.type === "removeCard" || this.run.event!.prompt?.type === "upgradeCard");
    if (this.screen !== "campfire" && !(this.screen === "shop" && this.removing) && !eventGrid && !(this.deckPicker && this.viewingDeck)) return;
    if (this.upgradeAlvo !== null) return;
    this.scroll = Math.min(maxScrollRows(this.run.deck.length), Math.max(0, this.scroll + Math.sign(rows)));
  }

  /** Cliques da lista do baralho: abrir, fechar. Devolve se o clique foi dela (com a lista aberta, tudo é dela). */
  private deckClick(x: number, y: number, button: number): boolean {
    if (this.viewingDeck) {
      if (button === 0 && inside(DECK_CLOSE, x, y)) this.closeDeck();
      return true;
    }
    if (button === 0 && inside(REWARD_DECK, x, y)) {
      this.viewingDeck = true;
      this.scroll = 0;
      this.hoverCard = -1;
      return true;
    }
    return false;
  }

  /** Teclas da lista do baralho: D abre e fecha, Esc fecha, setas rolam. Devolve se a tecla foi dela. */
  private deckKey(key: string): boolean {
    const k = key.toLowerCase();
    if (this.viewingDeck) {
      if (k === "d" || key === "Escape") this.closeDeck();
      else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
      else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
      return true;
    }
    if (k === "d") {
      this.viewingDeck = true;
      this.scroll = 0;
      return true;
    }
    return false;
  }

  private closeDeck(): void {
    this.viewingDeck = false;
    this.scroll = 0;
    this.hoverCard = -1;
  }

  // ---------- Decisões (todas passam pelo motor) ----------

  private visit(floor: number, index: number): void {
    const room = availableRooms(this.run).find((n) => n.floor === floor && n.index === index);
    if (room) this.attempt(() => enterRoom(this.content, this.run, index));
  }

  // ---------- Evento e tesouro ----------

  private eventClick(x: number, y: number): void {
    const ev = this.run.event!;
    const n = this.content.events[ev.id]!.options.length;
    if (ev.chosen === null) {
      const i = eventOptionAt(n, x, y);
      if (i >= 0) this.chooseOption(i);
    } else if (ev.prompt?.type === "pickCard") {
      const i = rewardIndexAt(ev.prompt.cards.length, x, y, "evento");
      if (i >= 0) this.attempt(() => eventPickCard(this.content, this.run, i));
    } else if (ev.prompt) {
      if (this.upgradeAlvo !== null) {
        if (inside(UPGRADE_CONFIRM, x, y)) this.confirmarMelhoria();
        else if (inside(UPGRADE_CANCEL, x, y)) this.upgradeAlvo = null;
        return;
      }
      const i = gridIndexAt(this.run.deck.length, this.scroll, x, y);
      if (i < 0) return;
      if (ev.prompt.type === "upgradeCard") this.escolherMelhoria(i);
      else this.attempt(() => eventRemoveCard(this.content, this.run, this.run.deck[i]!.uid));
    } else if (ev.done && inside(EVENT_CONTINUE, x, y)) this.attempt(() => leaveEvent(this.run));
  }

  private chooseOption(i: number): void {
    this.attempt(() => chooseEventOption(this.content, this.run, i));
    this.scroll = 0;
  }

  /** Teclas do evento: 1-3 escolhem; nas cartas oferecidas 1-3 também; Enter continua. */
  private eventKey(key: string): void {
    const ev = this.run.event!;
    if (ev.chosen === null) {
      if (/^[1-3]$/.test(key) && Number(key) <= this.content.events[ev.id]!.options.length) this.chooseOption(Number(key) - 1);
    } else if (ev.prompt?.type === "pickCard") {
      const i = Number(key) - 1;
      if (/^[1-9]$/.test(key) && i < ev.prompt.cards.length) this.attempt(() => eventPickCard(this.content, this.run, i));
    } else if (ev.prompt) {
      if (this.upgradeAlvo !== null) {
        if (key === "Enter" || key === " ") this.confirmarMelhoria();
        else if (key === "Escape") this.upgradeAlvo = null;
        return;
      }
      const n = this.run.deck.length;
      const passo = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : key === "ArrowUp" ? -GRID.cols : key === "ArrowDown" ? GRID.cols : 0;
      if (Math.abs(passo) === GRID.cols && this.hoverCard < 0) this.wheel(passo > 0 ? 1 : -1); // sem seleção, cima/baixo só rolam a grade
      else if (passo !== 0) {
        this.notice = "";
        // Seleção por teclado: a mesma que o mouse (hoverCard), com a grade rolando até ela.
        this.hoverCard = this.hoverCard < 0 || this.hoverCard >= n ? 0 : Math.min(n - 1, Math.max(0, this.hoverCard + passo));
        const linha = Math.floor(this.hoverCard / GRID.cols);
        if (linha < this.scroll) this.scroll = linha;
        else if (linha >= this.scroll + GRID.rows) this.scroll = linha - GRID.rows + 1;
      } else if (key === "PageDown") this.wheel(1);
      else if (key === "PageUp") this.wheel(-1);
      else if ((key === "Enter" || key === " ") && this.hoverCard >= 0 && this.hoverCard < n) {
        if (ev.prompt.type === "upgradeCard") this.escolherMelhoria(this.hoverCard);
        else this.attempt(() => eventRemoveCard(this.content, this.run, this.run.deck[this.hoverCard]!.uid));
      }
    } else if (ev.done && (key === "Enter" || key === " ")) this.attempt(() => leaveEvent(this.run));
  }

  private treasureAction(): void {
    if (!this.run.treasure!.opened) this.attempt(() => openChest(this.content, this.run));
    else this.attempt(() => leaveTreasure(this.run));
  }

  private shopAction(hit: ShopHit): void {
    switch (hit.kind) {
      case "card": if (this.attempt(() => buyCard(this.run, hit.index))) this.som.tocar("ui.ouro"); break;
      case "relic": if (this.attempt(() => buyRelic(this.run, hit.index, this.content))) this.som.tocar("ui.ouro"); break;
      case "potion": if (this.attempt(() => buyPotion(this.content, this.run, hit.index))) this.som.tocar("ui.ouro"); break;
      case "remove":
        if (shopRemovalsLeft(this.content, this.run) <= 0) {
          this.notice = "Limite de remoções desta loja atingido";
          break;
        }
        this.removing = true;
        this.scroll = 0;
        this.notice = "";
        break;
      case "leave": this.attempt(() => leaveShop(this.run)); break;
    }
  }

  /** Teclas da loja: 1-5 cartas, 6-7 relíquias, 8-9 poções, R remover, Esc/L sair. */
  private shopKey(key: string): void {
    const shop = this.run.shop!;
    const k = key.toLowerCase();
    if (this.removing && this.upgradeAlvo !== null) {
      if (key === "Enter" || key === " ") this.confirmarRemocao();
      else if (key === "Escape") this.upgradeAlvo = null;
      return;
    }
    if (this.removing) {
      if (key === "Escape") this.removing = false;
      else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
      else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
      return;
    }
    if (/^[1-9]$/.test(key)) {
      const n = Number(key) - 1;
      const cards = shop.cards.length, relics = shop.relics.length;
      if (n < cards) this.shopAction({ kind: "card", index: n });
      else if (n < cards + relics) this.shopAction({ kind: "relic", index: n - cards });
      else if (n < cards + relics + shop.potions.length) this.shopAction({ kind: "potion", index: n - cards - relics });
    } else if (k === "r") this.shopAction({ kind: "remove" });
    else if (k === "l" || key === "Escape") this.shopAction({ kind: "leave" });
  }

  private rest(): void {
    this.attempt(() => restCampfire(this.content, this.run));
  }

  /** A luta soltou uma poção que ainda não foi pega. */
  get potionOffered(): boolean {
    const r = this.run.reward;
    return !!r?.potion && !r.potionTaken;
  }

  /** Há uma relíquia para pegar na recompensa, no mapa logo depois dela ou no baú aberto? */
  get relicOffered(): boolean {
    const run = this.run;
    return relicPending(run.phase === "treasure" ? run.treasure : run.reward);
  }

  private takeRelic(): void {
    if (this.relicOffered) this.attempt(() => claimRelic(this.run, this.content));
  }

  private takePotion(): void {
    if (this.potionOffered) this.attempt(() => claimPotion(this.content, this.run));
  }

  private dropPotion(index: number): void {
    this.attempt(() => discardPotion(this.run, index));
  }

  // ---------- Textos ----------

  infoLines(): string[] {
    if (this.mode === "title") return this.titleInfo();
    if (this.mode === "unlocks") return this.unlocksInfo();
    if (this.mode === "summary") return ["Clique ou Enter para continuar", ""];
    if (this.mode === "epilogo") return ["Clique ou Enter para continuar", ""];
    if (this.mode === "diario") return ["Clique nas abas (ou use as setas) para trocar; role a lista com a roda ou arrastando", "Esc volta"];
    if (this.mode === "talents") return this.talentsInfo();
    if (this.mode === "workshop") return this.workshopInfo();
    if (this.mode === "select") return this.selectInfo();
    if (this.screen === "combat") return this.game.infoLines();
    if (this.deckPicker && this.viewingDeck) {
      const card = this.run.deck[this.hoverCard];
      const def = card ? this.content.cards[card.id] : undefined;
      return def ? [`${def.name} (custo ${def.cost})`, this.textoDaCarta(def)]
        : [`Seu baralho: ${this.run.deck.length} cartas`, "D ou Esc volta à escolha"];
    }
    if (this.screen === "heritage") {
      const id = this.run.heritage![this.hoverCard] ?? "";
      const def = this.content.cards[id];
      return def ? [`${def.name} (custo ${def.cost})${this.ownedNote(id)}`, this.textoDaCarta(def)]
        : ["Herança: escolha 1 carta para começar a run (teclas 1-3)", "D mostra o seu baralho"];
    }
    const { content, run } = this;
    if (this.notice) return [this.notice];
    const relicId = run.relics[this.hoverRelic];
    if (relicId) {
      const r = content.relics[relicId]!;
      return [r.name, r.description ?? ""];
    }
    if (this.screen === "shop") return this.shopInfo();
    if (this.screen === "event") return this.eventInfo();
    if (this.screen === "treasure" && this.hoverButton === "relic" && run.treasure?.relic) {
      const r = content.relics[run.treasure.relic]!;
      return [`Relíquia: ${r.name}`, r.description ?? ""];
    }
    if (this.screen === "treasure") {
      return run.treasure!.opened ? ["Clique ou Enter para continuar"] : ["Um baú fechado. Clique ou Enter para abrir"];
    }
    const held = run.potions[this.hoverPotion];
    if (held && (this.screen === "reward" || this.screen === "campfire")) {
      const p = content.potions[held]!;
      return [`${p.name}: ${p.description ?? ""}`, "Clique para descartar"];
    }
    if (this.hoverButton === "relic") {
      const id = (run.phase === "treasure" ? run.treasure?.relic : run.reward?.relic) ?? null;
      if (id) return [`Relíquia: ${content.relics[id]!.name}`, content.relics[id]!.description ?? ""];
    }
    if (this.hoverButton === "potion" && run.reward?.potion) {
      const p = content.potions[run.reward.potion]!;
      return [`${p.name} (${run.potions.length}/${potionSlotsOf(content, run)} espaços)`, p.description ?? ""];
    }
    if (this.screen === "map" || this.screen === "won") return this.mapInfo();
    if (this.screen === "reward") {
      const id = run.reward!.cards[this.hoverCard];
      const def = id ? content.cards[id] : undefined;
      if (def) return [`${def.name} (custo ${def.cost})${this.ownedNote(def.id)}`, this.textoDaCarta(def)];
      return ["Escolha 1 carta para o baralho ou pule (um baralho menor costuma ser mais forte)", "D mostra o seu baralho"];
    }
    // fogueira
    const card = run.deck[this.hoverCard];
    const def = card ? content.cards[card.id] : undefined;
    if (def && this.upgrading) return this.upgradePreview(def);
    if (def) return [`${def.name} (custo ${def.cost})`, this.textoDaCarta(def)];
    if (this.hoverButton === "rest") {
      return [`Descansar: recupera ${campfireHealAmount(content, run)} de vida (${Math.round(campfireHealRate(content, run) * 100)}% do máximo)`];
    }
    if (this.upgrading) return ["Escolha a carta a melhorar (Esc cancela)"];
    return ["Fogueira: descanse OU melhore uma carta"];
  }

  /** Abre a prévia (antes/depois) se a carta pode ser melhorada; senão, o aviso do motor. */
  /** Confirma a remoção da carta escolhida na loja (compra e volta ao estoque; o aviso aparece na loja). */
  private confirmarRemocao(): void {
    const i = this.upgradeAlvo;
    const card = i !== null ? this.run.deck[i] : undefined;
    this.upgradeAlvo = null;
    this.removing = false;
    if (card) this.attempt(() => buyRemoval(this.content, this.run, card.uid));
  }

  private escolherMelhoria(i: number): void {
    const card = this.run.deck[i];
    if (!card) return;
    if (upgradedId(this.content, card.id)) this.upgradeAlvo = i;
    else this.attempt(() => (this.screen === "event"
      ? eventUpgradeCard(this.content, this.run, card.uid)
      : upgradeCard(this.content, this.run, card.uid)));
  }

  /** Confirma a prévia: melhora a carta na fogueira (e volta ao mapa) ou no evento. */
  private confirmarMelhoria(): void {
    const i = this.upgradeAlvo;
    if (i === null) return;
    const uid = this.run.deck[i]!.uid;
    const ok = this.attempt(() => (this.screen === "event"
      ? eventUpgradeCard(this.content, this.run, uid)
      : upgradeCard(this.content, this.run, uid)));
    if (ok) this.upgradeAlvo = null;
  }

  /** Prévia de melhoria (fogueira e eventos): de que carta para qual, e o que a carta nova faz. */
  private upgradePreview(def: NonNullable<Content["cards"][string]>): string[] {
    const up = upgradedId(this.content, def.id);
    if (!up) return [`${def.name}: não pode ser melhorada`];
    const to = this.content.cards[up]!;
    return [`${def.name} → ${to.name}`, this.textoDaCarta(to)];
  }

  private titleInfo(): string[] {
    if (this.notice) return [this.notice];
    const button = this.titleButtons[this.hoverTitle];
    const hint: Record<string, string> = {
      continue: "Volta à run salva, no início da sala em que parou",
      new: "Escolha o herói, a Ascensão e (se quiser) a semente",
      abandon: "Encerra a run e a registra como derrota",
      characters: "Os heróis: baralho inicial, talentos e feitos de cada um",
      workshop: "Melhorias compartilhadas, liberadas por marcos",
      diario: "Frases e epílogos dos heróis, e os monstros que você já derrotou",
      unlocks: "Marcos que liberam personagens, cartas, relíquias, eventos e Ascensão",
      export: "Entrega o JSON do save, para guardar ou levar a outro navegador",
      import: "Carrega um save exportado (só sem run em andamento)",
    };
    if (button) return [button.label, hint[button.id] ?? ""];
    const lines: string[] = [];
    if (this.active) {
      const ch = this.content.characters[this.run.character]!;
      lines.push(`Run em andamento: ${ch.name}, ato ${this.run.act}, ${this.run.hp}/${this.run.maxHp} PV${this.run.ascension ? `, Ascensão ${this.run.ascension}` : ""}`);
      lines.push(`Semente ${this.run.seed}`);
    } else lines.push("Nenhuma run em andamento");
    if (this.lastUnlocked.length > 0) lines[1] = `Feito concluído: ${this.lastUnlocked.map((u) => u.name).join(", ")}`;
    return lines;
  }

  private unlocksInfo(): string[] {
    const u = this.content.unlocks[this.hoverUnlock];
    if (u) {
      const done = this.profile.unlocked.includes(u.id);
      return [`${u.name}${done ? " (concluído)" : ""}`, `${u.description} ${u.reward.type === "event" ? "" : "Recompensa: "}${unlockRewardText(this.content, u.reward)}`, ...(u.reward.type === "event" ? [eventRewardHint(this.content, u.reward)] : [])];
    }
    const asc = this.characters.map((c) => `${c.name} ${maxAscension(this.content, this.profile, c.id)}`).join(", ");
    return [`Ascensão liberada: ${asc}`, `Runs terminadas: ${this.profile.runs}`];
  }

  /** " — você tem N" quando a carta oferecida já está no baralho. */
  private ownedNote(id: string): string {
    const n = this.ownedCount(id);
    return n > 0 ? ` — você tem ${n}` : "";
  }

  private talentsInfo(): string[] {
    if (this.notice) return [this.notice];
    const ch = this.viewed;
    if (!this.viewedLiberado) return [`${ch.name}: bloqueado`, this.unlockFor(ch.id)?.description ?? ""];
    const t = talentsOf(this.content, ch.id)[this.talentFocus];
    const pts = talentPoints(this.content, this.profile, ch.id);
    if (!t) return [`${ch.name}: ${pts.free} Ponto${pts.free === 1 ? "" : "s"} de Talento livre${pts.free === 1 ? "" : "s"}`, "Clique ou Enter compram; setas navegam; Q/E e 1-9 trocam de herói; R reseta"];
    const lv = talentLevel(this.profile, ch.id, t.id);
    const estado = talentState(this.content, this.profile, ch.id, t);
    const motivo = estado === "owned" ? "" : treeBlock(this.content, this.profile, ch.id, t);
    return [`${t.name} (nível ${lv}/${t.costs.length})`, motivo ? `${t.description} [${motivo}]` : t.description];
  }

  private workshopInfo(): string[] {
    if (this.notice) return [this.notice];
    const w = this.content.progression.workshop[this.hoverRow];
    return ["Passe o mouse sobre uma melhoria para ver os níveis e o marco que libera o próximo", ""];
  }

  private selectInfo(): string[] {
    if (this.notice) return [this.notice];
    const ch = this.characters[this.hoverCharacter];
    if (ch) {
      if (!personagemLiberado(this.content, this.profile, ch.id)) return [`${ch.name}: bloqueado`, this.unlockFor(ch.id)?.description ?? ""];
      const relic = ch.startingRelic ? this.content.relics[ch.startingRelic] : undefined;
      return [`${ch.name}: ${ch.maxHp} PV, ${ch.starterDeck.length} cartas. Ascensão liberada até ${maxAscension(this.content, this.profile, ch.id)}`,
        relic ? `${relic.name}: ${relic.description ?? ""}` : ""];
    }
    if (this.balancedMode) return ["Modo Equilibrado: sem nível, talentos nem Santuário do Herói, e sem XP", "Conta para os Feitos do Herói (tecla E liga e desliga)"];
    const levels = ascensionLevels(this.content, this.ascensionChoice);
    const top = levels[levels.length - 1];
    if (top) return [`Ascensão ${top.level}: ${top.description}`, top.level > 1 ? `Inclui as regras dos níveis 1 a ${top.level - 1}` : ""];
    if (this.balancedMode) return ["Modo Equilibrado: sem nível, talentos nem Santuário do Herói, e sem XP", "Conta para os Feitos do Herói (tecla E liga e desliga)"];
    return [`Escolha o seu herói (clique, teclas 1-${this.characters.length} ou setas; Enter joga)`, "Ascensão e semente são opcionais (teclas -/+ e S)"];
  }

  private eventInfo(): string[] {
    const { content, run } = this;
    const ev = run.event!;
    const def = content.events[ev.id]!;
    if (ev.chosen === null) {
      const option = def.options[this.hoverOption];
      if (!option) return ["Escolha o que fazer (teclas 1-3)"];
      return [option.description, eventOptionBlocked(content, run, option) ?? ""];
    }
    const prompt = ev.prompt;
    if (prompt?.type === "pickCard") {
      const card = content.cards[prompt.cards[this.hoverCard] ?? ""];
      return card ? [`${card.name} (custo ${card.cost})`, this.textoDaCarta(card)] : ["Escolha 1 carta (teclas 1-3)"];
    }
    if (prompt) {
      const verb = prompt.type === "removeCard" ? "remover" : "melhorar";
      const card = run.deck[this.hoverCard] ? content.cards[run.deck[this.hoverCard]!.id] : undefined;
      if (card && prompt.type === "upgradeCard") return this.upgradePreview(card);
      return card ? [`${card.name}: clique para ${verb}`, this.textoDaCarta(card)] : [`Escolha a carta a ${verb}`];
    }
    return ["Clique em Continuar (Enter)"];
  }

  private shopInfo(): string[] {
    const { content, run } = this;
    const shop = run.shop!;
    const cost = (price: number, sold: boolean) => (sold ? "vendido" : `${price} de ouro${price > run.gold ? " (ouro insuficiente)" : ""}`);
    if (this.removing) {
      const def = run.deck[this.hoverCard] ? content.cards[run.deck[this.hoverCard]!.id] : undefined;
      if (def) return [`Remover ${def.name} por ${removalPrice(content, run)} de ouro`, this.textoDaCarta(def)];
      return [`Escolha a carta a remover (${removalPrice(content, run)} de ouro; Esc cancela)`];
    }
    const held = run.potions[this.hoverPotion];
    if (held) return [`${content.potions[held]!.name}: ${content.potions[held]!.description ?? ""}`, "Clique para descartar"];
    const hit = this.hoverShop;
    if (hit?.kind === "card") {
      const item = shop.cards[hit.index]!;
      const def = content.cards[item.id]!;
      return [`${def.name} (custo ${def.cost}): ${cost(item.price, item.sold)}`, this.textoDaCarta(def)];
    }
    if (hit?.kind === "relic") {
      const item = shop.relics[hit.index]!;
      const def = content.relics[item.id]!;
      return [`${def.name}: ${cost(item.price, item.sold)}`, def.description ?? ""];
    }
    if (hit?.kind === "potion") {
      const item = shop.potions[hit.index]!;
      const def = content.potions[item.id]!;
      const full = run.potions.length >= potionSlotsOf(content, run) && !item.sold;
      return [`${def.name}: ${cost(item.price, item.sold)}`, full ? "Espaços de poção cheios" : def.description ?? ""];
    }
    if (hit?.kind === "remove") {
      const left = shopRemovalsLeft(content, run);
      if (left <= 0) return ["Remoção esgotada nesta loja", "Sua Ascensão limita as remoções por visita à loja"];
      const limite = Number.isFinite(left) ? `; ainda cabe ${left} nesta loja` : "";
      return [`Remover uma carta: ${removalPrice(content, run)} de ouro`, `Cada remoção deixa a próxima 25 mais cara${limite}`];
    }
    if (hit?.kind === "leave") return ["Sair da loja (Esc)"];
    return ["Loja: clique num item para comprar (teclas 1-9)"];
  }

  private mapInfo(): string[] {
    const { run } = this;
    if (run.phase === "won") {
      return ["O Dragão do Cume caiu! Clique para continuar",
        this.lastUnlocked.length > 0 ? `Feito concluído: ${this.lastUnlocked.map((u) => u.name).join(", ")}` : ""];
    }
    if (this.hoverRoom) {
      // O mapa pode ter mudado desde o último movimento do mouse (novo ato, nova run): a sala sob o mouse pode não existir mais.
      const node = run.map.floors[this.hoverRoom.floor - 1]?.[this.hoverRoom.index];
      if (node) {
        const reachable = availableRooms(run).some((n) => n.floor === node.floor && n.index === node.index);
        return [`Andar ${node.floor}: ${ROOM_NAMES[node.type]}`, reachable ? "Clique para entrar" : "Fora de alcance"];
      }
    }
    if (run.position) return ["Escolha a próxima sala (clique ou tecla 1-4)", this.opts.title ? "Esc: menu (a run fica guardada)" : ""];
    return [run.act > 1
      ? `Ato ${run.act}: ${this.content.acts[run.act - 1]!.name}. Escolha a sala do andar 1`
      : "Escolha a sala do andar 1 (clique ou tecla 1-4)"];
  }
}
