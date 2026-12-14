// Simulação realista: dois robôs (genérico e especialista) em três perfis de progressão, em qualquer nível de Ascensão (padrão 0).
// Uso: tsx src/tools/realista.ts --heroi guerreiro --robo especialista --perfil medio --runs 300 [--ascensao 3]     (imprime um JSON com as contagens)
//      tsx src/tools/realista.ts --varredura [--herois guerreiro,mago] [--robo especialista] [--perfil novo] [--runs 200] [--ascensoes 0,4,8] [--nucleos 8] [--saida dir]
//                                (cada herói em cada Ascensão de 0 a 8, em paralelo; imprime a tabela de vitória por nível)
//      --travadas (em qualquer modo): as relíquias que são recompensa de marco começam bloqueadas, como num perfil novo (padrão: tudo liberado)
//      tsx src/tools/realista.ts --tabela dir      (lê os JSON de `dir` e imprime as tabelas)
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { content as realContent } from "../data";
import {
  activeModifiers, buyTalent, lockedIds, essenceFor, combatOptions, createProfile, createRun, finishCombat, levelFromXp, talentPoints, talentsOf, treeBlock, treeOf,
  type Content, type UnlockCondition, type Profile, type RunState,
} from "../engine";
import { botStep, runBotCombat } from "./bot";
import { botStepEspecialista, lutaEspecialista } from "./especialista";

export type Robo = "generico" | "especialista";
export type PerfilDeProgressao = "novo" | "medio" | "quarto" | "metade" | "tresQuartos" | "maximo";

/** O quanto cada tipo de talento vale para o robô (por ponto gasto): vida pesa mais, depois bloqueio/dano e o resto. */
const VALOR_DO_TALENTO: Record<string, number> = { maxHp: 4, heritage: 3, combatBlock: 2.5, cardBlock: 2, cardDamage: 2, relicAmount: 1.8, startCard: 2, firstPotionPoison: 1.8, firstAllyGrowth: 1.8, firstSacrificeDraw: 1.8 };

/**
 * Ramo principal de quem tem árvore nova: o especialista escolhe pelo arquétipo do herói (o mesmo que pesa nas cartas dele: o Necromante e o Guardião do
 * especialista jogam de aliados, então o Ossário e o Bosque); o genérico usa sempre o ramo do meio.
 */
const RAMO_DO_ESPECIALISTA: Record<string, string> = { necromante: "ossario", guardiao: "bosque", assassino: "sangria", elfa: "cacadora", alquimista: "boticario", espadachim: "guarda", bruxa_astral: "minguante" };

function ramoPrincipal(content: Content, character: string, robo: Robo, ramo?: string): string {
  const ramos = treeOf(content, character)!.branches.map((b) => b.id);
  const preferido = ramo ?? (robo === "especialista" ? RAMO_DO_ESPECIALISTA[character] : undefined);
  return preferido && ramos.includes(preferido) ? preferido : ramos[Math.floor(ramos.length / 2)]!;
}

/** Compra, por ordem de prioridade, tudo o que as regras da árvore e os pontos permitem: tronco, ramo principal inteiro, depois os outros ramos. */
function gastarNaArvore(content: Content, p: Profile, character: string, robo: Robo, ramo?: string): Profile {
  const arvore = treeOf(content, character)!;
  const principal = ramoPrincipal(content, character, robo, ramo);
  const ordemDeRamos = ["tronco", principal, ...arvore.branches.map((b) => b.id).filter((id) => id !== principal)];
  const prioridade = talentsOf(content, character).slice().sort((a, b) =>
    ordemDeRamos.indexOf(a.branch ?? "") - ordemDeRamos.indexOf(b.branch ?? "")
    // Fora do tronco e do ramo principal só cabe 1 talento de suporte: o mais caro (o andar mais alto que não seja o final).
    || (a.branch === "tronco" || a.branch === principal ? (a.floor ?? 0) - (b.floor ?? 0) : (b.floor ?? 0) - (a.floor ?? 0))
    || (a.slot ?? 0) - (b.slot ?? 0));
  let atual = p;
  for (;;) {
    const livres = talentPoints(content, atual, character).free;
    const proximo = prioridade.find((t) => {
      const nivel = atual.talents[character]?.[t.id] ?? 0;
      return nivel < t.costs.length && t.costs[nivel]! <= livres && treeBlock(content, atual, character, t) === null;
    });
    if (!proximo) return atual;
    atual = buyTalent(content, atual, character, proximo.id);
  }
}

