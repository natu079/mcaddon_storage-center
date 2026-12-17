import {
  ActionFormData,
  CustomForm,
  ModalFormData,
  ObservableBoolean,
  ObservableString,
} from "@minecraft/server-ui";
import type { ButtonData } from "@minecraft/server-ui";
import { ItemStack, system, world } from "@minecraft/server";
import type {
  Block,
  BlockInventoryComponent,
  Container,
  Dimension,
  EntityInventoryComponent,
  Player,
  Vector3,
} from "@minecraft/server";
import { iconPathFor } from "./item_icons";
import { ITEM_NAME_TABLE } from "./item_names";
import {
  Lang,
  MAX_NETWORK_BLOCKS,
  NETWORK_BLOCKS,
  PAGE_SIZE,
  RACK_CAPACITY,
  STORAGE_CABLE,
  STORAGE_CORE,
  STORAGE_RACK,
  STORAGE_TERMINAL,
  ItemCounts,
  addToRackCounts,
  formatNumber,
  isSupportedContainer,
  parseRackJson,
  prettyTypeId,
  rackTotal,
  removeFromRackCounts,
  searchScore,
  splitAmount,
  sumCounts,
} from "./logic";

const DIRECTIONS: Vector3[] = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
];

// Vanilla resource pack UUID and this add-on's RP UUID for CustomForm images.
const VANILLA_PACK_UUID = "0575c61f-a5da-4b7f-9961-ffda2908861e";
const STORAGE_CENTER_RP_UUID = "6e933290-71d1-4694-9244-6639464253f1";
const ITEM_PLACEHOLDER_ICON = "textures/ui/storage_center_item_placeholder";
const GRID_COLUMNS = 3;
const GRID_ROWS = 4;
const GRID_PAGE_SIZE = GRID_COLUMNS * GRID_ROWS;

interface RackLink {
  key: string;
  loc: Vector3;
  items: ItemCounts;
  total: number;
}

interface ContainerLink {
  loc: Vector3;
  container: Container;
}

interface NetworkSnapshot {
  dimensionId: string;
  terminalLoc: Vector3;
  hasCore: boolean;
  truncated: boolean;
  racks: RackLink[];
  containers: ContainerLink[];
  capacity: number;
  used: number;
  itemTotals: Map<string, number>;
}

const interactCooldown = new Map<string, number>();
const nameCache = new Map<string, { en: string; ja: string }>();
const maxAmountCache = new Map<string, number>();

function langOf(player: Player): Lang {
  try {
    return player.clientSystemInfo.locale.toLowerCase().startsWith("ja") ? "ja" : "en";
  } catch {
    return "en";
  }
}

function prefix(lang: Lang): string {
  return lang === "en" ? "§b[Storage Center]§r" : "§b[ストレージセンター]§r";
}

function tell(player: Player, lang: Lang, message: string): void {
  try {
    player.sendMessage(`${prefix(lang)} ${message}`);
  } catch {
    // ignore
  }
}

function actionBar(player: Player, text: string): void {
  try {
    player.onScreenDisplay.setActionBar(text);
  } catch {
    // ignore
  }
}

function floorLoc(loc: Vector3): Vector3 {
  return { x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) };
}

function locKey(loc: Vector3): string {
  return `${Math.floor(loc.x)},${Math.floor(loc.y)},${Math.floor(loc.z)}`;
}

function shortDimension(dimId: string): string {
  if (dimId === "minecraft:overworld") return "ow";
  if (dimId === "minecraft:nether") return "ne";
  if (dimId === "minecraft:the_end") return "end";
  return dimId.replace(/[^a-zA-Z0-9_]/g, "_");
}

function rackPropertyKey(dimId: string, loc: Vector3): string {
  const x = Math.floor(loc.x);
  const y = Math.floor(loc.y);
  const z = Math.floor(loc.z);
  return `storage_center:rack:${shortDimension(dimId)}:${x}:${y}:${z}`;
}

function loadRack(dimId: string, loc: Vector3): ItemCounts {
  try {
    const raw = world.getDynamicProperty(rackPropertyKey(dimId, loc));
    return parseRackJson(typeof raw === "string" ? raw : undefined);
  } catch {
    return {};
  }
}

function saveRack(key: string, items: ItemCounts): void {
  try {
    if (rackTotal(items) <= 0) world.setDynamicProperty(key, undefined);
    else world.setDynamicProperty(key, JSON.stringify(items));
  } catch (error) {
    console.warn(`[StorageCenter] rack save failed: ${error}`);
  }
}

function deleteRack(key: string): void {
  try {
    world.setDynamicProperty(key, undefined);
  } catch {
    // ignore
  }
}

function getPlayerContainer(player: Player): Container | undefined {
  try {
    const inventory = player.getComponent(
      "minecraft:inventory"
    ) as EntityInventoryComponent | undefined;
    return inventory?.container;
  } catch {
    return undefined;
  }
}

