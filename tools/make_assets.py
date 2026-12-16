#!/usr/bin/env python3
"""Gera assets/print.png e assets/demo.gif (820x460): carta celeste com a
constelação de spans da demo; o GIF acende as estrelas na ordem do trace."""
from PIL import Image, ImageDraw, ImageFont
import math
import os

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, H = 820, 460

# (serviço, x, y, raio, cor) — mesma constelação da demo
ESTRELAS = [
    ("gateway", 150, 150, 9, (242, 193, 78)),
    ("auth", 215, 225, 8, (219, 228, 255)),
    ("cache-sessoes", 270, 300, 6, (219, 228, 255)),
    ("pedidos", 360, 175, 10, (242, 193, 78)),
    ("estoque", 330, 270, 11, (219, 228, 255)),
    ("precos", 445, 265, 8, (219, 228, 255)),
    ("pagamento", 545, 185, 9, (255, 90, 78)),
    ("antifraude", 520, 285, 9, (219, 228, 255)),
    ("banco-pagamentos", 650, 270, 15, (255, 90, 78)),
    ("notificacoes", 690, 165, 6, (219, 228, 255)),
    ("metricas", 120, 330, 6, (159, 176, 224)),
]
LIGACOES = [(0, 1), (1, 2), (0, 3), (3, 4), (3, 5), (3, 6), (6, 7), (6, 8), (3, 9)]
CRITICAS = {(0, 3), (3, 6), (6, 8)}


def fonte(tam, negrito=False):
    nomes = ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if negrito
             else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
             "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
    for n in nomes:
        if os.path.exists(n):
            return ImageFont.truetype(n, tam)
    return ImageFont.load_default()


def cena(acesas=11):
    img = Image.new("RGB", (W, H), (7, 11, 29))
    d = ImageDraw.Draw(img)
    # estrelinhas de fundo, determinísticas
    for i in range(90):
        x = (i * 173 + 41) % W
        y = (i * 97 + 23) % (H - 60)
        r = 1 + (i % 3 == 0)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(90, 105, 160))
    d.text((410, 42), "ARA 761 · Observabilidade Distribuída",
           font=fonte(27, True), fill=(232, 236, 255), anchor="mm")
    d.text((410, 74), "trace checkout · 11 spans · 820 ms · caminho crítico em dourado",
           font=fonte(15), fill=(159, 176, 224), anchor="mm")
    for a, b in LIGACOES:
        if a < acesas and b < acesas:
            cor = (242, 193, 78) if (a, b) in CRITICAS else (70, 88, 156)
            larg = 3 if (a, b) in CRITICAS else 2
            d.line([ESTRELAS[a][1], ESTRELAS[a][2], ESTRELAS[b][1], ESTRELAS[b][2]],
                   fill=cor, width=larg)
    for i, (nome, x, y, raio, cor) in enumerate(ESTRELAS):
        if i >= acesas:
            continue
        # brilho em cruz
        d.line([x - raio * 2, y, x + raio * 2, y], fill=cor, width=1)
        d.line([x, y - raio * 2, x, y + raio * 2], fill=cor, width=1)
        d.ellipse([x - raio, y - raio, x + raio, y + raio], fill=cor)
        d.text((x, y + raio + 13), nome, font=fonte(12), fill=(205, 215, 255), anchor="mm")
    if acesas >= 11:
        d.text((410, 424), "gargalo banco-pagamentos 380 ms (46,3%) · erro nasceu lá · 127.0.0.1:7610",
               font=fonte(14), fill=(159, 176, 224), anchor="mm")
    return img


def main():
    os.makedirs(os.path.join(RAIZ, "assets"), exist_ok=True)
    cena().save(os.path.join(RAIZ, "assets", "print.png"))
    quadros = [cena(q) for q in range(1, 13)]
    quadros[0].save(os.path.join(RAIZ, "assets", "demo.gif"), save_all=True,
                    append_images=quadros[1:], duration=220, loop=0)
    print("print.png e demo.gif gerados")


if __name__ == "__main__":
    main()
