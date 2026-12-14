// Robô especialista. Planeja o turno inteiro: como o motor é determinístico, copia o estado e simula as sequências possíveis da mão
// (cartas, alvos e poções) com uma busca em feixe; as melhores sequências são jogadas até o fim do turno (a simulação do fim do
// turno usa só o que o jogador já vê: as intenções dos inimigos) e a de maior nota vence. Sem sorteio: a mesma semente dá o mesmo jogo.
// O robô "genérico" (bot.ts) continua como era. Aqui também ficam as escolhas da run (mapa, cartas, melhorias, loja, poções).
import {
  STATUSES, applyAction, availableRooms, buyCard, buyPotion, buyRelic, buyRemoval, canBuyRemoval, claimCard, claimPotion, claimRelic, relicPending, leaveTreasure, openChest, type RelicDef, createCombat, enterRoom, getIntent, legalActions,
  leaveShop, potionSlotsOf, removalPrice, restCampfire, skipCard, upgradeCard, upgradedId,
  type Action, type CardDef, type CombatEvent, type CombatOptions, type CombatState, type Content, type RunState,
} from "../engine";
import { OPCOES_DO_ROBO, botStepAntigo, chooseDiscard, staticCardValue } from "./bot";

// ---------- Avaliação ----------

/** Quanto vale cada status de inimigo (por pilha) e de herói, em "pontos de dano". Status desconhecidos: debuff no inimigo 2, buff no herói 3. */
const NO_INIMIGO: Record<string, number> = { vulnerable: 3, weak: 2.5, mark: 3.4, burn: 1.6, chill: 2, shock: 1.8, stunned: 14, frozen: 14, rooted: 3 };
const NO_HEROI: Record<string, number> = {
  strength: 6, combo: 1.2, arcaneCharge: 2.5, instability: 0, thorns: 2, tactical: 3, barricade: 12, ritual: 6, hunter: 4, calmAim: 3, mira: 2.8, olhoTreinado: 4,
  armadura: 4, furia: 2.5, peleDeFerro: 6, sangueFervendo: 8, inabalavel: 6, resonance: 2.5,
};

/**
 * Ajustes da avaliação, só para as simulações (padrão: vazio, o especialista de sempre). O robô "combeiro" (combeiro.ts) usa isto para
 * dar ao status do arquétipo dele um peso por pilha e um teto maiores (o especialista corta o valor do Sangramento em 6 pilhas, por
 * exemplo, e por isso não vê motivo para dobrá-lo). No inimigo o valor também fica limitado pela vida que ele tem.
 */
export const AJUSTES_DO_ESPECIALISTA: {
  noInimigo: Record<string, { peso: number; teto: number }>;
  noHeroi: Record<string, { peso: number; teto: number }>;
} = { noInimigo: {}, noHeroi: {} };

/** Dano que as intenções causariam no herói (o golpe de alvo único desviado por uma Provocação não conta: vai no aliado). */
function intencoes(content: Content, s: CombatState): number {
  let total = 0;
  s.enemies.forEach((e, i) => {
    if (e.hp <= 0 || (e.statuses["stunned"] ?? 0) > 0 || (e.statuses["frozen"] ?? 0) > 0) return;
    const it = getIntent(content, s, i);
    if (it.alvo !== "aliado") total += it.damage * it.hits;
  });
  return total;
}

/**
 * Dano que as intenções causariam em cada aliado (por uid): o golpe de alvo único no aliado que o inimigo anunciou como alvo (o da
 * Provocação ou o sorteado) e os "a todos" em cada um.
 */
function danoPorAliado(content: Content, s: CombatState): Map<number, number> {
  const por = new Map<number, number>();
  if (!s.allies || s.allies.length === 0) return por;
  s.enemies.forEach((e, i) => {
    if (e.hp <= 0 || (e.statuses["stunned"] ?? 0) > 0 || (e.statuses["frozen"] ?? 0) > 0) return;
    const it = getIntent(content, s, i);
    const dano = it.damage * it.hits;
    if (it.alvo === "aliado" && it.allyUid !== null) por.set(it.allyUid, (por.get(it.allyUid) ?? 0) + dano);
    else if (it.alvo === "todos") for (const a of s.allies) por.set(a.uid, (por.get(a.uid) ?? 0) + dano);
  });
  return por;
}

