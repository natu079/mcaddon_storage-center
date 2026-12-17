import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MinecraftItemTypes } from "@minecraft/vanilla-data";
import { ITEM_ICON_TABLE, iconPathFor } from "../src/item_icons";
import {
  NETWORK_BLOCKS,
  RACK_CAPACITY,
  STORAGE_DEDICATED,
  STORAGE_RACK,
  STORAGE_TERMINAL,
  addToRackCounts,
  formatNumber,
  isSupportedContainer,
  matchesSearch,
  normalizeSearchText,
  parseRackJson,
  prettyTypeId,
  rackTotal,
  removeFromRackCounts,
  sanitizeCounts,
  searchScore,
  splitAmount,
} from "../src/logic";

test("ネットワーク対象ブロックの定義", () => {
  assert.equal(NETWORK_BLOCKS.size, 3);
  assert.ok(NETWORK_BLOCKS.has(STORAGE_RACK));
  assert.ok(NETWORK_BLOCKS.has(STORAGE_TERMINAL));
  assert.ok(NETWORK_BLOCKS.has(STORAGE_DEDICATED));
  assert.equal(RACK_CAPACITY, 10000);
  assert.equal(existsSync("packs/BP/blocks/storage_core.json"), false);
  assert.equal(existsSync("packs/BP/blocks/storage_cable.json"), false);
  assert.equal(existsSync("packs/BP/recipes/storage_core.json"), false);
  assert.equal(existsSync("packs/BP/recipes/storage_cable.json"), false);
});

test("ラック内容JSONの読み込みと不正値の除外", () => {
  assert.deepEqual(parseRackJson(undefined), {});
  assert.deepEqual(parseRackJson("not json"), {});
  assert.deepEqual(parseRackJson('{"minecraft:stone":12,"minecraft:dirt":0,"x":-5}'), {
    "minecraft:stone": 12,
  });
  assert.deepEqual(sanitizeCounts({ "minecraft:cobblestone": 3, bad: "4", zero: 0 }), {
    "minecraft:cobblestone": 3,
  });
});

test("ラック容量の計算と加算・減算", () => {
  const start = { "minecraft:stone": RACK_CAPACITY - 5 };
  assert.equal(rackTotal(start), 9995);
  const added = addToRackCounts(start, "minecraft:dirt", 20, RACK_CAPACITY);
  assert.equal(added.accepted, 5);
  assert.equal(added.counts["minecraft:dirt"], 5);
  assert.equal(rackTotal(added.counts), RACK_CAPACITY);

  const removed = removeFromRackCounts(added.counts, "minecraft:dirt", 2);
  assert.equal(removed.removed, 2);
  assert.equal(removed.counts["minecraft:dirt"], 3);

  const all = removeFromRackCounts({ "minecraft:dirt": 2 }, "minecraft:dirt", 99);
  assert.equal(all.removed, 2);
  assert.equal(all.counts["minecraft:dirt"], undefined);
});

test("スタック分割", () => {
  assert.deepEqual(splitAmount(0, 64), []);
  assert.deepEqual(splitAmount(64, 64), [64]);
  assert.deepEqual(splitAmount(130, 64), [64, 64, 2]);
  assert.deepEqual(splitAmount(3, 1), [1, 1, 1]);
});

test("数値のカンマ区切り", () => {
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(999), "999");
  assert.equal(formatNumber(1000), "1,000");
  assert.equal(formatNumber(1234567), "1,234,567");
});

test("対応コンテナの判定", () => {
  assert.ok(isSupportedContainer("minecraft:chest"));
  assert.ok(isSupportedContainer("minecraft:trapped_chest"));
  assert.ok(isSupportedContainer("minecraft:barrel"));
  assert.ok(isSupportedContainer("minecraft:white_shulker_box"));
  assert.ok(isSupportedContainer("minecraft:shulker_box"));
  assert.ok(!isSupportedContainer("minecraft:ender_chest"));
  assert.ok(!isSupportedContainer("minecraft:furnace"));
  assert.ok(!isSupportedContainer("storage_center:storage_rack"));
});

