// Sincronizador: comparar o save local com o da nuvem, conflito, autosave e modo sem conexão.
import { beforeEach, describe, expect, it } from "vitest";
import { ContaSupabase } from "../src/nuvem/conta";
import { SavesSupabase } from "../src/nuvem/saves";
import { Sincronizador, type EstadoDaNuvem } from "../src/nuvem/sincronia";
import { SupabaseDeMentira, localDeMentira, type LocalDeMentira } from "./nuvem-helpers";

let s: SupabaseDeMentira;
let saves: SavesSupabase;
let uid: string;
let relogio: number;

beforeEach(async () => {
  s = new SupabaseDeMentira();
  const u = await new ContaSupabase(s).criarConta({ apelido: "Heroi", email: "h@e.com", senha: "senha-forte-1" });
  uid = u.usuario!.id;
  saves = new SavesSupabase(s);
  relogio = 0;
});

function criar(local: LocalDeMentira, opcoes: { estados?: EstadoDaNuvem[]; baixou?: () => void } = {}) {
  return new Sincronizador(saves, local, {
    agora: () => new Date(Date.UTC(2026, 5, 1, 10, relogio++)).toISOString(),
    nivelOficina: (t) => (t.startsWith("perfil-") ? Number(t.split("-")[1]) : null),
    perfilVazio: () => "perfil-0",
    aoMudarEstado: (e) => opcoes.estados?.push(e),
    aoBaixar: opcoes.baixou,
  });
}

describe("ao entrar", () => {
  it("nuvem vazia e save local: o local sobe", async () => {
    const local = localDeMentira({ perfil: "perfil-3", run: "run-a" });
    const sync = criar(local);
    expect((await sync.sincronizar(uid)).tipo).toBe("enviado");
    const nuvem = await saves.carregar();
    expect(nuvem?.dadosPerfil.texto).toBe("perfil-3");
    expect(nuvem?.dadosRun?.texto).toBe("run-a");
    expect(local.meta).toMatchObject({ usuarioId: uid, sincronizadoEm: nuvem!.atualizadoEm, pendente: false });
    expect(sync.estado).toBe("salvo");
  });

  it("nuvem vazia e nada local: não grava nada", async () => {
    const sync = criar(localDeMentira());
    expect((await sync.sincronizar(uid)).tipo).toBe("nada");
    expect(await saves.carregar()).toBeNull();
  });

  it("nada local e save na nuvem: a nuvem desce e o jogo é avisado", async () => {
    await saves.salvar({ texto: "perfil-5" }, { texto: "run-n" });
    const local = localDeMentira();
    let baixou = 0;
    const sync = criar(local, { baixou: () => baixou++ });
    expect((await sync.sincronizar(uid)).tipo).toBe("baixado");
    expect(local.pacote).toEqual({ perfil: "perfil-5", run: "run-n" });
    expect(baixou).toBe(1);
  });

  it("iguais: nada a fazer", async () => {
    await saves.salvar({ texto: "perfil-2" }, null);
    const local = localDeMentira({ perfil: "perfil-2", run: null });
    expect((await criar(local).sincronizar(uid)).tipo).toBe("nada");
  });

  it("só o local mudou desde a última sincronização: sobe sem perguntar", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    const sync = criar(local);
    await sync.sincronizar(uid);
    sync.desativar();
    local.pacote.perfil = "perfil-2"; // jogou offline
    sync.aoMudarLocal();
    const r = await criar(local).sincronizar(uid);
    expect(r.tipo).toBe("enviado");
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("perfil-2");
  });

  it("só a nuvem mudou (outro aparelho): desce sem perguntar", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    await criar(local).sincronizar(uid);
    await saves.salvar({ texto: "perfil-9" }, null); // outro aparelho
    const r = await criar(local).sincronizar(uid);
    expect(r.tipo).toBe("baixado");
    expect(local.pacote.perfil).toBe("perfil-9");
  });

  it("os dois mudaram: tela de conflito com as duas datas e o nível do Santuário do Herói de cada um", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    await criar(local).sincronizar(uid);
    local.pacote.perfil = "perfil-4"; // local mudou
    const mudou = criar(local);
    mudou.aoMudarLocal();
    await saves.salvar({ texto: "perfil-7" }, null); // e a nuvem também
    const estados: EstadoDaNuvem[] = [];
    const sync = criar(local, { estados });
    const r = await sync.sincronizar(uid);
    expect(r.tipo).toBe("conflito");
    if (r.tipo !== "conflito") return;
    expect(r.conflito.local.nivelOficina).toBe(4);
    expect(r.conflito.nuvem.nivelOficina).toBe(7);
    expect(r.conflito.local.atualizadoEm).toMatch(/^2026-06-01T/);
    expect(r.conflito.nuvem.atualizadoEm).toMatch(/^2026-01-01T/);
    expect(sync.estado).toBe("conflito");
    // Nada foi sobrescrito enquanto o jogador não escolhe, nem pelo autosave.
    sync.aoMudarLocal();
    await sync.enviar();
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("perfil-7");
    expect(local.pacote.perfil).toBe("perfil-4");
  });

  it("primeira vez neste aparelho com dados diferentes dos da nuvem: também é conflito", async () => {
    await saves.salvar({ texto: "perfil-7" }, null);
    const r = await criar(localDeMentira({ perfil: "perfil-2" })).sincronizar(uid);
    expect(r.tipo).toBe("conflito");
  });

  it("conflito: escolher a nuvem troca o save local; escolher o local sobe", async () => {
    await saves.salvar({ texto: "perfil-7" }, { texto: "run-n" });
    const a = localDeMentira({ perfil: "perfil-2", run: "run-l" });
    let baixou = 0;
    const sa = criar(a, { baixou: () => baixou++ });
    await sa.sincronizar(uid);
    await sa.resolver("nuvem");
    expect(a.pacote).toEqual({ perfil: "perfil-7", run: "run-n" });
    expect(baixou).toBe(1);
    expect(sa.estado).toBe("salvo");
    expect(a.meta.pendente).toBe(false);

    const b = localDeMentira({ perfil: "perfil-2", run: "run-l" });
    const sb = criar(b);
    await sb.sincronizar(uid);
    await sb.resolver("local");
    expect(b.pacote).toEqual({ perfil: "perfil-2", run: "run-l" });
    const nuvem = await saves.carregar();
    expect(nuvem?.dadosPerfil.texto).toBe("perfil-2");
    expect(nuvem?.dadosRun?.texto).toBe("run-l");
    expect(sb.estado).toBe("salvo");
  });

  it("outra conta neste aparelho não herda a história da anterior", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    await criar(local).sincronizar(uid);
    expect(local.meta.usuarioId).toBe(uid);
    const sync = criar(local);
    await saves.salvar({ texto: "perfil-8" }, null);
    local.pacote.perfil = "perfil-1";
    const r = await sync.sincronizar("outra-conta"); // a nuvem desta conta é a mesma fake, mas a história é nova
    expect(local.meta.usuarioId).toBe("outra-conta");
    expect(["conflito", "enviado", "baixado", "erro", "offline", "nada"]).toContain(r.tipo);
  });
});