/** Monta o perfil: "novo" (nada), "médio" (nível 5, ou 12 com árvore nova; metade dos níveis do Santuário) ou "máximo" (nível máximo, 29 pontos gastos). */
export function perfilDeProgressao(content: Content, character: string, perfil: PerfilDeProgressao, robo: Robo = "generico", ramo?: string): Profile {
  const p = createProfile();
  if (perfil === "novo") return p;
  const comArvore = treeOf(content, character) !== undefined;
  // "quarto": nível 8 (6 de 25), para o A1–A2; "metade": nível 15 = metade do teto de pontos (12 de 25), para o A3–A4; "tresQuartos": nível 24 (19 de 25), para o A6; "máximo": nível 30 (o teto), para o A8.
  const nivel = perfil === "medio" ? (comArvore ? 12 : 5) : perfil === "quarto" ? 8 : perfil === "metade" ? 15 : perfil === "tresQuartos" ? 24 : content.progression.levelXp.length + 1;
  p.xp[character] = content.progression.levelXp.slice(0, nivel - 1).reduce((a, b) => a + b, 0);
  let guardado = p;
  if (comArvore) guardado = gastarNaArvore(content, p, character, robo, ramo);
  else for (;;) {
    // Sem árvore nova: do que mais rende por ponto ao que menos rende, até acabarem os pontos.
    const livres = talentPoints(content, guardado, character).free;
    const opcoes = talentsOf(content, character)
      .map((t) => ({ t, nivel: guardado.talents[character]?.[t.id] ?? 0 }))
      .filter(({ t, nivel }) => nivel < t.costs.length && t.costs[nivel]! <= livres)
      .map(({ t, nivel }) => ({ t, valor: (VALOR_DO_TALENTO[t.effects[0]!.type] ?? 1) * (1 / t.costs[nivel]!) }))
      .sort((a, b) => b.valor - a.valor);
    if (opcoes.length === 0) break;
    guardado = buyTalent(content, guardado, character, opcoes[0]!.t.id);
  }
  for (const w of content.progression.workshop) {
    // Santuário por marcos: o "máximo" (quem tenta o A8 pela 1ª vez) tem os marcos até A7; "tresQuartos" (antes do A6), até A5; a "metade" (antes do A4), até A3.
    // Marcos de nível valem se o nível do perfil chega lá; os sem Ascensão (runs, chefes) contam como cumpridos.
    const niveis = w.unlocks
      ? w.unlocks.filter((m) => marcoAte(m.condition, perfil === "maximo" ? 7 : perfil === "tresQuartos" ? 5 : perfil === "metade" ? 3 : 1, nivel)  /* "quarto" e "médio": marcos até A1 */).length
      : perfil === "maximo" || perfil === "tresQuartos" ? w.costs.length : Math.floor(w.costs.length / 2);
    if (niveis > 0) guardado.workshop[w.id] = niveis;
  }
  return guardado;
}

/** O marco do Santuário já foi cumprido por quem chegou à Ascensão `asc` (vencendo até asc) e ao nível `nivel`? */
function marcoAte(c: UnlockCondition, asc: number, nivel: number): boolean {
  if (c.type === "heroLevel") return c.min <= nivel;
  if (c.type === "runWon" || c.type === "runWonByHeroes") return (c.minAscension ?? 0) <= asc;
  return true;
}

export interface Contagens {
  heroi: string; robo: Robo; perfil: PerfilDeProgressao; runs: number;
  /** As relíquias de marco começaram bloqueadas (--travadas). */
  comTravas?: boolean;
  /** Nível de Ascensão das runs (0 = sem Ascensão). */
  ascensao?: number;
  /** Runs que derrotaram o chefe do ato N (1 a 3; a 3ª é a vitória da run). */
  venceAto: number[];
  /** Mortes por "ato:tipo". */
  mortes: Record<string, number>;
  travadas?: number; pocoesPegas: number; pocoesUsadas: Record<string, number>; pocoesSobraram: number;
  ouroGasto: number; melhoradas: number; baralho: number; reliquias: number;
  nivelMedioNoFim: number; ms: number;
  /** Essência total das runs (a média por run sai daqui: ela calibra a curva de XP). */
  essencia?: number;
  /** Por ato (2 e 3): dano do herói nos inimigos do chefe, turnos e lutas contra o chefe. */
  chefe?: Record<string, { dano: number; turnos: number; lutas: number }>;
}

/** `perfilFeito` troca o perfil montado por um à mão (as sondas que isolam uma build usam isto); `ascensao` é o nível de Ascensão (0 a 8). */
/** Relíquias bloqueadas num perfil novo (recompensas de marco ainda não cumprido); heróis, cartas e eventos ficam de fora. */
export function reliquiasTravadas(content: Content): string[] {
  return lockedIds(content, createProfile()).filter((id) => id in content.relics);
}