/** O que um aliado vale: o ataque que ainda dá (~2,4 fins de turno), a vida, Espinhos, Provocação e o crescimento que falta. */
function valorDoAliado(a: CombatState["allies"][number]): number {
  const turnos = a.turns !== undefined ? Math.min(a.turns, 2.4) : 2.4; // o temporário só ataca nos turnos que lhe restam
  const crescer = a.noGrowth ? 0 : (3 - a.stage) * 1.2;
  return a.attack * turnos + a.hp * 0.35 + a.thorns * 2 + (a.taunt ? 5 : 0) + crescer;
}

/** O que o estado vale, sem contar o dano que o herói ainda vai levar: inimigos, status, recursos da classe e da mão. */
function avaliarBase(content: Content, s: CombatState): number {
  const vivos = s.enemies.filter((e) => e.hp > 0);
  let v = 0;
  for (const e of s.enemies) {
    if (e.hp <= 0) { v += 6; continue; }
    v -= e.hp + e.block * 0.5;
    for (const [id, n] of Object.entries(e.statuses)) {
      const aj = AJUSTES_DO_ESPECIALISTA.noInimigo[id];
      if (aj) v += Math.min(aj.peso * Math.min(n, aj.teto), e.hp + 10);
      else if (id === "poison") v += Math.min(e.hp, (n * (n + 1)) / 2) * 0.9;
      else if (NO_INIMIGO[id] !== undefined) v += NO_INIMIGO[id]! * Math.min(n, 8);
      else if (STATUSES[id]?.debuff) v += 2 * Math.min(n, 6);
      else if (n > 0 && id !== "poison") v -= 2 * Math.min(n, 6); // buff do inimigo
    }
  }
  for (const a of s.allies ?? []) v += valorDoAliado(a);
  const mao = s.hand.map((c) => content.cards[c.id]!);
  const ataques = mao.filter((d) => d.type === "attack" && !d.keywords?.includes("unplayable")).length;
  for (const [id, n] of Object.entries(s.player.statuses)) {
    if (id === "instability") continue;
    const aj = AJUSTES_DO_ESPECIALISTA.noHeroi[id];
    if (aj) { v += aj.peso * Math.min(n, aj.teto); continue; }
    const peso = NO_HEROI[id];
    if (peso !== undefined) v += peso * Math.min(n, 10);
    else if (STATUSES[id]?.debuff) v -= 2.5 * Math.min(n, 6);
    else v += 4 * Math.min(n, 3);
  }
  // Recursos da mecânica de cada classe (olhando o que há na mão para gastá-los).
  if (s.fase !== null) {
    if (s.fase === 1) v += 2.2 * ataques; // Lua Cheia com ataques na mão: o dano extra ainda está por vir
    else if (s.fase === 0) v += 1;
  }
  if (s.instabilidade !== null) {
    v += s.instabilidade * (vivos.length >= 2 ? 3.2 : 1.1);
    if (s.instabilidade >= 3) v += 1.5 * mao.filter((d) => d.effects.some((e) => e.if?.type === "instability")).length;
  }
  v += (s.combo ?? 0) * 0.8 * (ataques > 0 ? 1 : 0.3);
  const marcas = vivos.reduce((t, e) => t + (e.statuses["mark"] ?? 0), 0);
  if (marcas > 0) v += Math.min(marcas, 6) * (ataques > 0 ? 0.4 : 0);
  // Almas: valem o que as cartas da mão ainda podem gastar ("Almas X:", "por Alma"); sem cartas que as usem, valem pouco.
  if (s.almas !== undefined) {
    const usam = mao.filter((d) => d.effects.some((e) => e.type === "spendSouls" || e.if?.type === "souls" || (e.type === "damage" && e.perSoul) || (e.type === "heal" && e.perSoul))).length;
    v += Math.min(s.almas, 10) * (usam > 0 ? 1.6 : 0.5);
  }
  v += Math.min(s.hand.length, 8) * 0.3;
  return v;
}

