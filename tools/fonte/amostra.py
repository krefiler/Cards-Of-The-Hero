import sys
from PIL import Image, ImageDraw
from texto import montar
R, B = montar(), montar(True)
def desenhar(img, x, y, t, cor, esc, F):
    d = ImageDraw.Draw(img); cx = x
    for c in t:
        w, s = F.get(c, F['?'])
        for (i, j) in s:
            px, py = cx + i*esc, y + (j+2)*esc
            d.rectangle([px, py, px+esc-1, py+esc-1], fill=cor)
        cx += (w+1)*esc
L=[("Regular — texto de cartas e painéis",(150,160,190),R),
("Cause 6 de dano e aplique 7 Sublimação. Poção.",(240,232,210),R),
("Ganhe 12 de bloqueio. Se o alvo tiver Marca, compre 1 carta.",(240,232,210),R),
("á à â ã é ê í ó ô õ ú ç Á É Í Ó Ú Ç Ã Õ · … 5S 0O 1lI",(240,232,210),R),
("Negrito — títulos pequenos, rótulos, botões e números",(150,160,190),R),
("Chama Viva · Piromante · Andar 1",(255,214,102),B),
("Pontos: 0 de 1   Nível 14   43/200 XP",(240,232,210),B),
("Caçadora · Chuva · Criomante · Tempestade",(232,120,120),B),
("Aprender  Refazer  Voltar (Esc)  Falta 1 ponto",(150,220,120),B),
("á à â ã é ê í ó ô õ ú ç Á É Í Ó Ú Ç Ã Õ · … 5S 0O 1lI",(240,232,210),B),
("0123456789 +15% −5 3×2 10/20",(255,214,102),B)]
esc=int(sys.argv[1])
W=900*esc//3; H=len(L)*13*esc+30
img=Image.new('RGB',(W,H),(28,33,46)); y=15
for t,c,F in L: desenhar(img,15,y,t,c,esc,F); y+=13*esc
img.save(sys.argv[2])