function getBlockContainer(block: Block): Container | undefined {
  try {
    const inventory = block.getComponent(
      "minecraft:inventory"
    ) as BlockInventoryComponent | undefined;
    const container = inventory?.container;
    if (!container) return undefined;
    if (!container.isValid) return undefined;
    return container;
  } catch {
    return undefined;
  }
}

function itemNamePair(typeId: string): { en: string; ja: string } {
  const cached = nameCache.get(typeId);
  if (cached) return cached;

  let key = "";
  try {
    key = new ItemStack(typeId, 1).localizationKey;
  } catch {
    key = "";
  }
  const short = typeId.replace(/^minecraft:/, "");
  const candidates = [
    key,
    key && !key.endsWith(".name") ? `${key}.name` : "",
    `item.${short}.name`,
    `tile.${short}.name`,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const row = ITEM_NAME_TABLE[candidate];
    if (row) {
      const pair = { en: row[0] || prettyTypeId(typeId), ja: row[1] || row[0] || prettyTypeId(typeId) };
      nameCache.set(typeId, pair);
      return pair;
    }
  }
  const fallback = prettyTypeId(typeId);
  const pair = { en: fallback, ja: fallback };
  nameCache.set(typeId, pair);
  return pair;
}

function displayName(typeId: string, lang: Lang): string {
  return itemNamePair(typeId)[lang];
}

function maxAmountOf(typeId: string): number {
  const cached = maxAmountCache.get(typeId);
  if (cached !== undefined) return cached;
  let result = 64;
  try {
    result = Math.max(1, new ItemStack(typeId, 1).maxAmount);
  } catch {
    result = 64;
  }
  maxAmountCache.set(typeId, result);
  return result;
}

function scanNetwork(dimensionId: string, terminalLoc: Vector3): NetworkSnapshot | null {
  let dimension: Dimension;
  try {
    dimension = world.getDimension(dimensionId);
  } catch {
    return null;
  }
  const start = floorLoc(terminalLoc);
  let startBlock: Block | undefined;
  try {
    startBlock = dimension.getBlock(start);
  } catch {
    return null;
  }
  if (!startBlock || startBlock.typeId !== STORAGE_TERMINAL) return null;

  const queue: Vector3[] = [start];
  const visited = new Set<string>();
  const rackLocs: Vector3[] = [];
  const containerLocs: Vector3[] = [];
  const containerSeen = new Set<string>();
  let hasCore = false;
  let truncated = false;

  while (queue.length > 0) {
    if (visited.size >= MAX_NETWORK_BLOCKS) {
      truncated = true;
      break;
    }
    const loc = queue.shift()!;
    const key = locKey(loc);
    if (visited.has(key)) continue;
    visited.add(key);

    let block: Block | undefined;
    try {
      block = dimension.getBlock(loc);
    } catch {
      continue;
    }
    if (!block || !NETWORK_BLOCKS.has(block.typeId)) continue;
    if (block.typeId === STORAGE_CORE) hasCore = true;
    if (block.typeId === STORAGE_RACK) rackLocs.push(loc);

    for (const dir of DIRECTIONS) {
      const nloc: Vector3 = { x: loc.x + dir.x, y: loc.y + dir.y, z: loc.z + dir.z };
      const nkey = locKey(nloc);
      let neighbor: Block | undefined;
      try {
        neighbor = dimension.getBlock(nloc);
      } catch {
        continue;
      }
      if (!neighbor) continue;
      const ntype = neighbor.typeId;
      if (NETWORK_BLOCKS.has(ntype)) {
        if (!visited.has(nkey)) queue.push(nloc);
      } else if (isSupportedContainer(ntype) && !containerSeen.has(nkey)) {
        containerSeen.add(nkey);
        containerLocs.push(nloc);
      }
    }
  }

  const racks: RackLink[] = rackLocs.map((loc) => {
    const items = loadRack(dimensionId, loc);
    return {
      key: rackPropertyKey(dimensionId, loc),
      loc,
      items,
      total: rackTotal(items),
    };
  });
  const used = racks.reduce((sum, rack) => sum + rack.total, 0);
  const capacity = racks.length * RACK_CAPACITY;

  // Combine the two halves of a double chest into one container.
  const containerSet = new Set(containerLocs.map(locKey));
  const containers: ContainerLink[] = [];
  for (const loc of containerLocs) {
    let block: Block | undefined;
    try {
      block = dimension.getBlock(loc);
    } catch {
      continue;
    }
    if (!block) continue;
    if (block.typeId === "minecraft:chest" || block.typeId === "minecraft:trapped_chest") {
      let paired = false;
      for (const [dx, dz] of [
        [-1, 0],
        [0, -1],
      ] as const) {
        const otherLoc: Vector3 = { x: loc.x + dx, y: loc.y, z: loc.z + dz };
        if (!containerSet.has(locKey(otherLoc))) continue;
        const other = dimension.getBlock(otherLoc);
        if (other && other.typeId === block.typeId) {
          paired = true;
          break;
        }
      }
      if (paired) continue;
    }
    const container = getBlockContainer(block);
    if (!container) continue;
    containers.push({ loc, container });
  }

  const itemTotals = new Map<string, number>();
  for (const rack of racks) {
    for (const [typeId, amount] of Object.entries(rack.items)) {
      itemTotals.set(typeId, (itemTotals.get(typeId) ?? 0) + amount);
    }
  }
  for (const link of containers) {
    try {
      const size = link.container.size;
      for (let slot = 0; slot < size; slot++) {
        const item = link.container.getItem(slot);
        if (!item) continue;
        itemTotals.set(item.typeId, (itemTotals.get(item.typeId) ?? 0) + item.amount);
      }
    } catch {
      // ignore broken container
    }
  }

  return {
    dimensionId,
    terminalLoc: start,
    hasCore,
    truncated,
    racks,
    containers,
    capacity,
    used,
    itemTotals,
  };
}

