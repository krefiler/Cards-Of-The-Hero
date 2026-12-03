// Robô de balanceamento: joga muitas runs de um personagem (só o Ato 1) e mostra a taxa de vitória, quais cartas são mais
// e menos escolhidas, e se alguma combinação de cartas de custo 0 forma um loop infinito de compra.
// Uso: npm run sim -- [personagem] [--runs N] [--tudo] [--hp N] [--cura-fogueira F] [--ato 3]      (padrão: espadachim, 500)
import { content as realContent } from "../data";
import { applyAction, combatOptions, createCombat, createRun, finishCombat, MAX_CARDS_PER_TURN, type Content, type RunState } from "../engine";
import { botStep, chooseAction, runBotCombat } from "./bot";

/** As lutas contra o chefe do ato 1, somadas. */
export interface ResumoDoChefe {
  lutas: number;
  vitorias: number;
  /** Soma da fração de vida do herói ao entrar na luta. */
  vidaDeEntrada: number;
  turnosEmVitorias: number;
  turnosEmDerrotas: number;
  /** Dano que o herói causou ao chefe (soma de todas as lutas) e quanto ele recebeu, nos turnos jogados. */
  danoCausado: number;
  danoRecebido: number;
  turnosTotais: number;
}

export interface ResumoDoAto1 {
  chefe: ResumoDoChefe;
  character: string;
  runs: number;
  /** Runs que derrotaram o chefe do ato 1 (chegaram ao ato 2). */
  vitorias: number;
  mortes: number;
  /** Quantas runs morreram em cada andar do ato 1. */
  mortesPorAndar: Record<number, number>;
  /** Vida média (fração) de quem venceu o ato 1, ao começar o ato 2. */
  vidaMediaDosVencedores: number;
  ofertas: Record<string, number>;
  escolhas: Record<string, number>;
  /** Quantas vezes a carta estava no baralho no fim, entre runs vencidas e perdidas. */
  noBaralhoVitoria: Record<string, number>;
  noBaralhoDerrota: Record<string, number>;
  /** Tamanho médio do baralho no fim. */
  baralhoMedio: number;
}

/** Experimentos "e se": a vida máxima inicial do personagem e/ou a cura da fogueira do ato 1 (fração da vida máxima). Não toca nos dados. */
export interface Variacao {
  hp?: number;
  curaFogueira?: number;
}

/** Uma cópia do conteúdo com a variação aplicada (os dados originais não mudam). */
export function comVariacao(content: Content, character: string, v: Variacao): Content {
  const ch = content.characters[character];
  if (!ch) throw new Error(`Personagem desconhecido: ${character}`);
  return {
    ...content,
    characters: v.hp === undefined ? content.characters : { ...content.characters, [character]: { ...ch, maxHp: v.hp } },
    acts: v.curaFogueira === undefined ? content.acts : content.acts.map((a, i) => (i === 0 ? { ...a, campfireHeal: v.curaFogueira! } : a)),
  };
}

/** Joga `n` runs (sementes 1 a n) até derrotar o chefe do ato 1 ou morrer. */
export function simularAto1(content: Content, character: string, n: number, maxPassos = 800): ResumoDoAto1 {
  const r: ResumoDoAto1 = {
    character, runs: n, vitorias: 0, mortes: 0, mortesPorAndar: {}, vidaMediaDosVencedores: 0, ofertas: {}, escolhas: {},
    noBaralhoVitoria: {}, noBaralhoDerrota: {}, baralhoMedio: 0,
    chefe: { lutas: 0, vitorias: 0, vidaDeEntrada: 0, turnosEmVitorias: 0, turnosEmDerrotas: 0, danoCausado: 0, danoRecebido: 0, turnosTotais: 0 },
  };
  let vida = 0;
  let tamanho = 0;
  for (let seed = 1; seed <= n; seed++) {
    let run: RunState = createRun(content, { seed, character });
    for (let i = 0; i < maxPassos && run.phase !== "dead" && run.phase !== "won" && run.act < 2; i++) {
      const oferta = run.phase === "reward" && run.reward && !run.reward.resolved ? run.reward.cards : null;
      const antes = new Set(run.deck.map((c) => c.uid));
      let proxima: RunState;
      const opts = run.phase === "combat" ? combatOptions(content, run) : null;
      if (opts && opts.kind === "boss") {
        // A luta contra o chefe é jogada aqui (a mesma que o robô jogaria) para medir os turnos e o dano.
        const luta = runBotCombat(content, opts);
        const c = r.chefe;
        c.lutas++;
        c.vidaDeEntrada += run.hp / run.maxHp;
        c.turnosTotais += luta.turns;
        for (const e of luta.events) {
          if (e.type === "damage") { if (e.target === "player") c.danoRecebido += e.hpLost; else c.danoCausado += e.hpLost; }
          else if (e.type === "hpLoss" && e.target !== "player") c.danoCausado += e.amount;
        }
        if (luta.result === "won") { c.vitorias++; c.turnosEmVitorias += luta.turns; } else c.turnosEmDerrotas += luta.turns;
        proxima = finishCombat(content, run, luta.state);
      } else proxima = botStep(content, run);
      if (oferta) {
        for (const id of oferta) r.ofertas[id] = (r.ofertas[id] ?? 0) + 1;
        const nova = proxima.deck.find((c) => !antes.has(c.uid));
        if (nova) r.escolhas[nova.id] = (r.escolhas[nova.id] ?? 0) + 1;
      }
      run = proxima;
    }
    const venceu = run.act >= 2 || run.phase === "won";
    if (venceu) {
      r.vitorias++;
      vida += run.hp / run.maxHp;
    } else {
      r.mortes++;
      const andar = run.position?.floor ?? 0;
      r.mortesPorAndar[andar] = (r.mortesPorAndar[andar] ?? 0) + 1;
    }
    tamanho += run.deck.length;
    const alvo = venceu ? r.noBaralhoVitoria : r.noBaralhoDerrota;
    for (const id of new Set(run.deck.map((c) => c.id.replace(/\+$/, "")))) alvo[id] = (alvo[id] ?? 0) + 1;
  }
  r.vidaMediaDosVencedores = r.vitorias ? vida / r.vitorias : 0;
  r.baralhoMedio = tamanho / n;
  return r;
}