export function simular(
  content: Content, heroi: string, robo: Robo, perfil: PerfilDeProgressao, n: number, maxPassos = 6000, perfilFeito?: Profile, ascensao = 0, travadas = false, primeiraSemente = 1,
): Contagens {
  const c: Contagens = {
    heroi, robo, perfil, runs: n, ascensao, ...(travadas ? { comTravas: true } : {}), venceAto: [0, 0, 0], mortes: {}, pocoesPegas: 0, pocoesUsadas: { normal: 0, elite: 0, boss: 0 }, pocoesSobraram: 0,
    ouroGasto: 0, melhoradas: 0, baralho: 0, reliquias: 0, nivelMedioNoFim: levelFromXp(content, 0), ms: 0,
    chefe: { "2": { dano: 0, turnos: 0, lutas: 0 }, "3": { dano: 0, turnos: 0, lutas: 0 } },
  };
  const modificadores = activeModifiers(content, perfilFeito ?? perfilDeProgressao(content, heroi, perfil, robo), heroi);
  const passo = robo === "generico" ? botStep : botStepEspecialista;
  const locked = travadas ? reliquiasTravadas(content) : [];
  const t0 = performance.now();
  // primeiraSemente: divide uma medição grande em pedaços (sementes primeiraSemente .. primeiraSemente+n-1).
  for (let seed = primeiraSemente; seed < primeiraSemente + n; seed++) {
    let run: RunState = createRun(content, { seed, character: heroi, modifiers: modificadores, ascension: ascensao, locked });
    let ultimaLuta: { ato: number; tipo: string; venceu: boolean } | null = null;
    for (let i = 0; i < maxPassos && run.phase !== "dead" && run.phase !== "won"; i++) {
      if (run.phase === "combat") {
        const opts = combatOptions(content, run);
        const tipo = opts.kind ?? "normal";
        let luta: ReturnType<typeof runBotCombat> | ReturnType<typeof lutaEspecialista>;
        try {
          luta = robo === "generico" ? runBotCombat(content, opts) : lutaEspecialista(content, opts);
        } catch (e) {
          // Luta sem fim (o robô não consegue matar o chefe que invoca sem parar): conta como derrota, e fica no relatório.
          if (!(e instanceof Error) || e.message !== "Combate não terminou") throw e;
          c.travadas = (c.travadas ?? 0) + 1;
          ultimaLuta = { ato: run.act, tipo, venceu: false };
          run = { ...run, phase: "dead" };
          break;
        }
        c.pocoesUsadas[tipo] = (c.pocoesUsadas[tipo] ?? 0) + (opts.potions?.length ?? 0) - luta.state.potions.length;
        ultimaLuta = { ato: run.act, tipo, venceu: luta.result === "won" };
        if (tipo === "boss" && luta.result === "won" && run.act >= 1 && run.act <= 3) c.venceAto[run.act - 1]!++;
        if (tipo === "boss" && (run.act === 2 || run.act === 3)) {
          const b = c.chefe![String(run.act)]!;
          for (const ev of luta.events) {
            if (ev.type === "damage" && typeof ev.target === "number") b.dano += ev.hpLost;
            else if (ev.type === "hpLoss" && typeof ev.target === "number") b.dano += ev.amount;
          }
          b.turnos += luta.state.turn;
          b.lutas++;
        }
        run = finishCombat(content, run, luta.state);
      } else {
        const antes = run;
        run = passo(content, run);
        if (run.potions.length > antes.potions.length) c.pocoesPegas += run.potions.length - antes.potions.length;
        if (antes.phase === "shop" && run.gold < antes.gold) c.ouroGasto += antes.gold - run.gold;
        else if (antes.phase === "shop" && run.gold === antes.gold && run.deck.length < antes.deck.length) c.ouroGasto += 0;
      }
    }
    if (run.phase !== "won") {
      const k = ultimaLuta ? `${ultimaLuta.ato}:${ultimaLuta.tipo}` : "0:?";
      c.mortes[k] = (c.mortes[k] ?? 0) + 1;
    }
    c.essencia = (c.essencia ?? 0) + essenceFor(content, run, run.phase === "won").total;
    c.pocoesSobraram += run.potions.length;
    c.melhoradas += run.deck.filter((x) => x.id.endsWith("+")).length;
    c.baralho += run.deck.length;
    c.reliquias += run.relics.length;
  }
  c.ms = performance.now() - t0;
  return c;
}

// ---------- Tabelas ----------

const pc = (k: number, n: number) => `${((100 * k) / n).toFixed(0)}%`.padStart(4);