function networkError(player: Player, lang: Lang, snapshot: NetworkSnapshot | null): boolean {
  if (!snapshot) {
    tell(player, lang, lang === "en" ? "Terminal not found." : "ターミナルが見つかりません。");
    return true;
  }
  if (snapshot.truncated) {
    tell(
      player,
      lang,
      lang === "en"
        ? `Network is too large (max ${MAX_NETWORK_BLOCKS} blocks).`
        : `ネットワークが大きすぎます（最大${MAX_NETWORK_BLOCKS}ブロック）。`
    );
    return true;
  }
  if (!snapshot.hasCore) {
    tell(
      player,
      lang,
      lang === "en"
        ? "No Storage Core connected. Connect a core with cables."
        : "ストレージコアに接続されていません。ケーブルでコアとつないでください。"
    );
    return true;
  }
  return false;
}

function openMainMenu(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  notice = ""
): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, terminalLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;

  const totalItems = sumCounts(snapshot.itemTotals.values());
  const kindCount = snapshot.itemTotals.size;
  const body =
    `${lang === "en" ? "Rack capacity" : "ラック容量"}: ${formatNumber(snapshot.used)} / ${formatNumber(snapshot.capacity)} (${snapshot.racks.length})\n` +
    `${lang === "en" ? "Containers" : "接続コンテナ"}: ${snapshot.containers.length}\n` +
    `${lang === "en" ? "Items" : "アイテム"}: ${kindCount} / ${formatNumber(totalItems)}` +
    (notice ? `\n\n${notice}` : "");

  const form = new ActionFormData()
    .title(lang === "en" ? "Storage Center" : "ストレージセンター")
    .body(body)
    .button(lang === "en" ? "Deposit held items" : "手持ちを預ける")
    .button(lang === "en" ? "Withdraw items" : "アイテムを取り出す")
    .button(lang === "en" ? "Close" : "閉じる");

  form
    .show(player)
    .then((response) => {
      if (response.canceled || response.selection === undefined) return;
      if (response.selection === 0) {
        system.run(() => depositHeld(player, dimensionId, terminalLoc));
      } else if (response.selection === 1) {
        system.run(() => openWithdrawCenter(player, dimensionId, terminalLoc));
      }
    })
    .catch(() => {});
}

function depositHeld(player: Player, dimensionId: string, terminalLoc: Vector3): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, terminalLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;

  const inventory = getPlayerContainer(player);
  if (!inventory) {
    tell(player, lang, lang === "en" ? "Could not read your inventory." : "インベントリを読み取れません。");
    return;
  }

  let moved = 0;
  const dirtyRacks = new Map<string, RackLink>();

  for (let slot = 0; slot < inventory.size; slot++) {
    let stack: ItemStack | undefined;
    try {
      stack = inventory.getItem(slot);
    } catch {
      continue;
    }
    if (!stack) continue;

    const original = stack.amount;
    let remaining = original;

    if (stack.isStackable) {
      for (const rack of snapshot.racks) {
        if (remaining <= 0) break;
        const free = Math.max(0, RACK_CAPACITY - rack.total);
        if (free <= 0) continue;
        const take = Math.min(remaining, free);
        const result = addToRackCounts(rack.items, stack.typeId, take, RACK_CAPACITY);
        if (result.accepted <= 0) continue;
        rack.items = result.counts;
        rack.total += result.accepted;
        remaining -= result.accepted;
        dirtyRacks.set(rack.key, rack);
      }
    }

    if (remaining > 0 && snapshot.containers.length > 0) {
      const moving = stack.clone();
      moving.amount = remaining;
      let leftover: ItemStack | undefined = moving;
      for (const link of snapshot.containers) {
        if (!leftover) break;
        try {
          leftover = link.container.addItem(leftover);
        } catch {
          break;
        }
      }
      remaining = leftover ? leftover.amount : 0;
    }

    try {
      if (remaining <= 0) {
        inventory.setItem(slot, undefined);
      } else if (remaining !== original) {
        const remainStack = stack.clone();
        remainStack.amount = remaining;
        inventory.setItem(slot, remainStack);
      }
    } catch {
      // ignore slot update failure
    }
    moved += original - remaining;
  }

  for (const rack of dirtyRacks.values()) saveRack(rack.key, rack.items);

  const notice =
    moved > 0
      ? lang === "en"
        ? `Deposited ${formatNumber(moved)} items.`
        : `${formatNumber(moved)}個のアイテムを預けました。`
      : lang === "en"
        ? "No items could be deposited."
        : "預けられるアイテムがありませんでした。";
  system.run(() => openMainMenu(player, dimensionId, terminalLoc, notice));
}

