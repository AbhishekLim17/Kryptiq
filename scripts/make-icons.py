# Builds Kryptiq's icons from assets/logo-source.png (the shield logo, transparent background).
# Run: py -P scripts/make-icons.py  (needs Pillow)
from PIL import Image

INK = (14, 14, 14, 255)
logo = Image.open("assets/logo-source.png").convert("RGBA")


def place(size, width_share, bg):
    """Logo centred on a size x size canvas, as wide as width_share of it."""
    w = round(size * width_share)
    h = round(w * logo.height / logo.width)
    out = Image.new("RGBA", (size, size), bg)
    out.alpha_composite(logo.resize((w, h), Image.LANCZOS), ((size - w) // 2, (size - h) // 2))
    return out


# Launcher icon (iPhone/Expo Go): opaque, logo on black.
place(1024, 0.82, INK).convert("RGB").save("assets/icon.png", optimize=True)
# Android adaptive icon: the launcher crops to a circle/squircle, and shows only a circle of the middle 2/3, so the whole shield must fit in it.
place(1024, 0.50, (0, 0, 0, 0)).save("assets/android-icon-foreground.png", optimize=True)
Image.new("RGBA", (1024, 1024), INK).save("assets/android-icon-background.png", optimize=True)
# Android 13+ themed icon: one colour, shape from alpha. Keep the bright parts (frame, glow) so the eagle shows.
fg = place(1024, 0.50, (0, 0, 0, 0))
r, g, b, a = fg.split()
bright = Image.eval(Image.merge("RGB", (r, g, b)).convert("L"), lambda v: 255 if v > 60 else 0)
mono = Image.new("RGBA", fg.size, (255, 255, 255, 0))
mono.putalpha(Image.composite(bright, Image.new("L", fg.size, 0), a.point(lambda v: 255 if v > 128 else 0)))
mono.save("assets/android-icon-monochrome.png", optimize=True)
# Splash (shown on black while the app starts) and the in-app mark.
place(1024, 0.9, (0, 0, 0, 0)).save("assets/splash-icon.png", optimize=True)
logo.resize((240, round(240 * logo.height / logo.width)), Image.LANCZOS).save("assets/logo.png", optimize=True)
# Browser tab icon.
place(48, 0.96, (0, 0, 0, 0)).save("assets/favicon.png", optimize=True)
print("icons written")
