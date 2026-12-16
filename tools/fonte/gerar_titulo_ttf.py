"""Gera heroi-titulo.ttf/.woff2 a partir de titulo_glifos.py. 1 pixel = 100 unidades, unitsPerEm 1300 (13 px)."""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
import titulo_glifos as tg
PX = 100
def glifo(pixels):
    pen = TTGlyphPen(None); linhas = {}
    for x, y in pixels: linhas.setdefault(y, []).append(x)
    for y, xs in linhas.items():
        xs.sort(); ini = ant = xs[0]
        for x in xs[1:] + [None]:
            if x is not None and x == ant + 1: ant = x; continue
            y1 = (9 - y) * PX; y0 = y1 - PX
            pen.moveTo((ini*PX, y0)); pen.lineTo((ini*PX, y1)); pen.lineTo(((ant+1)*PX, y1)); pen.lineTo(((ant+1)*PX, y0)); pen.closePath()
            if x is not None: ini = ant = x
    return pen.glyph()
def gerar(saida):
    F = tg.montar(); nomes = ['.notdef'] + [f'uni{ord(c):04X}' for c in F]
    fb = FontBuilder(1300, isTTF=True); fb.setupGlyphOrder(nomes); fb.setupCharacterMap({ord(c): f'uni{ord(c):04X}' for c in F})
    gl = {'.notdef': glifo({(0, y) for y in range(9)} | {(5, y) for y in range(9)})}; mt = {'.notdef': (700, 0)}
    for c, (w, s) in F.items(): n = f'uni{ord(c):04X}'; gl[n] = glifo(s); mt[n] = ((w + 1) * PX, 0)
    fb.setupGlyf(gl); fb.setupHorizontalMetrics(mt); fb.setupHorizontalHeader(ascent=1100, descent=-200)
    fb.setupNameTable({'familyName': 'Heroi Titulo', 'styleName': 'Regular', 'uniqueFontIdentifier': 'HeroiTitulo-Regular',
                       'fullName': 'Heroi Titulo', 'psName': 'HeroiTitulo-Regular', 'version': 'Version 1.001'})
    fb.setupOS2(sTypoAscender=1100, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=1100, usWinDescent=200,
                usWeightClass=700, sxHeight=600, sCapHeight=900, fsSelection=0x40 | 0x80)
    fb.font['OS/2'].version = 4; fb.setupPost(); fb.save(saida + '.ttf'); fb.font.flavor = 'woff2'; fb.save(saida + '.woff2')
    print(saida, len(F))
if __name__ == '__main__':
    gerar((sys.argv[1] if len(sys.argv) > 1 else '.') + '/heroi-titulo')