interface ListState {
  page: number;
  query: string;
}

interface ItemEntry {
  typeId: string;
  count: number;
  score: number;
}

function collectEntries(snapshot: NetworkSnapshot, lang: Lang, query: string): ItemEntry[] {
  const entries: ItemEntry[] = [];
  for (const [typeId, count] of snapshot.itemTotals) {
    if (count <= 0) continue;
    const pair = itemNamePair(typeId);
    const score = searchScore(typeId, query, [pair.en, pair.ja]);
    if (!Number.isFinite(score)) continue;
    entries.push({ typeId, count, score });
  }
  entries.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    const an = displayName(a.typeId, lang);
    const bn = displayName(b.typeId, lang);
    return an.localeCompare(bn) || a.typeId.localeCompare(b.typeId);
  });
  return entries;
}

function openItemList(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  state: ListState,
  notice = ""
): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, terminalLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;

  const query = state.query.trim();
  const entries = collectEntries(snapshot, lang, query);
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(0, state.page), pageCount - 1);
  const slice = entries.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const kindCount = snapshot.itemTotals.size;

  const lines: string[] = [
    lang === "en" ? `Page: ${safePage + 1} / ${pageCount}` : `ページ: ${safePage + 1} / ${pageCount}`,
  ];
  if (query) {
    lines.push(
      lang === "en"
        ? `Matches: ${entries.length} of ${kindCount} item types`
        : `一致: ${entries.length}件 / 全${kindCount}種`
    );
    lines.push(
      lang === "en"
        ? `Search: "${query}" — change it from Search, or leave it empty to show all.`
        : `検索: 「${query}」 — 検索ボタンで変更、空欄で全表示`
    );
  } else {
    lines.push(
      lang === "en" ? `Stored item types: ${kindCount}` : `収納中のアイテム: ${kindCount}種`
    );
  }
  if (entries.length === 0) {
    lines.push(
      lang === "en"
        ? "No matching items. Try another name from Search."
        : "一致するアイテムがありません。「検索」から別の名前を試してください。"
    );
  }
  if (notice) {
    lines.push("", notice);
  }

  const form = new ActionFormData()
    .title(
      query
        ? `${lang === "en" ? "Search" : "検索"}: ${query}`
        : lang === "en"
          ? "Withdraw items"
          : "アイテムを取り出す"
    )
    .body(lines.join("\n"));

  const actions: Array<
    | { kind: "item"; typeId: string }
    | { kind: "search" }
    | { kind: "prev" }
    | { kind: "next" }
    | { kind: "back" }
  > = [];

  for (const entry of slice) {
    const label = `${displayName(entry.typeId, lang)} × ${formatNumber(entry.count)}`;
    const icon = iconPathFor(entry.typeId);
    if (icon) form.button(label, icon);
    else form.button(label);
    actions.push({ kind: "item", typeId: entry.typeId });
  }
  form.button(lang === "en" ? "Search" : "検索");
  actions.push({ kind: "search" });
  if (safePage > 0) {
    form.button(lang === "en" ? "Previous" : "前へ");
    actions.push({ kind: "prev" });
  }
  if (safePage < pageCount - 1) {
    form.button(lang === "en" ? "Next" : "次へ");
    actions.push({ kind: "next" });
  }
  form.button(lang === "en" ? "Back" : "戻る");
  actions.push({ kind: "back" });

  const currentState: ListState = { page: safePage, query };

  form
    .show(player)
    .then((response) => {
      if (response.canceled || response.selection === undefined) return;
      const action = actions[response.selection];
      if (!action) return;
      if (action.kind === "item") {
        system.run(() =>
          openWithdrawMenu(player, dimensionId, terminalLoc, action.typeId, currentState)
        );
      } else if (action.kind === "search") {
        system.run(() =>
          openSearchForm(player, dimensionId, terminalLoc, query, currentState)
        );
      } else if (action.kind === "prev") {
        system.run(() =>
          openItemList(player, dimensionId, terminalLoc, {
            page: safePage - 1,
            query,
          })
        );
      } else if (action.kind === "next") {
        system.run(() =>
          openItemList(player, dimensionId, terminalLoc, {
            page: safePage + 1,
            query,
          })
        );
      } else {
        system.run(() => openMainMenu(player, dimensionId, terminalLoc));
      }
    })
    .catch(() => {});
}

