// Robô "combeiro": joga como alguém que monta um combo. Escolhe um arquétipo da classe, pega só as cartas dele (dobradores e
// finalizadores primeiro), remove as cartas iniciais sempre que pode (loja e eventos), melhora primeiro as cartas-chave e, no combate,
// joga como o especialista (busca em feixe), só que dando ao status do arquétipo o valor que ele tem quando acumula.
// Só mede: não muda dados do jogo. O especialista normal roda pelo mesmo caminho (modo "especialista") para comparar nas mesmas sementes.
//
// Uso: tsx src/tools/combeiro.ts --lote [--runs 500] [--baralho id1,id2,...] [--ascensao 0] [--arquetipos a,b] [--sem-especialista] [--nucleos 8] --saida dir
//      tsx src/tools/combeiro.ts --resumo dir      (lê os JSONL de dir e imprime as tabelas em Markdown)
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { content as realContent } from "../data";
import {
  activeModifiers, applyAction, availableRooms, buyCard, buyPotion, buyRelic, buyRemoval, canBuyRemoval, chooseEventOption, claimCard, claimPotion, claimRelic,
  combatOptions, createCombat, createProfile, createRun, enterRoom, eventOptionBlocked, eventRemoveCard, eventUpgradeCard, finishCombat, leaveShop,
  potionSlotsOf, relicPending, removalPrice, restCampfire, skipCard, upgradeCard, upgradedId,
  type CombatEvent, type CombatOptions, type CombatState, type Content, type Profile, type RunState,
} from "../engine";
import { botStepAntigo, chooseDiscard, staticCardValue } from "./bot";
import { AJUSTES_DO_ESPECIALISTA, BUSCA_DIFICIL, BUSCA_NORMAL, botStepEspecialista, planejarTurno, querRelicaEspecialista } from "./especialista";

// ---------- Arquétipos ----------

export interface Arquetipo {
  id: string; heroi: string; nome: string;
  /** Multiplicam o status (ou o motor do arquétipo): o robô aceita até 5 cópias. */
  dobradores: string[];
  /** Convertem o que acumulou em dano: até 3 cópias. */
  finalizadores: string[];
  /** O resto do arquétipo (aplicam o status, alimentam o motor). */
  nucleo: string[];
  /** Cartas iniciais do arquétipo: não são removidas. */
  manter: string[];
  /** Bloqueio e compra fora do arquétipo: no máximo maxSuporte no baralho. */
  suporte: string[]; maxSuporte: number;
  /** O que o "pico" mede neste arquétipo, e como ler do estado do combate. */
  pico: { rotulo: string; medir: (s: CombatState) => number };
  /** Peso e teto do status do arquétipo na avaliação do combate. */
  ajustes?: { noInimigo?: Record<string, { peso: number; teto: number }>; noHeroi?: Record<string, { peso: number; teto: number }> };
}

const noInimigo = (st: string) => (s: CombatState) => s.enemies.reduce((m, e) => Math.max(m, e.statuses[st] ?? 0), 0);
const noHeroi = (st: string) => (s: CombatState) => s.player.statuses[st] ?? 0;
const ataqueDosAliados = (s: CombatState) => (s.allies ?? []).reduce((t, a) => t + a.attack + (a.tempAttack ?? 0), 0);

