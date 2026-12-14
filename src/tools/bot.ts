// Jogador robô simples. Serve para testar o motor e, depois, balancear o jogo.
import {
  availableRooms, claimHeritage, potionSlotsOf, buyPotion, buyRelic, buyRemoval, canBuyRemoval, chooseEventOption, claimCard, combatOptions, createRun, enterRoom,
  eventOptionBlocked, eventPickCard, eventRemoveCard, eventUpgradeCard, finishCombat, leaveEvent, leaveShop, leaveTreasure,
  openChest, removalPrice, restCampfire, claimPotion, claimRelic, relicPending, type RelicDef, buyCard, skipCard, upgradeCard, upgradedId, type EventEffect, type RunOptions, type RunState,
  applyAction, cardCost, createCombat, evalCondition, getIntent, legalActions,
  CHEIA, CRESCENTE, DANO_DA_CHEIA, FASE_POR_NOME, MINGUANTE, faseAtiva, proximaFase,
  aliadosVivos, ataqueDosAliados, limiteDeAliados, almasDe, temAlmas, ultimoDanoRecebido,
  type Action, type CardDef, type CombatEnemy, type CombatEvent, type CombatOptions, type CombatState, type Content, type Effect,
} from "../engine";

/** Quanto vale 1 ponto de Carga Arcana agora: cada ponto soma +1 de dano em cada ataque que ainda vai ser jogado na luta. */
// ---- Alquimista: Instabilidade ----
/** O que 1 ponto de Instabilidade vale: cada ponto aproxima a Detonação (10 de dano em todos), então pesa o dano dela. */
const VALOR_DO_PONTO_DE_INSTABILIDADE = 2.2;