function openSearchForm(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  initialQuery: string,
  returnState: ListState | null
): void {
  const lang = langOf(player);
  new ModalFormData()
    .title(lang === "en" ? "Search items" : "アイテム検索")
    .textField(
      lang === "en" ? "Item name" : "アイテム名",
      lang === "en"
        ? "e.g. cobblestone / white wool (empty = show all)"
        : "例: 丸石 / りんご / cobblestone（空欄で全表示）",
      { defaultValue: initialQuery }
    )
    .submitButton(lang === "en" ? "Search" : "検索")
    .show(player)
    .then((response) => {
      if (response.canceled) {
        system.run(() => {
          if (returnState) openItemList(player, dimensionId, terminalLoc, returnState);
          else openMainMenu(player, dimensionId, terminalLoc);
        });
        return;
      }
      const query = String(response.formValues?.[0] ?? "").trim();
      system.run(() => openItemList(player, dimensionId, terminalLoc, { page: 0, query }));
    })
    .catch(() => {});
}

function openWithdrawMenu(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  typeId: string,
  listState: ListState
): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, terminalLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;
  const count = snapshot.itemTotals.get(typeId) ?? 0;
  if (count <= 0) {
    system.run(() => openItemList(player, dimensionId, terminalLoc, listState));
    return;
  }
  const name = displayName(typeId, lang);
  const take64 = Math.min(64, count);

  new ActionFormData()
    .title(name)
    .body(
      `${lang === "en" ? "Stored" : "在庫"}: ${formatNumber(count)}\n` +
        `${lang === "en" ? "Choose how many to withdraw." : "取り出す数を選んでください。"}`
    )
    .button(lang === "en" ? "Take 1" : "1個")
    .button(lang === "en" ? `Take ${take64}` : `${take64}個`)
    .button(lang === "en" ? `Take all (${formatNumber(count)})` : `全部 (${formatNumber(count)}個)`)
    .button(lang === "en" ? "Back" : "戻る")
    .show(player)
    .then((response) => {
      if (response.canceled || response.selection === undefined) return;
      if (response.selection === 0) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, 1, listState)
        );
      } else if (response.selection === 1) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, take64, listState)
        );
      } else if (response.selection === 2) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, count, listState)
        );
      } else {
        system.run(() => openItemList(player, dimensionId, terminalLoc, listState));
      }
    })
    .catch(() => {});
}

interface WithdrawOutcome {
  ok: boolean;
  delivered: number;
  dropped: number;
}

function withdrawNoticeText(
  lang: Lang,
  name: string,
  delivered: number,
  dropped: number
): string {
  if (delivered > 0) {
    return lang === "en"
      ? `Withdrew ${formatNumber(delivered)} × ${name}.` +
          (dropped > 0 ? ` (${formatNumber(dropped)} dropped at your feet.)` : "")
      : `${name} を ${formatNumber(delivered)}個取り出しました。` +
          (dropped > 0 ? `（${formatNumber(dropped)}個は足元にドロップしました）` : "");
  }
  return lang === "en"
    ? `${name} could not be withdrawn.`
    : `${name} を取り出せませんでした。`;
}

function performWithdraw(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  typeId: string,
  requested: number
): WithdrawOutcome {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, terminalLoc);
  if (networkError(player, lang, snapshot) || !snapshot) {
    return { ok: false, delivered: 0, dropped: 0 };
  }

  const available = snapshot.itemTotals.get(typeId) ?? 0;
  const want = Math.min(Math.max(0, Math.floor(requested)), available);
  if (want <= 0) return { ok: true, delivered: 0, dropped: 0 };

  const inventory = getPlayerContainer(player);
  let delivered = 0;
  let dropped = 0;
  const maxStack = maxAmountOf(typeId);

  const giveStack = (stack: ItemStack): void => {
    if (stack.amount <= 0) return;
    let leftover: ItemStack | undefined = stack;
    if (inventory) {
      try {
        leftover = inventory.addItem(stack);
      } catch {
        leftover = stack;
      }
    }
    if (leftover && leftover.amount > 0) {
      try {
        const itemEntity = player.dimension.spawnItem(leftover, {
          x: player.location.x,
          y: player.location.y + 1,
          z: player.location.z,
        });
        void itemEntity;
        dropped += leftover.amount;
      } catch {
        // last resort: keep item count as delivered to avoid losing track
      }
    }
  };

  let remaining = want;
  const dirtyRacks = new Map<string, RackLink>();

  // Racks first.
  for (const rack of snapshot.racks) {
    if (remaining <= 0) break;
    const stored = rack.items[typeId] ?? 0;
    if (stored <= 0) continue;
    const result = removeFromRackCounts(rack.items, typeId, Math.min(remaining, stored));
    if (result.removed <= 0) continue;
    rack.items = result.counts;
    rack.total = Math.max(0, rack.total - result.removed);
    dirtyRacks.set(rack.key, rack);
    remaining -= result.removed;
    delivered += result.removed;
    for (const amount of splitAmount(result.removed, maxStack)) {
      giveStack(new ItemStack(typeId, amount));
    }
  }
  for (const rack of dirtyRacks.values()) saveRack(rack.key, rack.items);

  // Then connected vanilla containers.
  for (const link of snapshot.containers) {
    if (remaining <= 0) break;
    let size = 0;
    try {
      size = link.container.size;
    } catch {
      continue;
    }
    for (let slot = 0; slot < size && remaining > 0; slot++) {
      let stack: ItemStack | undefined;
      try {
        stack = link.container.getItem(slot);
      } catch {
        continue;
      }
      if (!stack || stack.typeId !== typeId) continue;
      const take = Math.min(remaining, stack.amount);
      if (take >= stack.amount) {
        try {
          link.container.setItem(slot, undefined);
        } catch {
          continue;
        }
        const taken = stack.clone();
        taken.amount = take;
        giveStack(taken);
      } else {
        const taken = stack.clone();
        taken.amount = take;
        try {
          stack.amount = stack.amount - take;
          link.container.setItem(slot, stack);
        } catch {
          continue;
        }
        giveStack(taken);
      }
      remaining -= take;
      delivered += take;
    }
  }

  return { ok: true, delivered, dropped };
}

