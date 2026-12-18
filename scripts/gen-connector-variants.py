#!/usr/bin/env python3
"""Generate alternative pixel-art designs for the Storage Network Connector.

The current connector texture is left untouched. These variants are written to
art/connector_variants/ for review.
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "packs" / "RP"
OUT = ROOT / "art" / "connector_variants"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

OUTLINE = (17, 23, 30, 255)
DARK = (29, 38, 48, 255)
SLATE = (45, 58, 71, 255)
LIGHT = (74, 91, 106, 255)
PALE = (112, 135, 150, 255)
CYAN = (72, 215, 241, 255)
BLUE = (37, 132, 170, 255)
TEAL = (30, 93, 118, 255)
GREEN = (87, 224, 137, 255)
YELLOW = (245, 204, 78, 255)
RED = (232, 93, 93, 255)
WHITE = (233, 246, 252, 255)
GOLD = (238, 196, 86, 255)
COPPER = (190, 112, 64, 255)
STEEL = (150, 170, 184, 255)


def canvas(w: int, h: int, color=DARK) -> Image.Image:
    return Image.new("RGBA", (w, h), color)


def rect(img: Image.Image, x0: int, y0: int, x1: int, y1: int, color) -> None:
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= x < img.width and 0 <= y < img.height:
                img.putpixel((x, y), color)


def frame_16() -> Image.Image:
    img = canvas(16, 16, OUTLINE)
    rect(img, 1, 1, 14, 14, DARK)
    return img


def diode_pins(img: Image.Image) -> None:
    """Common corner mounting bolts."""
    for x, y in ((2, 2), (13, 2), (2, 13), (13, 13)):
        img.putpixel((x, y), SLATE)
    for x, y in ((3, 3), (12, 3), (3, 12), (12, 12)):
        img.putpixel((x, y), LIGHT)


def variant_ports() -> Image.Image:
    """A: four recessed sockets around a square hub."""
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 3, 3, 12, 12, DARK)
    diode_pins(img)

    # four recessed port sockets on the edges
    rect(img, 6, 2, 9, 4, OUTLINE)
    rect(img, 7, 3, 8, 3, TEAL)
    rect(img, 7, 4, 8, 4, GREEN)
    rect(img, 6, 11, 9, 13, OUTLINE)
    rect(img, 7, 12, 8, 12, TEAL)
    rect(img, 7, 11, 8, 11, GREEN)
    rect(img, 2, 6, 4, 9, OUTLINE)
    rect(img, 3, 7, 3, 8, TEAL)
    rect(img, 4, 7, 4, 8, CYAN)
    rect(img, 11, 6, 13, 9, OUTLINE)
    rect(img, 12, 7, 12, 8, TEAL)
    rect(img, 11, 7, 11, 8, CYAN)

    # central hub
    rect(img, 5, 5, 10, 10, OUTLINE)
    rect(img, 6, 6, 9, 9, TEAL)
    rect(img, 7, 7, 8, 8, BLUE)
    img.putpixel((7, 7), WHITE)
    return img


def variant_chip() -> Image.Image:
    """B: a small circuit chip with gold pins and trace lines to every edge."""
    img = frame_16()
    rect(img, 2, 2, 13, 13, (24, 43, 52, 255))
    rect(img, 3, 3, 12, 12, DARK)

    # corner LEDs
    for x, y, color in ((2, 2, GREEN), (13, 2, YELLOW), (2, 13, CYAN), (13, 13, GREEN)):
        img.putpixel((x, y), color)

    # traces to edges
    for x in (4, 8, 11):
        rect(img, x, 1, x, 4, TEAL)
    for x in (4, 8, 11):
        rect(img, x, 11, x, 14, TEAL)
    for y in (4, 8, 11):
        rect(img, 1, y, 4, y, TEAL)
        rect(img, 11, y, 14, y, TEAL)

    # gold pins around chip
    for x in (4, 8, 11):
        img.putpixel((x, 3), GOLD)
        img.putpixel((x, 12), GOLD)
    for y in (4, 8, 11):
        img.putpixel((3, y), GOLD)
        img.putpixel((12, y), GOLD)

    # chip body
    rect(img, 5, 5, 10, 10, OUTLINE)
    rect(img, 6, 6, 9, 9, TEAL)
    rect(img, 7, 7, 8, 8, BLUE)
    img.putpixel((7, 7), CYAN)
    img.putpixel((8, 8), WHITE)
    return img


def variant_jack() -> Image.Image:
    """C: front-facing network jack with a row of contact pins."""
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 2, 2, 13, 2, LIGHT)
    rect(img, 3, 3, 12, 12, DARK)
    for x, y in ((3, 3), (12, 3), (3, 12), (12, 12)):
        img.putpixel((x, y), LIGHT)

    # status strip
    rect(img, 5, 4, 10, 4, TEAL)
    img.putpixel((6, 4), GREEN)
    img.putpixel((7, 4), CYAN)
    img.putpixel((8, 4), CYAN)
    img.putpixel((9, 4), YELLOW)

    # socket housing and recess
    rect(img, 3, 5, 12, 11, LIGHT)
    rect(img, 4, 6, 11, 10, OUTLINE)
    rect(img, 5, 7, 10, 9, DARK)
    for x, color in ((5, GOLD), (6, CYAN), (7, GOLD), (8, CYAN), (9, GOLD), (10, CYAN)):
        img.putpixel((x, 7), color)
    rect(img, 5, 9, 10, 9, SLATE)

    # latch notch and side tabs
    rect(img, 6, 10, 9, 10, TEAL)
    rect(img, 7, 11, 8, 11, OUTLINE)
    img.putpixel((1, 8), SLATE)
    img.putpixel((14, 8), SLATE)
    return img


def variant_weave() -> Image.Image:
    """D: diagonal data weave linking four corner ports to a diamond hub."""
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 3, 3, 12, 12, DARK)

    # diagonal traces
    for i in range(1, 5):
        color = CYAN if i % 2 == 0 else TEAL
        for x, y in (
            (7 - i, 7 - i),
            (8 + i, 7 - i),
            (7 - i, 8 + i),
            (8 + i, 8 + i),
        ):
            if 2 <= x <= 13 and 2 <= y <= 13:
                img.putpixel((x, y), color)

    # corner port pads
    for cx, cy, color in (
        (2, 2, GREEN),
        (11, 2, YELLOW),
        (2, 11, CYAN),
        (11, 11, GREEN),
    ):
        rect(img, cx, cy, cx + 2, cy + 2, OUTLINE)
        rect(img, cx + 1, cy + 1, cx + 1, cy + 1, color)

    # diamond hub
    rect(img, 5, 5, 10, 10, OUTLINE)
    for x, y in ((5, 5), (10, 5), (5, 10), (10, 10)):
        img.putpixel((x, y), DARK)
    rect(img, 6, 6, 9, 9, TEAL)
    for x, y in ((6, 6), (9, 6), (6, 9), (9, 9)):
        img.putpixel((x, y), DARK)
    rect(img, 7, 7, 8, 8, CYAN)
    img.putpixel((7, 7), WHITE)
    return img


def variant_hex() -> Image.Image:
    """E: octagonal node with four colored channel lights."""
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 3, 3, 12, 12, DARK)

    # corner channels
    for x, y, color in ((2, 2, GREEN), (13, 2, CYAN), (2, 13, YELLOW), (13, 13, RED)):
        rect(img, x, y, x, y, OUTLINE)
        img.putpixel((x, y), color)

    # side connectors
    rect(img, 1, 6, 3, 9, OUTLINE)
    rect(img, 2, 7, 2, 8, TEAL)
    rect(img, 12, 6, 14, 9, OUTLINE)
    rect(img, 13, 7, 13, 8, TEAL)
    rect(img, 6, 1, 9, 3, OUTLINE)
    rect(img, 7, 2, 8, 2, TEAL)
    rect(img, 6, 12, 9, 14, OUTLINE)
    rect(img, 7, 13, 8, 13, TEAL)

    # octagonal hub
    rect(img, 4, 4, 11, 11, OUTLINE)
    for x, y in ((4, 4), (11, 4), (4, 11), (11, 11)):
        img.putpixel((x, y), DARK)
    rect(img, 5, 5, 10, 10, BLUE)
    for x, y in ((5, 5), (10, 5), (5, 10), (10, 10)):
        img.putpixel((x, y), SLATE)
    rect(img, 6, 6, 9, 9, TEAL)
    rect(img, 7, 7, 8, 8, CYAN)
    img.putpixel((7, 7), WHITE)
    return img


VARIANTS = [
    ("current", "Current", None),
    ("a_ports", "A: 4-Port Socket", variant_ports),
    ("b_chip", "B: Circuit Chip", variant_chip),
    ("c_jack", "C: Front Jack", variant_jack),
    ("d_weave", "D: Data Weave", variant_weave),
    ("e_node", "E: Octa Node", variant_hex),
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    current_path = RP / "textures" / "blocks" / "storage_center_network_connector.png"
    images: list[tuple[str, str, Image.Image]] = []
    for key, label, fn in VARIANTS:
        if fn is None:
            img = Image.open(current_path).convert("RGBA")
        else:
            img = fn()
            img.resize((16, 16), Image.NEAREST).save(OUT / f"connector_{key}.png")
        images.append((key, label, img))

    # contact sheet at 8x scale with labels
    scale = 8
    tile = 16 * scale
    pad = 16
    label_h = 22
    width = len(images) * tile + (len(images) + 1) * pad
    height = tile + pad * 2 + label_h
    sheet = Image.new("RGBA", (width, height), (16, 20, 26, 255))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype(FONT, 12)
    for i, (key, label, img) in enumerate(images):
        x = pad + i * (tile + pad)
        y = pad
        big = img.resize((tile, tile), Image.NEAREST)
        sheet.paste(big, (x, y), big)
        bbox = draw.textbbox((0, 0), label, font=font)
        tw = bbox[2] - bbox[0]
        draw.text((x + (tile - tw) // 2, y + tile + 4), label, font=font, fill=(224, 232, 240, 255))
    sheet.convert("RGB").save(OUT / "preview.png")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