/** Nota de um estado no meio do turno: a base, mais o dano que as intenções ainda causariam (já descontado o bloqueio). */
function avaliarParcial(content: Content, s: CombatState): number {
  if (s.phase === "won") return 1e5 + s.player.hp;
  if (s.phase === "lost") return -1e6;
  const incoming = intencoes(content, s);
  const dano = Math.max(0, incoming - s.player.block);
  const desperdicio = Math.max(0, s.player.block - incoming);
  const aperto = s.player.hp - dano;
  if (aperto <= 0) return avaliarBase(content, s) - 1e5;
  const peso = aperto < s.player.maxHp * 0.3 ? 3.4 : 2.1;
  // Aliados: o golpe que eles vão levar tira vida deles (e os que morrem perdem todo o valor).
  let perdaDosAliados = 0;
  if (s.allies && s.allies.length > 0) {
    const levam = danoPorAliado(content, s);
    for (const a of s.allies) {
      const tomou = levam.get(a.uid) ?? 0;
      perdaDosAliados += tomou * 0.35 + (tomou >= a.hp ? valorDoAliado(a) : 0); // o que morre perde todo o valor
    }
  }
  return avaliarBase(content, s) - dano * peso - desperdicio * 0.35 + s.player.block * 0.4 * (incoming > 0 ? 1 : 0.2) - perdaDosAliados;
}

/** Nota do estado depois de encerrar o turno (a vida perdida de verdade, status e Veneno já aplicados). */
function avaliarFinal(content: Content, antes: CombatState, depois: CombatState): number {
  if (depois.phase === "won") return 1e5 + depois.player.hp;
  if (depois.phase === "lost") return -1e6;
  const perdida = antes.player.hp - depois.player.hp;
  const peso = depois.player.hp < depois.player.maxHp * 0.3 ? 3.4 : 2.1;
  return avaliarBase(content, depois) - perdida * peso;
}

// ---------- Busca ----------

interface No { s: CombatState; acoes: Action[]; h: number; pocoes: number }

function chave(s: CombatState): string {
  const e = s.enemies.map((x) => `${x.hp}:${x.block}:${JSON.stringify(x.statuses)}:${x.alvoAliado ?? ""}`).join("|");
  return `${s.player.energy}|${s.player.block}|${s.player.hp}|${JSON.stringify(s.player.statuses)}|${s.hand.map((c) => c.uid).sort((a, b) => a - b).join(",")}|${e}|${s.fase}|${s.instabilidade}|${s.combo}|${s.almas ?? ""}|${(s.allies ?? []).map((a) => `${a.uid}.${a.hp}.${a.attack}.${a.stage}.${a.turns ?? ""}`).join(",")}|${s.potions.length}|${s.pending ? 1 : 0}`;
}

export interface ParametrosDaBusca { largura: number; finalistas: number; profundidade: number }
export const BUSCA_NORMAL: ParametrosDaBusca = { largura: 30, finalistas: 12, profundidade: 14 };
export const BUSCA_DIFICIL: ParametrosDaBusca = { largura: 90, finalistas: 24, profundidade: 16 };

