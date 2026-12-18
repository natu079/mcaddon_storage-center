import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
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
  STORAGE_CONNECTOR,
  STORAGE_DEDICATED,
  STORAGE_TERMINAL,
  formatNumber,
  isSupportedContainer,
  prettyTypeId,
  searchScore,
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



interface ContainerLink {
  loc: Vector3;
  container: Container;
}

interface NetworkSnapshot {
  dimensionId: string;
  terminalLoc: Vector3;
  truncated: boolean;
  containers: ContainerLink[];
  usedSlots: number;
  totalSlots: number;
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
  if (!startBlock || !NETWORK_BLOCKS.has(startBlock.typeId)) return null;

  const queue: Vector3[] = [start];
  const visited = new Set<string>();
  const containerLocs: Vector3[] = [];
  const containerSeen = new Set<string>();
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
    const isConnector = block.typeId === STORAGE_CONNECTOR;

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
      } else if (isConnector && isSupportedContainer(ntype) && !containerSeen.has(nkey)) {
        containerSeen.add(nkey);
        containerLocs.push(nloc);
      }
    }
  }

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
  let usedSlots = 0;
  let totalSlots = 0;
  for (const link of containers) {
    try {
      const size = link.container.size;
      totalSlots += size;
      for (let slot = 0; slot < size; slot++) {
        const item = link.container.getItem(slot);
        if (!item) continue;
        usedSlots += 1;
        itemTotals.set(item.typeId, (itemTotals.get(item.typeId) ?? 0) + item.amount);
      }
    } catch {
      // ignore broken container
    }
  }

  return {
    dimensionId,
    terminalLoc: start,
    truncated,
    containers,
    usedSlots,
    totalSlots,
    itemTotals,
  };
}

function networkError(player: Player, lang: Lang, snapshot: NetworkSnapshot | null): boolean {
  if (!snapshot) {
    tell(
      player,
      lang,
      lang === "en" ? "Storage network not found." : "ストレージネットワークが見つかりません。"
    );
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
  return false;
}

function openDepositMenu(
  player: Player,
  dimensionId: string,
  anchorLoc: Vector3,
  notice = ""
): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, anchorLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;

  const totalItems = sumCounts(snapshot.itemTotals.values());
  const kindCount = snapshot.itemTotals.size;
  const emptySlots = Math.max(0, snapshot.totalSlots - snapshot.usedSlots);
  const body =
    `${lang === "en" ? "Used slots" : "使用中のスロット"}: ${formatNumber(snapshot.usedSlots)}\n` +
    `${lang === "en" ? "Empty slots" : "空きスロット"}: ${formatNumber(emptySlots)}\n` +
    `${lang === "en" ? "Containers" : "接続コンテナ"}: ${snapshot.containers.length}\n` +
    `${lang === "en" ? "Items" : "アイテム"}: ${
      lang === "en"
        ? `${formatNumber(totalItems)} (${kindCount} types)`
        : `${formatNumber(totalItems)}個（${kindCount}種）`
    }` +
    (notice ? `\n\n${notice}` : "");

  const form = new ActionFormData()
    .title(lang === "en" ? "Dedicated Storage" : "専用ストレージ")
    .body(body)
    .button(lang === "en" ? "Deposit held items" : "手持ちを預ける")
    .button(lang === "en" ? "Close" : "閉じる");

  form
    .show(player)
    .then((response) => {
      if (response.canceled || response.selection === undefined || response.selection === 1) {
        system.run(() => refreshAfterDepositClose(player, dimensionId, anchorLoc));
        return;
      }
      if (response.selection === 0) {
        system.run(() => depositHeld(player, dimensionId, anchorLoc));
      }
    })
    .catch(() => {});
}

function refreshAfterDepositClose(
  player: Player,
  dimensionId: string,
  anchorLoc: Vector3
): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, anchorLoc);
  if (!snapshot) return;
  const emptySlots = Math.max(0, snapshot.totalSlots - snapshot.usedSlots);
  actionBar(
    player,
    `${prefix(lang)} ${
      lang === "en"
        ? `Updated: ${formatNumber(snapshot.usedSlots)} used / ${formatNumber(emptySlots)} empty slots`
        : `更新しました: 使用中 ${formatNumber(snapshot.usedSlots)} / 空き ${formatNumber(emptySlots)}`
    }`
  );
}