export const ARQUETIPOS: Arquetipo[] = [
  {
    id: "assassino-sangramento", heroi: "assassino", nome: "Sangramento",
    dobradores: ["as-hemorragia", "as-veias-abertas"], finalizadores: ["as-golpe-final", "as-sangria"],
    nucleo: ["as-ferida-aberta", "as-lamina-serrilhada", "as-golpe-traicoeiro", "as-banho-de-sangue", "as-contra-ataque", "as-sede-de-sangue", "as-adaga-arremessada", "as-danca-das-laminas"],
    manter: ["as-corte-profundo"], suporte: ["as-passo-sombrio", "as-preparacao", "as-rolamento", "as-bomba-de-fumaca", "as-manto-da-noite"], maxSuporte: 4,
    pico: { rotulo: "Sangramento", medir: noInimigo("bleed") }, ajustes: { noInimigo: { bleed: { peso: 2.5, teto: 400 } } },
  },
  {
    id: "mago-brasa", heroi: "mago", nome: "Brasa",
    dobradores: ["aura-flamejante"], finalizadores: ["combustao"],
    nucleo: ["bola-de-fogo", "labareda", "sopro-ardente", "inferno", "convergencia"],
    manter: ["chama"], suporte: ["barreira-arcana", "concentracao", "muro-de-gelo", "escudo-de-mana", "armadura-de-gelo"], maxSuporte: 4,
    pico: { rotulo: "Brasa", medir: noInimigo("burn") }, ajustes: { noInimigo: { burn: { peso: 2.2, teto: 200 } } },
  },
  {
    id: "mago-gelo", heroi: "mago", nome: "Gelo",
    dobradores: ["geada-profunda"], finalizadores: ["era-glacial", "nevasca"],
    nucleo: ["lanca-de-gelo", "armadura-de-gelo", "muro-de-gelo", "convergencia"],
    manter: ["brisa-gelida", "barreira-arcana"], suporte: ["concentracao", "escudo-de-mana", "pulso-arcano"], maxSuporte: 3,
    pico: { rotulo: "Gelado", medir: noInimigo("chill") }, ajustes: { noInimigo: { chill: { peso: 2.5, teto: 30 } } },
  },
  {
    id: "elfa-marca", heroi: "elfa", nome: "Marca",
    dobradores: ["flecha-marcante", "olho-treinado"], finalizadores: ["detonar-marca", "tiro-de-misericordia"],
    nucleo: ["flecha-perfurante", "cacada", "chuva-de-flechas", "flechas-gemeas", "instinto-cacador", "tiro-ricocheteante", "flecha-do-destino", "olhos-da-aguia", "concentracao-elfa"],
    manter: ["marcar-alvo", "tiro-rapido"], suporte: ["retirada", "recuo-agil", "respirar-fundo", "passo-lateral", "camuflagem"], maxSuporte: 4,
    pico: { rotulo: "Marca", medir: noInimigo("mark") }, ajustes: { noInimigo: { mark: { peso: 3.4, teto: 10 } } },
  },
  {
    id: "espadachim-carga", heroi: "espadachim", nome: "Carga Arcana",
    dobradores: ["ressonancia-esp", "espada-viva"], finalizadores: ["descarga-arcana", "eclipse", "corte-dimensional"],
    nucleo: ["lamina-encantada", "canalizar", "escudo-de-energia", "aura-turquesa", "foco-de-batalha"],
    manter: [], suporte: ["passo-lateral-esp", "concentracao-esp", "contra-ataque", "estocada-rapida"], maxSuporte: 4,
    pico: { rotulo: "Carga Arcana", medir: noHeroi("arcaneCharge") }, ajustes: { noHeroi: { arcaneCharge: { peso: 3, teto: 120 } } },
  },
  {
    id: "espadachim-combo", heroi: "espadachim", nome: "Combo",
    dobradores: ["ritmo-perfeito", "mestre-de-combos"], finalizadores: ["finalizador", "tempestade-de-aco", "danca-das-laminas"],
    nucleo: ["ritmo", "folego", "estocada-rapida", "passo-lateral-esp", "reflexo", "sequencia-perfeita", "combo-fluido"],
    manter: [], suporte: ["concentracao-esp", "contra-ataque", "foco-de-batalha"], maxSuporte: 3,
    pico: { rotulo: "Combo", medir: (s) => s.combo ?? 0 },
  },
  {
    id: "alquimista-veneno", heroi: "alquimista", nome: "Veneno",
    dobradores: ["veneno-concentrado", "alquimia-proibida", "catalisador"], finalizadores: ["praga"],
    nucleo: ["pocao-acida", "nevoa-toxica", "acido-corrosivo", "toxina-lenta", "transmutar"],
    manter: ["gota-acida"], suporte: ["frasco-de-fumaca", "elixir-de-ferro", "bancada-portatil", "residuo", "folhear-o-livro"], maxSuporte: 4,
    pico: { rotulo: "Veneno", medir: noInimigo("poison") },
  },
  {
    id: "guerreiro-furia", heroi: "guerreiro", nome: "Fúria",
    dobradores: ["sangue-fervendo"], finalizadores: ["explosao-de-furia", "furia-final", "contragolpe", "golpe-pesado"],
    nucleo: ["grito-de-guerra", "ira-contida", "brado"],
    manter: ["golpe-de-furia"], suporte: ["aparar", "postura-firme", "muralha-de-ferro", "fortaleza"], maxSuporte: 4,
    pico: { rotulo: "Fúria", medir: noHeroi("furia") }, ajustes: { noHeroi: { furia: { peso: 3, teto: 60 } } },
  },
  {
    id: "guerreiro-bastiao", heroi: "guerreiro", nome: "Bastião (bloqueio e Armadura)",
    dobradores: ["baluarte", "inabalavel"], finalizadores: ["escudada", "esmagar-bastiao", "ultimo-bastiao"],
    nucleo: ["placa-de-aco", "fortaleza", "pele-de-ferro", "muralha-de-ferro", "postura-firme", "investida", "aparar"],
    manter: ["defesa", "erguer-escudo"], suporte: ["provocacao", "desarmar"], maxSuporte: 2,
    pico: { rotulo: "bloqueio", medir: (s) => s.player.block }, ajustes: { noHeroi: { armadura: { peso: 4, teto: 40 } } },
  },
  {
    id: "necromante-exercito", heroi: "necromante", nome: "Exército",
    dobradores: ["senhor-dos-mortos", "exercito-eterno", "ossos-afiados"], finalizadores: ["ceifador", "marcha-dos-mortos", "coroa-ceifadora", "explosao-de-ossos"],
    nucleo: ["horda", "legiao-do-veu", "ressurreicao", "ossos-endurecidos", "pacto-funerario", "chamar-espirito"],
    manter: ["erguer-esqueleto", "sacrificio"], suporte: ["muralha-de-ossos", "pacto-de-sangue"], maxSuporte: 3,
    pico: { rotulo: "ataque somado dos aliados", medir: ataqueDosAliados },
  },
  {
    id: "guardiao-floresta", heroi: "guardiao", nome: "Floresta (aliados)",
    dobradores: ["arvore-mae", "floresta-raivosa", "seiva-fortalecedora", "floresta-antiga"], finalizadores: ["ira-do-guardiao", "furia-da-floresta", "chicote-de-vinha", "ordem-da-floresta"],
    nucleo: ["brotar", "guardiao-de-musgo", "crescimento-rapido", "adubo", "semeadura-eterna", "despertar-da-floresta", "simbiose", "coracao-da-floresta", "raizes-profundas"],
    manter: ["esporos-aliados"], suporte: ["barreira-viva", "pele-de-musgo", "orvalho-da-manha"], maxSuporte: 3,
    pico: { rotulo: "ataque somado dos aliados", medir: ataqueDosAliados },
  },
  {
    id: "bruxa-fases", heroi: "bruxa_astral", nome: "Fases",
    dobradores: ["eclipse-total", "mestra-do-cosmos", "orbita-veloz"], finalizadores: ["supernova", "cometa", "chuva-de-meteoros", "fragmento-estelar"],
    nucleo: ["alinhamento", "constelacao", "fenda-no-tempo", "lanca-celeste", "fulgor", "orvalho-estelar", "lua-nova", "raio-lunar", "mare-lunar"],
    manter: ["girar-astros", "pulso-lunar"], suporte: ["escudo-de-cristal", "mare-crescente", "aurora"], maxSuporte: 3,
    pico: { rotulo: "—", medir: () => 0 },
  },
];