/** Planeja o turno: devolve a sequência de ações (terminando em `endTurn`) de maior nota. */
export function planejarTurno(content: Content, inicio: CombatState, busca: ParametrosDaBusca): Action[] {
  const dificil = inicio.kind !== "normal";
  const p = inicio.player;
  const perigo = intencoes(content, inicio) >= p.hp * 0.7 || p.hp < p.maxHp * 0.4;
  const pocoesLiberadas = dificil || perigo;
  const custoDaPocao = dificil ? 5 : 14;
  const raiz: No = { s: inicio, acoes: [], h: avaliarParcial(content, inicio), pocoes: 0 };
  const todos: No[] = [raiz];
  let fronteira: No[] = [raiz];
  const vistos = new Set<string>([chave(inicio)]);
  for (let nivel = 0; nivel < busca.profundidade && fronteira.length > 0; nivel++) {
    const proximos: No[] = [];
    for (const no of fronteira) {
      if (no.s.phase !== "player") continue;
      for (const a of legalActions(content, no.s)) {
        if (a.type === "endTurn") continue;
        if (a.type === "usePotion" && !pocoesLiberadas) continue;
        const r = applyAction(content, no.s, a);
        const k = chave(r.state);
        if (vistos.has(k)) continue;
        vistos.add(k);
        const pocoes = no.pocoes + (a.type === "usePotion" ? 1 : 0);
        proximos.push({ s: r.state, acoes: [...no.acoes, a], h: avaliarParcial(content, r.state) - pocoes * custoDaPocao, pocoes });
      }
    }
    proximos.sort((x, y) => y.h - x.h);
    fronteira = proximos.slice(0, busca.largura);
    todos.push(...fronteira);
  }
  // Os melhores nós de qualquer profundidade encerram o turno de verdade (simulação do fim do turno) e a melhor nota vence.
  const finalistas = todos.filter((no) => !no.s.pending).sort((x, y) => y.h - x.h).slice(0, busca.finalistas);
  let melhor: No = raiz, melhorNota = -Infinity;
  for (const no of finalistas) {
    let nota: number;
    if (no.s.phase !== "player") nota = no.h;
    else {
      const fim = applyAction(content, no.s, { type: "endTurn" });
      nota = avaliarFinal(content, no.s, fim.state) - no.pocoes * custoDaPocao;
    }
    if (nota > melhorNota) { melhorNota = nota; melhor = no; }
  }
  return melhor.s.phase === "player" ? [...melhor.acoes, { type: "endTurn" }] : melhor.acoes;
}

export interface LutaEspecialista {
  result: "won" | "lost";
  turns: number;
  hp: number;
  state: CombatState;
  events: CombatEvent[];
}

/** Joga o combate inteiro: planeja, executa o plano e replaneja quando uma compra muda a mão. */
export function lutaEspecialista(content: Content, opts: CombatOptions, maxTurns = 100): LutaEspecialista {
  const first = createCombat(content, opts);
  let state = first.state;
  const events = [...first.events];
  const busca = state.kind === "normal" ? BUSCA_NORMAL : BUSCA_DIFICIL;
  let guard = 0;
  while (state.phase === "player") {
    if (state.turn > maxTurns || ++guard > maxTurns * 40) throw new Error("Combate não terminou");
    if (state.pending) {
      const r = applyAction(content, state, chooseDiscard(content, state));
      state = r.state; events.push(...r.events);
      continue;
    }
    const plano = planejarTurno(content, state, busca);
    for (const a of plano) {
      if (state.phase !== "player") break;
      const r = applyAction(content, state, a);
      state = r.state; events.push(...r.events);
      if (a.type === "endTurn" || state.pending) break;
      if (r.events.some((e) => e.type === "draw")) break; // a mão mudou: replaneja com o que acabou de chegar
    }
  }
  return { result: state.phase as "won" | "lost", turns: state.turn, hp: state.player.hp, state, events };
}

// ---------- Escolhas da run ----------

