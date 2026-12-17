#!/usr/bin/env python3
"""Generate src/item_icons.ts (item typeId -> vanilla texture path).

Uses the official Mojang/bedrock-samples resource pack metadata (cached in the
system temp directory) plus the item list from @minecraft/vanilla-data.
Pass --refresh to re-download the cached metadata.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "item_icons.ts"
CACHE = Path(tempfile.gettempdir()) / "storage-center-icon-cache"
REPO = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack"
API = "https://api.github.com/repos/Mojang/bedrock-samples"

RAW_FILES = {
    "item_texture.json": f"{REPO}/textures/item_texture.json",
    "terrain_texture.json": f"{REPO}/textures/terrain_texture.json",
    "blocks.json": f"{REPO}/blocks.json",
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "storage-center-icon-generator"})
    with urllib.request.urlopen(req, timeout=60) as res:
        return res.read()


def load_jsonc(path: Path) -> dict:
    lines = [
        line
        for line in path.read_text(encoding="utf-8").splitlines()
        if not line.lstrip().startswith("//")
    ]
    return json.loads("\n".join(lines))


def cached(name: str, url: str, refresh: bool) -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if refresh or not path.exists():
        print(f"downloading {url}")
        path.write_bytes(fetch(url))
        time.sleep(0.2)
    return path


def fetch_trees(refresh: bool) -> dict[str, list[str]]:
    texts = json.loads(cached("textures_contents.json", f"{API}/contents/resource_pack/textures?ref=main", refresh).read_text())
    shas = {entry["name"]: entry["sha"] for entry in texts if entry.get("name") in ("items", "blocks")}
    result: dict[str, list[str]] = {}
    for kind in ("items", "blocks"):
        tree = json.loads(
            cached(
                f"{kind}_tree.json",
                f"{API}/git/trees/{shas[kind]}?recursive=1",
                refresh,
            ).read_text()
        )
        result[kind] = [
            entry["path"][:-4]
            for entry in tree["tree"]
            if entry.get("type") == "blob" and entry["path"].endswith(".png")
        ]
    return result


def vanilla_item_ids() -> list[str]:
    script = (
        'import { MinecraftItemTypes } from "@minecraft/vanilla-data";'
        'console.log(JSON.stringify([...new Set(Object.values(MinecraftItemTypes))]));'
    )
    out = subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT, text=True
    )
    return json.loads(out)


def main() -> None:
    refresh = "--refresh" in sys.argv
    ids = vanilla_item_ids()
    data = {name: load_jsonc(cached(name, url, refresh)) for name, url in RAW_FILES.items()}
    it = data["item_texture.json"]["texture_data"]
    blocks = data["blocks.json"]
    terrain = data["terrain_texture.json"]["texture_data"]
    trees = fetch_trees(refresh)
    item_paths = set(trees["items"])
    block_paths = set(trees["blocks"])
    shorts = [item.split(":", 1)[1] for item in ids if item.startswith("minecraft:")]

    def item_tex_entry(key: str) -> str | None:
        entry = it.get(key)
        if not isinstance(entry, dict):
            return None
        tex = entry.get("textures")
        if isinstance(tex, str) and tex.startswith("textures/items/"):
            return tex
        return None

    def item_tex_array_first(key: str) -> str | None:
        entry = it.get(key)
        if not isinstance(entry, dict):
            return None
        tex = entry.get("textures")
        if isinstance(tex, list) and tex and isinstance(tex[0], str):
            return tex[0]
        if isinstance(tex, str):
            return tex
        return None

    def item_file(path: str) -> str | None:
        rel = path[len("textures/items/") :] if path.startswith("textures/items/") else path
        return f"textures/items/{rel}" if rel in item_paths else None

    def resolve_terrain(key) -> str | None:
        if not isinstance(key, str):
            return None
        entry = terrain.get(key)
        if not isinstance(entry, dict):
            return None
        tex = entry.get("textures")
        if isinstance(tex, list):
            found = None
            for item in tex:
                if isinstance(item, str):
                    found = item
                    break
                if isinstance(item, dict) and isinstance(item.get("path"), str):
                    found = item["path"]
                    break
            tex = found
        if not isinstance(tex, str):
            return None
        if tex.startswith("textures/"):
            return tex
        return f"textures/blocks/{tex}"

    def block_from_key(key: str) -> str | None:
        entry = blocks.get(key)
        if not isinstance(entry, dict):
            return None
        tex = entry.get("textures")
        if tex is None:
            return None
        if isinstance(tex, dict):
            for face in ("side", "front", "east", "west", "north", "south", "up", "down"):
                if face in tex:
                    resolved = resolve_terrain(tex[face])
                    if resolved:
                        return resolved
            for value in tex.values():
                resolved = resolve_terrain(value)
                if resolved:
                    return resolved
            return None
        return resolve_terrain(tex)

    def block(short: str, alias: str | None = None) -> str | None:
        for key in (alias, short):
            if key and key in blocks:
                resolved = block_from_key(key)
                if resolved:
                    return resolved
        return None

    block_aliases = {
        "grass_block": "grass",
        "sea_lantern": "seaLantern",
        "iron_chain": "chain",
        "banner": "standing_banner",
        "waterlily": "waterlily",
        "sugar_cane": "reeds",
    }
    color_aliases = {"silver": "light_gray", "lightgray": "light_gray"}

    def resolve(short: str) -> str | None:
        if short == "bed":
            return item_tex_array_first("bed") or block("bed")
        if short in item_paths:
            return f"textures/items/{short}"
        p = item_tex_entry(short)
        if p:
            return p
        if short in blocks or short in block_aliases:
            p = block(short, block_aliases.get(short))
            if p:
                return p
            if short in block_paths:
                return f"textures/blocks/{short}"

        if short.endswith("_spawn_egg"):
            mob = short[: -len("_spawn_egg")]
            mob_aliases = {"tropical_fish": "tropicalfish", "zombie_pigman": "pigzombie"}
            for candidate in (mob, mob_aliases.get(mob, "")):
                if not candidate:
                    continue
                p = item_tex_entry(f"spawn_egg_{candidate}") or item_file(f"spawn_eggs/spawn_egg_{candidate}")
                if p:
                    return p
            return item_tex_entry("spawn_egg") or item_file("spawn_egg")

        for suffix, prefix in (("_harness", "harness_"), ("_bundle", "bundle_")):
            if short.endswith(suffix):
                color = color_aliases.get(short[: -len(suffix)], short[: -len(suffix)])
                p = item_tex_entry(prefix + color) or item_file(prefix + color)
                if p:
                    return p

        if short.endswith("_dye"):
            color = color_aliases.get(short[:-4], short[:-4])
            if color == "light_gray":
                color = "silver"
            p = item_file(f"dye_powder_{color}") or item_file(f"dye_powder_{color}_new")
            if p:
                return p

        if short.endswith("_boat"):
            wood = {"dark_oak": "darkoak"}.get(short[:-5], short[:-5])
            p = item_tex_entry(f"boat_{wood}") or item_file(f"boat_{wood}")
            if p:
                return p
            boat = it.get("boat", {}).get("textures")
            if isinstance(boat, list):
                for tex in boat:
                    if isinstance(tex, str) and wood in tex:
                        return tex

        if short.endswith("_sign"):
            wood = {"dark_oak": "darkoak"}.get(short[:-5], short[:-5])
            special = {"oak": "sign", "crimson": "crimson_sign_item", "warped": "warped_sign_item"}
            for key in (special.get(wood, ""), f"sign_{wood}", f"{wood}_sign", short):
                if key:
                    p = item_tex_entry(key)
                    if p:
                        return p
            for path in (f"sign_{wood}", f"{wood}_sign", "sign" if wood == "oak" else ""):
                if path:
                    p = item_file(path)
                    if p:
                        return p

        if short.startswith("golden_"):
            p = item_file("gold_" + short[len("golden_") :]) or item_tex_entry(
                "gold_" + short[len("golden_") :]
            )
            if p:
                return p
        if short.startswith("wooden_"):
            suffix = short[len("wooden_") :]
            for candidate in ("wood_" + suffix, "wooden_" + suffix):
                p = item_file(candidate) or item_tex_entry(candidate) or item_file(f"spear/{candidate}")
                if p:
                    return p

        if short.startswith("music_disc_"):
            disc = short[len("music_disc_") :]
            p = item_tex_entry(f"record_{disc}") or item_file(f"record_{disc}") or item_file(short)
            if p:
                return p

        if short == "leather_helmet":
            return item_tex_array_first("helmet")
        if short == "leather_chestplate":
            return item_file("leather_chestplate") or item_tex_array_first("chestplate")
        if short == "leather_leggings":
            return item_tex_array_first("leggings")
        if short == "leather_boots":
            return item_tex_array_first("boots")
        if short == "leather_horse_armor":
            return item_tex_entry("leather_horse_armor") or item_file("horse_armor_leather")

        alias = {
            "compass": "compass_item",
            "clock": "clock_item",
            "book": "book_normal",
            "enchanted_book": "book_enchanted",
            "writable_book": "book_writable",
            "fishing_rod": "fishing_rod_uncast",
            "beef": "beef_raw",
            "cooked_beef": "beef_cooked",
            "chicken": "chicken_raw",
            "cooked_chicken": "chicken_cooked",
            "porkchop": "porkchop_raw",
            "cooked_porkchop": "porkchop_cooked",
            "mutton": "mutton_raw",
            "cooked_mutton": "mutton_cooked",
            "cooked_rabbit": "rabbit_cooked",
            "melon_slice": "melon",
            "glistering_melon_slice": "melon_speckled",
            "cod": "fish_raw",
            "cooked_cod": "fish_cooked",
            "tropical_fish": "fish_clownfish_raw",
            "slime_ball": "slimeball",
            "redstone": "redstone_dust",
            "glow_ink_sac": "dye_powder_glow",
            "ink_sac": "dye_powder_black_new",
            "bone_meal": "dye_powder_white_new",
            "dragon_breath": "dragons_breath",
            "fire_charge": "fireball",
            "minecart": "minecart_normal",
            "chest_minecart": "minecart_chest",
            "command_block_minecart": "minecart_command_block",
            "hopper_minecart": "minecart_hopper",
            "tnt_minecart": "minecart_tnt",
            "lava_bucket": "bucket_lava",
            "water_bucket": "bucket_water",
            "milk_bucket": "bucket_milk",
            "powder_snow_bucket": "bucket_powder_snow",
            "axolotl_bucket": "bucket_axolotl",
            "cod_bucket": "bucket_cod",
            "pufferfish_bucket": "bucket_pufferfish",
            "salmon_bucket": "bucket_salmon",
            "tropical_fish_bucket": "bucket_tropical",
            "tadpole_bucket": "bucket_tadpole",
            "sulfur_cube_bucket": "bucket_sulfur_cube",
            "golden_carrot": "carrot_golden",
            "golden_apple": "apple_golden",
            "enchanted_golden_apple": "apple_golden",
            "golden_horse_armor": "gold_horse_armor",
            "golden_nautilus_armor": "gold_nautilus_armor",
            "golden_spear": "gold_spear",
            "golden_sword": "gold_sword",
            "golden_axe": "gold_axe",
            "golden_pickaxe": "gold_pickaxe",
            "golden_shovel": "gold_shovel",
            "golden_hoe": "gold_hoe",
            "golden_helmet": "gold_helmet",
            "golden_chestplate": "gold_chestplate",
            "golden_leggings": "gold_leggings",
            "golden_boots": "gold_boots",
            "wooden_sword": "wood_sword",
            "wooden_axe": "wood_axe",
            "wooden_pickaxe": "wood_pickaxe",
            "wooden_shovel": "wood_shovel",
            "wooden_hoe": "wood_hoe",
        }
        if short in alias:
            target = alias[short]
            p = f"textures/items/{target}" if target in item_paths else item_tex_entry(target)
            if p:
                return p

        if short == "bow":
            return item_tex_entry("bow_standby") or item_file("bow_standby")
        if short == "crossbow":
            return item_tex_entry("crossbow_standby") or item_file("crossbow_standby")
        if short == "rabbit":
            return item_tex_entry("rabbit") or item_file("rabbit_raw")
        if short == "salmon":
            return item_tex_entry("salmon") or item_file("fish_salmon_raw")
        if short == "cooked_salmon":
            return item_tex_entry("cooked_salmon") or item_file("fish_salmon_cooked")
        if short == "pufferfish":
            return item_tex_entry("pufferfish") or item_file("fish_pufferfish_raw")
        if short == "baked_potato":
            return item_tex_entry("potato_baked") or item_file("potato_baked")
        if short == "poisonous_potato":
            return item_tex_entry("potato_poisonous") or item_file("potato_poisonous")
        if short == "popped_chorus_fruit":
            return item_tex_entry("chorus_fruit_popped") or item_file("chorus_fruit_popped")
        if short == "heart_of_the_sea":
            return item_tex_entry("heart_of_the_sea") or item_file("heartofthesea_closed")
        if short == "nautilus_shell":
            return item_tex_entry("nautilus_shell") or item_file("nautilus")
        if short == "totem_of_undying":
            return item_tex_entry("totem") or item_file("totem")
        if short == "empty_map":
            return item_tex_entry("map_empty") or item_file("map_empty")
        if short == "filled_map":
            return item_tex_entry("map_filled") or item_file("map_filled")
        if short == "firework_rocket":
            return item_tex_entry("fireworks") or item_file("fireworks")
        if short == "firework_star":
            return item_tex_array_first("fireworks_charge") or item_tex_entry("fireworks_charge")
        if short == "potion":
            return item_tex_array_first("potion_bottle_drinkable") or item_file("potion_bottle_drinkable")
        if short == "splash_potion":
            return item_tex_array_first("potion_bottle_splash") or item_file("potion_bottle_splash")
        if short == "lingering_potion":
            return item_tex_array_first("potion_bottle_lingering") or item_file("potion_bottle_lingering")
        if short == "glass_bottle":
            return item_tex_entry("potion_bottle_empty") or item_file("potion_bottle_empty")
        if short == "sugar_cane":
            return item_tex_entry("reeds") or item_file("reeds") or block("reeds")
        if short.endswith("_spear"):
            p = item_tex_entry(short) or item_file(f"spear/{short}")
            if p:
                return p
        if short.endswith("_nautilus_armor"):
            p = item_tex_entry(short) or item_file(f"nautilus_armor/{short}")
            if p:
                return p
        if short in ("beetroot_seeds", "melon_seeds", "pumpkin_seeds", "wheat_seeds"):
            target = {
                "beetroot_seeds": "seeds_beetroot",
                "melon_seeds": "seeds_melon",
                "pumpkin_seeds": "seeds_pumpkin",
                "wheat_seeds": "seeds_wheat",
            }[short]
            return item_tex_entry(target) or item_file(target)
        if short == "cocoa_beans":
            return block("cocoa")
        if short == "bucket":
            return item_tex_array_first("bucket") or item_file("bucket_empty")
        if short == "fermented_spider_eye":
            return item_tex_entry("spider_eye_fermented") or item_file("spider_eye_fermented")
        if short == "lapis_lazuli":
            return item_file("dye_powder_blue_new") or item_file("dye_powder_blue")
        if short == "lodestone_compass":
            return item_tex_entry("lodestonecompass_item") or item_file("lodestonecompass_item")
        if short == "turtle_scute":
            return item_file("turtle_shell_piece")
        if short == "shelf_mushroom":
            return "textures/blocks/shelf_mushroom_large" if "shelf_mushroom_large" in block_paths else None
        # shield uses a trimmed entity texture in vanilla item_texture.json; skip it.
        return None

    mapping: dict[str, str] = {}
    for short in shorts:
        path = resolve(short)
        if path:
            mapping[short] = path

    lines = [
        "// Generated by scripts/gen-item-icons.py from @minecraft/vanilla-data and",
        "// Mojang/bedrock-samples vanilla resource pack metadata.",
        "// Short item id (without namespace) -> vanilla texture path (no .png extension).",
        "export const ITEM_ICON_TABLE: Record<string, string> = {",
    ]
    for short in sorted(mapping):
        lines.append(f"  {json.dumps(short)}: {json.dumps(mapping[short])},")
    lines.extend(
        [
            "};",
            "",
            "/** Resolve the vanilla texture path used as an ActionFormData button icon. */",
            "export function iconPathFor(typeId: string): string | undefined {",
            '  const short = typeId.startsWith("minecraft:") ? typeId.slice("minecraft:".length) : typeId;',
            "  return ITEM_ICON_TABLE[short];",
            "}",
            "",
        ]
    )
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT} ({len(mapping)} / {len(shorts)} items, {OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