/** Resumo de runs completas (os 3 atos), com o robô de sempre e os dados atuais. */
export interface ResumoDaRun {
  character: string;
  runs: number;
  chegouAoAto2: number;
  chegouAoAto3: number;
  /** Entrou na luta contra o chefe do último ato. */
  chegouAoChefeFinal: number;
  venceu: number;
  /** Mortes por ato e andar ("2:7" = ato 2, andar 7). */
  mortes: Record<string, number>;
  /** Runs que o robô não terminou (limite de passos): deveria ser 0. */
  travadas: number;
}

/** Joga `n` runs inteiras (sementes 1 a n) até vencer o chefe do último ato ou morrer. */
export function simularRunCompleta(content: Content, character: string, n: number, maxPassos = 4000): ResumoDaRun {
  const r: ResumoDaRun = { character, runs: n, chegouAoAto2: 0, chegouAoAto3: 0, chegouAoChefeFinal: 0, venceu: 0, mortes: {}, travadas: 0 };
  const ultimo = content.acts.length;
  for (let seed = 1; seed <= n; seed++) {
    let run: RunState = createRun(content, { seed, character });
    let maxAto = 1, chefeFinal = false;
    for (let i = 0; i < maxPassos && run.phase !== "dead" && run.phase !== "won"; i++) {
      maxAto = Math.max(maxAto, run.act);
      if (run.phase === "combat" && run.act === ultimo && combatOptions(content, run).kind === "boss") chefeFinal = true;
      const antes = run;
      run = botStep(content, run);
      if (run.phase === "dead") run = { ...run, act: antes.act, position: antes.position }; // onde ele morreu
    }
    if (maxAto >= 2) r.chegouAoAto2++;
    if (maxAto >= 3) r.chegouAoAto3++;
    if (chefeFinal) r.chegouAoChefeFinal++;
    if (run.phase === "won") r.venceu++;
    else if (run.phase === "dead") {
      const chave = `${run.act}:${run.position?.floor ?? 0}`;
      r.mortes[chave] = (r.mortes[chave] ?? 0) + 1;
    } else r.travadas++;
  }
  return r;
}

export interface CenarioDeLoop {
  nome: string;
  baralho: string[];
}

export interface ResultadoDeLoop {
  nome: string;
  /** Mais cartas jogadas em um turno, entre as sementes testadas. */
  maxCartas: number;
  mediaCartas: number;
  maxCompras: number;
  maxCombo: number;
  /** Quantas sementes bateram no limite de cartas (turno que não acaba). */
  chegouAoLimite: number;
  sementes: number;
}