/** Rótulos de uma carta pelo que ela faz (para a sinergia com o baralho e com a classe). */
export function etiquetas(def: CardDef): Set<string> {
  const t = new Set<string>();
  if (def.target === "allEnemies") t.add("aoe");
  if (def.keywords?.includes("potion")) t.add("potion");
  if (def.keywords?.includes("retain")) t.add("retain");
  for (const e of def.effects.flatMap((x) => (x.type === "repeat" ? x.effects : [x]))) {
    if (e.type === "damage" && (e.hits ?? 1) >= 3) t.add("multi");
    if (e.type === "bleedBurst") t.add("bleed");
    if (e.type === "spendStatus") t.add(e.status === "resonance" ? "resonance" : "furia");
    switch (e.type) {
      case "damage": t.add("dmg"); break;
      case "block": t.add("block"); break;
      case "draw": t.add("draw"); break;
      case "gainCombo": t.add("combo"); break;
      case "advancePhase": t.add("phase"); break;
      case "gainInstability": case "spendInstability": case "detonate": t.add("instab"); break;
      case "summonAlly": case "buffAllies": case "growAllies": case "healAllies": case "alliesAttack": t.add("ally"); break;
      case "gainSouls": case "spendSouls": case "sacrifice": t.add("souls"); break;
      case "applyStatus": case "doubleStatus": {
        const st = e.status;
        if (["poison", "mark", "mira", "burn", "chill", "shock", "vulnerable", "weak", "strength", "arcaneCharge", "rooted"].includes(st)) t.add(st === "arcaneCharge" ? "charge" : st);
        if (st === "bleed") t.add("bleed");
        if (st === "dodge") t.add("dodge");
        if (st === "armadura") t.add("armor");
        if (st === "furia") t.add("furia");
        if (st === "resonance") t.add("resonance");
        if (st === "umbra") t.add("umbra");
        if (["symbiosis", "forestRage", "eternalSeeding", "motherTree", "ancientForest", "heartForest"].includes(st)) t.add("ally");
        break;
      }
    }
    if ("perCombo" in e && e.perCombo) t.add("combo");
    if (("perAlly" in e && e.perAlly) || ("perAllyAttack" in e && e.perAllyAttack)) t.add("ally");
    if (e.type === "block" && e.per === "ally") t.add("ally");
    if ("if" in e && e.if?.type === "fase") t.add("phase");
  }
  return t;
}

const ARQUETIPO: Record<string, Record<string, number>> = {
  guerreiro: { block: 1.5, armor: 2.5, furia: 2.5, dmg: 1, vulnerable: 1 },
  mago: { burn: 2.5, chill: 2.5, shock: 2.5, aoe: 1.5, charge: 1.5, resonance: 2 },
  elfa: { mark: 3, mira: 2.5, retain: 1.5, dmg: 1.2, aoe: 0.8, draw: 0.8 },
  espadachim: { combo: 3, charge: 3, dmg: 1, draw: 1.5 },
  bruxa_astral: { phase: 3, aoe: 1.2, block: 1, draw: 1 },
  alquimista: { poison: 3, instab: 3, potion: 2.5, aoe: 2 },
  necromante: { ally: 3, souls: 2.5, block: 1, dmg: 0.8, draw: 0.8 },
  guardiao: { ally: 3.5, block: 1.2, rooted: 1.5, dmg: 0.8, draw: 0.8 },
  assassino: { bleed: 2.5, dodge: 2, umbra: 1.5, dmg: 1.2, draw: 1, multi: 1.5 },
};

function sinergia(content: Content, run: RunState, def: CardDef): number {
  const pesos = ARQUETIPO[run.character] ?? {};
  const mine = etiquetas(def);
  const contagem = new Map<string, number>();
  for (const c of run.deck) for (const t of etiquetas(content.cards[c.id]!)) contagem.set(t, (contagem.get(t) ?? 0) + 1);
  let s = 0;
  for (const t of mine) {
    const w = pesos[t] ?? 0;
    s += w * 0.8 + (w > 0 ? Math.min(contagem.get(t) ?? 0, 4) * 0.5 : 0);
  }
  return s;
}

function notaDaCarta(content: Content, run: RunState, id: string): number {
  const def = content.cards[id]!;
  return staticCardValue(def, run.position?.floor ?? 6, { content, deck: run.deck.map((c) => c.id), ato: run.act }) + sinergia(content, run, def);
}