function withdrawItem(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  typeId: string,
  requested: number,
  listState: ListState
): void {
  const lang = langOf(player);
  const outcome = performWithdraw(player, dimensionId, terminalLoc, typeId, requested);
  if (!outcome.ok) return;
  const notice = withdrawNoticeText(lang, displayName(typeId, lang), outcome.delivered, outcome.dropped);
  system.run(() => openItemList(player, dimensionId, terminalLoc, listState, notice));
}

interface IconChoice {
  src: string;
  packId: string;
}

function iconChoiceFor(typeId: string | null): IconChoice {
  if (typeId) {
    const icon = iconPathFor(typeId);
    if (icon) return { src: icon, packId: VANILLA_PACK_UUID };
  }
  return { src: ITEM_PLACEHOLDER_ICON, packId: STORAGE_CENTER_RP_UUID };
}

function openWithdrawCenter(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3
): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, terminalLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;
  try {
    buildWithdrawCenterForm(player, dimensionId, terminalLoc, lang, snapshot);
  } catch (error) {
    console.warn(`[StorageCenter] custom withdraw form failed: ${error}`);
    tell(
      player,
      lang,
      lang === "en"
        ? "Could not open the icon view. Showing the list instead."
        : "アイコン表示を開けなかったため、一覧表示に切り替えます。"
    );
    openItemList(player, dimensionId, terminalLoc, { page: 0, query: "" });
  }
}

