#!/usr/bin/env python3
"""Generate Storage Center pixel-art textures and pack icon."""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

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
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
CLEAR = (0, 0, 0, 0)
WOOD_OUTLINE = (38, 23, 14, 255)
WOOD_DARK = (108, 64, 33, 255)
WOOD_MID = (162, 102, 52, 255)
WOOD_LIGHT = (204, 139, 72, 255)
WOOD_HI = (236, 178, 102, 255)
GOLD_DARK = (146, 98, 26, 255)
GOLD = (224, 166, 46, 255)
GOLD_HI = (250, 214, 90, 255)
GOLD_PALE = (255, 242, 184, 255)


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
    """Storage Network Connector: 4-port socket around a central hub (variant A)."""
    img = frame_16()
    rect(img, 2, 2, 13, 13, SLATE)
    rect(img, 3, 3, 12, 12, DARK)
    for x, y in ((2, 2), (13, 2), (2, 13), (13, 13)):
        img.putpixel((x, y), SLATE)
    for x, y in ((3, 3), (12, 3), (3, 12), (12, 12)):
        img.putpixel((x, y), LIGHT)

    # four recessed port sockets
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


def make_icon() -> Image.Image:
    """32x32 Storage Center icon: storage terminal connected with a chest."""
    img = canvas(32, 32, CLEAR)

    # rounded dark badge
    rect(img, 1, 0, 30, 31, OUTLINE)
    rect(img, 0, 1, 31, 30, OUTLINE)
    rect(img, 2, 1, 29, 30, (24, 38, 50, 255))
    rect(img, 1, 2, 30, 29, (24, 38, 50, 255))
    rect(img, 3, 2, 28, 29, (19, 31, 41, 255))
    rect(img, 2, 3, 29, 28, (19, 31, 41, 255))
    for x, y in ((2, 2), (29, 2), (2, 29), (29, 29)):
        img.putpixel((x, y), TEAL)
    rect(img, 4, 4, 8, 4, BLUE)
    rect(img, 4, 4, 4, 8, BLUE)
    rect(img, 27, 27, 23, 27, BLUE)
    rect(img, 27, 27, 27, 23, BLUE)

    # terminal (left, behind chest)
    rect(img, 3, 3, 18, 16, OUTLINE)
    rect(img, 4, 4, 17, 15, SLATE)
    rect(img, 4, 4, 17, 4, LIGHT)
    rect(img, 4, 15, 17, 15, DARK)
    rect(img, 5, 5, 16, 12, OUTLINE)
    rect(img, 6, 6, 15, 11, (18, 45, 58, 255))
    for sy, sx, color in (
        (7, 7, YELLOW),
        (7, 11, GREEN),
        (9, 7, RED),
        (9, 11, CYAN),
    ):
        rect(img, sx, sy, sx + 2, sy + 1, (10, 31, 41, 255))
        img.putpixel((sx + 1, sy), color)
    for x, color in ((6, GREEN), (8, YELLOW), (10, CYAN)):
        img.putpixel((x, 14), color)
    rect(img, 13, 14, 15, 14, DARK)
    rect(img, 9, 17, 12, 20, OUTLINE)
    rect(img, 10, 17, 11, 20, SLATE)
    rect(img, 6, 21, 14, 23, OUTLINE)
    rect(img, 7, 21, 13, 22, SLATE)
    rect(img, 7, 21, 13, 21, LIGHT)
    rect(img, 8, 24, 12, 24, DARK)

    # chest (right foreground)
    rect(img, 13, 14, 29, 29, WOOD_OUTLINE)
    rect(img, 14, 15, 28, 28, WOOD_MID)
    # lid
    rect(img, 14, 15, 28, 16, WOOD_LIGHT)
    rect(img, 15, 15, 27, 15, WOOD_HI)
    rect(img, 14, 17, 28, 20, WOOD_MID)
    rect(img, 14, 20, 28, 20, WOOD_DARK)
    rect(img, 14, 21, 28, 21, WOOD_OUTLINE)
    # body
    rect(img, 14, 22, 28, 28, WOOD_MID)
    rect(img, 14, 22, 28, 22, WOOD_LIGHT)
    rect(img, 14, 23, 15, 28, WOOD_LIGHT)
    rect(img, 27, 23, 28, 28, WOOD_DARK)
    rect(img, 14, 28, 28, 28, WOOD_DARK)
    for x in (18, 24):
        rect(img, x, 17, x, 20, WOOD_DARK)
        rect(img, x, 22, x, 27, WOOD_DARK)
    # gold latch
    rect(img, 18, 17, 23, 23, GOLD_DARK)
    rect(img, 19, 18, 22, 22, GOLD)
    rect(img, 19, 18, 21, 18, GOLD_HI)
    rect(img, 19, 19, 19, 21, GOLD_PALE)
    img.putpixel((21, 21), (70, 44, 22, 255))
    for x, y in ((14, 15), (28, 15), (14, 28), (28, 28)):
        img.putpixel((x, y), GOLD)

    return img


