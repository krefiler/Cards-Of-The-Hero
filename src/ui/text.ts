// Textos de interface derivados dos dados do jogo. Puro, sem DOM.
import { STATUSES, getIntent, modifiedCard, type CardDef, type CombatState, type Content, type Effect, type Keyword, type Modifier, type UnlockDef } from "../engine";

export const KEYWORD_NAMES: Record<Keyword, string> = {
  exhaust: "Exaurir", ethereal: "Etérea", innate: "Inata", retain: "Reter", unplayable: "Injogável", potion: "Poção",
};

export function statusName(id: string): string {
  return STATUSES[id]?.name ?? id;
}

/** Nome do status conforme quem o tem: nos inimigos o Veneno é a Sublimação do Alquimista. */
export function statusNameEm(id: string, noInimigo: boolean): string {
  return (noInimigo ? STATUSES[id]?.nomeNoInimigo : undefined) ?? statusName(id);
}

/** Texto do status conforme quem o tem. */
export function statusDescEm(id: string, noInimigo: boolean): string {
  return (noInimigo ? STATUSES[id]?.descricaoNoInimigo : undefined) ?? STATUSES[id]?.description ?? "";
}

export function statusAbbr(id: string): string {
  return statusName(id).slice(0, 3).toUpperCase();
}

/** Nome curto do aliado nas linhas da carta. */
const ALIADO_CURTO: Record<string, string> = { "cogumelo-aliado": "Cogumelo", "guardiao-de-musgo": "Musgo", "raiz-espinhosa": "Raiz", esqueleto: "Esqueleto", "cavaleiro-ossudo": "Cavaleiro", "espirito-do-veu": "Espírito" };

const ROTULO_CURTO = { crescente: "Cresc", cheia: "Cheia", minguante: "Ming" } as const;

/** Linhas curtas para desenhar dentro da carta. Um * marca efeito condicional (veja a descrição). */
/** O aviso curto das cartas de status e maldição que agem no fim do turno ("Fim do turno: 2 de dano"); null nas outras. */
export function avisoDeFimDeTurno(def: CardDef): string | null {
  if ((def.type !== "status" && def.type !== "curse") || !def.onTurnEndInHand) return null;
  const partes = def.onTurnEndInHand.flatMap((e) => (e.type === "damage" ? [`${e.amount} de dano`] : e.type === "loseHp" ? [`perde ${e.amount} vida`] : []));
  return partes.length > 0 ? `Fim do turno: ${partes.join(", ")}` : null;
}