function buildWithdrawCenterForm(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  lang: Lang,
  initialSnapshot: NetworkSnapshot
): void {
  let snapshot = initialSnapshot;
  let query = "";
  let page = 0;
  let selectedTypeId: string | null = null;
  let busy = false;
  let formOpen = true;

  const selectedName = new ObservableString(
    lang === "en" ? "Select an item" : "アイテムを選択してください"
  );
  const selectedStock = new ObservableString(lang === "en" ? "Stock: —" : "在庫: —");
  const totalText = new ObservableString("");
  const notice = new ObservableString("");
  const selectedIconSrc = new ObservableString(ITEM_PLACEHOLDER_ICON);
  const selectedIconPack = new ObservableString(STORAGE_CENTER_RP_UUID);
  const queryObs = new ObservableString("", { clientWritable: true });
  const pageText = new ObservableString("");
  const takeDisabled = new ObservableBoolean(true);
  const stackLabel = new ObservableString(lang === "en" ? "Take stack" : "1スタック取り出す");
  const prevDisabled = new ObservableBoolean(true);
  const nextDisabled = new ObservableBoolean(true);
  const navVisible = new ObservableBoolean(false);

  const slotLabels: ObservableString[] = [];
  const slotTools: ObservableString[] = [];
  const slotVisible: ObservableBoolean[] = [];
  const slotIconSrc: ObservableString[] = [];
  const slotIconPack: ObservableString[] = [];
  const slotTypeIds: Array<string | null> = [];
  for (let i = 0; i < GRID_PAGE_SIZE; i++) {
    slotLabels.push(new ObservableString(" "));
    slotTools.push(new ObservableString(""));
    slotVisible.push(new ObservableBoolean(false));
    slotIconSrc.push(new ObservableString(ITEM_PLACEHOLDER_ICON));
    slotIconPack.push(new ObservableString(STORAGE_CENTER_RP_UUID));
    slotTypeIds.push(null);
  }
  const rowVisible: ObservableBoolean[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    rowVisible.push(new ObservableBoolean(false));
  }

  const form = new CustomForm(
    player,
    lang === "en" ? "Storage Center — Withdraw" : "ストレージセンター — 取り出し"
  );

  function updateSelected(): void {
    const count = selectedTypeId ? snapshot.itemTotals.get(selectedTypeId) ?? 0 : 0;
    if (selectedTypeId && count > 0) {
      const typeId = selectedTypeId;
      const name = displayName(typeId, lang);
      selectedName.setData(lang === "en" ? `Selected: ${name}` : `選択中: ${name}`);
      selectedStock.setData(
        lang === "en" ? `Stock: ${formatNumber(count)}` : `在庫: ${formatNumber(count)}個`
      );
      const icon = iconChoiceFor(typeId);
      selectedIconSrc.setData(icon.src);
      selectedIconPack.setData(icon.packId);
      takeDisabled.setData(false);
      const stackSize = Math.min(maxAmountOf(typeId), count);
      stackLabel.setData(
        lang === "en"
          ? `Take stack (${formatNumber(stackSize)})`
          : `1スタック (${formatNumber(stackSize)}個)`
      );
    } else {
      if (selectedTypeId && count <= 0) selectedTypeId = null;
      selectedName.setData(
        lang === "en" ? "Tap an item icon to select" : "アイテムアイコンをタップして選択"
      );
      selectedStock.setData(lang === "en" ? "Stock: —" : "在庫: —");
      selectedIconSrc.setData(ITEM_PLACEHOLDER_ICON);
      selectedIconPack.setData(STORAGE_CENTER_RP_UUID);
      takeDisabled.setData(true);
      stackLabel.setData(lang === "en" ? "Take stack" : "1スタック取り出す");
    }
  }

  function renderGrid(): void {
    const entries = collectEntries(snapshot, lang, query);
    const pageCount = Math.max(1, Math.ceil(entries.length / GRID_PAGE_SIZE));
    if (page < 0) page = 0;
    if (page > pageCount - 1) page = pageCount - 1;
    const slice = entries.slice(page * GRID_PAGE_SIZE, page * GRID_PAGE_SIZE + GRID_PAGE_SIZE);
    const totalItems = sumCounts(snapshot.itemTotals.values());
    const kinds = snapshot.itemTotals.size;
    totalText.setData(
      lang === "en"
        ? `Total stored: ${formatNumber(totalItems)} items (${kinds} types) / Racks: ${formatNumber(snapshot.used)} / ${formatNumber(snapshot.capacity)}`
        : `総数: ${formatNumber(totalItems)}個（${kinds}種） / ラック: ${formatNumber(snapshot.used)} / ${formatNumber(snapshot.capacity)}`
    );

    const q = query.trim();
    if (entries.length === 0) {
      if (q) {
        pageText.setData(
          lang === "en"
            ? `No items matched "${q}". Change the search text to see more.`
            : `「${q}」に一致するアイテムがありません。検索欄で変更してください。`
        );
      } else {
        pageText.setData(
          lang === "en" ? "There are no items in storage." : "ストレージにアイテムがありません。"
        );
      }
    } else {
      const from = page * GRID_PAGE_SIZE + 1;
      const to = Math.min(entries.length, (page + 1) * GRID_PAGE_SIZE);
      pageText.setData(
        lang === "en"
          ? `${q ? `Matches: ${entries.length} / ${kinds} types` : `${entries.length} item types`} — Page ${page + 1}/${pageCount} (${from}-${to})`
          : `${q ? `一致: ${entries.length}件 / 全${kinds}種` : `${entries.length}種`} — ページ ${page + 1}/${pageCount}（${from}-${to}）`
      );
    }

    for (let i = 0; i < GRID_PAGE_SIZE; i++) {
      const entry = slice[i];
      if (entry) {
        const name = displayName(entry.typeId, lang);
        slotTypeIds[i] = entry.typeId;
        slotLabels[i]!.setData(`×${formatNumber(entry.count)}`);
        slotTools[i]!.setData(`${name} × ${formatNumber(entry.count)}`);
        const icon = iconChoiceFor(entry.typeId);
        slotIconSrc[i]!.setData(icon.src);
        slotIconPack[i]!.setData(icon.packId);
        slotVisible[i]!.setData(true);
      } else {
        slotTypeIds[i] = null;
        slotLabels[i]!.setData(" ");
        slotTools[i]!.setData("");
        slotVisible[i]!.setData(false);
      }
    }
    for (let row = 0; row < GRID_ROWS; row++) {
      let any = false;
      for (let col = 0; col < GRID_COLUMNS; col++) {
        if (slotVisible[row * GRID_COLUMNS + col]!.getData()) {
          any = true;
          break;
        }
      }
      rowVisible[row]!.setData(any);
    }
    navVisible.setData(pageCount > 1);
    prevDisabled.setData(page <= 0);
    nextDisabled.setData(page >= pageCount - 1);
  }

  function renderAll(): void {
    updateSelected();
    renderGrid();
  }

  function selectSlot(index: number): void {
    const typeId = slotTypeIds[index];
    if (!typeId) return;
    selectedTypeId = typeId;
    notice.setData("");
    updateSelected();
  }

  function requestTake(kind: "one" | "stack"): void {
    if (busy || !selectedTypeId) return;
    const typeId = selectedTypeId;
    const stock = snapshot.itemTotals.get(typeId) ?? 0;
    if (stock <= 0) {
      updateSelected();
      return;
    }
    const amount = kind === "one" ? 1 : Math.min(maxAmountOf(typeId), stock);
    if (amount <= 0) return;
    busy = true;
    system.run(() => {
      try {
        if (!player.isValid) return;
        const outcome = performWithdraw(player, dimensionId, terminalLoc, typeId, amount);
        if (!outcome.ok) {
          if (formOpen) {
            notice.setData(
              lang === "en" ? "Network unavailable." : "ネットワークに接続できません。"
            );
          }
          return;
        }
        const fresh = scanNetwork(dimensionId, terminalLoc);
        if (fresh) snapshot = fresh;
        if (!formOpen) return;
        notice.setData(
          withdrawNoticeText(lang, displayName(typeId, lang), outcome.delivered, outcome.dropped)
        );
        if ((snapshot.itemTotals.get(typeId) ?? 0) <= 0 && selectedTypeId === typeId) {
          selectedTypeId = null;
        }
        renderAll();
      } catch (error) {
        console.warn(`[StorageCenter] withdraw failed: ${error}`);
      } finally {
        busy = false;
      }
    });
  }

  form
    .header(selectedName)
    .image(selectedIconSrc, selectedIconPack, { width: 0.22 })
    .label(selectedStock)
    .label(totalText)
    .multiButtonRow([
      {
        label: lang === "en" ? "Take 1" : "1個取り出す",
        onClick: () => requestTake("one"),
        options: { disabled: takeDisabled },
      },
      {
        label: stackLabel,
        onClick: () => requestTake("stack"),
        options: { disabled: takeDisabled },
      },
      {
        label: lang === "en" ? "Close" : "閉じる",
        onClick: () => {
          try {
            form.close();
          } catch {
            // already closed
          }
        },
      },
    ])
    .label(notice)
    .divider()
    .textField(lang === "en" ? "Search" : "検索", queryObs, {
      description:
        lang === "en"
          ? "Filter by item name (empty = show all)"
          : "アイテム名で絞り込み（空欄で全表示）",
    })
    .label(pageText);

  for (let row = 0; row < GRID_ROWS; row++) {
    const buttons: ButtonData[] = [];
    for (let col = 0; col < GRID_COLUMNS; col++) {
      const index = row * GRID_COLUMNS + col;
      buttons.push({
        label: slotLabels[index]!,
        onClick: () => selectSlot(index),
        options: {
          visible: slotVisible[index]!,
          tooltip: slotTools[index]!,
          imageDetails: {
            imagePackId: slotIconPack[index]!,
            imageSrc: slotIconSrc[index]!,
          },
        },
      });
    }
    form.multiButtonRow(buttons, { visible: rowVisible[row]! });
  }

  form
    .multiButtonRow(
      [
        {
          label: lang === "en" ? "Previous" : "前へ",
          onClick: () => {
            if (page > 0) {
              page--;
              renderGrid();
            }
          },
          options: { disabled: prevDisabled },
        },
        {
          label: lang === "en" ? "Next" : "次へ",
          onClick: () => {
            page++;
            renderGrid();
          },
          options: { disabled: nextDisabled },
        },
      ],
      { visible: navVisible }
    )
    .closeButton();

  renderAll();

  const querySubscription = queryObs.subscribe((value) => {
    const nextQuery = typeof value === "string" ? value : String(value ?? "");
    if (nextQuery === query) return;
    query = nextQuery;
    page = 0;
    renderGrid();
  });

  form
    .show()
    .then(() => {
      formOpen = false;
      try {
        queryObs.unsubscribe(querySubscription);
      } catch {
        // ignore
      }
    })
    .catch((error) => {
      formOpen = false;
      try {
        queryObs.unsubscribe(querySubscription);
      } catch {
        // ignore
      }
      console.warn(`[StorageCenter] custom withdraw form error: ${error}`);
    });
}