/** Joga só o primeiro turno com o robô (que joga tudo o que acha bom) e conta quantas cartas e compras cabem nele. */
export function analisarLoopDeCompra(content: Content, cenario: CenarioDeLoop, sementes = 40, limite = MAX_CARDS_PER_TURN): ResultadoDeLoop {
  let max = 0, soma = 0, maxCompras = 0, maxCombo = 0, limites = 0;
  for (let seed = 1; seed <= sementes; seed++) {
    let state = createCombat(content, {
      seed, character: "espadachim", encounter: "dupla-de-goblins", deck: cenario.baralho, hp: 9999, maxHp: 9999,
    }).state;
    state.enemies.forEach((e) => { e.hp = e.maxHp = 1_000_000; });
    let jogadas = 0, compras = 0;
    while (state.phase === "player" && state.turn === 1 && jogadas < limite) {
      const acao = chooseAction(content, state);
      if (acao.type === "endTurn") break;
      const r = applyAction(content, state, acao);
      state = r.state;
      jogadas += acao.type === "playCard" ? 1 : 0;
      compras += r.events.filter((e) => e.type === "draw").length;
      maxCombo = Math.max(maxCombo, state.combo);
    }
    max = Math.max(max, jogadas);
    soma += jogadas;
    maxCompras = Math.max(maxCompras, compras);
    if (jogadas >= limite) limites++;
  }
  return { nome: cenario.nome, maxCartas: max, mediaCartas: soma / sementes, maxCompras, maxCombo, chegouAoLimite: limites, sementes };
}

const INICIAL = ["golpe-de-espada", "golpe-de-espada", "golpe-de-espada", "golpe-de-espada", "guarda", "guarda", "guarda", "guarda", "corte-arcano", "postura-arcana"];
const rep = (id: string, n: number) => Array<string>(n).fill(id);

export const CENARIOS_DE_LOOP: CenarioDeLoop[] = [
  { nome: "Inicial + Passo Lateral + Fôlego", baralho: [...INICIAL, "passo-lateral-esp", "folego"] },
  { nome: "Inicial + Passo, Fôlego, Reflexo, Ritmo Perfeito, Mestre de Combos", baralho: [...INICIAL, "passo-lateral-esp", "folego", "reflexo", "ritmo-perfeito", "mestre-de-combos"] },
  {
    nome: "Cenário otimista: 3 Passo Lateral, 2 Fôlego, 2 Reflexo, 2 Concentração, Ritmo Perfeito, Mestre",
    baralho: [...INICIAL, ...rep("passo-lateral-esp", 3), ...rep("folego", 2), ...rep("reflexo", 2), ...rep("concentracao-esp", 2), "ritmo-perfeito", "mestre-de-combos"],
  },
  { nome: "Extremo: 6 Passo Lateral + 4 Estocada Rápida", baralho: [...rep("passo-lateral-esp", 6), ...rep("estocada-rapida", 4)] },
  { nome: "Absurdo: só Passo Lateral (12 cópias)", baralho: rep("passo-lateral-esp", 12) },
];

/** Margem de erro de 95% (em pontos percentuais) da taxa `k`/`n`: 1,96 × raiz(p(1-p)/n). */
export function margemDeErro(k: number, n: number): number {
  const p = k / n;
  return 100 * 1.96 * Math.sqrt((p * (1 - p)) / n);
}

function pct(n: number, d: number): string {
  return `${((100 * n) / d).toFixed(1)}%`;
}