function depositHeld(player: Player, dimensionId: string, anchorLoc: Vector3): void {
  const lang = langOf(player);
  const snapshot = scanNetwork(dimensionId, anchorLoc);
  if (networkError(player, lang, snapshot) || !snapshot) return;

  const inventory = getPlayerContainer(player);
  if (!inventory) {
    tell(player, lang, lang === "en" ? "Could not read your inventory." : "インベントリを読み取れません。");
    return;
  }

  let moved = 0;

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

    if (snapshot.containers.length > 0) {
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

  const notice =
    moved > 0
      ? lang === "en"
        ? `Deposited ${formatNumber(moved)} items.`
        : `${formatNumber(moved)}個のアイテムを預けました。`
      : lang === "en"
        ? "No items could be deposited."
        : "預けられるアイテムがありませんでした。";
  system.run(() => openDepositMenu(player, dimensionId, anchorLoc, notice));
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
  const emptySlots = Math.max(0, snapshot.totalSlots - snapshot.usedSlots);

  const lines: string[] = [
    lang === "en"
      ? `Used slots: ${formatNumber(snapshot.usedSlots)}`
      : `使用中のスロット: ${formatNumber(snapshot.usedSlots)}`,
    lang === "en"
      ? `Empty slots: ${formatNumber(emptySlots)}`
      : `空きスロット: ${formatNumber(emptySlots)}`,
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
          ? "Storage"
          : "ストレージ"
    )
    .body(lines.join("\n"));

  const actions: Array<
    | { kind: "item"; typeId: string }
    | { kind: "search" }
    | { kind: "prev" }
    | { kind: "next" }
    | { kind: "close" }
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
  form.button(lang === "en" ? "Close" : "閉じる");
  actions.push({ kind: "close" });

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
          openItemList(
            player,
            dimensionId,
            terminalLoc,
            returnState ?? { page: 0, query: "" }
          );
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
  const stackTake = Math.min(Math.max(1, maxAmountOf(typeId)), count);

  new ActionFormData()
    .title(name)
    .body(
      `${lang === "en" ? "Stored" : "在庫"}: ${formatNumber(count)}\n` +
        `${lang === "en" ? `1 stack: ${formatNumber(stackTake)}` : `1スタック: ${formatNumber(stackTake)}個`}\n\n` +
        `${lang === "en" ? "What would you like to do?" : "取り出し方法を選んでください。"}`
    )
    .button(
      lang === "en"
        ? `Take 1 stack (${formatNumber(stackTake)})`
        : `取り出し（1スタック = ${formatNumber(stackTake)}個）`
    )
    .button(lang === "en" ? "Quantity details" : "数量詳細")
    .show(player)
    .then((response) => {
      if (response.canceled || response.selection === undefined) return;
      if (response.selection === 0) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, stackTake, listState)
        );
      } else {
        system.run(() =>
          openQuantityMenu(player, dimensionId, terminalLoc, typeId, listState)
        );
      }
    })
    .catch(() => {});
}

function openQuantityMenu(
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
  const stackTake = Math.min(Math.max(1, maxAmountOf(typeId)), count);

  new ActionFormData()
    .title(lang === "en" ? `${name} — Quantity` : `${name} — 数量詳細`)
    .body(
      `${lang === "en" ? "Stored" : "在庫"}: ${formatNumber(count)}\n` +
        `${lang === "en" ? `1 stack: ${formatNumber(stackTake)}` : `1スタック: ${formatNumber(stackTake)}個`}`
    )
    .button(lang === "en" ? "Take 1" : "1個")
    .button(
      lang === "en"
        ? `Take 1 stack (${formatNumber(stackTake)})`
        : `1スタック（${formatNumber(stackTake)}個）`
    )
    .button(lang === "en" ? `Take all (${formatNumber(count)})` : `全部（${formatNumber(count)}個）`)
    .button(lang === "en" ? "Custom amount" : "任意の数")
    .button(lang === "en" ? "Back" : "戻る")
    .show(player)
    .then((response) => {
      if (response.canceled || response.selection === undefined) {
        system.run(() => openWithdrawMenu(player, dimensionId, terminalLoc, typeId, listState));
        return;
      }
      if (response.selection === 0) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, 1, listState)
        );
      } else if (response.selection === 1) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, stackTake, listState)
        );
      } else if (response.selection === 2) {
        system.run(() =>
          withdrawItem(player, dimensionId, terminalLoc, typeId, count, listState)
        );
      } else if (response.selection === 3) {
        system.run(() =>
          openCustomAmountForm(player, dimensionId, terminalLoc, typeId, listState, count)
        );
      } else {
        system.run(() => openWithdrawMenu(player, dimensionId, terminalLoc, typeId, listState));
      }
    })
    .catch(() => {});
}

function openCustomAmountForm(
  player: Player,
  dimensionId: string,
  terminalLoc: Vector3,
  typeId: string,
  listState: ListState,
  count: number
): void {
  const lang = langOf(player);
  const name = displayName(typeId, lang);
  new ModalFormData()
    .title(lang === "en" ? `${name} — Custom amount` : `${name} — 任意の数`)
    .textField(
      lang === "en" ? `Amount (1-${formatNumber(count)})` : `個数（1〜${formatNumber(count)}）`,
      lang === "en" ? "e.g. 32" : "例: 32",
      { defaultValue: "1" }
    )
    .submitButton(lang === "en" ? "Withdraw" : "取り出す")
    .show(player)
    .then((response) => {
      if (response.canceled) {
        system.run(() => openQuantityMenu(player, dimensionId, terminalLoc, typeId, listState));
        return;
      }
      const raw = String(response.formValues?.[0] ?? "").trim();
      const requested = Number(raw);
      if (!Number.isInteger(requested) || requested < 1 || requested > count) {
        tell(
          player,
          lang,
          lang === "en"
            ? `Enter a whole number between 1 and ${formatNumber(count)}.`
            : `1〜${formatNumber(count)} の整数を入力してください。`
        );
        system.run(() =>
          openCustomAmountForm(player, dimensionId, terminalLoc, typeId, listState, count)
        );
        return;
      }
      system.run(() =>
        withdrawItem(player, dimensionId, terminalLoc, typeId, requested, listState)
      );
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

  // Connected vanilla containers (attached through network connectors).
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
      if (typeId === STORAGE_TERMINAL || typeId === STORAGE_DEDICATED) {
        const now = system.currentTick;
        const last = interactCooldown.get(player.id);
        if (last !== undefined && now - last < 5) return;
        interactCooldown.set(player.id, now);
        const dimensionId = block.dimension.id;
        const loc = floorLoc(block.location);
        if (typeId === STORAGE_TERMINAL) {
          system.run(() => openItemList(player, dimensionId, loc, { page: 0, query: "" }));
        } else {
          system.run(() => openDepositMenu(player, dimensionId, loc));
        }
      }
    },
  });
});
