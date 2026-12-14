// Campos das telas de conta: Ctrl+V só cola, cursor de texto (setas, Home/End, clique) e Tab/Shift+Tab pelo formulário.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { ContaSupabase } from "../src/nuvem/conta";
import { SavesSupabase } from "../src/nuvem/saves";
import { App } from "../src/ui/app";
import { atalhoComModificador } from "../src/ui/teclado";
import { MemoryStore } from "../src/ui/storage";
import { SupabaseDeMentira } from "./nuvem-helpers";

async function montar() {
  const supa = new SupabaseDeMentira();
  const app = new App(C, {
    seed: 3, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), exigirLogin: true,
    nuvem: { conta: new ContaSupabase(supa, () => "http://x/"), saves: new SavesSupabase(supa) },
  }, () => 1);
  await app.iniciarNuvem();
  return { app, conta: app.conta! };
}
const digitar = (app: App, t: string) => { for (const ch of t) app.keyDown(ch); };

describe("login: Ctrl+V", () => {
  it("combinações com Ctrl, Cmd ou Alt não são digitação; AltGr continua sendo", () => {
    expect(atalhoComModificador({ ctrlKey: true, metaKey: false, altKey: false })).toBe(true); // Ctrl+V
    expect(atalhoComModificador({ ctrlKey: false, metaKey: true, altKey: false })).toBe(true); // Cmd+V
    expect(atalhoComModificador({ ctrlKey: false, metaKey: false, altKey: true })).toBe(true);
    expect(atalhoComModificador({ ctrlKey: false, metaKey: false, altKey: false })).toBe(false);
    expect(atalhoComModificador({ ctrlKey: true, metaKey: false, altKey: true })).toBe(false); // AltGr
    expect(atalhoComModificador({ ctrlKey: true, metaKey: false, altKey: true, getModifierState: (k) => k === "AltGraph" })).toBe(false);
  });

  it("o tratador de teclas do jogo ignora essas combinações, e o evento paste cola só o texto copiado", async () => {
    const fonte = readFileSync(new URL("../src/ui/main.ts", import.meta.url), "utf8");
    expect(fonte).toContain("if (atalhoComModificador(e)) return;");
    const { app, conta } = await montar();
    // Sem o "v" do Ctrl+V (filtrado em main.ts), só o paste escreve.
    app.colar("a@b.co");
    expect(conta.campos[0]!.valor).toBe("a@b.co");
    expect(conta.campos[0]!.cursor).toBe(6);
  });

  it("colar entra na posição do cursor", async () => {
    const { app, conta } = await montar();
    digitar(app, "ab.co");
    app.keyDown("Home");
    app.colar("a@");
    expect(conta.campos[0]!.valor).toBe("a@ab.co");
    expect(conta.campos[0]!.cursor).toBe(2);
  });
});

