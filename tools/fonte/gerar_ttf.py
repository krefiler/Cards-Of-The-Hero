"""Gera os arquivos .ttf e .woff2 da Fonte do Herói (Texto) a partir da grade de pixels de texto.py.

Métrica: 1 pixel da fonte = 100 unidades; unitsPerEm = 1100 (11 pixels). Assim, com font-size múltiplo de 11 px,
cada pixel da fonte cai num número inteiro de pixels da tela (22 px -> 2, 33 -> 3, 44 -> 4).
Linha: 2 px de acento acima das maiúsculas + 7 de maiúsculas (ascendente 900) + 2 de descendente (200).
"""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from texto import montar

PX = 100
UPM = 1100


def glifo(pixels):
    pen = TTGlyphPen(None)
    linhas = {}
    for x, y in pixels:
        linhas.setdefault(y, []).append(x)
    for y, xs in linhas.items():
        xs.sort()
        ini = ant = xs[0]
        for x in xs[1:] + [None]:
            if x is not None and x == ant + 1:
                ant = x
                continue
            # retângulo de ini..ant na linha y (y=0 é o topo das maiúsculas; linha 6 apoia na base)
            x0, x1 = ini * PX, (ant + 1) * PX
            y1 = (7 - y) * PX
            y0 = y1 - PX
            pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
            if x is not None:
                ini = ant = x
    return pen.glyph()


def gerar(negrito, familia, estilo, saida):
    F = montar(negrito)
    nomes = ['.notdef'] + [f'uni{ord(c):04X}' for c in F]
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(nomes)
    fb.setupCharacterMap({ord(c): f'uni{ord(c):04X}' for c in F})
    glifos = {'.notdef': glifo({(0, y) for y in range(7)} | {(3, y) for y in range(7)} | {(1, 0), (2, 0), (1, 6), (2, 6)})}
    metr = {'.notdef': (500, 0)}
    for c, (w, s) in F.items():
        n = f'uni{ord(c):04X}'
        glifos[n] = glifo(s)
        metr[n] = ((w + 1) * PX, 0)
    fb.setupGlyf(glifos)
    fb.setupHorizontalMetrics(metr)
    fb.setupHorizontalHeader(ascent=900, descent=-200)
    fb.setupNameTable({'familyName': familia, 'styleName': estilo, 'uniqueFontIdentifier': f'{familia}-{estilo}',
                       'fullName': f'{familia} {estilo}', 'psName': f'{familia.replace(" ", "")}-{estilo}',
                       'version': 'Version 1.000', 'copyright': 'Cards of the Hero'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=900, usWinDescent=200,
                usWeightClass=700 if negrito else 400, fsSelection=(0x20 if negrito else 0x40) | 0x80,
                sxHeight=500, sCapHeight=700)
    fb.font['OS/2'].version = 4
    fb.setupPost()
    fb.font['head'].macStyle = 1 if negrito else 0
    fb.save(saida + '.ttf')
    fb.font.flavor = 'woff2'
    fb.save(saida + '.woff2')
    print(saida, len(F), 'caracteres')


if __name__ == '__main__':
    destino = sys.argv[1] if len(sys.argv) > 1 else '.'
    gerar(False, 'Heroi Texto', 'Regular', f'{destino}/heroi-texto-regular')
    gerar(True, 'Heroi Texto', 'Bold', f'{destino}/heroi-texto-negrito')