const base = (id: string) => id.replace(/\+$/, "");
const arquetipoDaClasse = (heroi: string) => ARQUETIPOS.find((a) => a.heroi === heroi)!;

type Papel = "dobrador" | "finalizador" | "nucleo" | "manter" | "suporte" | null;
function papel(a: Arquetipo, id: string): Papel {
  const b = base(id);
  if (a.dobradores.includes(b)) return "dobrador";
  if (a.finalizadores.includes(b)) return "finalizador";
  if (a.nucleo.includes(b)) return "nucleo";
  if (a.manter.includes(b)) return "manter";
  if (a.suporte.includes(b)) return "suporte";
  return null;
}
const PESO: Record<string, number> = { dobrador: 10, finalizador: 8, nucleo: 5, manter: 4, suporte: 1.5 };

/** Quanto o combeiro quer esta carta agora (0 = não pega). Respeita o limite de cópias e de suporte, e o tamanho do baralho. */
function querCarta(content: Content, run: RunState, a: Arquetipo, id: string): number {
  const p = papel(a, id);
  if (!p) return 0;
  const copias = run.deck.filter((c) => base(c.id) === base(id)).length;
  if (content.cards[base(id)]!.type === "power" && copias >= 1) return 0; // poder repetido não soma
  if (p === "dobrador" && copias >= 5) return 0;
  if (p === "finalizador" && copias >= 3) return 0;
  if (p === "suporte" && run.deck.filter((c) => papel(a, c.id) === "suporte").length >= a.maxSuporte) return 0;
  if ((p === "nucleo" || p === "manter") && copias >= 4) return 0;
  if (p !== "dobrador" && p !== "finalizador" && run.deck.length >= 18) return 0;
  const raridade = ({ rare: 0.3, uncommon: 0.2, common: 0.1 } as Record<string, number>)[content.cards[base(id)]!.rarity] ?? 0;
  return PESO[p]! + raridade + (id.endsWith("+") ? 0.5 : 0);
}