function main(): void {
  const character = process.argv[2] ?? "espadachim";
  const i = process.argv.indexOf("--runs");
  const n = Number(i >= 0 ? process.argv[i + 1] : /^\d+$/.test(process.argv[3] ?? "") ? process.argv[3] : 500);
  const nome = (id: string) => realContent.cards[id]?.name ?? id;
  const opcao = (nome: string): number | undefined => {
    const k = process.argv.indexOf(nome);
    return k >= 0 ? Number(process.argv[k + 1]) : undefined;
  };
  const variacao: Variacao = { hp: opcao("--hp"), curaFogueira: opcao("--cura-fogueira") };
  const conteudo = comVariacao(realContent, character, variacao);
  const t0 = Date.now();
  const ia = process.argv.indexOf("--ato");
  if (ia >= 0 && process.argv[ia + 1] === "3") {
    const x = simularRunCompleta(conteudo, character, n);
    const p = (k: number) => `${pct(k, n)} ± ${margemDeErro(k, n).toFixed(1)}`;
    console.log(`\n=== ${realContent.characters[character]!.name}: ${n} runs completas, 3 atos (${((Date.now() - t0) / 1000).toFixed(1)} s) ===`);
    console.log(`Chega ao Ato 2: ${p(x.chegouAoAto2)}   Ato 3: ${p(x.chegouAoAto3)}   Chefe final: ${p(x.chegouAoChefeFinal)}   Vence a run: ${p(x.venceu)}`);
    const por = Object.entries(x.mortes).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
    console.log(`Mortes (Ato.andar = quantas): ${por.map(([k, v]) => `${k.replace(":", ".")}=${v}`).join("  ") || "nenhuma"}${x.travadas ? `   TRAVADAS: ${x.travadas}` : ""}`);
    return;
  }
  const r = simularAto1(conteudo, character, n);
  console.log(`\n=== ${realContent.characters[character]!.name}: ${n} runs, só o Ato 1${variacao.hp !== undefined ? `, PV ${variacao.hp}` : ""}${variacao.curaFogueira !== undefined ? `, fogueira ${Math.round(variacao.curaFogueira * 100)}%` : ""} (${((Date.now() - t0) / 1000).toFixed(1)} s) ===`);
  console.log(`Vitórias (chefe do ato 1 derrotado): ${r.vitorias}/${n} = ${pct(r.vitorias, n)} ± ${margemDeErro(r.vitorias, n).toFixed(1)} pontos (95%)`);
  console.log(`Mortes: ${r.mortes} — por andar: ${Object.entries(r.mortesPorAndar).sort((a, b) => Number(a[0]) - Number(b[0])).map(([f, c]) => `${f}:${c}`).join("  ")}`);
  console.log(`Vida média dos vencedores ao entrar no ato 2: ${(100 * r.vidaMediaDosVencedores).toFixed(0)}%   Baralho médio no fim: ${r.baralhoMedio.toFixed(1)} cartas`);

  const c = r.chefe;
  if (c.lutas) {
    const media = (a: number, b: number) => (b ? (a / b).toFixed(1) : "-");
    console.log(`Chefe (Rei Ogro): ${c.lutas} lutas, vida média ao entrar ${(100 * c.vidaDeEntrada / c.lutas).toFixed(0)}%, turnos médios ${media(c.turnosTotais, c.lutas)} ` +
      `(vitória ${media(c.turnosEmVitorias, c.vitorias)}, derrota ${media(c.turnosEmDerrotas, c.lutas - c.vitorias)}); ` +
      `dano causado por turno ${media(c.danoCausado, c.turnosTotais)}, recebido por turno ${media(c.danoRecebido, c.turnosTotais)}`);
  }

  const linhas = Object.keys(r.ofertas).map((id) => ({
    id, ofertas: r.ofertas[id]!, escolhas: r.escolhas[id] ?? 0, taxa: (r.escolhas[id] ?? 0) / r.ofertas[id]!,
    vit: r.noBaralhoVitoria[id] ?? 0, der: r.noBaralhoDerrota[id] ?? 0,
  }));
  const so = (a: typeof linhas) => a.map((l) => `  ${nome(l.id).padEnd(20)} oferecida ${String(l.ofertas).padStart(4)}x  escolhida ${String(l.escolhas).padStart(4)}x (${pct(l.escolhas, l.ofertas)})`).join("\n");
  const porTaxa = [...linhas].filter((l) => l.ofertas >= 10).sort((a, b) => b.taxa - a.taxa || b.escolhas - a.escolhas);
  if (process.argv.includes("--tudo")) {
    // Lista completa, da maior para a menor taxa de escolha (todas as cartas oferecidas, sem mínimo de ofertas).
    const todas = [...linhas].sort((a, b) => b.taxa - a.taxa || b.escolhas - a.escolhas);
    console.log("\nTodas as cartas por taxa de escolha:\n" + so(todas));
  } else {
    console.log("\nMais escolhidas (taxa de escolha quando oferecidas, mín. 10 ofertas):\n" + so(porTaxa.slice(0, 8)));
    console.log("\nMenos escolhidas:\n" + so(porTaxa.slice(-8).reverse()));
  }
  const nunca = Object.values(realContent.cards).filter((c) => c.character === character && !c.upgradeOf && c.rarity !== "basic" && !(c.id in r.ofertas));
  if (nunca.length) console.log(`\nNunca oferecidas nas ${n} runs: ${nunca.map((c) => c.name).join(", ")}`);
  const nuncaPega = porTaxa.filter((l) => l.escolhas === 0).map((l) => nome(l.id));
  if (nuncaPega.length) console.log(`Oferecidas e nunca escolhidas: ${nuncaPega.join(", ")}`);

  if (character === "espadachim") {
    console.log("\n=== Loop de compra (Combo com Passo Lateral e Fôlego): primeiro turno, robô joga tudo o que acha bom ===");
    for (const c of CENARIOS_DE_LOOP) {
      const x = analisarLoopDeCompra(realContent, c);
      console.log(`- ${c.nome}\n    cartas/turno: máx ${x.maxCartas}, média ${x.mediaCartas.toFixed(1)}; compras: máx ${x.maxCompras}; Combo máx ${x.maxCombo}; turnos que bateram na trava de ${MAX_CARDS_PER_TURN} cartas: ${x.chegouAoLimite}/${x.sementes}`);
    }
  }
}

if (process.argv[1]?.endsWith("sim.ts")) main();