export function cardSummary(def: CardDef): string[] {
  const aviso = avisoDeFimDeTurno(def);
  if (aviso) return ["No fim do", "turno:", ...aviso.split(": ").slice(1).join(": ").split(", ").map((p) => p.replace("perde ", "-"))]; // linhas curtas: cabem na carta pequena
  const lines: string[] = [];
  for (const e of def.effects) {
    const antes = lines.length;
    // Efeito de fase da lua: o resumo mostra "Cheia: 9" (o valor da fase) em vez de um asterisco, e a tela destaca a linha na fase certa.
    const faseCond = e.if?.type === "fase" && !e.if.not ? e.if.fase : undefined;
    const bonusDeFase = e.type === "damage" && e.bonus?.if.type === "fase" && !e.bonus.if.not ? e.bonus : undefined;
    const volatil = e.if?.type === "instability";
    const mark = (e.if && e.if.type !== "fase" && !volatil) || (e.type === "damage" && e.bonus && !bonusDeFase) ? "*" : "";
    // (Efeito condicional: veja a descrição da carta.)
    if (e.type === "damage") {
      const hits = (e.hits ?? 1) > 1 ? `x${e.hits}` : "";
      if (e.scaleTargetStatus) lines.push(`dano=${statusNameEm(e.scaleTargetStatus.status, true)} x${e.scaleTargetStatus.mult}`);
      else if (e.perCombo) lines.push(`${e.perCombo} dano/Combo${hits ? ` ${hits}` : ""}`);
      else if (e.perCardPlayed) lines.push(`${e.perCardPlayed} dano/carta`);
      else if (e.perInstability) lines.push(`${e.amount}+${e.perInstability}/Instab. dano`);
      else if (e.perAlly) lines.push(`${e.amount}+${e.perAlly}/aliado dano`);
      else if (e.perSoul) lines.push(`${e.perSoul} dano/Alma`);
      else if (e.perAllyAttack) lines.push(`${e.perAllyAttack}x atq aliados`);
      else if (e.perUltimoDano) lines.push(`${e.perUltimoDano}x dano recebido`);
      else if (e.scaleSelfStatus && e.amount === 0) lines.push(`${e.scaleSelfStatus.mult} dano/${statusName(e.scaleSelfStatus.status).split(" ").pop()}`);
      else if (e.scaleSelfStatus) lines.push(`${e.amount}+${e.scaleSelfStatus.mult}/${statusName(e.scaleSelfStatus.status).split(" ").pop()} dano`);
      else if (e.scaleBlock) lines.push(`dano=bloq${e.scaleBlock > 1 ? ` x${e.scaleBlock}` : ""}${e.amount > 0 ? ` +${e.amount}` : ""}${mark}`);
      else lines.push(`${e.amount}${hits} ${e.random ? "dano aleat." : "dano"}${mark}`);
      if (e.blockFromDamage) lines.push("bloq=dano");
      if (e.bonus?.if.type === "hasStatus" && e.bonus.if.who === "self") lines.push(`${statusName(e.bonus.if.status)} ${e.bonus.if.min ?? 1}: ${e.bonus.amount === e.amount ? "dobra" : `+${e.bonus.amount}`}`);
      if (e.others) lines.push(`${Math.floor(e.amount * e.others)} aos outros`);
      if (e.onKillOthers) lines.push(`morte: ${e.onKillOthers} aos outros`);
    } else if (e.type === "block") {
      lines.push(e.per === "ally" ? `${e.amount} bloq/aliado` : e.per === "instability" ? `${e.amount} bloq/Instab.` : e.per === "hand" ? `${e.amount} bloq/carta${mark}` : e.per === "retained" ? `${e.amount} bloq/ret.` : e.per === "block" ? `dobra bloq${mark}` : e.per === "armor" ? `${e.amount}x Armadura bloq` : `${e.amount} bloq${mark}`);
    } else if (e.type === "gainInstability") lines.push(`+${e.amount} Instab.`);
    else if (e.type === "spendInstability") lines.push("gasta Instab.");
    else if (e.type === "detonate") lines.push(`Detona: ${e.perPoint}/Instab.`);
    else if (e.type === "cleanse") lines.push(`limpa ${e.count} debuff`);
    else if (e.type === "gainCombo") lines.push(`+${e.amount} Combo${mark}`);
    else if (e.type === "draw") lines.push(`+${e.amount} carta${e.amount > 1 ? "s" : ""}${mark}`);
    else if (e.type === "gainEnergy") lines.push(`+${e.amount} energia${mark}`);
    else if (e.type === "loseHp") lines.push(`-${e.amount} vida${mark}`);
    else if (e.type === "addCard") lines.push(`+${e.count} ${cardNameOf(e.card)}`);
    else if (e.type === "heal") lines.push(e.percent !== undefined ? `cura ${e.percent}%${mark}` : e.perSoul !== undefined ? `cura ${e.perSoul}/Alma` : `cura ${e.amount}${mark}`);
    else if (e.type === "gainGold") lines.push(`+${e.amount} ouro`);
    else if (e.type === "applyStatus") lines.push(`${statusNameEm(e.status, e.to !== "self")} ${e.amount}${e.to === "allEnemies" ? " em todos" : e.to === "otherEnemies" ? " nos outros" : e.to === "randomEnemy" ? " aleat." : ""}${mark}`);
    else if (e.type === "removeStatus") lines.push(`limpa ${e.statuses.map(statusName).join("/")}`);
    else if (e.type === "doubleStatus") lines.push(`dobra ${statusNameEm(e.status, true)}`);
    else if (e.type === "discard") lines.push(`descarte ${e.count}`);
    else if (e.type === "advancePhase") lines.push(e.times && e.times > 1 ? `Avança ${e.times} fases` : "Avança a fase");
    else if (e.type === "summonAlly") lines.push(`Invoca ${e.count && e.count > 1 ? `${e.count} ` : ""}${ALIADO_CURTO[e.ally] ?? e.ally}${e.hp ? ` +${e.hp} vida` : ""}`);
    else if (e.type === "buffAllies") lines.push(`aliados +${e.hp} vida +${e.attack} atq`);
    else if (e.type === "growAllies") lines.push(e.all ? "todos crescem" : "um aliado cresce");
    else if (e.type === "healAllies") lines.push(`cura ${e.amount} aliados`);
    else if (e.type === "alliesAttack") lines.push("aliados atacam");
    else if (e.type === "gainSouls") lines.push(`+${e.amount} Alma${e.amount > 1 ? "s" : ""}`);
    else if (e.type === "spendStatus") { if (e.all) lines.push(`gasta ${statusName(e.status)}`); }
    else if (e.type === "spendSouls") lines.push(e.all ? "gasta as Almas" : `gasta ${e.amount} Alma${(e.amount ?? 0) > 1 ? "s" : ""}`);
    else if (e.type === "sacrifice") lines.push(e.all ? "sacrifica todos" : "sacrifica 1 aliado");
    else if (e.type === "repeat") lines.push(`${VEZES[e.times] ?? `${e.times} vezes`}: ${e.effects.map(fraseDoEfeito).join(" e ")}`);
    if (bonusDeFase && e.type === "damage") {
      lines.push(`${ROTULO_CURTO[bonusDeFase.if.type === "fase" ? bonusDeFase.if.fase : "cheia"]}: ${e.amount + bonusDeFase.amount}${(e.hits ?? 1) > 1 ? ` x${e.hits}` : ""}`);
    }
    if (volatil) {
      // O que o efeito faz só com Instabilidade 3+: "Volát: +1 carta".
      const novas = lines.splice(antes).map((l) => `Volát: ${l}`);
      lines.push(...novas);
    }
    if (faseCond) {
      // O que o efeito faz só nessa fase (soma ao valor base): "Ming: +4 bloq".
      const repetido = e.type === "applyStatus" && def.effects.some((x) => x !== e && x.type === "applyStatus" && x.status === e.status);
      const novas = lines.splice(antes).map((l) => (e.type === "applyStatus" && repetido ? `${statusNameEm(e.status, e.to !== "self")} +${e.amount}` : e.type !== "damage" && /^\d/.test(l) ? `+${l}` : l));
      lines.push(...novas.map((l) => `${ROTULO_CURTO[faseCond]}: ${l}`));
    }
  }
  for (const k of def.keywords ?? []) lines.push(KEYWORD_NAMES[k]);
  if (lines.length === 0) lines.push(def.description ?? "Sem efeito"); // nunca devolve texto vazio
  return lines;
}