/** A carta que o combeiro tira: inicial ou maldição fora do arquétipo, depois carta fora do arquétipo; nunca abaixo de 7 cartas. */
function cartaParaTirar(content: Content, run: RunState, a: Arquetipo): number | null {
  if (run.deck.length <= 7) return null;
  const ruim = (c: RunState["deck"][number]) => {
    const d = content.cards[c.id]!;
    return (d.type === "curse" || d.type === "status") ? 0 : (d.rarity === "basic" && !papel(a, c.id)) ? 1 : (!papel(a, c.id) && run.act >= 2) ? 2 : 9;
  };
  const valor = (id: string) => staticCardValue(content.cards[id]!, run.position?.floor ?? 6, { content, deck: run.deck.map((c) => c.id), ato: run.act });
  const ordem = run.deck.map((c) => ({ c, r: ruim(c), v: valor(c.id) })).filter((x) => x.r < 9).sort((x, y) => x.r - y.r || x.v - y.v);
  return ordem[0]?.c.uid ?? null;
}

/** Ordem das melhorias: dobradores, finalizadores, núcleo, iniciais do arquétipo. */
function alvoDaMelhoria(content: Content, run: RunState, a: Arquetipo): number | null {
  for (const p of ["dobrador", "finalizador", "nucleo", "manter"] as const) {
    const c = run.deck.find((x) => papel(a, x.id) === p && upgradedId(content, x.id));
    if (c) return c.uid;
  }
  return null;
}

