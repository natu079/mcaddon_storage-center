#!/usr/bin/env python3
"""Generate Storage Center pixel-art textures and pack icon."""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "packs" / "BP"
RP = ROOT / "packs" / "RP"
ART = ROOT / "art"
BLOCKS = RP / "textures" / "blocks"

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


def make_connector() -> Image.Image:
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 3, 3, 12, 12, DARK)
    # cross arms to adjacent blocks
    rect(img, 1, 6, 14, 9, SLATE)
    rect(img, 1, 6, 14, 6, LIGHT)
    rect(img, 1, 9, 14, 9, OUTLINE)
    rect(img, 6, 1, 9, 14, SLATE)
    rect(img, 6, 1, 6, 14, LIGHT)
    rect(img, 9, 1, 9, 14, OUTLINE)
    # center hub
    rect(img, 4, 4, 11, 11, TEAL)
    rect(img, 5, 5, 10, 10, BLUE)
    rect(img, 6, 6, 9, 9, DARK)
    rect(img, 7, 7, 8, 8, CYAN)
    img.putpixel((7, 7), WHITE)
    # port indicators on each side
    for x, y, c in ((2, 7, GREEN), (13, 7, GREEN), (7, 2, CYAN), (7, 13, CYAN)):
        img.putpixel((x, y), c)
    for x, y in ((2, 8), (13, 8), (8, 2), (8, 13)):
        img.putpixel((x, y), LIGHT)
    return img


def make_terminal() -> Image.Image:
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 2, 2, 13, 2, LIGHT)
    # screen
    rect(img, 2, 3, 13, 9, OUTLINE)
    rect(img, 3, 4, 12, 8, TEAL)
    rect(img, 4, 5, 10, 5, WHITE)
    rect(img, 4, 7, 8, 7, CYAN)
    img.putpixel((11, 5), GREEN)
    img.putpixel((11, 7), CYAN)
    # control deck
    rect(img, 2, 11, 13, 13, DARK)
    rect(img, 3, 12, 6, 12, SLATE)
    rect(img, 8, 12, 9, 12, GREEN)
    rect(img, 10, 12, 11, 12, CYAN)
    rect(img, 12, 12, 12, 12, YELLOW)
    return img


def make_dedicated_storage() -> Image.Image:
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 2, 2, 13, 2, LIGHT)
    # input slot at the top
    rect(img, 3, 3, 12, 4, OUTLINE)
    rect(img, 4, 3, 11, 3, CYAN)
    # downward arrow into the storage
    rect(img, 7, 5, 8, 7, GREEN)
    rect(img, 5, 8, 10, 8, GREEN)
    rect(img, 6, 9, 9, 9, GREEN)
    rect(img, 7, 10, 8, 10, GREEN)
    img.putpixel((7, 5), WHITE)
    # drawer / indicator bar
    rect(img, 2, 11, 13, 12, DARK)
    rect(img, 3, 11, 12, 11, SLATE)
    rect(img, 5, 12, 10, 12, LIGHT)
    rect(img, 3, 13, 4, 13, YELLOW)
    rect(img, 11, 13, 12, 13, CYAN)
    return img


def make_icon() -> Image.Image:
    img = canvas(32, 32, (26, 39, 52, 255))
    # border
    rect(img, 0, 0, 31, 31, (15, 22, 30, 255))
    rect(img, 1, 1, 30, 30, (26, 39, 52, 255))
    rect(img, 2, 2, 29, 29, (37, 54, 70, 255))
    # glowing background corner accents
    rect(img, 3, 3, 5, 3, BLUE)
    rect(img, 3, 3, 3, 5, BLUE)
    rect(img, 28, 28, 26, 28, BLUE)
    rect(img, 28, 28, 28, 26, BLUE)
    # rack outer frame
    rack_x0, rack_y0, rack_x1, rack_y1 = 6, 4, 25, 27
    rect(img, rack_x0, rack_y0, rack_x1, rack_y1, OUTLINE)
    rect(img, rack_x0 + 1, rack_y0 + 1, rack_x1 - 1, rack_y1 - 1, SLATE)
    bays = [6, 13, 20]
    colors = [GREEN, CYAN, YELLOW]
    for i, y in enumerate(bays):
        rect(img, 7, y, 24, y + 5, DARK)
        rect(img, 7, y, 24, y, LIGHT)
        rect(img, 8, y + 1, 9, y + 2, colors[i])
        img.putpixel((8, y + 1), WHITE if i == 1 else colors[i])
        # vent slots
        for x in (12, 15, 18, 21):
            rect(img, x, y + 1, x, y + 3, SLATE)
            img.putpixel((x, y + 1), PALE)
        rect(img, 10, y + 4, 21, y + 4, OUTLINE)
    # bottom cyan status bar
    rect(img, 8, 29, 23, 29, TEAL)
    rect(img, 9, 29, 16, 29, CYAN)
    return img


def main() -> None:
    ART.mkdir(parents=True, exist_ok=True)
    BLOCKS.mkdir(parents=True, exist_ok=True)

    textures = {
        "storage_center_terminal": make_terminal(),
        "storage_center_dedicated_storage": make_dedicated_storage(),
        "storage_center_network_connector": make_connector(),
    }
    for name, img in textures.items():
        img.resize((16, 16), Image.NEAREST).save(BLOCKS / f"{name}.png")

    icon = make_icon()
    icon.resize((1024, 1024), Image.NEAREST).save(ART / "pack_icon_1024.png")
    icon.resize((512, 512), Image.NEAREST).save(ART / "pack_icon_512.png")
    icon.resize((128, 128), Image.NEAREST).save(BP / "pack_icon.png")
    icon.resize((128, 128), Image.NEAREST).save(RP / "pack_icon.png")
    print("storage-center art generated")


if __name__ == "__main__":
    main()