/** O mapa: olha 3 andares à frente e prefere elite com vida, fogueira sem vida, loja com ouro e tesouro sempre. */
function notaDaSala(tipo: string, hp: number, ouro: number, ato: number): number {
  switch (tipo) {
    case "rest": return (1 - hp) * 12 + 1;
    case "shop": return ouro >= 150 ? 6 : ouro >= 70 ? 2.5 : 0;
    case "elite": return hp >= 0.75 ? 4.5 + (ato >= 2 ? 1 : 0) : -9;
    case "treasure": return 6;
    case "event": return hp > 0.5 ? 2.5 : -1;
    case "combat": return hp < 0.4 ? -3 : 2;
    default: return 0;
  }
}

function caminho(run: RunState, andar: number, indice: number, fundo: number, hp: number): number {
  const sala = run.map.floors[andar - 1]?.[indice];
  if (!sala) return 0;
  let s = notaDaSala(sala.type, hp, run.gold, run.act);
  if (fundo > 0 && sala.next.length > 0) s += 0.65 * Math.max(...sala.next.map((n) => caminho(run, andar + 1, n, fundo - 1, hp)));
  return s;
}

/**
 * O especialista pega a relíquia pelo que ela rende contra o que custa neste baralho. Sem ponto negativo, sempre. Com carta ruim
 * na pilha de compra (o Núcleo Instável): a energia extra vale mais quanto mais carta cara há no baralho (5 pontos mais 12 por
 * fração de cartas de custo 2 ou mais); a carta ruim custa 3 pontos mais até 8, quanto menor o baralho (ela aparece mais cedo).
 */
export function querRelicaEspecialista(content: Content, run: RunState, def: RelicDef): boolean {
  if (OPCOES_DO_ROBO.reliquiaDeChefe && def.rarity === "boss") return true;
  const negativos = def.triggers.flatMap((t) => t.effects).filter((e) => e.type === "addCard" || e.type === "loseHp");
  if (negativos.length === 0) return true;
  const cartas = run.deck.map((c) => content.cards[c.id]!).filter(Boolean);
  const caras = cartas.filter((c) => c.cost >= 2).length / Math.max(1, cartas.length);
  const ganhaEnergia = def.triggers.some((t) => t.effects.some((e) => e.type === "gainEnergy"));
  const beneficio = (ganhaEnergia ? 5 + 4 * caras * 3 : 4);
  const custo = negativos.reduce((t, e) => t + (e.type === "addCard" ? 3 + 8 * Math.min(1, 5 / Math.max(1, cartas.length)) : 4), 0);
  return beneficio > custo;
}

function pegaRelica(content: Content, run: RunState): boolean {
  const o = run.phase === "treasure" ? run.treasure : run.reward;
  return relicPending(o) && querRelicaEspecialista(content, run, content.relics[o!.relic!]!);
}

/**
 * Loja do veterano (OPCOES_DO_ROBO.veterano): 1) tira maldição ou status; 2) compra a relíquia mais cara que ele quer
 * (querRelicaEspecialista); 3) tira a carta básica mais fraca enquanto houver 3 ou mais básicas e o baralho tiver 8+ cartas.
 * Devolve null para seguir a loja normal (cartas e poções).
 */
function lojaDoVeterano(content: Content, run: RunState): RunState | null {
  const shop = run.shop!;
  const nota = (id: string) => notaDaCarta(content, run, id);
  const fraca = (l: RunState["deck"]) => l.reduce((a, b) => (nota(b.id) < nota(a.id) ? b : a));
  const lixo = run.deck.filter((c) => { const d = content.cards[c.id]!; return d.type === "curse" || d.type === "status"; });
  if (lixo.length > 0 && canBuyRemoval(content, run)) return buyRemoval(content, run, fraca(lixo).uid);
  const rel = shop.relics.map((x, i) => ({ x, i })).filter(({ x }) => !x.sold && x.price <= run.gold && querRelicaEspecialista(content, run, content.relics[x.id]!))
    .sort((a, b) => b.x.price - a.x.price)[0];
  if (rel) return buyRelic(run, rel.i, content);
  const basicas = run.deck.filter((c) => content.cards[c.id]!.rarity === "basic");
  if (basicas.length >= 3 && run.deck.length >= 8 && canBuyRemoval(content, run)) return buyRemoval(content, run, fraca(basicas).uid);
  return null;
}