const VEZES: Record<number, string> = { 2: "Duas vezes", 3: "Três vezes", 4: "Quatro vezes" };

/** Um efeito dentro de "Duas vezes: ..." em frase ("cause 3 de dano", "aplique 2 Sangramento"). */
function fraseDoEfeito(e: Effect): string {
  if (e.type === "damage" && !e.scaleTargetStatus && !e.perCombo && !e.perCardPlayed && !e.perInstability && !e.perAlly && !e.perSoul && !e.perAllyAttack && !e.perUltimoDano && !e.scaleSelfStatus && !e.scaleBlock) return `cause ${e.amount} de dano`;
  if (e.type === "block" && !e.per) return `ganhe ${e.amount} de bloqueio`;
  if (e.type === "applyStatus" && !e.to) return `aplique ${e.amount} ${statusNameEm(e.status, true)}`;
  return cardSummary({ effects: [e] } as CardDef).join(", ");
}

/** Marcas que cercam um número que subiu por um talento; as telas desenham o trecho em verde e o resto do código as tira com `semMarcas`. */
export const MARCA_ABRE = "\u0001";
export const MARCA_FECHA = "\u0002";
export const semMarcas = (t: string): string => t.replace(/[\u0001\u0002]/g, "");

type Numerico = { tipo: "dano" | "bloqueio" | "vida" | "status"; status?: string; valor: number };
export function numericos(effects: readonly Effect[], out: Numerico[] = []): Numerico[] {
  for (const e of effects) {
    if (e.type === "repeat") numericos(e.effects, out);
    else if (e.type === "damage") out.push({ tipo: "dano", valor: e.amount });
    else if (e.type === "block") out.push({ tipo: "bloqueio", valor: e.amount });
    else if (e.type === "loseHp") out.push({ tipo: "vida", valor: e.amount });
    else if (e.type === "applyStatus") out.push({ tipo: "status", status: e.status, valor: e.amount });
  }
  return out;
}