export function botStepCombeiro(content: Content, run: RunState, a: Arquetipo): RunState {
  const hp = run.hp / run.maxHp;
  switch (run.phase) {
    case "map": {
      const loja = availableRooms(run).find((s) => s.type === "shop");
      if (loja && canBuyRemoval(content, run) && cartaParaTirar(content, run, a) !== null) return enterRoom(content, run, loja.index);
      return botStepEspecialista(content, run);
    }
    case "reward": {
      const r = run.reward!;
      if (relicPending(r) && querRelicaEspecialista(content, run, content.relics[r.relic!]!)) return claimRelic(run, content);
      if (r.potion && !r.potionTaken && run.potions.length < potionSlotsOf(content, run)) return claimPotion(content, run);
      let pick: number | null = null, melhor = 0;
      r.cards.forEach((id, i) => { const n = querCarta(content, run, a, id); if (n > melhor) { melhor = n; pick = i; } });
      if (pick !== null) return claimCard(run, pick);
      // No Ato 1, sem carta do arquétipo na oferta, pega como o especialista (quem monta combo também precisa sobreviver até achar as peças).
      return run.act === 1 ? botStepEspecialista(content, run) : skipCard(run);
    }
    case "campfire": {
      const piso = run.act >= 2 ? 0.72 : 0.62;
      if (hp < 0.5 || hp < piso) return restCampfire(content, run);
      const alvo = alvoDaMelhoria(content, run, a);
      return alvo !== null ? upgradeCard(content, run, alvo) : botStepEspecialista(content, run);
    }
    case "shop": {
      const shop = run.shop!;
      const cartas = shop.cards.map((x, i) => ({ x, i, n: querCarta(content, run, a, x.id) })).filter(({ x, n }) => !x.sold && x.price <= run.gold && n > 0).sort((p, q) => q.n - p.n);
      const chave = cartas.find((c) => c.n >= PESO["finalizador"]!);
      if (chave) return buyCard(run, chave.i);
      const fora = cartaParaTirar(content, run, a);
      if (fora !== null && canBuyRemoval(content, run)) return buyRemoval(content, run, fora);
      const outra = cartas.find((c) => c.n >= PESO["manter"]!);
      if (outra) return buyCard(run, outra.i);
      const rel = shop.relics.map((x, i) => ({ x, i })).filter(({ x }) => !x.sold && x.price <= run.gold).sort((p, q) => q.x.price - p.x.price)[0];
      if (rel) return buyRelic(run, rel.i, content);
      const pocao = shop.potions.findIndex((p) => !p.sold && p.price <= run.gold);
      if (pocao >= 0 && run.potions.length < potionSlotsOf(content, run)) return buyPotion(content, run, pocao);
      return leaveShop(run);
    }
    case "event": {
      const ev = run.event!;
      if (ev.chosen === null) {
        const opcoes = content.events[ev.id]!.options;
        const i = opcoes.findIndex((o) => !eventOptionBlocked(content, run, o) && o.effects.some((e) => e.type === "removeCard")
          && !o.effects.some((e) => e.type === "loseHp" && hp < 0.5));
        if (i >= 0 && cartaParaTirar(content, run, a) !== null) return chooseEventOption(content, run, i);
        return botStepAntigo(content, run);
      }
      if (ev.prompt?.type === "removeCard") {
        const fora = cartaParaTirar(content, { ...run, deck: run.deck.length <= 7 ? [...run.deck, ...run.deck] : run.deck }, a)
          ?? run.deck.slice().sort((p, q) => querCarta(content, run, a, p.id) - querCarta(content, run, a, q.id))[0]!.uid;
        return eventRemoveCard(content, run, fora);
      }
      if (ev.prompt?.type === "upgradeCard") {
        const alvo = alvoDaMelhoria(content, run, a);
        if (alvo !== null) return eventUpgradeCard(content, run, alvo);
      }
      return botStepAntigo(content, run);
    }
    default:
      return botStepEspecialista(content, run);
  }
}

// ---------- Combate medido ----------

export interface Medidas {
  /** Maior instância única de dano num inimigo (dano bruto: antes do bloqueio e sem cortar no que sobrava de vida). */
  golpe: number; golpeFonte: string;
  /** Maior dano somado num turno do herói (do começo de um turno ao começo do seguinte). */
  turno: number; turnoCartas: string[];
  /** Maior valor do status do arquétipo visto na luta. */
  pico: number;
}

function fonteDe(ev: CombatEvent, ultima: string): string {
  if (ev.type === "hpLoss" && ev.sangramento) return "sangramento (" + ultima + ")";
  if ((ev.type === "damage" || ev.type === "hpLoss") && ev.fonte) return "fonte:" + JSON.stringify(ev.fonte).slice(0, 60);
  return ultima;
}