describe("login: cursor de texto", () => {
  it("setas, Home e End movem o cursor; escrever, apagar e Delete agem nele", async () => {
    const { app, conta } = await montar();
    const campo = () => conta.campos[0]!;
    digitar(app, "abc");
    expect(campo().cursor).toBe(3);
    app.keyDown("ArrowLeft");
    app.keyDown("ArrowLeft");
    expect(campo().cursor).toBe(1);
    digitar(app, "X");
    expect(campo().valor).toBe("aXbc");
    expect(campo().cursor).toBe(2);
    app.keyDown("Backspace");
    expect(campo().valor).toBe("abc");
    expect(campo().cursor).toBe(1);
    app.keyDown("Delete");
    expect(campo().valor).toBe("ac");
    app.keyDown("Home");
    expect(campo().cursor).toBe(0);
    app.keyDown("ArrowLeft");
    expect(campo().cursor).toBe(0);
    app.keyDown("Backspace");
    expect(campo().valor).toBe("ac");
    app.keyDown("End");
    expect(campo().cursor).toBe(2);
    app.keyDown("Delete");
    expect(campo().valor).toBe("ac");
    digitar(app, "d");
    expect(campo().valor).toBe("acd");
  });

  it("o cursor fica em cada campo; trocar de campo com Tab não mexe no texto", async () => {
    const { app, conta } = await montar();
    digitar(app, "abcd");
    app.keyDown("ArrowLeft");
    app.keyDown("Tab");
    digitar(app, "senha");
    app.keyDown("Shift");
    app.keyDown("Tab", { shiftKey: true });
    expect(conta.foco).toBe(0);
    digitar(app, "Z");
    expect(conta.campos[0]!.valor).toBe("abcZd");
  });

  it("clicar no campo põe o cursor perto do clique", async () => {
    const { app, conta } = await montar();
    digitar(app, "abcdef");
    const r = conta.layout.campos[0]!;
    // Medição de teste: 6 unidades por caractere; o texto começa em r.x + 4.
    app.pointerDown(r.x + 4 + 6 * 2 + 1, r.y + 5, 0);
    expect(conta.foco).toBe(0);
    expect(conta.campos[0]!.cursor).toBe(2);
    app.pointerDown(r.x + r.w - 2, r.y + 5, 0);
    expect(conta.campos[0]!.cursor).toBe(6);
    app.pointerDown(r.x + 1, r.y + 5, 0);
    expect(conta.campos[0]!.cursor).toBe(0);
  });

  it("texto comprido rola para o cursor continuar visível", async () => {
    const { app, conta } = await montar();
    const campo = conta.campos[0]!;
    digitar(app, "a".repeat(60));
    const area = conta.layout.campos[0]!.w;
    expect(conta.inicioVisivel(campo, area)).toBeGreaterThan(0);
    app.keyDown("Home");
    expect(conta.inicioVisivel(campo, area)).toBe(0);
    expect(conta.trechoVisivel(campo, area).texto.length).toBeLessThan(60);
  });
});

describe("login: Tab e Shift+Tab", () => {
  it("Tab passa pelos campos e botões na ordem visual e volta ao começo; Shift+Tab volta", async () => {
    const { app, conta } = await montar();
    const n = conta.campos.length;
    expect(n).toBe(2);
    expect(conta.focoTab).toBe(0);
    app.keyDown("Tab");
    expect([conta.focoTab, conta.foco]).toEqual([1, 1]);
    const botoes = conta.botoes.length;
    for (let i = 0; i < botoes; i++) {
      app.keyDown("Tab");
      expect(conta.botaoFocado).toBe(i);
      expect(conta.campoFocado(conta.foco)).toBe(false);
    }
    app.keyDown("Tab");
    expect(conta.focoTab).toBe(0);
    app.keyDown("Tab", { shiftKey: true });
    expect(conta.botaoFocado).toBe(botoes - 1);
    app.keyDown("Tab", { shiftKey: true });
    for (let i = botoes - 2; i >= 0; i--) app.keyDown("Tab", { shiftKey: true });
    expect([conta.focoTab, conta.foco]).toEqual([1, 1]);
  });

  it("com o foco num botão, digitar não escreve no campo e Enter aperta o botão", async () => {
    const { app, conta } = await montar();
    app.keyDown("Tab");
    app.keyDown("Tab");
    app.keyDown("Tab"); // depois de "Entrar" vem "Criar conta" (sem Google nos testes? confere abaixo)
    const i = conta.botaoFocado;
    expect(i).toBeGreaterThanOrEqual(0);
    digitar(app, "xyz");
    expect(conta.campos.map((c) => c.valor)).toEqual(["", ""]);
    const alvo = conta.botoes[i]!.id;
    if (alvo === "criar") {
      app.keyDown("Enter");
      expect(conta.tela).toBe("criar");
      expect(conta.focoTab).toBe(0);
    }
  });

  it("na tela Criar conta o Tab passa pela caixa de aceite", async () => {
    const { app, conta } = await montar();
    conta.pressionar("criar");
    expect(conta.tela).toBe("criar");
    for (let i = 0; i < conta.campos.length; i++) app.keyDown("Tab");
    expect(conta.aceiteFocado).toBe(true);
    app.keyDown(" ");
    expect(conta.aceite).toBe(true);
    app.keyDown("Tab");
    expect(conta.botaoFocado).toBe(0);
  });

  it("nas telas de conta o navegador não recebe o Tab", () => {
    const fonte = readFileSync(new URL("../src/ui/main.ts", import.meta.url), "utf8");
    expect(fonte).toContain('if (e.key === "Tab" && app.screen === "conta") e.preventDefault();');
  });
});
