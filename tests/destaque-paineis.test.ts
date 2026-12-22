import { describe, expect, it } from "vitest";
import { dilatar, mascaraDoAlfa } from "../src/ui/destaque";
import { EVENT_COLUNA, EVENT_PAINEL, aplicarLayoutDoEvento, layoutDoTesouro, restaurarLayoutDoEvento } from "../src/ui/layout";

describe("destaque pela silhueta", () => {
  it("a máscara vem do alfa e a dilatação cresce a forma, não o retângulo", () => {
    const w = 7, h = 7, d = new Uint8ClampedArray(w * h * 4);
    d[(3 * w + 3) * 4 + 3] = 255; // um pixel opaco no meio
    const m = mascaraDoAlfa(d, w * h);
    expect(m.reduce((a, b) => a + b, 0)).toBe(1);
    const um = dilatar(m, w, h, 1);
    expect(um[3 * w + 2]).toBe(1); expect(um[2 * w + 3]).toBe(1);
    expect(um[2 * w + 2]).toBe(0); // 1º passo: vizinhança de 4 (sem as quinas)
    const dois = dilatar(m, w, h, 2);
    expect(dois[2 * w + 2]).toBe(1);
    expect(dois[0]).toBe(0);
  });
});

describe("painéis que crescem com o conteúdo", () => {
  it("tesouro fechado é só título e botão; aberto cresce com as linhas da descrição e com o segundo botão", () => {
    const fechado = layoutDoTesouro({ aberto: false, linhasDaDescricao: 0, oferece: false, comRelic: false });
    const curto = layoutDoTesouro({ aberto: true, linhasDaDescricao: 1, oferece: false, comRelic: true });
    const longo = layoutDoTesouro({ aberto: true, linhasDaDescricao: 4, oferece: true, comRelic: true });
    expect(fechado.painel.h).toBeLessThan(curto.painel.h);
    expect(longo.painel.h - curto.painel.h).toBe(3 * 11 + 24);
    for (const l of [fechado, curto, longo]) {
      expect(l.botao.y + l.botao.h).toBeLessThan(l.painel.y + l.painel.h); // o botão cabe com margem
      expect(l.botao.y).toBeGreaterThanOrEqual(l.painel.y);
    }
    expect(longo.pegar.y + longo.pegar.h).toBeLessThan(longo.botao.y);
  });

  it("evento: o painel cresce com o texto e as escolhas, e as escolhas acompanham", () => {
    aplicarLayoutDoEvento({ linhasDoTexto: 2, opcoes: 3, desfecho: false });
    const h2 = EVENT_PAINEL.h, y2 = EVENT_COLUNA.opcoesY;
    aplicarLayoutDoEvento({ linhasDoTexto: 5, opcoes: 2, desfecho: false });
    expect(EVENT_PAINEL.h).toBeLessThan(h2 + 3 * 11);
    expect(EVENT_COLUNA.opcoesY - EVENT_PAINEL.y).toBeGreaterThan(y2 - (270 - h2) / 2);
    restaurarLayoutDoEvento();
    expect(EVENT_PAINEL.h).toBe(225);
  });
});

describe("painel do tesouro sem faixa vazia", () => {
  it("só ouro não reserva espaço de relíquia; largura entre 150 e 230 unidades", () => {
    const ouro = layoutDoTesouro({ aberto: true, linhasDaDescricao: 0, oferece: false, comRelic: false, larguraDaPlaca: 170, larguraDoTexto: 80 });
    const relic = layoutDoTesouro({ aberto: true, linhasDaDescricao: 3, oferece: false, comRelic: true, larguraDaPlaca: 170, larguraDoTexto: 150 });
    expect(ouro.painel.h).toBeLessThan(relic.painel.h - 3 * 11);
    // topo: o pedaço da placa dentro do painel (23) + 14 px (7 un.); embaixo: a moldura de 24 px + 18 px (21 un.)
    expect(ouro.ouroY).toBe(23 + 7);
    expect(ouro.painel.y + ouro.painel.h - (ouro.botao.y + ouro.botao.h)).toBe(21);
    expect(ouro.botao.y - (ouro.painel.y + ouro.ouroY + 12)).toBe(6);
    for (const l of [ouro, relic]) { expect(l.painel.w).toBeGreaterThanOrEqual(150); expect(l.painel.w).toBeLessThanOrEqual(230); }
    expect(layoutDoTesouro({ aberto: true, linhasDaDescricao: 0, oferece: false, comRelic: false, larguraDaPlaca: 100, larguraDoTexto: 20 }).painel.w).toBe(150);
  });
});