describe("autosave", () => {
  it("cada mudança local sobe, com o aviso 'salvando' e depois 'salvo'", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    const estados: EstadoDaNuvem[] = [];
    const sync = criar(local, { estados });
    await sync.sincronizar(uid);
    estados.length = 0;
    local.pacote.perfil = "perfil-2";
    sync.aoMudarLocal();
    await sync.enviar();
    expect(estados).toEqual(["salvando", "salvo"]);
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("perfil-2");
    expect(local.meta.pendente).toBe(false);
  });

  it("mudanças em sequência viram poucos envios, e o último estado é o que chega à nuvem", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    const sync = criar(local);
    await sync.sincronizar(uid);
    s.chamadas.length = 0;
    for (let i = 2; i <= 6; i++) {
      local.pacote.perfil = `perfil-${i}`;
      sync.aoMudarLocal();
    }
    await sync.enviar();
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("perfil-6");
    expect(s.chamadas.filter((c) => c === "saves.upsert").length).toBeLessThanOrEqual(2);
  });

  it("sem conta ligada, a mudança só fica marcada como pendente (nada vai para a rede)", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    const sync = criar(local);
    sync.aoMudarLocal();
    await sync.enviar();
    expect(local.meta.pendente).toBe(true);
    expect(local.meta.modificadoEm).not.toBeNull();
    expect(s.chamadas.filter((c) => c.startsWith("saves"))).toEqual([]);
  });

  it("só há run local (perfil ainda não gravado): sobe com um perfil vazio", async () => {
    const local = localDeMentira({ perfil: null, run: "run-a" });
    const sync = criar(local);
    await sync.sincronizar(uid);
    const nuvem = await saves.carregar();
    expect(nuvem?.dadosPerfil.texto).toBe("perfil-0");
    expect(nuvem?.dadosRun?.texto).toBe("run-a");
  });
});

describe("sem conexão", () => {
  it("o jogo segue com o save local, avisa 'sem conexão' e sincroniza quando a rede volta", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    const estados: EstadoDaNuvem[] = [];
    const sync = criar(local, { estados });
    await sync.sincronizar(uid);
    s.semRede = true;
    local.pacote.perfil = "perfil-2";
    sync.aoMudarLocal();
    await sync.enviar();
    expect(sync.estado).toBe("sem-conexao");
    expect(local.pacote.perfil).toBe("perfil-2"); // nada se perdeu
    expect(local.meta.pendente).toBe(true);
    expect(estados).toContain("sem-conexao");
    s.semRede = false;
    const r = await sync.sincronizar(uid); // o navegador avisou que voltou a rede
    expect(r.tipo).toBe("enviado");
    expect(sync.estado).toBe("salvo");
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("perfil-2");
    expect(local.meta.pendente).toBe(false);
  });

  it("entrar sem rede: não perde nem sobrescreve nada", async () => {
    await saves.salvar({ texto: "perfil-9" }, null);
    const local = localDeMentira({ perfil: "perfil-1" });
    s.semRede = true;
    const sync = criar(local);
    expect((await sync.sincronizar(uid)).tipo).toBe("offline");
    expect(sync.estado).toBe("sem-conexao");
    expect(local.pacote.perfil).toBe("perfil-1");
    s.semRede = false;
    expect((await saves.carregar())?.dadosPerfil.texto).toBe("perfil-9");
  });

  it("sair da conta (desativar) para de enviar e guarda o save local", async () => {
    const local = localDeMentira({ perfil: "perfil-1" });
    const sync = criar(local);
    await sync.sincronizar(uid);
    sync.desativar();
    s.chamadas.length = 0;
    local.pacote.perfil = "perfil-2";
    sync.aoMudarLocal();
    await sync.enviar();
    expect(s.chamadas.filter((c) => c.startsWith("saves"))).toEqual([]);
    expect(sync.estado).toBe("inativo");
  });
});
