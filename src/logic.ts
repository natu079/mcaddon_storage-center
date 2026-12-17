export const STORAGE_CORE = "storage_center:storage_core";
export const STORAGE_RACK = "storage_center:storage_rack";
export const STORAGE_TERMINAL = "storage_center:storage_terminal";
export const STORAGE_CABLE = "storage_center:storage_cable";

export const NETWORK_BLOCKS: ReadonlySet<string> = new Set([
  STORAGE_CORE,
  STORAGE_RACK,
  STORAGE_TERMINAL,
  STORAGE_CABLE,
]);

export const RACK_CAPACITY = 10000;
export const MAX_NETWORK_BLOCKS = 512;
export const PAGE_SIZE = 6;

export type Lang = "ja" | "en";
export type ItemCounts = Record<string, number>;

export function clampNonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/** Restore rack contents from a dynamic property JSON string. */
export function parseRackJson(raw: string | undefined): ItemCounts {
  if (!raw) return {};
  try {
    return sanitizeCounts(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function sanitizeCounts(value: unknown): ItemCounts {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: ItemCounts = {};
  for (const [typeId, amount] of Object.entries(value as Record<string, unknown>)) {
    if (!typeId || typeof amount !== "number" || !Number.isFinite(amount)) continue;
    const count = clampNonNegativeInt(amount);
    if (count > 0) result[typeId] = count;
  }
  return result;
}

export function rackTotal(counts: ItemCounts): number {
  let total = 0;
  for (const amount of Object.values(counts)) total += clampNonNegativeInt(amount);
  return total;
}

export function addToRackCounts(
  counts: ItemCounts,
  typeId: string,
  amount: number,
  capacity: number
): { counts: ItemCounts; accepted: number } {
  const free = Math.max(0, clampNonNegativeInt(capacity) - rackTotal(counts));
  const accepted = Math.min(clampNonNegativeInt(amount), free);
  if (accepted <= 0) return { counts, accepted: 0 };
  return {
    counts: { ...counts, [typeId]: (counts[typeId] ?? 0) + accepted },
    accepted,
  };
}

export function removeFromRackCounts(
  counts: ItemCounts,
  typeId: string,
  amount: number
): { counts: ItemCounts; removed: number } {
  const stored = clampNonNegativeInt(counts[typeId] ?? 0);
  const removed = Math.min(stored, clampNonNegativeInt(amount));
  if (removed <= 0) return { counts, removed: 0 };
  const next: ItemCounts = { ...counts };
  const left = stored - removed;
  if (left > 0) next[typeId] = left;
  else delete next[typeId];
  return { counts: next, removed };
}

/** Split a count into chunks that fit into ItemStack.maxAmount. */
export function splitAmount(amount: number, maxAmount: number): number[] {
  const total = clampNonNegativeInt(amount);
  const size = Math.max(1, clampNonNegativeInt(maxAmount));
  const result: number[] = [];
  let left = total;
  while (left > 0) {
    const chunk = Math.min(left, size);
    result.push(chunk);
    left -= chunk;
  }
  return result;
}

export function formatNumber(value: number): string {
  return String(clampNonNegativeInt(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function isSupportedContainer(typeId: string): boolean {
  if (typeId === "minecraft:ender_chest") return false;
  if (typeId === "minecraft:chest" || typeId === "minecraft:trapped_chest" || typeId === "minecraft:barrel") {
    return true;
  }
  if (/(^|:)shulker_box$/.test(typeId) || /_shulker_box$/.test(typeId)) return true;
  if (/chest$/.test(typeId)) return true;
  return false;
}

/** Normalize search text: NFKC, lower-case, katakana -> hiragana, underscores to spaces. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Relevance score for an item. Lower is better:
 * 0 = exact match, 1 = prefix match, 2 = word-start match, 3 = substring match,
 * Infinity = no match. An empty query matches everything with score 0.
 */
export function searchScore(typeId: string, query: string, names: string[]): number {
  const q = normalizeSearchText(query);
  if (!q) return 0;
  const compactQuery = q.replace(/\s+/g, "");
  const short = typeId.replace(/^minecraft:/, "");
  const candidates = [typeId, short, ...names]
    .map(normalizeSearchText)
    .filter((candidate) => candidate.length > 0);

  let best = Infinity;
  for (const candidate of candidates) {
    if (candidate === q) return 0;
    if (candidate.startsWith(q)) {
      best = Math.min(best, 1);
    } else {
      const index = candidate.indexOf(q);
      if (index >= 0) {
        best = Math.min(best, candidate.charAt(index - 1) === " " ? 2 : 3);
      }
    }
    if (!compactQuery) continue;
    const compact = candidate.replace(/\s+/g, "");
    if (compact === candidate) continue;
    if (compact === compactQuery) return 0;
    if (compact.startsWith(compactQuery)) best = Math.min(best, 1);
    else if (compact.includes(compactQuery)) best = Math.min(best, 3);
  }
  return best;
}

export function matchesSearch(typeId: string, query: string, names: string[]): boolean {
  return searchScore(typeId, query, names) < Infinity;
}

export function prettyTypeId(typeId: string): string {
  const short = typeId.replace(/^minecraft:/, "");
  return short
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function sumCounts(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += clampNonNegativeInt(value);
  return total;
}
