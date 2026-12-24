#!/usr/bin/env python3
"""Generate joBEE Fill icons: concept A "bee-form" logo (Sajed's pick).

The bee's body is an application form: photo box, filled lines, big
tick, two wings, antennae, small sting. Source mark: assets/logo.svg.
Two colours only: muted deep forest #1f4d3a (deep shade #173b2c),
soft ivory #f7f3ea. Coordinates mirror the 64x64 SVG, scaled x8.
"""
from PIL import Image, ImageDraw

GREEN = (31, 77, 58, 255)        # #1f4d3a
GREEN_DEEP = (23, 59, 44, 255)   # #173b2c
IVORY = (247, 243, 234, 255)     # #f7f3ea
WING = (247, 243, 234, 107)      # ivory at 42% opacity

S = 512  # supersample, then downscale
K = S / 64  # SVG unit -> px


def pt(x, y):
    return (x * K, y * K)


def box(x, y, w, h):
    return [x * K, y * K, (x + w) * K, (y + h) * K]


def wing(cx, cy, angle):
    """One rotated ellipse wing on its own layer."""
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse(box(cx - 11, cy - 6, 22, 12), fill=WING,
              outline=IVORY, width=int(2 * K))
    return layer.rotate(angle, center=pt(cx, cy), resample=Image.BICUBIC)


def draw_icon(size):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # rounded forest tile
    d.rounded_rectangle(box(1, 1, 62, 62), radius=14 * K, fill=GREEN)

    # wings, behind the body
    img.alpha_composite(wing(17, 27, 28))
    img.alpha_composite(wing(47, 27, -28))
    d = ImageDraw.Draw(img)

    # antennae + dots
    d.line([pt(27, 16), pt(22.5, 8)], fill=IVORY, width=int(2.6 * K))
    d.line([pt(37, 16), pt(41.5, 8)], fill=IVORY, width=int(2.6 * K))
    for cx in (21.8, 42.2):
        d.ellipse(box(cx - 2.9, 6.5 - 2.9, 5.8, 5.8), fill=IVORY)

    # sting, then the form-shaped body over it
    d.polygon([pt(28, 51), pt(36, 51), pt(32, 59)], fill=IVORY)
    d.rounded_rectangle(box(21, 14, 22, 38), radius=8 * K, fill=IVORY)

    # photo box with a simple person
    d.rounded_rectangle(box(25, 19, 7, 7), radius=1.6 * K, fill=GREEN_DEEP)
    d.ellipse(box(28.5 - 1.45, 21.7 - 1.45, 2.9, 2.9), fill=IVORY)
    d.arc(box(26.2, 23.4, 4.6, 3.6), start=180, end=360,
          fill=IVORY, width=max(2, int(1.1 * K)))

    # filled lines beside the photo, then two long lines
    for x, y, w, h in [(34.5, 20, 6, 2.2), (34.5, 24.3, 4.8, 2.2),
                       (25, 30, 14, 2.4), (25, 35, 14, 2.4)]:
        d.rounded_rectangle(box(x, y, w, h), radius=h / 2 * K, fill=GREEN_DEEP)

    # big tick
    tick = [pt(26, 43.5), pt(30, 47.5), pt(38, 38.5)]
    d.line(tick, fill=GREEN_DEEP, width=int(3.4 * K), joint="curve")
    for x, y in tick:
        r = 1.7 * K
        d.ellipse([x - r, y - r, x + r, y + r], fill=GREEN_DEEP)

    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    for size in (16, 32, 48, 128):
        draw_icon(size).save(f"icons/icon{size}.png")
        print(f"icons/icon{size}.png")

    # README logo (shown at 160px wide, generated larger for sharpness)
    draw_icon(320).save("assets/logo.png")
    print("assets/logo.png")