function padraoDe(n: Numerico): RegExp {
  const v = String(n.valor);
  if (n.tipo === "dano") return new RegExp(`\\b${v}(?=( de)? dano)`, "i");
  if (n.tipo === "bloqueio") return new RegExp(`\\b${v}(?=( de)? bloqueio)`, "i");
  if (n.tipo === "vida") return new RegExp(`\\b${v}(?=( de)? vida)`, "i");
  const nome = statusName(n.status!);
  return new RegExp(`\\b${v}(?=( de)? ${nome})|(?<=${nome} )${v}\\b`, "i");
}

/**
 * A descrição escrita da carta com os números que um talento mudou trocados pelos novos (os que subiram vão entre
 * `MARCA_ABRE` e `MARCA_FECHA`). Null se não der para casar todos os números com o texto: aí vale o resumo.
 */
export function descricaoAtualizada(base: CardDef, def: CardDef): string | null {
  if (!base.description) return null;
  const antes = numericos(base.effects), depois = numericos(def.effects.slice(0, base.effects.length));
  let texto = base.description;
  const feitos = new Set<string>();
  for (let i = 0; i < antes.length; i++) {
    const a = antes[i]!, d = depois[i];
    if (!d || a.valor === d.valor) continue;
    const chave = `${a.tipo}:${a.status ?? ""}:${a.valor}>${d.valor}`;
    if (feitos.has(chave)) continue; // golpe repetido: o número é o mesmo no texto
    const m = padraoDe(a).exec(texto);
    if (!m) return null;
    const novo = d.valor > a.valor ? `${MARCA_ABRE}${d.valor}${MARCA_FECHA}` : `${d.valor}`;
    texto = texto.slice(0, m.index) + novo + texto.slice(m.index + m[0].length);
    feitos.add(chave);
  }
  const extras = def.effects.slice(base.effects.length);
  if (extras.length > 0) texto = `${texto} Extra: ${cardSummary({ ...def, effects: extras, keywords: [], description: undefined } as CardDef).join(", ")}.`;
  return texto;
}