def pixel_text(text: str, size: int, scale: int, color, shadow=(20, 26, 34, 255)):
    font = ImageFont.truetype(FONT, size)
    box = font.getbbox(text)
    w = box[2] - box[0] + 3
    h = box[3] - box[1] + 3

    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text((1 - box[0], 1 - box[1]), text, font=font, fill=255)
    mask = mask.point(lambda v: 255 if v >= 110 else 0)

    low = Image.new("RGBA", (w + 1, h + 1), CLEAR)
    shadow_mask = Image.new("L", (w + 1, h + 1), 0)
    shadow_mask.paste(mask, (1, 1))
    low.paste(shadow, (0, 0), shadow_mask)
    low.paste(color, (0, 0), mask)
    return low.resize(((w + 1) * scale, (h + 1) * scale), Image.NEAREST)


def credit_text(text: str, color=(222, 206, 162, 255), shadow=(4, 6, 12, 255)):
    font = ImageFont.truetype(FONT, 16)
    box = font.getbbox(text)
    w = box[2] - box[0] + 6
    h = box[3] - box[1] + 6
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text((3 - box[0], 3 - box[1] + 1), text, font=font, fill=shadow)
    d.text((3 - box[0], 3 - box[1]), text, font=font, fill=color)
    return layer


def draw_thumbnail(icon: Image.Image) -> Image.Image:
    width, height = 720, 340
    image = Image.new("RGBA", (width, height), (23, 32, 43, 255))
    draw = ImageDraw.Draw(image)

    draw.rectangle((0, 0, width - 1, height - 1), outline=(44, 58, 74, 255), width=4)
    draw.rectangle((10, 10, width - 11, height - 11), outline=(31, 42, 56, 255), width=2)

    big = icon.resize((256, 256), Image.NEAREST)
    shadow = Image.new("RGBA", (width, height), CLEAR)
    mask = big.split()[3].point(lambda v: 110 if v else 0)
    shadow.paste((10, 14, 20, 255), (52, 52), mask)
    image.alpha_composite(shadow)
    image.alpha_composite(big, (44, 44))

    white = (240, 244, 248, 255)
    cyan = (126, 214, 236, 255)
    muted = (150, 164, 180, 255)
    dim = (104, 118, 134, 255)

    image.alpha_composite(pixel_text("STORAGE", 18, 3, white), (336, 74))
    image.alpha_composite(pixel_text("CENTER", 18, 3, white), (336, 124))
    image.alpha_composite(pixel_text("ONE TERMINAL", 10, 2, cyan), (338, 196))
    image.alpha_composite(pixel_text("ALL YOUR CHESTS", 10, 2, muted), (338, 218))
    image.alpha_composite(pixel_text("MINECRAFT BEDROCK ADDON", 8, 2, dim), (338, 268))
    image.alpha_composite(credit_text("NATUNOA Studio / natu079"), (338, 283))
    return image


def main() -> None:
    ART.mkdir(parents=True, exist_ok=True)
    BLOCKS.mkdir(parents=True, exist_ok=True)

    textures = {
        "storage_center_terminal": make_terminal(),
        "storage_center_network_connector": make_connector(),
    }
    for name, img in textures.items():
        img.resize((16, 16), Image.NEAREST).save(BLOCKS / f"{name}.png")

    icon = make_icon()
    icon.resize((1024, 1024), Image.NEAREST).save(ART / "pack_icon_1024.png")
    icon.resize((512, 512), Image.NEAREST).save(ART / "pack_icon_512.png")
    icon.resize((128, 128), Image.NEAREST).save(BP / "pack_icon.png")
    icon.resize((128, 128), Image.NEAREST).save(RP / "pack_icon.png")
    draw_thumbnail(icon).convert("RGB").save(ART / "mcpedl_thumbnail_720x340.png")

    print("storage-center art generated")


if __name__ == "__main__":
    main()