/** O mesmo combate do especialista (lutaEspecialista), medindo golpes, turnos e o pico do status. */
export function lutaMedida(content: Content, opts: CombatOptions, a: Arquetipo, maxTurns = 100) {
  const first = createCombat(content, opts);
  let state = first.state;
  const m: Medidas = { golpe: 0, golpeFonte: "", turno: 0, turnoCartas: [], pico: 0 };
  const vidaInicial = state.enemies.map((e) => e.maxHp);
  let ultima = "", somaTurno = 0, cartasTurno: string[] = [], turnoChefe = 0, maxTurnoChefe = 0;
  const chefe = state.kind === "boss" ? vidaInicial.indexOf(Math.max(...vidaInicial)) : -1;
  const fechar = () => {
    if (somaTurno > m.turno) { m.turno = somaTurno; m.turnoCartas = cartasTurno; }
    maxTurnoChefe = Math.max(maxTurnoChefe, turnoChefe);
    somaTurno = 0; cartasTurno = []; turnoChefe = 0;
  };
  const ver = (evs: CombatEvent[]) => {
    for (const ev of evs) {
      if (ev.type === "turnStart") fechar();
      else if (ev.type === "cardPlayed") { ultima = ev.card.id; cartasTurno.push(ev.card.id); }
      else if ((ev.type === "damage" || ev.type === "hpLoss") && typeof ev.target === "number") {
        const x = ev.amount;
        somaTurno += x;
        if (ev.target === chefe) turnoChefe += x;
        if (x > m.golpe) { m.golpe = x; m.golpeFonte = fonteDe(ev, ultima); }
      }
    }
    m.pico = Math.max(m.pico, a.pico.medir(state));
  };
  ver(first.events);
  const busca = state.kind === "normal" ? BUSCA_NORMAL : BUSCA_DIFICIL;
  let guard = 0;
  while (state.phase === "player") {
    if (state.turn > maxTurns || ++guard > maxTurns * 40) throw new Error("Combate não terminou");
    if (state.pending) {
      const r = applyAction(content, state, chooseDiscard(content, state));
      state = r.state; ver(r.events);
      continue;
    }
    const plano = planejarTurno(content, state, busca);
    for (const acao of plano) {
      if (state.phase !== "player") break;
      const r = applyAction(content, state, acao);
      state = r.state; ver(r.events);
      if (acao.type === "endTurn" || state.pending) break;
      if (r.events.some((e) => e.type === "draw")) break;
    }
  }
  fechar();
  return { result: state.phase as "won" | "lost", state, m, vidaChefe: chefe >= 0 ? vidaInicial[chefe]! : 0, maxTurnoChefe };
}

// ---------- Uma run ----------

export interface Registro {
  modo: "combeiro" | "especialista"; arquetipo: string; heroi: string; seed: number; asc: number;
  venceu: boolean; morte: string | null; travou: boolean;
  golpe: number; golpeFonte: string; golpeOnde: string; turno: number; turnoCartas: string[]; turnoOnde: string; pico: number;
  chefes: { ato: number; venceu: boolean; turnos: number; vida: number; maxTurno: number }[];
  baralho: string[]; reliquias: string[]; remocoes: number; dobradores: number; finalizadores: number;
}

/** baralhoInicial: troca o baralho inicial (sonda do "baralho montado": mede o teto do combo sem depender de achar as peças). */
export function jogarRun(content: Content, a: Arquetipo, modo: "combeiro" | "especialista", seed: number, asc: number, maxPassos = 6000, baralhoInicial?: string[], perfil?: Profile): Registro {
  // perfil: os talentos do herói (sem ele, perfil novo, sem talentos).
  let run: RunState = createRun(content, { seed, character: a.heroi, modifiers: activeModifiers(content, perfil ?? createProfile(), a.heroi), ascension: asc });
  if (baralhoInicial) run = { ...run, deck: baralhoInicial.map((id, i) => ({ uid: 9000 + i, id })), nextUid: Math.max(run.nextUid, 9000 + baralhoInicial.length) };
  const reg: Registro = {
    modo, arquetipo: modo === "combeiro" ? a.id : "especialista", heroi: a.heroi, seed, asc, venceu: false, morte: null, travou: false,
    golpe: 0, golpeFonte: "", golpeOnde: "", turno: 0, turnoCartas: [], turnoOnde: "", pico: 0, chefes: [], baralho: [], reliquias: [], remocoes: 0, dobradores: 0, finalizadores: 0,
  };
  let ultima = "0:?";
  for (let i = 0; i < maxPassos && run.phase !== "dead" && run.phase !== "won"; i++) {
    if (run.phase === "combat") {
      const opts = combatOptions(content, run);
      const tipo = opts.kind ?? "normal";
      ultima = run.act + ":" + tipo;
      let luta: ReturnType<typeof lutaMedida>;
      try { luta = lutaMedida(content, opts, a); } catch (e) {
        if (!(e instanceof Error) || e.message !== "Combate não terminou") throw e;
        reg.travou = true; run = { ...run, phase: "dead" }; break;
      }
      const onde = "ato " + run.act + ", " + tipo + " (" + luta.state.enemies.map((x) => x.name).join(", ") + ")";
      if (luta.m.golpe > reg.golpe) { reg.golpe = luta.m.golpe; reg.golpeFonte = luta.m.golpeFonte; reg.golpeOnde = onde; }
      if (luta.m.turno > reg.turno) { reg.turno = luta.m.turno; reg.turnoCartas = luta.m.turnoCartas; reg.turnoOnde = onde; }
      reg.pico = Math.max(reg.pico, luta.m.pico);
      if (tipo === "boss") reg.chefes.push({ ato: run.act, venceu: luta.result === "won", turnos: luta.state.turn, vida: luta.vidaChefe, maxTurno: luta.maxTurnoChefe });
      run = finishCombat(content, run, luta.state);
    } else run = modo === "combeiro" ? botStepCombeiro(content, run, a) : botStepEspecialista(content, run);
  }
  reg.venceu = run.phase === "won";
  if (!reg.venceu) reg.morte = ultima;
  reg.baralho = run.deck.map((c) => c.id);
  reg.reliquias = [...run.relics];
  reg.remocoes = run.removals;
  reg.dobradores = run.deck.filter((c) => papel(a, c.id) === "dobrador").length;
  reg.finalizadores = run.deck.filter((c) => papel(a, c.id) === "finalizador").length;
  return reg;
}

