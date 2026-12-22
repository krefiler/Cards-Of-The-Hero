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
    expect(EVENT_PAINEL.h).toBe(222);
  });
});
