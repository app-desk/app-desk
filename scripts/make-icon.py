"""Draws the source of the App desk icon (app-icon.png, 1024px).

Follows the Apple icon grid: an 824 superellipse body in a 1024 canvas, with a shadow below.
The shape is three apps on a desk board, chosen not to resemble the grid icon of the system launcher.

  python3 scripts/make-icon.py app-icon.png
  pnpm tauri icon app-icon.png -o src-tauri/icons
"""
import math
import sys

from PIL import Image, ImageDraw, ImageFilter

S = 4  # draw at 4x then downscale to smooth the edges
N = 1024 * S


def superellipse(x0, y0, w, h, n=5, steps=720):
    pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        c, s = math.cos(t), math.sin(t)
        pts.append((x0 + w / 2 + w / 2 * math.copysign(abs(c) ** (2 / n), c),
                    y0 + h / 2 + h / 2 * math.copysign(abs(s) ** (2 / n), s)))
    return pts


def vgrad(top, bottom):
    g = Image.new('RGBA', (N, N))
    d = ImageDraw.Draw(g)
    for y in range(N):
        t = y / (N - 1)
        d.line([(0, y), (N, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))
    return g


def mask(draw):
    m = Image.new('L', (N, N), 0)
    draw(ImageDraw.Draw(m))
    return m


def shadow(m, dy, blur, alpha):
    a = m.filter(ImageFilter.GaussianBlur(blur * S)).point(lambda v: int(v * alpha))
    layer = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    black = Image.new('RGBA', (N, N), (0, 0, 0, 255))
    layer.paste(black, (0, int(dy * S)), a)
    return layer


def fill(m, top, bottom):
    g = vgrad(top, bottom)
    g.putalpha(m)
    return g


def main(out):
    canvas = Image.new('RGBA', (N, N), (0, 0, 0, 0))

    # body: indigo, lighter at the top
    body = mask(lambda d: d.polygon(superellipse(100 * S, 100 * S, 824 * S, 824 * S), fill=255))
    canvas.alpha_composite(shadow(body, 10, 12, 0.30))
    canvas.alpha_composite(fill(body, (112, 106, 250), (50, 44, 186)))

    # thin highlight along the top edge of the body
    rim = mask(lambda d: d.polygon(superellipse(100 * S, 100 * S, 824 * S, 824 * S), outline=255, width=3 * S))
    rim = Image.composite(rim, Image.new('L', (N, N), 0), vgrad((255,) * 3, (0,) * 3).convert('L'))
    light = Image.new('RGBA', (N, N), (255, 255, 255, 0))
    light.putalpha(rim.point(lambda v: int(v * 0.35)))
    canvas.alpha_composite(light)

    # desk board
    box = (210 * S, 622 * S, 814 * S, 742 * S)
    desk = mask(lambda d: d.rounded_rectangle(box, radius=44 * S, fill=255))
    canvas.alpha_composite(shadow(desk, 14, 18, 0.35))
    canvas.alpha_composite(fill(desk, (250, 251, 255), (214, 219, 236)))

    # three apps on the board
    tiles = [((255, 170, 58), (243, 124, 18)), ((88, 220, 204), (28, 168, 188)), ((255, 104, 136), (230, 50, 94))]
    size, gap, y0 = 168, 34, 476
    x0 = (1024 - (3 * size + 2 * gap)) // 2
    for i, (top, bottom) in enumerate(tiles):
        x = x0 + i * (size + gap)
        m = mask(lambda d, x=x: d.polygon(superellipse(x * S, y0 * S, size * S, size * S), fill=255))
        canvas.alpha_composite(shadow(m, 8, 10, 0.38))
        canvas.alpha_composite(fill(m, top, bottom))

    canvas.resize((1024, 1024), Image.LANCZOS).save(out)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'app-icon.png')