// ---------- Lote em paralelo ----------

interface Tarefa { modo: "combeiro" | "especialista"; arquetipo: string; asc: number; de: number; ate: number; saida: string; baralho?: string[] }

function rodarTarefa(t: Tarefa): void {
  const a = ARQUETIPOS.find((x) => x.id === t.arquetipo)!;
  if (t.modo === "combeiro") {
    Object.assign(AJUSTES_DO_ESPECIALISTA.noInimigo, a.ajustes?.noInimigo ?? {});
    Object.assign(AJUSTES_DO_ESPECIALISTA.noHeroi, a.ajustes?.noHeroi ?? {});
  }
  const linhas: string[] = [];
  for (let s = t.de; s <= t.ate; s++) linhas.push(JSON.stringify({ ...jogarRun(realContent, a, t.modo, s, t.asc, 6000, t.baralho), ...(t.baralho ? { arquetipo: a.id + "+baralho-montado" } : {}) }));
  appendFileSync(t.saida, linhas.join("\n") + "\n");
}

async function lote(arg: (n: string) => string | undefined): Promise<void> {
  const runs = Number(arg("--runs") ?? 500), asc = Number(arg("--ascensao") ?? 0), nucleos = Number(arg("--nucleos") ?? 8), dir = arg("--saida")!;
  const de = Number(arg("--de") ?? 1);
  mkdirSync(dir, { recursive: true });
  const arqs = arg("--arquetipos")?.split(",") ?? ARQUETIPOS.map((a) => a.id);
  const fila: Tarefa[] = [];
  const bloco = 50;
  const add = (modo: Tarefa["modo"], arquetipo: string, nome: string) => {
    for (let s = de; s < de + runs; s += bloco) fila.push({ modo, arquetipo, asc, de: s, ate: Math.min(de + runs - 1, s + bloco - 1), saida: dir + "/" + nome + "-A" + asc + ".jsonl" });
  };
  const baralho = arg("--baralho")?.split(",");
  if (baralho) { for (const id of arqs) for (let s = de; s < de + runs; s += bloco) fila.push({ modo: "combeiro", arquetipo: id, asc, de: s, ate: Math.min(de + runs - 1, s + bloco - 1), saida: dir + "/" + id + "+baralho-montado-A" + asc + ".jsonl", baralho }); }
  else for (const id of arqs) add("combeiro", id, id);
  if (!process.argv.includes("--sem-especialista") && !baralho) {
    for (const h of [...new Set(arqs.map((id) => ARQUETIPOS.find((a) => a.id === id)!.heroi))]) add("especialista", arquetipoDaClasse(h).id, "especialista-" + h);
  }
  const total = fila.length;
  let feitas = 0;
  const um = (): Promise<void> => new Promise((resolve, reject) => {
    const t = fila.shift();
    if (!t) { resolve(); return; }
    const filho = spawn("node_modules/.bin/tsx", ["src/tools/combeiro.ts", "--tarefa", JSON.stringify(t)], { stdio: ["ignore", "ignore", "inherit"] });
    filho.on("exit", (code) => {
      if (code !== 0) { reject(new Error("tarefa falhou: " + JSON.stringify(t))); return; }
      feitas++;
      if (feitas % 10 === 0 || feitas === total) process.stderr.write(feitas + "/" + total + "\n");
      um().then(resolve, reject);
    });
  });
  await Promise.all(Array.from({ length: nucleos }, um));
}

