export const SLOT_COUNT = 8;

// Index i is slot i + 1. New groups take the lowest free slot, so consecutive slots must contrast
// (Green/Teal or Red/Orange side by side are hard to tell apart at tint opacity).
export const PALETTE_NAMES: readonly string[] = ['Blue', 'Orange', 'Green', 'Purple', 'Yellow', 'Pink', 'Teal', 'Red'];
// Gutter stripes are SVG images and can't use theme colors, so the hues live here as well as in
// package.json's contributed tints (a test keeps the two in sync).
export const PALETTE_HEX: readonly string[] = ['#0090FF', '#F76B15', '#30A46C', '#8E4EC6', '#FFC53D', '#D6409F', '#12A594', '#E5484D'];

export function isSlot(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= SLOT_COUNT;
}

export function colorId(slot: number): string {
  return `jupyterGrouping.slot${slot}.background`;
}

// FNV-1a plus the murmur3 finalizer: plain FNV barely mixes the last chars of short names
// ('g0'..'g99' landed in 3 of 8 slots), and group names are short.
export function hashSlot(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h % SLOT_COUNT) + 1;
}

export function nextFreeSlot(used: ReadonlySet<number>, name: string): number {
  for (let s = 1; s <= SLOT_COUNT; s++) if (!used.has(s)) return s;
  return hashSlot(name);
}
