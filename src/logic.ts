export const STORAGE_TERMINAL = "storage_center:storage_terminal";
export const STORAGE_DEDICATED = "storage_center:dedicated_storage";
export const STORAGE_CONNECTOR = "storage_center:network_connector";

export const NETWORK_BLOCKS: ReadonlySet<string> = new Set([
  STORAGE_TERMINAL,
  STORAGE_DEDICATED,
  STORAGE_CONNECTOR,
]);

export const MAX_NETWORK_BLOCKS = 512;
export const PAGE_SIZE = 6;

export type Lang = "ja" | "en";

export function clampNonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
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