// ---------- Resumo ----------

const pct = (k: number, n: number) => (n ? ((100 * k) / n).toFixed(1) : "-");
const mediana = (xs: number[]) => { const s = [...xs].sort((p, q) => p - q); return s.length ? s[Math.floor((s.length - 1) / 2)]! : 0; };
const p90 = (xs: number[]) => { const s = [...xs].sort((p, q) => p - q); return s.length ? s[Math.floor(0.9 * (s.length - 1))]! : 0; };

export function lerRegistros(dir: string): Registro[] {
  return readdirSync(dir).filter((f) => f.endsWith(".jsonl")).flatMap((f) => readFileSync(dir + "/" + f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Registro));
}

export function resumo(regs: Registro[]): string[] {
  const grupos = new Map<string, Registro[]>();
  for (const r of regs) {
    const k = (r.arquetipo === "especialista" ? "especialista-" + r.heroi : r.arquetipo) + "|" + r.asc;
    const g = grupos.get(k) ?? [];
    g.push(r); grupos.set(k, g);
  }
  const out: string[] = [];
  out.push("| arquétipo | A | runs | vitória % | golpe mediano | golpe p90 | golpe máx | turno mediano | turno máx | golpe>100 % | golpe>300 % | golpe>1000 % | turno>100 % | turno>300 % | turno>1000 % | pico do status (mediana/máx) | chefe A3 morto num turno % (lutas vencidas) | chefe A3 vencido no 1º turno % | dobradores/finalizadores no baralho | remoções | baralho |");
  out.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const k of [...grupos.keys()].sort()) {
    const g = grupos.get(k)!, n = g.length;
    const gol = g.map((r) => r.golpe), tur = g.map((r) => r.turno), pic = g.map((r) => r.pico);
    const c3 = g.flatMap((r) => r.chefes.filter((c) => c.ato === 3 && c.venceu));
    const [nome, asc] = k.split("|");
    out.push("| " + nome + " | " + asc + " | " + n + " | " + pct(g.filter((r) => r.venceu).length, n) + " | " + mediana(gol) + " | " + p90(gol) + " | " + Math.max(...gol) + " | " + mediana(tur) + " | " + Math.max(...tur)
      + " | " + [100, 300, 1000].map((x) => pct(g.filter((r) => r.golpe > x).length, n)).join(" | ") + " | " + [100, 300, 1000].map((x) => pct(g.filter((r) => r.turno > x).length, n)).join(" | ")
      + " | " + mediana(pic) + "/" + Math.max(...pic) + " | " + pct(c3.filter((c) => c.maxTurno >= c.vida).length, c3.length) + " (" + c3.length + ") | " + pct(c3.filter((c) => c.turnos <= 1).length, c3.length)
      + " | " + (g.reduce((t, r) => t + r.dobradores, 0) / n).toFixed(1) + "/" + (g.reduce((t, r) => t + r.finalizadores, 0) / n).toFixed(1) + " | " + (g.reduce((t, r) => t + r.remocoes, 0) / n).toFixed(1) + " | " + (g.reduce((t, r) => t + r.baralho.length, 0) / n).toFixed(1) + " |");
  }
  return out;
}

function main(): void {
  const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i >= 0 ? process.argv[i + 1] : undefined; };
  const t = arg("--tarefa");
  if (t) { rodarTarefa(JSON.parse(t) as Tarefa); return; }
  if (process.argv.includes("--lote")) { lote(arg).catch((e) => { console.error(e); process.exit(1); }); return; }
  const dir = arg("--resumo");
  if (dir) { const linhas = resumo(lerRegistros(dir)); console.log(linhas.join("\n")); if (arg("--md")) writeFileSync(arg("--md")!, linhas.join("\n") + "\n"); return; }
  console.log("Uso: --lote --saida dir [--runs 500] [--ascensao 0] [--arquetipos a,b] | --resumo dir");
}
if (process.argv[1]?.endsWith("combeiro.ts")) main();