/** Índices de `b` que entram numa subsequência comum máxima com `a` (os números que a melhoria não mexeu). */
function indicesPreservados(a: readonly string[], b: readonly string[]): boolean[] {
  const n = a.length, m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const fica = Array<boolean>(m).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { fica[j] = true; i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return fica;
}

/**
 * A descrição `depois` com marcas verdes nos números que mudaram ou que a melhoria acrescentou.
 * Números iguais, na mesma ordem, ficam como estão ("6" que virou "9" fica verde; o "3" que continuou "3" não).
 */
export function marcarNumerosAlterados(antes: string, depois: string): string {
  const velhos = [...antes.matchAll(/\d+/g)].map((m) => m[0]);
  const novos = [...depois.matchAll(/\d+/g)];
  const fica = indicesPreservados(velhos, novos.map((m) => m[0]));
  let out = "", cursor = 0;
  novos.forEach((m, k) => {
    const em = m.index ?? 0;
    out += depois.slice(cursor, em);
    out += fica[k] ? m[0]! : `${MARCA_ABRE}${m[0]}${MARCA_FECHA}`;
    cursor = em + m[0]!.length;
  });
  return out + depois.slice(cursor);
}

/** O texto que a carta mostra na caixa: a descrição (ou o aviso de fim de turno) e as palavras-chave que ainda não estão nele. */
function corpoVisivel(def: CardDef, mods: readonly Modifier[]): string {
  const aviso = avisoDeFimDeTurno(def);
  const corpo = aviso ?? semMarcas(textoDaCartaComMarcas(def, mods));
  const kws = (def.keywords ?? []).map((k) => KEYWORD_NAMES[k]).join(", ");
  return kws && !corpo.includes(kws) ? `${corpo} ${kws}.` : corpo;
}

/**
 * Texto da carta já melhorada, com marcas verdes no que a melhoria mudou: números de dano, bloqueio, custo
 * citado no texto, e uma palavra-chave que a carta passou a ter.
 */
export function textoDaMelhoria(base: CardDef, up: CardDef, mods: readonly Modifier[] = []): string {
  const antes = corpoVisivel(base, mods);
  const depois = corpoVisivel(up, mods);
  let texto = marcarNumerosAlterados(antes, depois);
  for (const k of up.keywords ?? []) {
    if ((base.keywords ?? []).includes(k)) continue;
    const nome = KEYWORD_NAMES[k];
    if (antes.includes(nome) || !texto.includes(nome)) continue;
    const i = texto.indexOf(nome);
    texto = `${texto.slice(0, i)}${MARCA_ABRE}${nome}${MARCA_FECHA}${texto.slice(i + nome.length)}`;
  }
  return texto;
}

/** O texto da carta com os talentos aplicados: a descrição escrita com os números novos, ou o resumo automático. Pode ter marcas (veja `semMarcas`). */
export function textoDaCartaComMarcas(base: CardDef, mods: readonly Modifier[]): string {
  const def = modifiedCard(base, mods);
  if (def === base) return base.description ?? cardSummary(base).join(", ");
  return descricaoAtualizada(base, def) ?? cardSummary(def).join(", ");
}

/** Nome curto de carta para textos (sem acesso ao conteúdo: usa o id como está). */
function cardNameOf(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export interface IntentInfo {
  kind: "attack" | "defend" | "buff" | "debuff";
  label: string;
  /** Descrição por extenso, para a linha de informação. */
  description: string;
  /** Quem o ataque acerta: o herói, o aliado com Provocação (`allyUid`) ou todos (herói e aliados). */
  alvo: "heroi" | "aliado" | "todos";
  allyUid: number | null;
}

/** O que mostrar acima de um inimigo, calculado pelo motor (com Força, Fraco etc. já aplicados). */
export function intentInfo(content: Content, state: CombatState, index: number): IntentInfo {
  const intent = getIntent(content, state, index);
  const enemy = state.enemies[index]!;
  const action = content.enemies[enemy.defId]!.actions.find((a) => a.id === intent.action)!;
  const parts: string[] = [];
  const long: string[] = [];
  if (intent.hits > 0) {
    parts.push(intent.hits > 1 ? `${intent.damage}x${intent.hits}` : `${intent.damage}`);
    const quem = intent.alvo === "aliado" ? ` ${state.allies.find((a) => a.uid === intent.allyUid)?.name ?? "um aliado"}`
      : intent.alvo === "todos" && state.allies.length > 0 ? " todos"
      : intent.alvo === "heroi" && state.allies.length > 0 ? " você" : "";
    long.push(`ataca${quem} por ${intent.damage}${intent.hits > 1 ? ` (${intent.hits} vezes)` : ""}`);
  }
  if (intent.block > 0) {
    parts.push(`+${intent.block}`);
    long.push(`ganha ${intent.block} de bloqueio`);
  }
  for (const e of action.effects) {
    if (e.type === "addCard") {
      const name = content.cards[e.card]?.name ?? e.card;
      parts.push(`+${e.count}`); // só o número: o nome por extenso vai na dica
      long.push(`coloca ${e.count} ${name} na ${e.to === "drawPile" ? "pilha de compra" : e.to === "hand" ? "sua mão" : "pilha de descarte"}`);
      continue;
    }
    if (e.type === "summon") {
      const name = content.enemies[e.enemy]?.name ?? e.enemy;
      parts.push(`+${e.count}`);
      long.push(`invoca ${e.count} ${name}`);
      continue;
    }
    if (e.type !== "applyStatus") continue;
    const self = e.to === "self";
    parts.push(`${statusAbbr(e.status)}${self ? "+" : ""}${e.amount}`);
    long.push(`${self ? "ganha" : "aplica"} ${e.amount} de ${statusName(e.status)}`);
  }
  if (parts.length === 0 && action.text) long.push(action.text);
  // Congelado: a ação anunciada não vai acontecer; a intenção mostra o gelo e a dica diz o que foi cancelado.
  if ((enemy.statuses["frozen"] ?? 0) > 0) {
    const cancelada = long.join(", ");
    return { kind: "debuff", label: "Congelado", description: `congelado: perde a próxima ação${cancelada ? ` (${cancelada})` : ""}`, alvo: "heroi", allyUid: null };
  }
  return { kind: intent.kind, label: parts.join(" ") || (action.text ? "..." : ""), description: long.join(", "), alvo: intent.alvo, allyUid: intent.allyUid };
}

/** Texto da recompensa de um marco de desbloqueio (para a tela de desbloqueios). */
/** Nomes das relíquias liberadas pelos marcos recém-cumpridos (para o aviso "Nova relíquia desbloqueada!"). */
export function novasReliquias(content: Content, marcos: UnlockDef[]): string[] {
  return marcos.flatMap((u) => (u.reward.type === "relic" ? u.reward.ids.map((id) => content.relics[id]?.name ?? id) : []));
}

export function unlockRewardText(content: Content, reward: UnlockDef["reward"]): string {
  if (reward.type === "ascension") return `Ascensão ${reward.level}`;
  const names = reward.ids.map((id) => {
    // Carta de personagem: "Couraça de Espinhos (Guerreiro)".
    if (reward.type === "card") {
      const dono = content.cards[id]?.character;
      const quem = dono ? content.characters[dono]?.name : undefined;
      return `${content.cards[id]?.name ?? id}${quem ? ` (${quem})` : ""}`;
    }
    const table = { character: content.characters, card: content.cards, relic: content.relics, event: content.events }[reward.type] as Record<string, { name: string }>;
    return table[id]?.name ?? id;
  });
  const label = { character: "personagem", card: reward.ids.length > 1 ? "cartas" : "carta", relic: "relíquia", event: reward.ids.length > 1 ? "eventos" : "evento" }[reward.type];
  if (reward.type === "event") return `${reward.ids.length > 1 ? "Novos eventos" : "Novo evento"}: ${names.join(", ")}`;
  return `${label}: ${names.join(", ")}`;
}

/** Dica de uma recompensa de evento: "Altar Esquecido: cure vida ou ...", uma por linha de texto. */
export function eventRewardHint(content: Content, reward: UnlockDef["reward"]): string {
  if (reward.type !== "event") return "";
  return reward.ids.map((id) => { const e = content.events[id]; return e?.resumo ? `${e.name}: ${e.resumo}` : ""; }).filter(Boolean).join(" | ");
}


/** O que cada palavra-chave das cartas faz (as caixinhas ao lado da prévia ampliada). */
export const KEYWORD_DESC: Record<Keyword, string> = {
  exhaust: "Depois de jogada, a carta sai do baralho até o fim do combate.",
  ethereal: "Se ainda estiver na mão no fim do turno, a carta é exaurida.",
  innate: "Começa o combate na sua mão.",
  retain: "Não é descartada no fim do turno.",
  unplayable: "Não pode ser jogada.",
  potion: "Carta de poção: o efeito vem de um frasco.",
};

export interface TermoDaCarta { nome: string; desc: string }

/** As palavras do texto da carta que têm explicação: as palavras-chave dela e os status citados (Brasa, Gelado, Choque, Sublimação...). */
export function termosDaCarta(def: CardDef, texto: string): TermoDaCarta[] {
  return termosDoTexto(texto, def.keywords ?? []);
}

/** O mesmo para qualquer texto (a descrição de uma relíquia ou poção): as palavras-chave dadas e os status e termos que o texto cita (Fardo, Força, Espinhos, Fraco...). */
export function termosDoTexto(texto: string, keywords: Keyword[] = []): TermoDaCarta[] {
  const out: TermoDaCarta[] = [];
  const visto = new Set<string>();
  const add = (nome: string, desc: string) => { if (desc && !visto.has(nome)) { visto.add(nome); out.push({ nome, desc }); } };
  for (const k of keywords) add(KEYWORD_NAMES[k], KEYWORD_DESC[k]);
  const sem = semMarcas(texto);
  const cita = (nome: string) => new RegExp(`(^|[^\\p{L}])${nome}`, "iu").test(sem);
  for (const st of Object.values(STATUSES)) {
    if (cita(st.name)) add(st.name, st.description);
    else if (st.nomeNoInimigo && cita(st.nomeNoInimigo)) add(st.nomeNoInimigo, st.descricaoNoInimigo ?? st.description);
  }
  for (const k of Object.keys(KEYWORD_NAMES) as Keyword[]) if (cita(KEYWORD_NAMES[k])) add(KEYWORD_NAMES[k], KEYWORD_DESC[k]);
  return out;
}
