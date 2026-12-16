import sys, numpy as np
from PIL import Image
from texto import montar
B = montar(True)
def mascara(t, F, k):
    w = sum(F.get(c,F['?'])[0]+1 for c in t)+2
    m = np.zeros((13*k, w*k), bool); cx=1
    for c in t:
        gw, s = F.get(c,F['?'])
        for i,j in s: m[(j+2)*k:(j+3)*k, (cx+i)*k:(cx+i+1)*k]=True
        cx += gw+1
    return m
def dil(m,r=1):
    o=m.copy()
    for dy in range(-r,r+1):
        for dx in range(-r,r+1): o|=np.roll(np.roll(m,dy,0),dx,1)
    return o
def titulo(t, k=3, paleta='ouro'):
    m = mascara(t, B, k)
    m = np.pad(m, 6)
    H, W = m.shape
    img = np.zeros((H, W, 4), np.uint8)
    cont = dil(m, k//1 if k<3 else 2)
    sombra = np.roll(np.roll(cont, k, 0), 0, 1)
    img[sombra] = (20, 10, 6, 255)
    img[cont] = (59, 29, 10, 255)
    ys = np.where(m.any(1))[0]; y0, y1 = ys.min(), ys.max()
    cores = {'ouro':[(255,240,150),(255,204,40),(236,150,10),(190,95,0)],
             'vermelho':[(255,190,170),(250,90,70),(205,40,40),(140,20,25)],
             'verde':[(220,255,170),(140,230,90),(70,170,50),(30,110,40)]}[paleta]
    for y in range(H):
        f = min(1.0, max(0.0, (y - y0) / max(1, y1 - y0)))
        i = min(2, int(f*3)); t2 = f*3 - i
        c = [int(cores[i][n]*(1-t2)+cores[i+1][n]*t2) for n in range(3)]
        row = m[y]; img[y, row] = (*c, 255)
    # brilho: borda superior de cada traço
    topo = m & ~np.roll(m, k, 0)
    img[topo] = np.clip(img[topo].astype(int) + [40,40,40,0], 0, 255)
    return Image.fromarray(img)
linhas=[('Cards of the Hero','ouro',4),('Maga  Nível 14','ouro',3),('Pontos: 0 de 1','ouro',3),('-12  +8  Vulnerável','vermelho',3),('Cura +6  Aprendido','verde',3),('VITÓRIA!  Caçadora','ouro',3)]
ims=[titulo(t,k,p) for t,p,k in linhas]
W=max(i.width for i in ims)+20; H=sum(i.height for i in ims)+20
S=Image.new('RGBA',(W,H),(28,33,46,255)); y=10
for i in ims: S.alpha_composite(i,(10,y)); y+=i.height
S.save('titulo.png'); print(S.size)
