import sys, numpy as np
from PIL import Image
from titulo_glifos import montar
F = montar()
def mascara(t, k):
    w = sum(F.get(c,F['?'])[0]+1 for c in t)+2
    m = np.zeros((14*k, w*k), bool); cx=1
    for c in t:
        gw, s = F.get(c,F['?'])
        for i,j in s:
            if 0 <= j+2 < 14: m[(j+2)*k:(j+3)*k, (cx+i)*k:(cx+i+1)*k]=True
        cx += gw+1
    return m
def dil(m,r):
    o=m.copy()
    for dy in range(-r,r+1):
        for dx in range(-r,r+1): o|=np.roll(np.roll(m,dy,0),dx,1)
    return o
PAL={'ouro':[(255,244,170),(255,206,50),(236,148,12),(176,86,0)],
     'vermelho':[(255,196,176),(250,96,72),(206,42,40),(130,18,24)],
     'verde':[(224,255,176),(146,232,96),(70,172,52),(28,104,40)],
     'branco':[(255,255,255),(236,232,220),(200,196,186),(150,146,140)]}
def titulo(t, k=3, paleta='ouro', efeito=True):
    m = np.pad(mascara(t, k), 8); H, W = m.shape
    img = np.zeros((H, W, 4), np.uint8)
    if not efeito:
        img[m] = (240,232,210,255); return Image.fromarray(img)
    cont = dil(m, max(1, k*2//3))
    img[np.roll(cont, k, 0)] = (18, 8, 4, 255)
    img[cont] = (58, 28, 10, 255)
    ys = np.where(m.any(1))[0]; y0 = ys.min() + 2*k; y1 = y0 + 9*k
    cores = PAL[paleta]
    for y in range(H):
        f = min(1.0, max(0.0, (y - y0) / max(1, y1 - y0)))
        i = min(2, int(f*3)); t2 = f*3 - i
        c = [int(cores[i][n]*(1-t2)+cores[i+1][n]*t2) for n in range(3)]
        img[y, m[y]] = (*c, 255)
    topo = m & ~np.roll(m, k, 0)
    img[topo] = np.clip(img[topo].astype(int) + [45,45,45,0], 0, 255)
    return Image.fromarray(img)
L=[('ABCDEFGHIJKLMNOPQRSTUVWXYZ','ouro',2,False),('abcdefghijklmnopqrstuvwxyz','ouro',2,False),('0123456789 +15% -12 ÁÉÍÓÚ Ç ã õ ç ê','ouro',2,False),
   ('Cards of the Hero','ouro',4,True),('Maga · Nível 14','ouro',3,True),('Árvore de Talentos','ouro',3,True),('-12','vermelho',4,True),('+6','verde',4,True),('VITÓRIA!','ouro',4,True),('Caçadora','branco',3,True)]
ims=[titulo(t,k,p,e) for t,p,k,e in L]
W=max(i.width for i in ims)+20; H=sum(i.height for i in ims)+20
S=Image.new('RGBA',(W,H),(28,33,46,255)); y=10
for i in ims: S.alpha_composite(i,(10,y)); y+=i.height
S.save(sys.argv[1] if len(sys.argv)>1 else 'titulo2.png'); print(S.size)