function valorAlquimista(content: Content, state: CombatState, def: CardDef, alvoRef: number | undefined, alive: number): number {
  const inst = state.instabilidade;
  if (inst === null) return 0;
  const limite = (state.player.statuses["philosopherStone"] ?? 0) > 0 ? 4 : 5;
  const dano = 10 + ((state.player.statuses["philosopherStone"] ?? 0) > 0 ? 5 : 0);
  let v = 0;
  let ganho = def.keywords?.includes("potion") ? 1 : 0;
  for (const e of def.effects) {
    if (e.if && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    if (e.type === "gainInstability") ganho += e.amount;
    if (e.type === "damage" && e.perInstability) v += e.perInstability * inst * (e.hits ?? 1);
    if (e.type === "detonate") v += e.perPoint * inst * alive - inst * VALOR_DO_PONTO_DE_INSTABILIDADE;
    if (e.type === "spendInstability") v -= inst * VALOR_DO_PONTO_DE_INSTABILIDADE;
  }
  if (ganho > 0) {
    // Chegar ao limite Detona agora: vale o dano em todos. Antes disso, cada ponto vale um pouco (juntar para Detonar / ligar Volátil).
    if (inst + ganho >= limite) v += dano * alive * 0.8;
    else v += ganho * VALOR_DO_PONTO_DE_INSTABILIDADE + (inst + ganho >= 3 && inst < 3 ? 3 : 0);
  }
  return v;
}

// ---- Guardião Silvestre: aliados ----
//
// Um aliado rende o ataque dele em cada fim de turno que ainda resta (e ele cresce +1 por turno, até 3 vezes: conta ~1,5 a mais por
// golpe), os pontos de vida que absorvem golpes (0,25 por ponto), os Espinhos (devolvem o dano) e a Provocação (o golpe de alvo único
// deixa de ir no herói: vale o dano que as intenções causariam, até a vida do aliado). Com o campo cheio, invocar só fortalece o mais fraco.

/** Turnos de ataque que um aliado invocado agora ainda tem (mais no começo da luta). */
const turnosRestantes = (state: CombatState): number => Math.min(5, Math.max(2, 6 - state.turn));

/** Dano que as intenções de alvo único causariam no herói e no aliado com Provocação (as de todos acertam os dois). */
function golpesDeAlvoUnico(content: Content, state: CombatState): number {
  return state.enemies.reduce((t, e, i) => {
    if (e.hp <= 0) return t;
    const it = getIntent(content, state, i);
    return it.alvo === "todos" ? t : t + it.damage * it.hits;
  }, 0);
}

function valorDeUmAliado(content: Content, state: CombatState, id: string, vidaExtra: number): number {
  const def = content.allies[id]!;
  const turnos = turnosRestantes(state);
  const tem = aliadosVivos(state);
  const vida = def.maxHp + vidaExtra;
  let v = (def.attack + 1.5) * turnos + vida * 0.25;
  if (def.thorns) v += def.thorns * turnos * 0.6;
  if (def.taunt) v += tem.some((a) => a.taunt) ? 2 : Math.min(vida, golpesDeAlvoUnico(content, state) * 1.5) + 4;
  return v;
}

function valorDeAliados(content: Content, state: CombatState, def: CardDef, alvoRef: number | undefined, alive: number): number {
  let v = 0;
  const tem = aliadosVivos(state);
  const turnos = turnosRestantes(state);
  for (const e of def.effects) {
    if (e.if && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    if (e.type === "summonAlly") {
      const n = e.count ?? 1;
      for (let k = 0; k < n; k++) {
        if (tem.length + k >= limiteDeAliados(state)) { if (!e.ifRoom) v += 5; }
        else v += valorDeUmAliado(content, state, e.ally, e.hp ?? 0);
      }
    } else if (e.type === "buffAllies") v += tem.length * (e.hp * 0.25 + e.attack * turnos);
    else if (e.type === "growAllies") v += (e.all ? tem.filter((a) => a.stage < 3).length : Math.min(1, tem.filter((a) => a.stage < 3).length)) * (0.5 + turnos);
    else if (e.type === "healAllies") v += tem.reduce((t, a) => t + Math.min(e.amount, a.maxHp - a.hp), 0) * 0.7;
    else if (e.type === "alliesAttack") v += ataqueDosAliados(state);
    else if (e.type === "damage") {
      v += (e.perAlly ?? 0) * tem.length * (e.hits ?? 1) * (def.target === "allEnemies" ? alive : 1);
      v += (e.perAllyAttack ?? 0) * ataqueDosAliados(state) * (def.target === "allEnemies" ? alive : 1);
    }
  }
  return v;
}

// ---- Necromante: Almas, Sacrifício e Sangue ----
//
// Alma vale ~1,2 ponto (é o que paga os efeitos "Almas X:" e os "por Alma"). Sacrificar custa o que o aliado ainda renderia (o
// ataque dele nos turnos que restam + a vida que ele absorve) e rende a Alma; só compensa quando a carta devolve mais do que isso,
// e como cada aliado é uma jogada diferente, o robô escolhe sozinho o mais barato de perder (o Espírito do Véu perto de expirar, o Esqueleto).
// Sangue (loseHp) pesa 1,5 por ponto, e mais quando a vida do herói já está baixa.
const VALOR_DA_ALMA = 1.2;

function valorDoNecromante(content: Content, state: CombatState, def: CardDef, sacrificeUid: number | undefined, alvoRef: number | undefined, alive: number): number {
  if (!temAlmas(state)) return 0;
  const almas = almasDe(state);
  let v = 0;
  const turnos = turnosRestantes(state);
  for (const e of def.effects) {
    if (e.if && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    if (e.type === "gainSouls") v += e.amount * VALOR_DA_ALMA;
    else if (e.type === "spendSouls") v -= (e.all ? almas : Math.min(e.amount ?? 0, almas)) * VALOR_DA_ALMA;
    else if (e.type === "sacrifice") {
      const alvos = e.all ? aliadosVivos(state) : aliadosVivos(state).filter((a) => a.uid === sacrificeUid);
      for (const a of alvos) {
        const restam = a.turns !== undefined ? Math.min(a.turns, turnos) : turnos;
        v += VALOR_DA_ALMA - (a.attack * restam + a.hp * 0.25);
      }
    } else if (e.type === "damage" && e.perSoul) v += e.perSoul * almas * (e.hits ?? 1) * (def.target === "allEnemies" ? alive : 1);
    else if (e.type === "heal" && e.perSoul) v += Math.min(e.perSoul * almas, state.player.maxHp - state.player.hp) * 0.7;
    else if (e.type === "loseHp" && state.player.hp - e.amount < state.player.maxHp * 0.3) v -= e.amount * 1.5;
  }
  return v;
}

// ---- Assassino: Esquiva, Sombra e Sangramento ----
//
// Esquiva: cada ponto anula um golpe que vem (na ordem dos inimigos); vale o dano desse golpe, mais ~1,5 pela Sombra que a esquiva dá.
// Escolher entre Esquiva e bloqueio sai disso: golpes grandes e poucos favorecem a Esquiva; muitos golpes pequenos, o bloqueio.
// Sombra: cada ponto vale metade do dano do ataque da mão que o gastaria; o ataque com Sombra ganha esse bônus, e só se for um dos
// maiores (senão rouba a Sombra de um ataque melhor). Sangramento: cada golpe que a carta dá no alvo custa a vida dele a mais.
const PROPRIOS_DO_ASSASSINO = ["dodge", "umbra", "counter", "counterBleed"];

/** Os efeitos da carta com as repetições ("Duas vezes: ...") já desdobradas. */
const efeitosPlanos = (def: CardDef): Effect[] => def.effects.flatMap((e) => (e.type === "repeat" ? Array.from({ length: e.times }, () => e.effects).flat() : [e]));

/** O dano de cada golpe que o herói vai receber no próximo turno inimigo, na ordem dos inimigos. */
function golpesQueChegam(content: Content, state: CombatState): number[] {
  const out: number[] = [];
  state.enemies.forEach((e, i) => {
    if (e.hp <= 0) return;
    const it = getIntent(content, state, i);
    if (it.alvo === "aliado") return;
    for (let k = 0; k < it.hits; k++) out.push(it.damage);
  });
  return out;
}

/** Dano base de cada golpe da carta (hits e repetições contam), o total de golpes e o total de dano. */
function danoDaCarta(def: CardDef): { total: number; golpes: number } {
  let total = 0, golpes = 0;
  const soma = (es: Effect[], vezes: number) => {
    for (const e of es) {
      if (e.type === "repeat") soma(e.effects, vezes * e.times);
      else if (e.type === "damage") { total += e.amount * (e.hits ?? 1) * vezes; golpes += (e.hits ?? 1) * vezes; }
    }
  };
  soma(def.effects, 1);
  return { total, golpes };
}

function valorDoAssassino(content: Content, state: CombatState, def: CardDef, handIndex: number, alvoRef: number | undefined, alive: number): number {
  const st = state.player.statuses;
  const sombra = st["umbra"] ?? 0;
  const folga = state.player.energy - cardCost(content, state, state.hand[handIndex]!);
  const outras = state.hand.filter((_, i) => i !== handIndex).map((c) => content.cards[c.id]!);
  const ataquesDaMao = outras.filter((d) => d.type === "attack" && d.cost <= Math.max(0, folga)).map((d) => danoDaCarta(d).total).sort((a, b) => b - a);
  let v = 0;
  const efeitos = def.effects.flatMap((e) => (e.type === "repeat" ? Array.from({ length: e.times }, () => e.effects).flat() : [e]));
  const alvos = def.target === "allEnemies" ? state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : [])) : alvoRef !== undefined ? [alvoRef] : [];
  for (const e of efeitos) {
    if (e.if && e.if.type !== "ambush" && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    if (e.if?.type === "ambush" && !(def.type === "attack" && sombra > 0)) continue;
    if (e.type === "applyStatus" && e.to === "self" || (e.type === "applyStatus" && def.target === "self" && e.to === undefined)) {
      if (e.status === "dodge") {
        const golpes = golpesQueChegam(content, state);
        const tem = st["dodge"] ?? 0;
        const evitados = golpes.slice(tem, tem + e.amount);
        v += evitados.reduce((t, d) => t + d + 1.5, 0) + (evitados.length < e.amount ? 0.4 * (e.amount - evitados.length) : 0);
      } else if (e.status === "umbra") {
        const ganho = Math.min(e.amount, 3 + (state.modifiers.some((m) => m.type === "talent" && m.id === "olhos-na-escuridao") ? 1 : 0) - sombra);
        for (let k = 0; k < ganho; k++) {
          const atk = ataquesDaMao[sombra + k];
          v += atk !== undefined ? 0.5 * atk : 2;
        }
      } else if (e.status === "counter") v += 3 + (golpesQueChegam(content, state).length > 0 ? 2 : 0);
      else if (e.status === "bladeDance") v += 8;
      else if (e.status === "livingShadow") v += 10;
      else if (e.status === "sedeDeSangue") v += 3;
      else if (e.status === "openVeins") v += state.enemies.reduce((t, x) => t + (x.hp > 0 ? (x.statuses["bleed"] ?? 0) : 0), 0) + 2;
    }
    if (e.type === "damage") {
      // Cada golpe causa o Sangramento do alvo a mais.
      for (const i of alvos) v += (state.enemies[i]!.statuses["bleed"] ?? 0) * (e.hits ?? 1);
      if (e.onKillEnergy && alvoRef !== undefined && state.enemies[alvoRef]!.hp <= e.amount * (e.hits ?? 1)) v += 4 * e.onKillEnergy;
    }
    if (e.type === "bleedBurst") for (const i of alvos) v += state.enemies[i]!.statuses["bleed"] ?? 0;
  }
  if (def.type === "attack" && sombra > 0) {
    const meu = danoDaCarta(def).total;
    const melhores = ataquesDaMao.filter((d) => d > meu).length;
    // Dentro dos `sombra` maiores ataques: ganha o bônus; fora, roubaria a Sombra de um ataque melhor.
    if (melhores < sombra) v += 0.5 * meu;
    else v -= 0.5 * (ataquesDaMao[sombra - 1]! - meu) + 1;
  }
  void alive;
  return v;
}

// ---- Guerreiro: Fúria e Armadura ----
//
// Armadura: reduz cada golpe que chega (na ordem) e perde 1 por golpe; vale o dano a menos no próximo turno inimigo (simulado golpe a golpe)
// mais um resto (~0,4 por ponto) porque ela sobra para os turnos seguintes. Fúria: cada ponto vale ~2,5 de dano (o que ele rende ao ser gasto).
const PROPRIOS_DO_GUERREIRO = ["armadura", "furia", "peleDeFerro", "sangueFervendo", "inabalavel"];
const VALOR_DA_FURIA = 2.5;

/** Dano que a Armadura `a` corta de uma sequência de golpes (ela cai 1 por golpe). */
function cortadoPelaArmadura(a: number, golpes: number[]): number {
  let corta = 0;
  golpes.forEach((g, k) => { corta += Math.min(Math.max(a - k, 0), g); });
  return corta;
}

function valorDoGuerreiro(content: Content, state: CombatState, def: CardDef, alvoRef: number | undefined): number {
  if (!state.furia) return 0;
  const st = state.player.statuses;
  let v = 0;
  for (const e of efeitosPlanos(def)) {
    if (e.if && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    if (e.type === "applyStatus" && e.to === "self") {
      if (e.status === "armadura") {
        const a = st["armadura"] ?? 0;
        const ganho = Math.min(e.amount, 8 - a);
        const golpes = golpesQueChegam(content, state);
        v += cortadoPelaArmadura(a + ganho, golpes) - cortadoPelaArmadura(a, golpes) + 0.4 * ganho;
      } else if (e.status === "furia") v += Math.min(e.amount, 10 - (st["furia"] ?? 0)) * VALOR_DA_FURIA;
      else if (e.status === "peleDeFerro") v += 6;
      else if (e.status === "sangueFervendo") v += 8;
      else if (e.status === "inabalavel") v += 7;
    }
    if (e.type === "spendStatus") v -= (e.all ? st["furia"] ?? 0 : Math.min(e.amount ?? 0, st["furia"] ?? 0)) * VALOR_DA_FURIA;
    if (e.type === "damage" && e.perUltimoDano) v += e.perUltimoDano * ultimoDanoRecebido(state);
    if (e.type === "damage" && e.blockFromDamage) v += Math.min(e.amount, Math.max(0, danoPrevisto(content, state) - state.player.block));
  }
  return v;
}

function valorDaCarga(content: Content, state: CombatState): number {
  const ataques = (cartas: { id: string }[]) => cartas.filter((c) => content.cards[c.id]?.type === "attack").length;
  const restantes = ataques(state.hand) + ataques(state.drawPile) + ataques(state.discardPile) * 0.5;
  return Math.min(8, Math.max(1.5, restantes * 0.9));
}

/** Quantas cartas da mão ganham com o Combo (dano por Combo ou efeito "Combo N+"). */
function cartasQueUsamCombo(content: Content, hand: { id: string }[]): number {
  return hand.filter((c) => content.cards[c.id]?.effects.some((e) => (e.type === "damage" && !!e.perCombo) || e.if?.type === "combo")).length;
}

// ---------- Mecânicas próprias das classes: Elementos (Mago) e Marca (Elfa) ----------
//
// Como cada valor foi definido (em "pontos de dano", a mesma régua do resto do robô):
//  - Queimar n: causa n, n-1, n-2... no fim dos próximos turnos do inimigo (contamos 3 turnos) = n + (n-1) + (n-2).
//  - Gelado n: o inimigo causa n a menos por golpe, caindo 1 por turno (3 turnos) × golpes que ele dá por turno (0,5 se não ataca).
//  - Choque n: o próximo dano de carta que ele receber causa n a mais, uma vez só = n.
//  - Reação: o dano e o Vulnerável (2 pontos cada) que o dado da reação causa, × inimigos vivos se for em todos. Ela consome os dois
//    elementos, então aplicar o segundo elemento vale a reação (e só ~30% do valor do próprio elemento, que some).
//    Manter dois ao mesmo tempo: se não há outro elemento no alvo mas há na mão uma carta de elemento diferente que dá reação e a
//    energia paga as duas, soma 50% do valor da reação (a combinação está disponível).
//  - Marca n: não some; cada CARTA de ataque que atinge o alvo causa +1 por Marca (uma vez por carta). Cada ponto vale ~4 (os ataques que ainda vêm).
//    Gastar Marca (Detonar Marca) custa metade do valor das Marcas que somem; o +n da carta em alvo marcado também entra no dano.
//  - Mira n (Elfa): o próximo ataque gasta toda e causa +3 por ponto (valor 3 por ponto); jogar uma carta com Reter perde 1 de Mira no fim do turno.
const TURNOS_RESTANTES = 3;
const ELEMENTOS = ["burn", "chill", "shock"];
const VALOR_DA_MARCA = 4;
const VALOR_DA_MIRA = 3;

/** n + (n-1) + (n-2): o contador que cai 1 por turno, somado nos turnos restantes. */
function somaDecrescente(n: number): number {
  let v = 0;
  for (let k = 0; k < TURNOS_RESTANTES; k++) v += Math.max(0, n - k);
  return v;
}

/** Valor de ter `n` de um status de classe no alvo (os que o robô conhece); `golpes` = golpes do inimigo por turno, `ataques` = ataques que ainda dá para jogar. */
function valorDoStatusDeClasse(status: string, n: number, golpes: number, ataques: number): number | null {
  if (status === "burn") return somaDecrescente(n);
  if (status === "chill") return somaDecrescente(n) * golpes;
  if (status === "shock") return n;
  if (status === "stunned") return n; // (o valor real vem de `valorDeAplicarNoInimigo`: o dano que o inimigo deixa de causar)
  if (status === "mark") return VALOR_DA_MARCA * Math.min(n, 10) * Math.min(1, 0.5 + ataques * 0.25);
  // Sangramento n: cada golpe que vem custa n (os da mão agora: ~2 por ataque) e o contador cai 1 por turno (~3 golpes por turno depois).
  if (status === "bleed") return n * Math.min(ataques * 2, 8) + 0.6 * 3 * ((n - 1) * n) / 2;
  return null;
}

/** Ressonância (Maga): cada ponto vale ~2,5 (as cartas "Ressonância X" rendem de 3 a 4 por ponto gasto). */
const VALOR_DA_RESSONANCIA = 2.5;
const RESSONANCIA_DA_REACAO = 3;
/** Gelado que congela: 6 (chefe: 10). */
const CONGELA_COMUM = 5;
const CONGELA_CHEFE = 9;

/**
 * Valor da reação entre dois elementos (0 se não existe): o dano e o Vulnerável do dado, mais os contadores consumidos (`soma`) nas
 * reações proporcionais, mais a Ressonância que a reação dá à Maga.
 */
function valorDaReacao(content: Content, a: string, b: string, vivos: number, soma = 0, ressonancia = false): number {
  const r = Object.values(content.reactions).find((x) => x.elements.includes(a) && x.elements.includes(b));
  if (!r) return 0;
  let v = ressonancia ? RESSONANCIA_DA_REACAO * VALOR_DA_RESSONANCIA : 0;
  for (const e of r.effects) {
    if (e.type === "damage") v += (e.amount + (r.somaContadores ? soma : 0)) * (r.target === "allEnemies" ? vivos : 1);
    else if (e.type === "applyStatus") v += e.amount * 2;
  }
  return v;
}

const ataquesNaMao = (content: Content, cartas: { id: string }[]) => cartas.filter((c) => content.cards[c.id]?.type === "attack").length;

/** Golpes que o inimigo `i` dá no próximo turno (0,5 se ele não ataca, para o Gelado ainda valer algo). */
function golpesDoInimigo(content: Content, state: CombatState, i: number): number {
  const intent = getIntent(content, state, i);
  return intent.damage > 0 ? intent.hits : 0.5;
}

/**
 * Valor de aplicar `n` de `status` no inimigo `i` (Queimar, Gelado, Choque e Marca), contando a reação que isso dispara ou deixa
 * pronta. `maisUma`: energia que sobra depois desta carta e as outras cartas da mão (para a reação disponível).
 */
function valorDeAplicarNoInimigo(
  content: Content, state: CombatState, status: string, n: number, i: number, maisUma: { energia: number; mao: CardDef[] },
): number {
  const inimigo = state.enemies[i]!;
  if (status === "stunned") {
    // Atordoar tira o próximo turno do inimigo: vale o dano que ele causaria (chefes são imunes).
    if (state.kind === "boss") return 0;
    const it = getIntent(content, state, i);
    return it.damage * it.hits + 3;
  }
  if (status === "rooted") {
    // Enraizamento: cada ponto corta pela metade um ataque (o próximo, se ele já anunciou um; os outros, quando vierem: ~60%).
    const it = getIntent(content, state, i);
    const porAtaque = it.damage > 0 ? it.damage * it.hits * 0.5 : danoDoInimigo(content, inimigo.defId).dano * 0.5;
    return porAtaque * (it.damage > 0 ? 1 : 0.6) + Math.max(0, Math.min(n, 3) - 1) * porAtaque * 0.6;
  }
  const ataques = Math.max(1, ataquesNaMao(content, state.hand));
  const proprio = valorDoStatusDeClasse(status, n, golpesDoInimigo(content, state, i), ataques);
  if (proprio === null) return n * 3;
  if (!ELEMENTOS.includes(status)) return proprio;
  const vivos = state.enemies.filter((e) => e.hp > 0).length;
  const tem = inimigo.statuses[status] ?? 0;
  const res = state.ressonancia === true;
  // Congelado: Gelado suficiente, sem outro elemento no alvo, cancela a próxima ação (e zera o Gelado).
  if (status === "chill") {
    const limite = state.kind === "boss" ? CONGELA_CHEFE : CONGELA_COMUM;
    const semOutro = (inimigo.statuses["burn"] ?? 0) === 0 && (inimigo.statuses["shock"] ?? 0) === 0;
    if (semOutro && tem + n >= limite && (inimigo.statuses["frozen"] ?? 0) === 0) {
      const it = getIntent(content, state, i);
      return it.damage * it.hits + 3 + 0.3 * proprio;
    }
  }
  const outro = ELEMENTOS.find((id) => id !== status && (inimigo.statuses[id] ?? 0) > 0 && valorDaReacao(content, status, id, vivos) > 0);
  if (outro) {
    // Reação já: os dois elementos se consomem (e os contadores entram no dano). Se a mão ainda tem carta que soma ao que já está
    // no alvo e a energia paga, esperar rende mais: a reação é proporcional.
    const soma = tem + n + (inimigo.statuses[outro] ?? 0);
    let v = valorDaReacao(content, status, outro, vivos, soma, res) + 0.3 * proprio;
    const mais = maisUma.mao.some((c) => c.cost <= maisUma.energia && c.effects.some((e) => e.type === "applyStatus" && (e.status === status || e.status === outro) && e.to !== "self" && (e.amount ?? 0) > 0));
    if (mais && res) v *= 0.55;
    return v;
  }
  // Reação deixada pronta: outra carta da mão aplica um elemento diferente e a energia paga as duas.
  let melhor = 0;
  for (const c of maisUma.mao) {
    if (c.cost > maisUma.energia) continue;
    for (const e of c.effects) {
      if (e.type !== "applyStatus" || !ELEMENTOS.includes(e.status) || e.status === status) continue;
      melhor = Math.max(melhor, valorDaReacao(content, status, e.status, vivos, tem + n + e.amount, res));
    }
  }
  return proprio + 0.5 * melhor;
}

// ---------- Fases da Lua (Bruxa Astral) ----------
//
// Avançar a fase vale a diferença entre o que a mão ainda rende na fase nova e o que rende na fase de agora, mais o que a fase
// em que o turno termina rende (Minguante: 5 de bloqueio que ainda faria falta; Crescente: o turno seguinte começa na Cheia).
// O que a mão rende numa fase: o +3 de dano da Cheia em cada golpe de ataque e os efeitos de carta que só valem nela.

/** A condição de fase do efeito vale na fase `fase`? (sem condição de fase, vale sempre; o Eclipse Total liga as três) */
function valeNaFase(c: { type: string; fase?: string; not?: boolean } | undefined, fase: number, eclipse = false): boolean {
  if (!c || c.type !== "fase") return true;
  const bate = eclipse || FASE_POR_NOME[c.fase as keyof typeof FASE_POR_NOME] === fase;
  return bate !== (c.not === true);
}

/** Quanto a carta rende a mais por causa da fase `fase` (só o que muda com a fase). */
function ganhoDaCartaNaFase(content: Content, def: CardDef, fase: number, vivos: number, eclipse = false): number {
  let v = 0;
  for (const e of def.effects) {
    const todos = def.target === "allEnemies" ? vivos : 1;
    if (e.type === "damage") {
      if (fase === CHEIA || eclipse) v += DANO_DA_CHEIA * (e.hits ?? 1) * todos * (valeNaFase(e.if, fase, eclipse) ? 1 : 0);
      if (e.bonus?.if.type === "fase" && valeNaFase(e.bonus.if, fase, eclipse)) v += e.bonus.amount * (e.hits ?? 1) * todos;
    }
    if (e.if?.type !== "fase" || !valeNaFase(e.if, fase, eclipse) || (e.if.not === true)) continue;
    if (e.type === "damage") v += e.amount * (e.hits ?? 1) * todos;
    else if (e.type === "block") v += e.amount;
    else if (e.type === "draw") v += e.amount * 3;
    else if (e.type === "applyStatus") v += e.amount * 2.5 * todos;
  }
  return v;
}

/** O que a fase `fase` rende neste turno: nas cartas da mão (menos a que está sendo jogada) e no que acontece ao encerrar o turno. */
function valorDaFaseNoTurno(content: Content, state: CombatState, fase: number, jogada: number, incoming: number): number {
  const eclipse = (state.player.statuses["eclipseTotal"] ?? 0) > 0;
  const vivos = state.enemies.filter((e) => e.hp > 0).length;
  const maoRestante = state.hand.filter((_, i) => i !== jogada).map((c) => content.cards[c.id]!);
  let v = maoRestante.reduce((t, d) => t + ganhoDaCartaNaFase(content, d, fase, vivos, eclipse), 0);
  if (fase === MINGUANTE || eclipse) v += Math.min(5, Math.max(0, incoming - state.player.block));
  if (fase === CRESCENTE && !eclipse) v += 2; // a Crescente vira Cheia no próximo turno
  return v;
}

/** Valor de avançar a fase `passos` vezes agora (a carta `jogada` sai da mão): a mudança do que a fase rende, mais os ganchos. */
function valorDeAvancar(content: Content, state: CombatState, passos: number, jogada: number, incoming: number): number {
  if (state.fase === null) return 0;
  const vivos = state.enemies.filter((e) => e.hp > 0).length;
  const st = state.player.statuses;
  let fase = state.fase, v = 0;
  for (let i = 0; i < passos; i++) {
    const antes = fase;
    fase = proximaFase(fase);
    v += (st["lunarTide"] ?? 0) * 2 * 0.9;
    if ((st["swiftOrbit"] ?? 0) > 0 && !state.turnUsed.includes("swiftOrbit") && i === 0) v += 3;
    if (fase === CHEIA) v += (st["cosmosMaster"] ?? 0) * 6 * vivos;
    void antes;
  }
  return v + valorDaFaseNoTurno(content, state, fase, jogada, incoming) - valorDaFaseNoTurno(content, state, state.fase, jogada, incoming);
}

// ---------- Defesa ----------
//
// Em luta: bloquear vale 1 ponto por ponto de dano que ainda seria recebido (as intenções que o jogador vê), até o total das
// intenções; acima disso vale 0. Se o dano previsto é letal, bloquear tem prioridade sobre atacar.
// Em recompensa: bloqueio útil por turno = min(bloqueio da carta, dano médio por turno dos inimigos do ato). Esse dano médio pesa
// os combates comuns 1, os elites 2 e o chefe 3 (do chefe, a última fase, com a Força que ele ganha).

export interface DanoDoAto {
  /** Dano médio por turno: dos combates comuns, dos elites, do chefe (última fase) e a média ponderada 1:2:3. */
  comum: number;
  elite: number;
  chefe: number;
  ponderado: number;
  /** Golpes por turno (média ponderada do mesmo jeito): para o valor do Gelado. */
  golpes: number;
}

/** Dano e golpes médios por turno de um inimigo (o ciclo ou as opções ponderadas; só a última fase; a Força que ele ganha conta no dano). */
export function danoDoInimigo(content: Content, id: string): { dano: number; golpes: number } {
  const def = content.enemies[id]!;
  const comportamento = def.phases?.length ? def.phases[def.phases.length - 1]!.behavior : def.behavior;
  const acao = (a: string) => def.actions.find((x) => x.id === a)!;
  const forca = def.actions.flatMap((a) => a.effects).reduce((t, e) => t + (e.type === "applyStatus" && e.status === "strength" && e.to === "self" ? e.amount : 0), 0);
  const lista = comportamento.type === "cycle"
    ? comportamento.order.map((a) => ({ a: acao(a), peso: 1 / comportamento.order.length }))
    : comportamento.options.map((o) => ({ a: acao(o.action), peso: o.weight / comportamento.options.reduce((t, x) => t + x.weight, 0) }));
  let dano = 0, golpes = 0;
  for (const { a, peso } of lista) {
    for (const e of a.effects) if (e.type === "damage") { const h = e.hits ?? 1; dano += peso * h * (e.amount + forca); golpes += peso * h; }
  }
  return { dano, golpes };
}

const cacheDoAto = new WeakMap<Content, Map<number, DanoDoAto>>();

/** Dano médio por turno dos inimigos de um ato (1 = ato 1), como o robô o usa para valorar bloqueio. */
export function danoMedioDoAto(content: Content, ato = 1): DanoDoAto {
  const guardado = cacheDoAto.get(content)?.get(ato);
  if (guardado) return guardado;
  const cfg = content.acts[ato - 1]!;
  const doEncontro = (enc: string) => content.encounters[enc]!.enemies.reduce((t, id) => {
    const d = danoDoInimigo(content, id);
    return { dano: t.dano + d.dano, golpes: t.golpes + d.golpes };
  }, { dano: 0, golpes: 0 });
  const media = (ids: string[]) => {
    const v = ids.map(doEncontro);
    return { dano: v.reduce((t, x) => t + x.dano, 0) / v.length, golpes: v.reduce((t, x) => t + x.golpes, 0) / v.length };
  };
  const comum = media([...cfg.easy, ...cfg.hard]), elite = media(cfg.elites), chefe = doEncontro(cfg.boss);
  const r: DanoDoAto = {
    comum: comum.dano, elite: elite.dano, chefe: chefe.dano,
    ponderado: (comum.dano + 2 * elite.dano + 3 * chefe.dano) / 6,
    golpes: (comum.golpes + 2 * elite.golpes + 3 * chefe.golpes) / 6,
  };
  if (!cacheDoAto.has(content)) cacheDoAto.set(content, new Map());
  cacheDoAto.get(content)!.set(ato, r);
  return r;
}

/** Bloqueio que a carta daria agora (soma dos efeitos de bloqueio que valem). */
function bloqueioDaCarta(content: Content, state: CombatState, def: CardDef, alvoRef?: number): number {
  const block = state.player.block;
  let gain = 0;
  for (const e of def.effects) {
    if (e.type !== "block") continue;
    if (e.if && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    gain += e.per === "ally" ? e.amount * Math.max(1, aliadosVivos(state).length)
      : e.per === "hand" ? e.amount * state.hand.length : e.per === "block" ? e.amount * block
      : e.per === "armor" ? e.amount * (state.player.statuses["armadura"] ?? 0)
      : e.per === "retained" ? e.amount * state.hand.filter((c) => content.cards[c.id]?.keywords?.includes("retain")).length : e.amount;
  }
  return gain;
}

/** Dano que as intenções visíveis causariam agora no jogador (soma de dano × golpes). */
function danoPrevisto(content: Content, state: CombatState): number {
  return state.enemies.reduce((sum, e, i) => {
    if (e.hp <= 0) return sum;
    const intent = getIntent(content, state, i);
    return intent.alvo === "aliado" ? sum : sum + intent.damage * intent.hits; // o aliado com Provocação leva o golpe no lugar do herói
  }, 0);
}

function cardValue(content: Content, state: CombatState, action: Action): number {
  if (action.type !== "playCard") return 0;
  const def = content.cards[state.hand[action.handIndex]!.id]!;
  const alive = state.enemies.filter((e) => e.hp > 0).length;
  const incoming = state.enemies
    .reduce((sum, e, i) => {
      if (e.hp <= 0) return sum;
      const intent = getIntent(content, state, i);
      return intent.alvo === "aliado" ? sum : sum + intent.damage * intent.hits;
    }, 0);
  let blocoContado = false;
  const marcaContada = new Set<number>();
  let miraContada = false;
  const alvoRef = (action as { targetIndex?: number }).targetIndex;
  const viva = (i: number) => state.enemies[i]!.hp > 0;
  const inimigosAtingidos = def.target === "allEnemies" ? state.enemies.flatMap((_, i) => (viva(i) ? [i] : [])) : alvoRef !== undefined ? [alvoRef] : [];
  const carta = state.hand[action.handIndex]!;
  const outrasNaMao = state.hand.filter((c) => c.uid !== carta.uid).map((c) => content.cards[c.id]!);
  const maisUma = { energia: state.player.energy - cardCost(content, state, carta), mao: outrasNaMao };

  let score = 0;
  const block = state.player.block;
  for (const e of efeitosPlanos(def)) {
    // Efeito condicional que ainda não vale (Combo N+, alvo com Marca...) não conta.
    if (e.if?.type === "ambush" ? !(def.type === "attack" && (state.player.statuses["umbra"] ?? 0) > 0) : e.if && !evalCondition(content, state, e.if, "player", alvoRef)) continue;
    if (e.type === "gainCombo") score += e.amount * (1.5 + Math.min(3, cartasQueUsamCombo(content, state.hand) * 0.8));
    if (e.type === "doubleStatus" && e.status === "arcaneCharge") score += (state.player.statuses["arcaneCharge"] ?? 0) * valorDaCarga(content, state);
    if (e.type === "removeStatus" && e.statuses.includes("arcaneCharge") && e.to !== "target") {
      score -= (state.player.statuses["arcaneCharge"] ?? 0) * valorDaCarga(content, state) * 0.6; // gastar a Carga tem custo
    }
    if (e.type === "damage") {
      const porCarta = (e.perCombo ?? 0) * state.combo + (e.perCardPlayed ?? 0) * Math.min(state.stats.cardsThisTurn + 1, e.perCardPlayedMax ?? Infinity);
      const carga = e.scaleSelfStatus ? e.scaleSelfStatus.mult * (state.player.statuses[e.scaleSelfStatus.status] ?? 0) : 0;
      const base = e.amount + porCarta + carga + (e.perUltimoDano ?? 0) * ultimoDanoRecebido(state) + (e.raw || !faseAtiva(state, CHEIA) ? 0 : DANO_DA_CHEIA) + (e.scaleBlock ? block * e.scaleBlock : 0) + (e.bonus ? (alvoRef !== undefined ? (evalCondition(content, state, e.bonus.if, "player", alvoRef) ? e.bonus.amount : 0) : e.bonus.amount / 2) : 0);
      score += base * (e.hits ?? 1) * (def.target === "allEnemies" ? alive : 1) + (e.others ? base * e.others * (alive - 1) : 0);
      // Alvo marcado: o primeiro golpe da carta causa +1 por Marca (uma vez por carta); alvo com Choque: o primeiro dano causa +Choque.
      for (const i of inimigosAtingidos) {
        if (!marcaContada.has(i)) { marcaContada.add(i); score += state.enemies[i]!.statuses["mark"] ?? 0; }
        if (!e.raw) score += state.enemies[i]!.statuses["shock"] ?? 0;
      }
      // Mira (Elfa): o primeiro golpe da carta gasta toda a Mira (+3 por ponto).
      if (state.mira && !miraContada && e.raw !== true) { miraContada = true; score += (state.player.statuses["mira"] ?? 0) * 5; }
    }
    if (e.type === "block" && !blocoContado) {
      // 1 ponto por ponto de dano que ainda seria recebido, até o total das intenções; acima disso, 0.
      blocoContado = true;
      score += Math.min(bloqueioDaCarta(content, state, def, alvoRef), Math.max(0, incoming - block));
    }
    if (e.type === "advancePhase") score += valorDeAvancar(content, state, e.times ?? 1, action.handIndex, incoming);
    if (e.type === "draw") score += e.amount * 3;
    if (e.type === "gainEnergy") score += e.amount * 4;
    if (e.type === "applyStatus" && e.status === "arcaneCharge" && e.to === "self") score += e.amount * valorDaCarga(content, state);
    else if (e.type === "applyStatus") {
      const alvos = e.to === "self" ? []
        : e.to === "allEnemies" ? state.enemies.flatMap((_, i) => (viva(i) ? [i] : []))
        : e.to === "otherEnemies" ? state.enemies.flatMap((_, i) => (viva(i) && i !== alvoRef ? [i] : []))
        : e.to === "randomEnemy" ? state.enemies.flatMap((_, i) => (viva(i) ? [i] : [])).slice(0, 1)
        : inimigosAtingidos;
      if (PROPRIOS_DO_ASSASSINO.includes(e.status) || (state.furia && PROPRIOS_DO_GUERREIRO.includes(e.status) && e.to === "self")) score += 0; // vale em `valorDoAssassino` e `valorDoGuerreiro`
      else if (e.status === "resonance" && e.to === "self") score += e.amount * VALOR_DA_RESSONANCIA;
      else if (e.to === "self" || alvos.length === 0) score += e.amount * 3;
      else for (const i of alvos) score += valorDeAplicarNoInimigo(content, state, e.status, e.amount, i, maisUma);
    }
    if (e.type === "spendStatus" && e.status === "resonance") score -= (e.amount ?? 0) * VALOR_DA_RESSONANCIA * 0.6; // gastar Ressonância custa (o bônus já entrou acima)
    if (e.type === "doubleStatus" && e.status === "chill" && alvoRef !== undefined) {
      const tem = state.enemies[alvoRef]!.statuses["chill"] ?? 0;
      if (tem > 0) score += valorDeAplicarNoInimigo(content, state, "chill", tem, alvoRef, maisUma);
    }
    else if (e.type === "doubleStatus" && e.status !== "arcaneCharge" && alvoRef !== undefined) {
      const tem = state.enemies[alvoRef]!.statuses[e.status] ?? 0;
      const v = (n: number) => valorDoStatusDeClasse(e.status, n, golpesDoInimigo(content, state, alvoRef), Math.max(1, ataquesNaMao(content, state.hand))) ?? n * 3;
      score += v(tem * 2) - v(tem);
    }
    if (e.type === "removeStatus" && e.to === "target" && alvoRef !== undefined) {
      // Gastar o que está no alvo (Combustão, Detonar Marca) custa metade do que aquilo ainda valia.
      for (const id of e.statuses) {
        score -= 0.5 * (valorDoStatusDeClasse(id, state.enemies[alvoRef]!.statuses[id] ?? 0, golpesDoInimigo(content, state, alvoRef), Math.max(1, ataquesNaMao(content, state.hand))) ?? 0);
      }
    }
    if (e.type === "damage" && e.scaleTargetStatus && def.target === "enemy") {
      const stacks = state.enemies[(action as { targetIndex?: number }).targetIndex ?? 0]?.statuses[e.scaleTargetStatus.status] ?? 0;
      score += stacks * e.scaleTargetStatus.mult;
    }
    if (e.type === "loseHp") score -= e.amount * 1.5;
  }
  score += valorAlquimista(content, state, def, alvoRef, alive);
  score += valorDeAliados(content, state, def, alvoRef, alive);
  score += valorDoNecromante(content, state, def, (action as { sacrificeUid?: number }).sacrificeUid, alvoRef, alive);
  score += valorDoGuerreiro(content, state, def, alvoRef);
  if (state.player.statuses["umbra"] !== undefined || def.id.startsWith("as-") || state.relics.includes("capa-da-meia-noite")) {
    score += valorDoAssassino(content, state, def, action.handIndex, alvoRef, alive);
  }
  // Mira (Elfa): jogar uma carta com Reter abre mão de 1 de Mira no fim do turno.
  if (state.mira && def.keywords?.includes("retain")) score -= VALOR_DA_MIRA;
  // Poderes rendem a luta toda: valem mais quanto mais cedo na luta.
  if (def.type === "power") score += 4 + 2 * Math.max(0, 5 - state.turn);
  return score / (cardCost(content, state, state.hand[action.handIndex]!) + 1);
}

/** Valor de 1 ponto de Carga Arcana na hora de escolher recompensa. */
const VALOR_ESTATICO_DA_CARGA = 6;

/**
 * Valor de uma carta sem olhar o combate (para escolher entre as ofertas de recompensa): dano, bloqueio, compra, energia,
 * Combo e Carga contam; poderes valem a luta toda. Dividido pelo custo (+1).
 */
export function staticCardValue(def: CardDef, andar = 6, contexto?: { content: Content; deck: string[]; ato?: number }): number {
  let v = 0;
  const defesa = contexto ? danoMedioDoAto(contexto.content, contexto.ato ?? 1) : null;
  // Elementos: valor de cada um + a reação que a carta forma sozinha (2 elementos) ou com o que o baralho já tem.
  const elementosDaCarta = new Set(def.effects.flatMap((e) => (e.type === "applyStatus" && ELEMENTOS.includes(e.status) ? [e.status] : [])));
  if (contexto && elementosDaCarta.size > 0) {
    const reacoes = Object.values(contexto.content.reactions);
    const media = reacoes.length ? reacoes.reduce((t, r) => t + valorDaReacao(contexto.content, r.elements[0], r.elements[1], 2, 6), 0) / reacoes.length : 0;
    const noBaralho = new Set(contexto.deck.flatMap((id) => (contexto.content.cards[id]?.effects ?? []).flatMap((e) => (e.type === "applyStatus" && ELEMENTOS.includes(e.status) ? [e.status] : []))));
    const outrosNoBaralho = [...noBaralho].some((x) => !elementosDaCarta.has(x));
    if (elementosDaCarta.size >= 2) v += media; // a própria carta forma a reação
    else v += media * (outrosNoBaralho ? 0.6 : 0.2); // um elemento só: vale mais se o baralho já tem outro para reagir
  }
  for (const e of efeitosPlanos(def)) {
    if (e.type === "damage") {
      v += (e.amount + (e.perAlly ?? 0) * 2.2 + (e.perAllyAttack ?? 0) * 7 + (e.perCombo ?? 0) * 3 + (e.perCardPlayed ?? 0) * 4 + (e.scaleSelfStatus ? e.scaleSelfStatus.mult * 4 : 0) + (e.scaleTargetStatus ? e.scaleTargetStatus.mult * 4 : 0) + (e.bonus ? e.bonus.amount * (e.bonus.if.type === "hasStatus" && e.bonus.if.status === "resonance" ? 0.85 : 0.5) : 0))
        * (e.hits ?? 1) * (def.target === "allEnemies" ? 2 : 1) * (e.if ? 0.7 : 1);
    } else if (e.type === "block") {
      // Bloqueio útil por turno contra o dano médio por turno dos inimigos do ato (elites e chefe com peso maior).
      v += (defesa ? Math.min(e.amount, defesa.ponderado) : e.amount * 0.8) * (e.if ? 0.7 : 1);
    }
    else if (e.type === "draw") v += e.amount * 4 * (e.if ? 0.6 : 1);
    else if (e.type === "advancePhase") v += 4 * (e.times ?? 1); // dá controle do tempo: leva à Cheia antes dos golpes fortes
    else if (e.type === "applyStatus" && e.status === "stunned") v += 10; // tira o turno de um inimigo
    else if (e.type === "gainEnergy") v += e.amount * 5;
    else if (e.type === "gainCombo") v += e.amount * 2.5;
    // Carga Arcana: cada ponto soma +1 de dano em cada ataque do resto da luta (~8 ataques por luta).
    else if (e.type === "applyStatus" && e.status === "arcaneCharge" && e.to === "self") v += e.amount * VALOR_ESTATICO_DA_CARGA * (e.if ? 0.7 : 1);
    else if (e.type === "doubleStatus" && e.status === "arcaneCharge") v += 3 * VALOR_ESTATICO_DA_CARGA;
    else if (e.type === "removeStatus" && e.statuses.includes("arcaneCharge") && e.to !== "target") v -= VALOR_ESTATICO_DA_CARGA / 2;
    // Mitigação: Fraco nos inimigos tira 25% do dano deles; remover Vulnerável de si evita +50% de dano nos turnos em que ele pesa (~30%).
    else if (defesa && e.type === "applyStatus" && e.status === "rooted" && e.to !== "self") {
      v += 0.3 * defesa.ponderado * Math.min(e.amount, 3) * (def.target === "allEnemies" ? 1.8 : 1); // cada ponto corta um ataque pela metade
    }
    else if (defesa && e.type === "applyStatus" && e.status === "weak" && e.to !== "self") {
      v += 0.25 * defesa.ponderado * Math.min(e.amount, 2) * (e.to === "allEnemies" || e.to === "otherEnemies" ? 1.8 : 1) * (e.if ? 0.6 : 1);
    } else if (defesa && e.type === "removeStatus" && e.to !== "target" && e.statuses.includes("vulnerable")) {
      v += 0.15 * defesa.ponderado;
    }
    else if (e.type === "applyStatus" && e.to !== "self" && valorDoStatusDeClasse(e.status, e.amount, defesa?.golpes ?? 1.2, 3) !== null) {
      // Queimar, Gelado, Choque e Marca: ver a explicação acima (contando 3 turnos, 1,2 golpe por turno e 3 ataques).
      const todos = e.to === "allEnemies" || e.to === "otherEnemies" ? 1.8 : 1;
      v += valorDoStatusDeClasse(e.status, e.amount, defesa?.golpes ?? 1.2, 3)! * 0.9 * todos * (e.if ? 0.6 : 1);
    }
    else if (e.type === "applyStatus" && e.to === "self" && e.status === "resonance") v += e.amount * 3.5; // cada ponto rende o bônus das cartas "Ressonância X" (~7 por 2 pontos)
    else if (e.type === "applyStatus" && e.to === "self" && e.status === "mira") v += e.amount * 5; // cada ponto de Mira vira +5 de dano no próximo ataque
    else if (e.type === "applyStatus" && e.to === "self" && e.status === "dodge") v += e.amount * (defesa ? Math.max(3, defesa.ponderado / Math.max(1, defesa.golpes)) : 6) * 0.8 + 1.5 * e.amount;
    else if (e.type === "applyStatus" && e.to === "self" && e.status === "umbra") v += e.amount * 3.5;
    else if (e.type === "applyStatus" && e.to === "self" && e.status === "armadura") v += e.amount * 4.5;
    else if (e.type === "applyStatus" && e.to === "self" && e.status === "furia") v += e.amount * VALOR_DA_FURIA;
    else if (e.type === "applyStatus" && e.to === "self" && PROPRIOS_DO_GUERREIRO.includes(e.status)) v += 7;
    else if (e.type === "spendStatus") v -= 1;
    else if (e.type === "applyStatus" && e.to === "self" && PROPRIOS_DO_ASSASSINO.includes(e.status)) v += e.amount * 1.5;
    else if (e.type === "bleedBurst") v += 8;
    else if (e.type === "doubleStatus") v += 8; // dobra ~4 de Gelado/Queimar/Choque que o alvo já tem
    else if (e.type === "removeStatus" && e.to === "target") v -= 1;
    else if (e.type === "applyStatus") v += e.amount * (e.to === "self" ? 3 : 2.5) * (e.if ? 0.6 : 1);
    else if (e.type === "heal") v += 6;
    else if (e.type === "loseHp") v -= e.amount * 1.5;
    else if (e.type === "summonAlly") {
      const ad = contexto?.content.allies[e.ally];
      if (ad) v += ((ad.attack + 1.5) * 4 + (ad.maxHp + (e.hp ?? 0)) * 0.25 + (ad.thorns ?? 0) * 2 + (ad.taunt ? 10 : 0)) * (e.count ?? 1);
      else v += 14 * (e.count ?? 1);
    }
    else if (e.type === "buffAllies") v += 8 + e.attack * 3;
    else if (e.type === "growAllies") v += e.all ? 9 : 4;
    else if (e.type === "healAllies") v += e.amount * 0.9;
    else if (e.type === "alliesAttack") v += 7;
  }
  // Poder: vale mais quanto mais cedo na run (andar 1 de 12 rende o dobro do andar 12).
  if (def.type === "power") v += 8 + Math.max(0, 12 - andar) * 0.8;
  if (def.keywords?.includes("retain") && def.character === "elfa") v += 3; // cada carta retida vira 1 de Mira (+5 de dano) no fim do turno
  if (def.keywords?.includes("exhaust")) v *= 0.8;
  return v / (def.cost + 1);
}

/** Qual das cartas oferecidas levar (ou null para pular): a de maior valor, se for boa o bastante. */
export function chooseRewardCard(content: Content, offered: string[], andar = 6, deck: string[] = [], ato = 1): number | null {
  let best: number | null = null;
  let bestValue = 3; // abaixo disso, vale mais pular
  offered.forEach((id, i) => {
    const v = staticCardValue(content.cards[id]!, andar, { content, deck, ato });
    if (v > bestValue) { best = i; bestValue = v; }
  });
  return best;
}

/** Poção que vale usar agora: vida baixa ou luta pesada (elite/chefe). Uma por vez, a mais útil primeiro. */
function choosePotion(content: Content, state: CombatState, actions: Action[]): Action | null {
  const hurt = state.player.hp < state.player.maxHp * 0.5;
  const heavy = state.enemies.reduce((sum, e) => sum + e.maxHp, 0) >= 48;
  if (!hurt && !heavy) return null;
  const fits = (a: Action) => {
    if (a.type !== "usePotion") return false;
    const target = content.potions[state.potions[a.slot]!]!.target;
    // Poções de dano só no inimigo mais fraco entre os vivos (o primeiro alvo legal).
    return target !== "enemy" || a.targetIndex === state.enemies.findIndex((e) => e.hp > 0);
  };
  return actions.find((a) => fits(a) && (hurt || state.turn >= 2)) ?? null;
}

/** Descarte pedido pelo jogo: some primeiro o que não presta (maldição, estado), senão a carta de menor valor. */
export function chooseDiscard(content: Content, state: CombatState): Action {
  let best = 0;
  let bestScore = Infinity;
  state.hand.forEach((card, handIndex) => {
    const def = content.cards[card.id]!;
    const dead = def.type === "curse" || def.type === "status" || def.keywords?.includes("unplayable");
    const score = dead ? -1000 : cardValue(content, state, { type: "playCard", handIndex, targetIndex: 0 });
    if (score < bestScore) { best = handIndex; bestScore = score; }
  });
  return { type: "discard", handIndex: best };
}

/** O inimigo (vivo, não invocado) tem ação que invoca outros. */
function invocador(content: Content, e: CombatEnemy): boolean {
  if (e.hp <= 0 || e.summoned) return false;
  return content.enemies[e.defId]?.actions.some((a) => a.effects.some((x) => x.type === "summon")) ?? false;
}

export function chooseAction(content: Content, state: CombatState): Action {
  if (state.pending) return chooseDiscard(content, state);
  const actions = legalActions(content, state);
  const potion = choosePotion(content, state, actions);
  if (potion) return potion;
  let best: Action = { type: "endTurn" };
  let bestScore = 0;
  // Dano previsto letal: bloquear vem antes de atacar (a carta que mais bloqueia; empate: a mais barata). Só quando o bloqueio
  // que a energia paga consegue evitar a morte: se ela é inevitável, vale mais atacar.
  if (danoPrevisto(content, state) - state.player.block >= state.player.hp) {
    const blocos = actions.flatMap((a) => {
      if (a.type !== "playCard") return [];
      const carta = state.hand[a.handIndex]!;
      return [{ a, ganho: bloqueioDaCarta(content, state, content.cards[carta.id]!, a.targetIndex), custo: cardCost(content, state, carta), uid: carta.uid }];
    }).filter((x) => x.ganho > 0);
    // O máximo de bloqueio que a energia paga (cartas de maior bloqueio por energia primeiro; uma vez cada carta).
    let energia = state.player.energy, total = state.player.block;
    for (const x of [...blocos].sort((p, q) => q.ganho / (q.custo + 0.5) - p.ganho / (p.custo + 0.5))) {
      if (x.custo <= energia) { energia -= x.custo; total += x.ganho; }
    }
    if (blocos.length && danoPrevisto(content, state) - total < state.player.hp) {
      const melhor = blocos.reduce((m, x) => (x.ganho > m.ganho || (x.ganho === m.ganho && x.custo < m.custo) ? x : m));
      return melhor.a;
    }
  }
  for (const a of actions) {
    if (a.type !== "playCard") continue;
    // Entre alvos, prefere o inimigo com menos vida (desempate pela ordem).
    // Luta que se arrasta: quem invoca vem primeiro. Matar só os servos não adianta, ele chama mais (Senhor da Cripta).
    // Só depois do turno 12: nas lutas normais, matar os servos primeiro é melhor (focar sempre custou vitórias).
    const alvo = a.targetIndex === undefined ? undefined : state.enemies[a.targetIndex]!;
    const targetBonus = !alvo ? 0 : (state.turn > 12 && invocador(content, alvo) ? 1000 : 0) + 1 / (1 + alvo.hp);
    const score = cardValue(content, state, a) + targetBonus;
    if (score > bestScore) { best = a; bestScore = score; }
  }
  return best;
}

export interface BotResult {
  result: "won" | "lost";
  turns: number;
  hp: number;
  state: CombatState;
  events: CombatEvent[];
}

export function runBotCombat(content: Content, opts: CombatOptions, maxTurns = 100): BotResult {
  const first = createCombat(content, opts);
  let state = first.state;
  const events = [...first.events];
  let guard = 0;
  while (state.phase === "player") {
    if (state.turn > maxTurns || ++guard > maxTurns * 30) throw new Error("Combate não terminou");
    const step = applyAction(content, state, chooseAction(content, state));
    state = step.state;
    events.push(...step.events);
  }
  return { result: state.phase as "won" | "lost", turns: state.turn, hp: state.player.hp, state, events };
}

export interface BotRunResult {
  run: RunState;
  /** Combates vencidos. */
  fights: number;
}

function hpRatio(run: RunState): number {
  return run.hp / run.maxHp;
}

/**
 * Joga uma run inteira. Política simples: fogueira se a vida está baixa (senão melhora uma carta),
 * elite só com vida alta, leva a 1ª carta oferecida enquanto o baralho tem menos de 18 cartas.
 */
export function runBotRun(
  content: Content, seed: number, character = "guerreiro", maxSteps = 800, runOpts: Partial<RunOptions> = {},
): BotRunResult {
  let run = createRun(content, { seed, character, ...runOpts });
  for (let step = 0; step < maxSteps && run.phase !== "won" && run.phase !== "dead"; step++) run = botStep(content, run);
  return { run, fights: run.fights };
}

/** Um passo da política do robô: uma decisão na fase atual da run (ou uma luta inteira). */
export function botStepAntigo(content: Content, start: RunState): RunState {
  let run = start;
  {
    switch (run.phase) {
      case "heritage":
        run = claimHeritage(run, 0);
        break;
      case "map": {
        const rooms = availableRooms(run);
        const pick =
          (hpRatio(run) < 0.65 ? rooms.find((n) => n.type === "rest") : undefined) ??
          (hpRatio(run) < 0.85 ? rooms.find((n) => n.type === "combat") : undefined) ??
          rooms.find((n) => n.type === "elite" && hpRatio(run) >= 0.85) ??
          rooms.find((n) => n.type === "combat") ??
          rooms[0]!;
        run = enterRoom(content, run, pick.index);
        break;
      }
      case "combat": {
        const opts = combatOptions(content, run);
        run = finishCombat(content, run, runBotCombat(content, opts).state);
        break;
      }
      case "reward":
        {
          const pick = run.deck.length < 18 ? chooseRewardCard(content, run.reward!.cards, run.position?.floor ?? 6, run.deck.map((c) => c.id), run.act) : null;
          run = pick !== null ? claimCard(run, pick) : skipCard(run);
        }
        break;
      case "event": {
        const ev = run.event!;
        if (ev.chosen === null) {
          const options = content.events[ev.id]!.options;
          const risky = (effects: EventEffect[]): boolean => effects.some((e) =>
            (e.type === "loseHp" && hpRatio(run) < 0.6) || (e.type === "fight" && hpRatio(run) < 0.7) ||
            (e.type === "chance" && [...e.then, ...(e.else ?? [])].some((x) => x.type === "loseHp") && hpRatio(run) < 0.6));
          const pick = options.findIndex((o) => !eventOptionBlocked(content, run, o) && !risky(o.effects) && o.effects.length > 0);
          run = chooseEventOption(content, run, pick >= 0 ? pick : options.length - 1);
        } else if (ev.prompt?.type === "removeCard") {
          const card = run.deck.find((c) => content.cards[c.id]!.type === "curse") ?? run.deck.find((c) => c.id === "golpe") ?? run.deck[0]!;
          run = eventRemoveCard(content, run, card.uid);
        } else if (ev.prompt?.type === "upgradeCard") {
          run = eventUpgradeCard(content, run, run.deck.find((c) => upgradedId(content, c.id))!.uid);
        } else if (ev.prompt?.type === "pickCard") run = eventPickCard(content, run, 0);
        else run = leaveEvent(run);
        break;
      }
      case "treasure":
        run = !run.treasure!.opened ? openChest(content, run) : pegaRelicaGenerico(content, run) ? claimRelic(run, content) : leaveTreasure(run);
        break;
      case "shop": {
        // Relíquias primeiro (as mais caras que couberem), depois poções em espaço livre, depois uma remoção.
        const shop = run.shop!;
        const buyable = shop.relics.map((r, i) => ({ r, i })).filter(({ r }) => !r.sold && r.price <= run.gold)
          .sort((a, b) => b.r.price - a.r.price)[0];
        const potion = shop.potions.findIndex((p) => !p.sold && p.price <= run.gold);
        if (buyable) run = buyRelic(run, buyable.i, content);
        else if (potion >= 0 && run.potions.length < potionSlotsOf(content, run)) run = buyPotion(content, run, potion);
        else {
          const strike = run.deck.find((c) => c.id === "golpe");
          run = strike && canBuyRemoval(content, run) && run.deck.filter((c) => c.id === "golpe").length >= 3
            ? buyRemoval(content, run, strike.uid)
            : leaveShop(run);
        }
        break;
      }
      case "campfire": {
        const target = run.deck.find((c) => upgradedId(content, c.id));
        run = hpRatio(run) < 0.7 || !target ? restCampfire(content, run) : upgradeCard(content, run, target.uid);
        break;
      }
    }
  }
  return run;
}

// ---------- Política nova da run ----------
//
// O que a política antiga deixava na mesa (medido em `src/tools/diagnostico.ts`): nunca pegava poção, nunca entrava em loja
// nem em tesouro (chegava ao Ato 2 com 250 de ouro e ao Ato 3 com 400), melhorava a primeira carta que achava na fogueira e
// descansava só abaixo de 70%. A política nova joga como uma pessoa razoável jogaria, sem olhar a seed nem o futuro.

/** Valor de uma carta no baralho (sem combate), para melhorar, remover e comprar. */
function valorNoBaralho(content: Content, id: string, run: RunState): number {
  return staticCardValue(content.cards[id]!, run.position?.floor ?? 6, { content, deck: run.deck.map((c) => c.id), ato: run.act });
}

/** O quanto a melhoria rende: a carta que mais ganha com ela. */
function melhorMelhoria(content: Content, run: RunState): number | null {
  let melhor: number | null = null, ganho = -Infinity;
  for (const c of run.deck) {
    const up = upgradedId(content, c.id);
    if (!up) continue;
    const g = valorNoBaralho(content, up, run) - valorNoBaralho(content, c.id, run);
    if (g > ganho) { ganho = g; melhor = c.uid; }
  }
  return melhor;
}

/** A carta mais fraca (inicial ou maldição) para tirar do baralho, se vale tirar. */
function cartaParaRemover(content: Content, run: RunState): number | null {
  const candidatas = run.deck.filter((c) => {
    const d = content.cards[c.id]!;
    return d.rarity === "basic" || d.type === "curse" || d.type === "status";
  });
  if (candidatas.length === 0 || run.deck.length <= 12) return null;
  return candidatas.reduce((a, b) => (valorNoBaralho(content, b.id, run) < valorNoBaralho(content, a.id, run) ? b : a)).uid;
}

/** A relíquia tem um ponto negativo (põe carta ruim no baralho ou cobra vida)? */
/**
 * Opções só para testes de balanceamento (padrão: o comportamento de sempre). `reliquiaDeChefe`: os robôs pegam a relíquia de chefe
 * oferecida mesmo com custo (sem isso eles a recusam e ela nunca entra nas simulações).
 */
/** veterano: o especialista joga a loja como um veterano (tira maldição e carta básica cedo e não compra relíquia que piora o baralho). */
export const OPCOES_DO_ROBO = { reliquiaDeChefe: false, veterano: false };

export function relicTemPontoNegativo(def: RelicDef): boolean {
  return def.triggers.some((t) => t.effects.some((e) => e.type === "addCard" || e.type === "loseHp"));
}

/** O genérico pega a relíquia da recompensa ou do baú sempre que ela não tem ponto negativo. */
function pegaRelicaGenerico(content: Content, run: RunState): boolean {
  const o = run.phase === "treasure" ? run.treasure : run.reward;
  const def = content.relics[o?.relic ?? ""];
  return relicPending(o) && (!relicTemPontoNegativo(def!) || (OPCOES_DO_ROBO.reliquiaDeChefe && def!.rarity === "boss"));
}

export function botStep(content: Content, start: RunState): RunState {
  const run = start;
  switch (run.phase) {
    case "map": {
      const rooms = availableRooms(run);
      const hp = hpRatio(run);
      const tipo = (t: string) => rooms.find((n) => n.type === t);
      const pick =
        (hp < 0.6 ? tipo("rest") : undefined) ??
        (run.gold >= 100 ? tipo("shop") : undefined) ??
        tipo("treasure") ??
        (hp >= 0.85 ? tipo("elite") : undefined) ??
        (hp < 0.8 ? tipo("rest") : undefined) ??
        (hp >= 0.5 ? tipo("event") : undefined) ??
        tipo("combat") ?? rooms[0]!;
      return enterRoom(content, run, pick.index);
    }
    case "reward": {
      const r = run.reward!;
      if (pegaRelicaGenerico(content, run)) return claimRelic(run, content);
      if (r.potion && !r.potionTaken && run.potions.length < potionSlotsOf(content, run)) return claimPotion(content, run);
      const limite = 22;
      const pick = run.deck.length < limite ? chooseRewardCard(content, r.cards, run.position?.floor ?? 6, run.deck.map((c) => c.id), run.act) : null;
      return pick !== null ? claimCard(run, pick) : skipCard(run);
    }
    case "campfire": {
      const alvo = melhorMelhoria(content, run);
      const limite = run.act >= 2 ? 0.75 : 0.65;
      return hpRatio(run) < limite || alvo === null ? restCampfire(content, run) : upgradeCard(content, run, alvo);
    }
    case "shop": {
      const shop = run.shop!;
      const reliquia = shop.relics.map((x, i) => ({ x, i })).filter(({ x }) => !x.sold && x.price <= run.gold).sort((a, b) => b.x.price - a.x.price)[0];
      if (reliquia) return buyRelic(run, reliquia.i, content);
      const cartas = shop.cards.map((x, i) => ({ x, i, v: valorNoBaralho(content, x.id, run) }))
        .filter(({ x, v }) => !x.sold && x.price <= run.gold && v > 6 && run.deck.length < 22).sort((a, b) => b.v - a.v)[0];
      if (cartas) return buyCard(run, cartas.i);
      const pocao = shop.potions.findIndex((p) => !p.sold && p.price <= run.gold);
      if (pocao >= 0 && run.potions.length < potionSlotsOf(content, run)) return buyPotion(content, run, pocao);
      const fora = cartaParaRemover(content, run);
      if (fora !== null && canBuyRemoval(content, run)) return buyRemoval(content, run, fora);
      return leaveShop(run);
    }
    default:
      return botStepAntigo(content, run);
  }
}