function tabelas(dir: string): string[] {
  const todos = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")) as Contagens);
  const ordemH = ["guerreiro", "mago", "elfa", "espadachim", "bruxa_astral", "alquimista", "guardiao", "necromante", "assassino"];
  const ordemP: PerfilDeProgressao[] = ["novo", "medio", "maximo"];
  const out: string[] = [];
  out.push("Vitória por ato (A1 | A2 | run) e vida: % das runs. Linha: herói, robô; colunas: perfil novo / médio / máximo");
  out.push("herói        robô          novo A1/A2/run     médio A1/A2/run    máximo A1/A2/run");
  for (const h of ordemH) for (const r of ["generico", "especialista"] as Robo[]) {
    const cel = ordemP.map((p) => {
      const c = todos.find((x) => x.heroi === h && x.robo === r && x.perfil === p);
      return c ? `${pc(c.venceAto[0]!, c.runs)} ${pc(c.venceAto[1]!, c.runs)} ${pc(c.venceAto[2]!, c.runs)}` : "   -";
    });
    out.push(`${h.padEnd(12)} ${r.padEnd(12)}  ${cel.join("      ")}`);
  }
  out.push("");
  out.push("Por herói/robô/perfil: poções pegas/usadas(normal+elite+chefe)/sobraram por run | ouro gasto | melhoradas | baralho | relíquias | ms por run | onde morre (ato:tipo)");
  for (const h of ordemH) for (const r of ["generico", "especialista"] as Robo[]) for (const p of ordemP) {
    const c = todos.find((x) => x.heroi === h && x.robo === r && x.perfil === p);
    if (!c) continue;
    const u = c.pocoesUsadas;
    const mortes = Object.entries(c.mortes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}=${pc(v, c.runs).trim()}`).join(" ");
    out.push(`${h.slice(0, 6)} ${r.slice(0, 4)} ${p.slice(0, 3)}: pç ${(c.pocoesPegas / c.runs).toFixed(1)}/${((u["normal"]! + u["elite"]! + u["boss"]!) / c.runs).toFixed(1)}(${u["normal"]}+${u["elite"]}+${u["boss"]})/${(c.pocoesSobraram / c.runs).toFixed(1)} | ouro ${(c.ouroGasto / c.runs).toFixed(0)} | +${(c.melhoradas / c.runs).toFixed(1)} | ${(c.baralho / c.runs).toFixed(1)} | ${(c.reliquias / c.runs).toFixed(1)} | ${(c.ms / c.runs).toFixed(0)}ms | ${mortes}`);
  }
  return out;
}

// ---------- Varredura de Ascensão ----------
//
// `--varredura`: cada herói em cada nível de Ascensão (0 ao último), um processo por par herói/nível (as sementes são as mesmas 1..n em
// todos os níveis, então a curva compara as mesmas runs). Imprime a vitória da run por nível, com o erro padrão em pontos percentuais.

/** Tabela herói × nível de Ascensão: vitória da run (%) ± erro padrão (pontos percentuais). */
export function tabelaDeAscensao(todos: Contagens[]): string[] {
  const niveis = [...new Set(todos.map((c) => c.ascensao ?? 0))].sort((a, b) => a - b);
  const herois = [...new Set(todos.map((c) => c.heroi))];
  const exemplo = todos[0];
  const out: string[] = [];
  if (!exemplo) return out;
  out.push(`Vitória da run por nível de Ascensão (robô ${exemplo.robo}, perfil ${exemplo.perfil}, ${exemplo.comTravas ? "relíquias travadas" : "tudo liberado"}, ${exemplo.runs} runs por célula; ± erro padrão em p.p.)`);
  out.push(`${"herói".padEnd(12)}${niveis.map((a) => `A${a}`.padStart(11)).join("")}`);
  for (const h of herois) {
    const cel = niveis.map((a) => {
      const c = todos.find((x) => x.heroi === h && (x.ascensao ?? 0) === a);
      if (!c) return "-".padStart(11);
      const p = c.venceAto[2]! / c.runs;
      return `${(100 * p).toFixed(1)}±${(100 * Math.sqrt((p * (1 - p)) / c.runs)).toFixed(1)}`.padStart(11);
    });
    out.push(`${h.padEnd(12)}${cel.join("")}`);
  }
  return out;
}

/** Roda um processo do próprio realista.ts e devolve as contagens que ele imprime. */
function rodarSimulacao(args: string[]): Promise<Contagens> {
  return new Promise((resolve, reject) => {
    const filho = spawn("node_modules/.bin/tsx", ["src/tools/realista.ts", ...args], { stdio: ["ignore", "pipe", "inherit"] });
    let saida = "";
    filho.stdout.on("data", (d: Buffer) => { saida += d.toString(); });
    filho.on("exit", (code) => (code === 0 ? resolve(JSON.parse(saida) as Contagens) : reject(new Error(`realista.ts ${args.join(" ")} saiu com ${code}`))));
  });
}

async function varredura(arg: (nome: string) => string | undefined): Promise<void> {
  const herois = arg("--herois")?.split(",") ?? Object.keys(realContent.characters);
  const robo = (arg("--robo") ?? "especialista") as Robo;
  const perfil = (arg("--perfil") ?? "novo") as PerfilDeProgressao;
  const runs = arg("--runs") ?? "200";
  const nucleos = Number(arg("--nucleos") ?? 8);
  const dir = arg("--saida");
  if (dir) mkdirSync(dir, { recursive: true });
  const niveis = arg("--ascensoes")?.split(",").map(Number) ?? Array.from({ length: realContent.ascension.length + 1 }, (_, a) => a);
  const travadas = process.argv.includes("--travadas");
  const fila = herois.flatMap((h) => niveis.map((a) => ({ h, a })));
  const feitas: Contagens[] = [];
  const um = async (): Promise<void> => {
    for (let t = fila.shift(); t; t = fila.shift()) {
      const c = await rodarSimulacao(["--heroi", t.h, "--robo", robo, "--perfil", perfil, "--runs", runs, "--ascensao", String(t.a), ...(travadas ? ["--travadas"] : [])]);
      feitas.push(c);
      if (dir) writeFileSync(`${dir}/${t.h}-A${t.a}.json`, JSON.stringify(c));
    }
  };
  await Promise.all(Array.from({ length: nucleos }, um));
  feitas.sort((x, y) => herois.indexOf(x.heroi) - herois.indexOf(y.heroi) || (x.ascensao ?? 0) - (y.ascensao ?? 0));
  console.log(tabelaDeAscensao(feitas).join("\n"));
}

// ---------- Medição de progressão e de cartas (robô genérico, em paralelo) ----------
//
// `--medicao`: planeja as tarefas (peça de progressão por peça, e as cartas de Mago, Elfa e Espadachim), roda cada uma em um processo
// (as sementes são fixas: o resultado não depende de quantos processos rodam), junta e grava tudo em `relatorios/medicao-1/`.

type Peca = { tipo: "base" } | { tipo: "workshop"; id: string } | { tipo: "grupo"; grupo: string };
export interface Tarefa { id: string; heroi: string; peca: Peca; de: number; ate: number; coletar: boolean }

/** Os talentos agrupados pelo tipo do efeito: vida, cartas iniciais, relíquia, Herança e a mecânica própria da classe. */
const GRUPO_DO_TALENTO: Record<string, string> = {
  maxHp: "talentos: vida", cardDamage: "talentos: cartas iniciais", cardBlock: "talentos: cartas iniciais", cardStatus: "talentos: cartas iniciais",
  startCard: "talentos: cartas iniciais", relicAmount: "talentos: relíquia", relicDraw: "talentos: relíquia", heritage: "talentos: Herança",
};
const grupoDe = (t: { effects: { type: string }[] }) => GRUPO_DO_TALENTO[t.effects[0]!.type] ?? "talentos: mecânica da classe";

function perfilDaPeca(content: Content, heroi: string, peca: Peca): Profile {
  const p = createProfile();
  if (peca.tipo === "workshop") p.workshop[peca.id] = content.progression.workshop.find((w) => w.id === peca.id)!.costs.length;
  if (peca.tipo === "grupo") {
    for (const t of talentsOf(content, heroi)) if (grupoDe(t) === peca.grupo) (p.talents[heroi] ??= {})[t.id] = t.costs.length;
  }
  return p;
}

interface CartaMedida { of: number; es: number; jo: number; cr: number; ca3: number; ca2: number }
export interface Medida {
  tarefa: Tarefa; runs: number; ato2: number; ato3: number; venceu: number; ms: number;
  cartas: Record<string, CartaMedida>;
  /** Por ato (2 e 3): dano total causado nos inimigos dos chefes, turnos e lutas. */
  chefe: Record<string, { dano: number; turnos: number; lutas: number }>;
}

const base = (id: string) => id.replace(/\+$/, "");

export function medir(content: Content, t: Tarefa, maxPassos = 6000): Medida {
  const m: Medida = { tarefa: t, runs: 0, ato2: 0, ato3: 0, venceu: 0, ms: 0, cartas: {}, chefe: { "2": { dano: 0, turnos: 0, lutas: 0 }, "3": { dano: 0, turnos: 0, lutas: 0 } } };
  const carta = (id: string) => (m.cartas[base(id)] ??= { of: 0, es: 0, jo: 0, cr: 0, ca3: 0, ca2: 0 });
  const mods = activeModifiers(content, perfilDaPeca(content, t.heroi, t.peca), t.heroi);
  const t0 = performance.now();
  for (let seed = t.de; seed <= t.ate; seed++) {
    let run: RunState = createRun(content, { seed, character: t.heroi, modifiers: mods });
    let ofertaVista = "";
    let lojaVista = "";
    for (let i = 0; i < maxPassos && run.phase !== "dead" && run.phase !== "won"; i++) {
      if (run.phase === "combat") {
        const opts = combatOptions(content, run);
        const luta = runBotCombat(content, opts);
        if (t.coletar) {
          for (const ev of luta.events) if (ev.type === "cardPlayed") carta(ev.card.id).jo++;
          if (opts.kind === "boss" && (run.act === 2 || run.act === 3)) {
            const c = m.chefe[String(run.act)]!;
            for (const ev of luta.events) {
              if (ev.type === "damage" && typeof ev.target === "number") c.dano += ev.hpLost;
              else if (ev.type === "hpLoss" && typeof ev.target === "number") c.dano += ev.amount;
            }
            c.turnos += luta.turns;
            c.lutas++;
          }
        }
        run = finishCombat(content, run, luta.state);
        continue;
      }
      if (t.coletar && run.phase === "reward" && run.reward && ofertaVista !== `${run.act}:${run.fights}`) {
        ofertaVista = `${run.act}:${run.fights}`;
        for (const id of run.reward.cards) carta(id).of++;
      }
      if (t.coletar && run.phase === "shop" && run.shop && lojaVista !== `${run.act}:${run.fights}`) {
        lojaVista = `${run.act}:${run.fights}`;
        for (const x of run.shop.cards) carta(x.id).of++;
      }
      const antes = run;
      run = botStep(content, run);
      if (t.coletar && (antes.phase === "reward" || antes.phase === "shop") && run.deck.length > antes.deck.length) {
        const vistos = new Set(antes.deck.map((c) => c.uid));
        for (const c of run.deck) if (!vistos.has(c.uid)) carta(c.id).es++;
      }
    }
    m.runs++;
    const chegou = run.phase === "won" || run.act >= 3;
    const chegou2 = run.phase === "won" || run.act >= 2;
    if (chegou2) m.ato2++;
    if (chegou) m.ato3++;
    if (run.phase === "won") m.venceu++;
    if (t.coletar) for (const id of new Set(run.deck.map((c) => base(c.id)))) { const c = carta(id); c.cr++; if (chegou) c.ca3++; if (chegou2) c.ca2++; }
  }
  m.ms = performance.now() - t0;
  return m;
}

const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);

/** Roda as tarefas em até `nucleos` processos; devolve `null` se passou do limite de tempo. */
async function rodarTarefas(tarefas: Tarefa[], dirTmp: string, nucleos: number, limiteMs: number): Promise<Medida[] | null> {
  const inicio = Date.now();
  const fila = [...tarefas];
  const filhos = new Set<ReturnType<typeof spawn>>();
  let estourou = false;
  const um = (): Promise<void> => new Promise((resolve) => {
    const t = fila.shift();
    if (!t) { resolve(); return; }
    const filho = spawn("node_modules/.bin/tsx", ["src/tools/realista.ts", "--tarefa", JSON.stringify(t), "--saida", `${dirTmp}/${t.id}.json`], { stdio: "ignore" });
    filhos.add(filho);
    filho.on("exit", () => { filhos.delete(filho); if (Date.now() - inicio > limiteMs) estourou = true; resolve(um()); });
  });
  const limite = setTimeout(() => { estourou = true; fila.length = 0; for (const f of filhos) f.kill(); }, limiteMs);
  await Promise.all(Array.from({ length: nucleos }, um));
  clearTimeout(limite);
  if (estourou) return null;
  return tarefas.map((t) => JSON.parse(readFileSync(`${dirTmp}/${t.id}.json`, "utf8")) as Medida);
}

function somar(ms: Medida[]): Medida {
  const r: Medida = { tarefa: ms[0]!.tarefa, runs: 0, ato2: 0, ato3: 0, venceu: 0, ms: 0, cartas: {}, chefe: { "2": { dano: 0, turnos: 0, lutas: 0 }, "3": { dano: 0, turnos: 0, lutas: 0 } } };
  for (const m of ms) {
    r.runs += m.runs; r.ato2 += m.ato2; r.ato3 += m.ato3; r.venceu += m.venceu; r.ms += m.ms;
    for (const [id, c] of Object.entries(m.cartas)) {
      const x = (r.cartas[id] ??= { of: 0, es: 0, jo: 0, cr: 0, ca3: 0, ca2: 0 });
      x.of += c.of; x.es += c.es; x.jo += c.jo; x.cr += c.cr; x.ca3 += c.ca3; x.ca2 += c.ca2;
    }
    for (const a of ["2", "3"]) { r.chefe[a]!.dano += m.chefe[a]!.dano; r.chefe[a]!.turnos += m.chefe[a]!.turnos; r.chefe[a]!.lutas += m.chefe[a]!.lutas; }
  }
  return r;
}

async function medicao(): Promise<void> {
  const dir = "relatorios/medicao-1";
  const tmp = `${dir}/.tmp`;
  mkdirSync(tmp, { recursive: true });
  const tarefas: Tarefa[] = [];
  const herois1 = ["guerreiro", "espadachim", "alquimista"];
  const pecas = (h: string): { nome: string; peca: Peca }[] => [
    { nome: "base (perfil novo)", peca: { tipo: "base" } },
    ...realContent.progression.workshop.map((w) => ({ nome: `santuário: ${w.name}`, peca: { tipo: "workshop", id: w.id } as Peca })),
    ...[...new Set(talentsOf(realContent, h).map(grupoDe))].map((g) => ({ nome: g, peca: { tipo: "grupo", grupo: g } as Peca })),
  ];
  for (const h of herois1) pecas(h).forEach((p, i) => tarefas.push({ id: `prog-${h}-${i}`, heroi: h, peca: p.peca, de: 1, ate: 200, coletar: false }));
  for (const h of ["mago", "elfa", "espadachim"]) for (let k = 0; k < 10; k++) tarefas.push({ id: `cartas-${h}-${k}`, heroi: h, peca: { tipo: "base" }, de: 1 + k * 30, ate: (k + 1) * 30, coletar: true });
  const feitas = await rodarTarefas(tarefas, tmp, 10, 5 * 60_000);
  if (!feitas) { console.log("Passou de 5 minutos e foi interrompido. Reduza as runs ou rode por partes."); rmSync(tmp, { recursive: true, force: true }); return; }
  rmSync(tmp, { recursive: true, force: true });

  // 1) Progressão
  const linhas: string[] = ["heroi,peca,runs,vitoria_run_pct,chegada_ato3_pct,delta_vitoria_pp,delta_ato3_pp"];
  const bruto: unknown[] = [];
  const delta = new Map<string, Record<string, { v: number; a: number }>>();
  for (const h of herois1) {
    const lista = pecas(h);
    const medidas = lista.map((p, i) => ({ p, m: feitas[tarefas.findIndex((t) => t.id === `prog-${h}-${i}`)]! }));
    const b = medidas[0]!.m;
    for (const { p, m } of medidas) {
      const dv = pct(m.venceu, m.runs) - pct(b.venceu, b.runs), da = pct(m.ato3, m.runs) - pct(b.ato3, b.runs);
      linhas.push(`${h},${p.nome},${m.runs},${pct(m.venceu, m.runs).toFixed(1)},${pct(m.ato3, m.runs).toFixed(1)},${dv.toFixed(1)},${da.toFixed(1)}`);
      bruto.push({ heroi: h, peca: p.nome, runs: m.runs, venceu: m.venceu, ato3: m.ato3, ms: m.ms });
      if (p.peca.tipo !== "base") { const d = delta.get(p.nome) ?? {}; d[h] = { v: dv, a: da }; delta.set(p.nome, d); }
    }
  }
  writeFileSync(`${dir}/progressao.json`, JSON.stringify(bruto, null, 1));
  writeFileSync(`${dir}/progressao.csv`, linhas.join("\n") + "\n");

  // 2) Cartas e chefes
  const csv: string[] = ["heroi,carta,oferecida_por_run,escolhida_por_run,jogada_por_run,runs_com,ato3_com_pct,runs_sem,ato3_sem_pct,delta_ato3_pp,ato2_com_pct,ato2_sem_pct,delta_ato2_pp"];
  const cartasJson: Record<string, unknown> = {};
  const extremos: string[] = [];
  const chefes: string[] = [];
  for (const h of ["mago", "elfa", "espadachim"]) {
    const m = somar(feitas.filter((x) => x.tarefa.id.startsWith(`cartas-${h}-`)));
    const linhasH = Object.entries(m.cartas).map(([id, c]) => {
      const sem = m.runs - c.cr, ato3Sem = m.ato3 - c.ca3;
      const a2 = pct(c.ca2, c.cr), a2Sem = pct(m.ato2 - c.ca2, sem);
      // A Elfa quase nunca chega ao Ato 3 com o robô genérico: para ela o ranking usa a chegada ao Ato 2.
      const ref3 = m.ato3 >= 15;
      return { id, c, sem, dA: ref3 ? pct(c.ca3, c.cr) - pct(ato3Sem, sem) : a2 - a2Sem, com: ref3 ? pct(c.ca3, c.cr) : a2, semP: ref3 ? pct(ato3Sem, sem) : a2Sem, d3: pct(c.ca3, c.cr) - pct(ato3Sem, sem), a2, a2Sem };
    });
    for (const x of linhasH) {
      csv.push(`${h},${realContent.cards[x.id]?.name ?? x.id},${(x.c.of / m.runs).toFixed(2)},${(x.c.es / m.runs).toFixed(2)},${(x.c.jo / m.runs).toFixed(1)},${x.c.cr},${x.com.toFixed(1)},${x.sem},${pct(m.ato3 - x.c.ca3, x.sem).toFixed(1)},${x.d3.toFixed(1)},${x.a2.toFixed(1)},${x.a2Sem.toFixed(1)},${(x.a2 - x.a2Sem).toFixed(1)}`);
    }
    cartasJson[h] = m;
    const usaveis = linhasH.filter((x) => x.c.cr >= 20 && x.sem >= 20).sort((a, b) => b.dA - a.dA);
    if (h !== "espadachim") {
      const fmt = (x: (typeof linhasH)[number]) => `${(realContent.cards[x.id]?.name ?? x.id).slice(0, 20).padEnd(20)} ${(x.c.of / m.runs).toFixed(2).padStart(5)} ${(x.c.es / m.runs).toFixed(2).padStart(5)} ${(x.c.jo / m.runs).toFixed(1).padStart(5)} ${x.com.toFixed(0).padStart(4)}% ${x.semP.toFixed(0).padStart(4)}% ${(x.dA >= 0 ? "+" : "") + x.dA.toFixed(0)}`;
      extremos.push(`${h.toUpperCase()} (${m.runs} runs; ${m.ato3} chegaram ao A3${m.ato3 < 15 ? " — poucos: ranking e colunas A+/A- usam a chegada ao Ato 2" : ""}; 4 melhores e 4 piores; tudo em cartas.csv)`);
      extremos.push("carta                 ofer. escol. jogada   A+    A-   Δpp");
      for (const x of [...usaveis.slice(0, 4), ...usaveis.slice(-4)]) extremos.push(fmt(x));
    }
    const c2 = m.chefe["2"]!, c3 = m.chefe["3"]!;
    chefes.push(`${h.padEnd(10)} ${(c2.dano / Math.max(1, c2.turnos)).toFixed(1).padStart(6)} (${c2.lutas} lutas) ${(c3.dano / Math.max(1, c3.turnos)).toFixed(1).padStart(6)} (${c3.lutas} lutas)`);
  }
  writeFileSync(`${dir}/cartas.csv`, csv.join("\n") + "\n");
  writeFileSync(`${dir}/cartas.json`, JSON.stringify(cartasJson));

  const saida: string[] = ["PESO DE CADA PROGRESSÃO (200 runs, genérico; Δ em pontos percentuais sobre o perfil novo)"];
  const bases = herois1.map((h) => { const m = feitas.find((x) => x.tarefa.id === `prog-${h}-0`)!; return `${h} ${pct(m.venceu, m.runs).toFixed(0)}% run / ${pct(m.ato3, m.runs).toFixed(0)}% A3`; });
  saida.push(`base: ${bases.join(" | ")}`);
  saida.push("peça                                   Guerreiro      Espadachim     Alquimista     (Δ run / Δ A3)");
  const ordem = [...delta.entries()].sort((a, b) => {
    const media = (d: Record<string, { v: number }>) => Object.values(d).reduce((t, x) => t + x.v, 0) / Math.max(1, Object.keys(d).length);
    return media(b[1]) - media(a[1]);
  });
  for (const [nome, d] of ordem) {
    const f = (h: string) => (d[h] ? `${d[h]!.v >= 0 ? "+" : ""}${d[h]!.v.toFixed(0)}/${d[h]!.a >= 0 ? "+" : ""}${d[h]!.a.toFixed(0)}`.padEnd(14) : "-".padEnd(14));
    saida.push(`${nome.slice(0, 38).padEnd(38) } ${f("guerreiro")} ${f("espadachim")} ${f("alquimista")}`);
  }
  saida.push("");
  saida.push("CARTAS DE MAGO E ELFA (300 runs, perfil novo, genérico)");
  saida.push(...extremos);
  saida.push("DANO MÉDIO POR TURNO NOS CHEFES (todos os efeitos, pelas lutas vencidas ou não) — Ato 2 | Ato 3");
  saida.push(...chefes);
  console.log(saida.join("\n"));
}

function main(): void {
  const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i >= 0 ? process.argv[i + 1] : undefined; };
  const tarefa = arg("--tarefa");
  if (tarefa) { writeFileSync(arg("--saida")!, JSON.stringify(medir(realContent, JSON.parse(tarefa) as Tarefa))); return; }
  if (process.argv.includes("--medicao")) { void medicao(); return; }
  if (process.argv.includes("--varredura")) { void varredura(arg); return; }
  const dir = arg("--tabela");
  if (dir) { console.log(tabelas(dir).join("\n")); return; }
  const c = simular(realContent, arg("--heroi") ?? "guerreiro", (arg("--robo") ?? "generico") as Robo, (arg("--perfil") ?? "novo") as PerfilDeProgressao, Number(arg("--runs") ?? 300), 6000, undefined, Number(arg("--ascensao") ?? 0), process.argv.includes("--travadas"));
  console.log(JSON.stringify(c));
}
if (process.argv[1]?.endsWith("realista.ts")) main();
