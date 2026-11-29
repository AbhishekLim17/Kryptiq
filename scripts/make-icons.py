# Draws Kryptiq's icons (a white padlock on black) into assets/. Run: python scripts/make-icons.py  (needs Pillow)
from PIL import Image, ImageDraw

INK = (14, 14, 14, 255)
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
S = 4  # draw 4x larger, then shrink, for smooth edges


def padlock(size, scale, color, bg):
    """Padlock centred in a size x size image, glyph height = scale * size."""
    n = size * S
    img = Image.new("RGBA", (n, n), bg)
    d = ImageDraw.Draw(img)
    h = scale * n
    cx, top = n / 2, (n - h) / 2
    bw, bh = h * 0.78, h * 0.58  # body
    by = top + h - bh
    sw, st = h * 0.52, h * 0.11  # shackle width, stroke
    # shackle: arc on top + two legs into the body
    d.arc([cx - sw / 2, top, cx + sw / 2, top + sw], 180, 360, fill=color, width=int(st))
    d.rectangle([cx - sw / 2, top + sw / 2, cx - sw / 2 + st, by + 1], fill=color)
    d.rectangle([cx + sw / 2 - st, top + sw / 2, cx + sw / 2, by + 1], fill=color)
    d.rounded_rectangle([cx - bw / 2, by, cx + bw / 2, top + h], radius=h * 0.1, fill=color)
    # keyhole: circle + slot, cut out
    hole = bg if bg[3] else CLEAR
    r = h * 0.075
    ky = by + bh * 0.42
    d.ellipse([cx - r, ky - r, cx + r, ky + r], fill=hole)
    d.polygon([(cx - r * 0.55, ky), (cx + r * 0.55, ky), (cx + r * 0.85, ky + bh * 0.33), (cx - r * 0.85, ky + bh * 0.33)], fill=hole)
    return img.resize((size, size), Image.LANCZOS)


def save(img, name):
    img.save(f"assets/{name}")
    print("wrote", name)


save(padlock(1024, 0.56, WHITE, INK), "icon.png")
# Android adaptive icon: the launcher crops to a circle/squircle, so keep the glyph in the middle 60%.
save(padlock(1024, 0.42, WHITE, CLEAR), "android-icon-foreground.png")
save(Image.new("RGBA", (1024, 1024), INK), "android-icon-background.png")
save(padlock(1024, 0.42, WHITE, CLEAR), "android-icon-monochrome.png")
save(padlock(1024, 0.6, WHITE, CLEAR), "splash-icon.png")
save(padlock(48, 0.7, WHITE, INK), "favicon.png")