function showRackInfo(player: Player, block: Block): void {
  const lang = langOf(player);
  const dimensionId = block.dimension.id;
  const loc = floorLoc(block.location);
  const counts = loadRack(dimensionId, loc);
  const total = rackTotal(counts);
  actionBar(
    player,
    `${prefix(lang)} ${lang === "en" ? "Storage Rack" : "ストレージラック"}: ${formatNumber(total)} / ${formatNumber(RACK_CAPACITY)}`
  );
}

function showCoreInfo(player: Player): void {
  const lang = langOf(player);
  actionBar(
    player,
    `${prefix(lang)} ${
      lang === "en" ? "Storage Core — operate from a terminal." : "ストレージコア — ターミナルから操作してください。"
    }`
  );
}

world.afterEvents.worldLoad.subscribe(() => {
  console.log("[storage-center] loaded");
});

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("storage_center:interactive", {
    onPlayerInteract: (event) => {
      const player = event.player;
      if (!player) return;
      const block = event.block;
      const typeId = block.typeId;
      if (typeId === STORAGE_TERMINAL) {
        const now = system.currentTick;
        const last = interactCooldown.get(player.id);
        if (last !== undefined && now - last < 5) return;
        interactCooldown.set(player.id, now);
        const dimensionId = block.dimension.id;
        const loc = floorLoc(block.location);
        system.run(() => openMainMenu(player, dimensionId, loc));
      } else if (typeId === STORAGE_RACK) {
        showRackInfo(player, block);
      } else if (typeId === STORAGE_CORE) {
        showCoreInfo(player);
      } else if (typeId === STORAGE_CABLE) {
        // Cable is passive.
      }
    },
    onBreak: (event) => {
      const block = event.block;
      if (block && block.typeId === STORAGE_RACK) {
        deleteRack(rackPropertyKey(block.dimension.id, floorLoc(block.location)));
      }
    },
  });
});