test("検索と表示名", () => {
  assert.equal(matchesSearch("minecraft:cobblestone", "丸石", ["Cobblestone", "丸石"]), true);
  assert.equal(matchesSearch("minecraft:cobblestone", "cobble", ["Cobblestone", "丸石"]), true);
  assert.equal(matchesSearch("minecraft:cobblestone", "iron", ["Cobblestone", "丸石"]), false);
  assert.equal(matchesSearch("minecraft:cobblestone", "  ", []), true);
  assert.equal(prettyTypeId("minecraft:iron_ingot"), "Iron Ingot");
});

test("検索の正規化（全角・かな・アンダースコア）", () => {
  assert.equal(normalizeSearchText("  ＷＨＩＴＥ＿ＷＯＯＬ "), "white wool");
  assert.equal(normalizeSearchText("リンゴ"), "りんご");
  assert.equal(matchesSearch("minecraft:apple", "りんご", ["Apple", "リンゴ"]), true);
  assert.equal(matchesSearch("minecraft:apple", "リンゴ", ["Apple", "リンゴ"]), true);
  assert.equal(matchesSearch("minecraft:white_wool", "whitewool", ["White Wool", "白色の羊毛"]), true);
  assert.equal(matchesSearch("minecraft:iron_ingot", "鉄", ["Iron Ingot", "鉄インゴット"]), true);
});

test("アイテムアイコンのパス", () => {
  assert.equal(iconPathFor("minecraft:stone"), "textures/blocks/stone");
  assert.equal(iconPathFor("minecraft:apple"), "textures/items/apple");
  assert.equal(iconPathFor("minecraft:iron_ingot"), "textures/items/iron_ingot");
  assert.equal(iconPathFor("minecraft:diamond_sword"), "textures/items/diamond_sword");
  assert.equal(iconPathFor("minecraft:white_wool"), "textures/blocks/wool_colored_white");
  assert.equal(
    iconPathFor("minecraft:cow_spawn_egg"),
    "textures/items/spawn_eggs/spawn_egg_cow"
  );
  assert.equal(iconPathFor("storage_center:storage_rack"), undefined);
  assert.equal(iconPathFor("minecraft:unknown_item"), undefined);

  const entries = Object.entries(ITEM_ICON_TABLE);
  assert.ok(entries.length > 1600);
  for (const [id, path] of entries) {
    assert.match(id, /^[a-z0-9_]+$/);
    assert.match(path, /^textures\/(items|blocks)\/[A-Za-z0-9_/]+$/);
    assert.ok(!path.endsWith(".png"), path);
  }

  const vanillaItems = new Set<string>(Object.values(MinecraftItemTypes));
  let mapped = 0;
  for (const item of vanillaItems) {
    if (iconPathFor(item)) mapped++;
  }
  assert.ok(mapped >= vanillaItems.size - 5, `mapped ${mapped}/${vanillaItems.size}`);
});

test("検索スコアの順位付け", () => {
  const names = ["Stone Bricks", "丸石"];
  assert.equal(searchScore("minecraft:stone", "stone", names), 0);
  assert.equal(searchScore("minecraft:stone_bricks", "stone", names), 1);
  assert.equal(searchScore("minecraft:cobblestone", "stone", ["Cobblestone", "丸石"]), 3);
  assert.equal(searchScore("minecraft:cobblestone", "iron", ["Cobblestone", "丸石"]), Infinity);
  assert.equal(searchScore("minecraft:cobblestone", "", ["Cobblestone", "丸石"]), 0);
});

test("レシピの素材が Bedrock に存在する", () => {
  const itemIds = new Set<string>(Object.values(MinecraftItemTypes));
  for (const name of ["dedicated_storage", "storage_terminal", "storage_rack"]) {
    const recipe = JSON.parse(
      readFileSync(`packs/BP/recipes/${name}.json`, "utf8")
    );
    const shaped = recipe["minecraft:recipe_shaped"];
    const shapeless = recipe["minecraft:recipe_shapeless"];
    if (shaped) {
      for (const ingredient of Object.values(shaped.key) as Array<{ item: string }>) {
        assert.ok(itemIds.has(ingredient.item), `unknown ingredient: ${ingredient.item}`);
      }
    } else if (shapeless) {
      for (const ingredient of shapeless.ingredients as Array<{ item: string }>) {
        assert.ok(itemIds.has(ingredient.item), `unknown ingredient: ${ingredient.item}`);
      }
    } else {
      assert.fail(`recipe type not found: ${name}`);
    }
  }
});
