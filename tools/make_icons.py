"""Gera os ícones PNG do app em docs/, sem bibliotecas externas.
Uso: python tools/make_icons.py
Desenho: círculo da cabeça (âmbar), eixo da cabeça (âmbar), eixo da diáfise (ciano) e o arco do ângulo (branco).
"""
import math
import os
import struct
import zlib

BG = (10, 13, 17)
AMBER = (255, 200, 87)
CYAN = (90, 209, 230)
WHITE = (255, 255, 255)

VERTEX = (0.44, 0.52)                      # encontro dos dois eixos
HEAD_DIR = (math.sin(math.radians(135)), math.cos(math.radians(135)))   # 135 graus a partir da diáfise
HEAD_C = (VERTEX[0] + HEAD_DIR[0] * 0.15, VERTEX[1] + HEAD_DIR[1] * 0.15)
HEAD_R = 0.17
HEAD_TIP = (VERTEX[0] + HEAD_DIR[0] * 0.32, VERTEX[1] + HEAD_DIR[1] * 0.32)
SHAFT_END = (VERTEX[0], 0.84)


def seg_dist(px, py, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (ax + dx * t), py - (ay + dy * t))


def color_at(x, y):
    # de cima para baixo: arco branco, eixo da cabeça, círculo, eixo da diáfise, fundo
    d = math.hypot(x - VERTEX[0], y - VERTEX[1])
    if 0.075 <= d <= 0.097:
        ang = math.degrees(math.atan2(y - VERTEX[1], x - VERTEX[0]))
        if -45.0 <= ang <= 90.0:
            return WHITE
    if seg_dist(x, y, VERTEX, HEAD_TIP) <= 0.016:
        return AMBER
    if abs(math.hypot(x - HEAD_C[0], y - HEAD_C[1]) - HEAD_R) <= 0.014:
        return AMBER
    if seg_dist(x, y, VERTEX, SHAFT_END) <= 0.018:
        return CYAN
    return BG


def render(size, ss):
    out = bytearray(size * size * 4)
    n = ss * ss
    for py in range(size):
        for px in range(size):
            r = g = b = 0
            for sy in range(ss):
                for sx in range(ss):
                    c = color_at((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size)
                    r += c[0]
                    g += c[1]
                    b += c[2]
            i = (py * size + px) * 4
            out[i] = r // n
            out[i + 1] = g // n
            out[i + 2] = b // n
            out[i + 3] = 255
    return bytes(out)


def write_png(path, size, px):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
    raw = b''.join(b'\x00' + px[y * size * 4:(y + 1) * size * 4] for y in range(size))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)))
        f.write(chunk(b'IDAT', zlib.compress(raw, 9)))
        f.write(chunk(b'IEND', b''))


def main():
    docs = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs')
    os.makedirs(docs, exist_ok=True)
    for size, ss in ((512, 2), (192, 3), (180, 3)):
        path = os.path.join(docs, 'icon-%d.png' % size)
        write_png(path, size, render(size, ss))
        print('gerado', os.path.relpath(path))


if __name__ == '__main__':
    main()