export function botStepEspecialista(content: Content, run: RunState): RunState {
  const hp = run.hp / run.maxHp;
  switch (run.phase) {
    case "map": {
      const salas = availableRooms(run);
      let melhor = salas[0]!, nota = -Infinity;
      for (const s of salas) {
        const n = caminho(run, s.floor, s.index, 2, hp) + (s.type === "rest" && hp < 0.6 ? 4 : 0);
        if (n > nota) { nota = n; melhor = s; }
      }
      return enterRoom(content, run, melhor.index);
    }
    case "treasure":
      return !run.treasure!.opened ? openChest(content, run) : pegaRelica(content, run) ? claimRelic(run, content) : leaveTreasure(run);
    case "reward": {
      const r = run.reward!;
      if (pegaRelica(content, run)) return claimRelic(run, content);
      if (r.potion && !r.potionTaken && run.potions.length < potionSlotsOf(content, run)) return claimPotion(content, run);
      const limiar = 3 + Math.max(0, run.deck.length - 12) * 0.4;
      let pick: number | null = null, melhor = run.deck.length >= 28 ? Infinity : limiar;
      r.cards.forEach((id, i) => {
        const n = notaDaCarta(content, run, id);
        if (n > melhor) { melhor = n; pick = i; }
      });
      return pick !== null ? claimCard(run, pick) : skipCard(run);
    }
    case "campfire": {
      const piso = run.act >= 2 ? 0.72 : 0.62;
      if (hp < 0.5 || hp < piso) return restCampfire(content, run);
      let alvo: number | null = null, melhor = -Infinity;
      for (const c of run.deck) {
        const up = upgradedId(content, c.id);
        if (!up) continue;
        const copias = run.deck.filter((x) => x.id === c.id).length;
        const ganho = (notaDaCarta(content, run, up) - notaDaCarta(content, run, c.id)) * (1 + 0.4 * copias) / (1 + content.cards[c.id]!.cost * 0.15);
        if (ganho > melhor) { melhor = ganho; alvo = c.uid; }
      }
      return alvo === null ? restCampfire(content, run) : upgradeCard(content, run, alvo);
    }
    case "shop": {
      const shop = run.shop!;
      if (OPCOES_DO_ROBO.veterano) { const v = lojaDoVeterano(content, run); if (v) return v; }
      const rel = shop.relics.map((x, i) => ({ x, i })).filter(({ x }) => !x.sold && x.price <= run.gold).sort((a, b) => b.x.price - a.x.price)[0];
      if (rel) return buyRelic(run, rel.i, content);
      const basicas = run.deck.filter((c) => { const d = content.cards[c.id]!; return d.rarity === "basic" || d.type === "curse" || d.type === "status"; });
      if (basicas.length > 4 && run.deck.length > 12 && canBuyRemoval(content, run)) {
        const fraca = basicas.reduce((a, b) => (notaDaCarta(content, run, b.id) < notaDaCarta(content, run, a.id) ? b : a));
        return buyRemoval(content, run, fraca.uid);
      }
      const limiar = 5 + Math.max(0, run.deck.length - 12) * 0.4;
      const carta = shop.cards.map((x, i) => ({ x, i, n: notaDaCarta(content, run, x.id) }))
        .filter(({ x, n }) => !x.sold && x.price <= run.gold && n > limiar && run.deck.length < 26).sort((a, b) => b.n - a.n)[0];
      if (carta) return buyCard(run, carta.i);
      const pocao = shop.potions.findIndex((p) => !p.sold && p.price <= run.gold);
      if (pocao >= 0 && run.potions.length < potionSlotsOf(content, run)) return buyPotion(content, run, pocao);
      return leaveShop(run);
    }
    default:
      return botStepAntigo(content, run);
  }
}
