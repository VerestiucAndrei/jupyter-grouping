import * as vscode from 'vscode';

export interface Preset {
  name: string;
  light: string;
  dark: string;
}

// The dataviz reference categorical palette, validated (CVD and contrast) against VS Code's light
// (#FFFFFF) and dark (#1F1F1F) editor surfaces. The order is the CVD-safety order and new groups take
// the first unused entry, so don't reorder. A stored preset is its light hex; dark themes paint `dark`.
export const PRESETS: readonly Preset[] = [
  { name: 'Blue', light: '#2A78D6', dark: '#3987E5' },
  { name: 'Orange', light: '#EB6834', dark: '#D95926' },
  { name: 'Aqua', light: '#1BAF7A', dark: '#199E70' },
  { name: 'Yellow', light: '#EDA100', dark: '#C98500' },
  { name: 'Magenta', light: '#E87BA4', dark: '#D55181' },
  { name: 'Green', light: '#008300', dark: '#008300' },
  { name: 'Violet', light: '#6250D6', dark: '#9085E9' },
  { name: 'Red', light: '#E34948', dark: '#E66767' },
];

// Notebooks written before hex colors store slot numbers in the old order
// (Blue, Orange, Green, Purple, Yellow, Pink, Teal, Red); map each to the preset of the same hue.
const LEGACY_SLOT_TO_PRESET = [0, 1, 5, 6, 3, 4, 2, 7];

const HEX = /^#[0-9a-f]{6}$/i;

export function parseColor(value: unknown): string | undefined {
  if (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= LEGACY_SLOT_TO_PRESET.length) {
    return PRESETS[LEGACY_SLOT_TO_PRESET[(value as number) - 1]].light;
  }
  return typeof value === 'string' && HEX.test(value) ? value.toUpperCase() : undefined;
}

function preset(hex: string): Preset | undefined {
  return PRESETS.find(p => p.light === hex);
}

export function themed(hex: string): { light: string; dark: string } {
  const p = preset(hex);
  return p ? { light: p.light, dark: p.dark } : { light: hex, dark: hex };
}

// Hovers and VS Code's color picker take a single color, not a light/dark pair like decorations,
// so pick the step the current theme paints.
export function shownColor(hex: string, kind: vscode.ColorThemeKind = vscode.window.activeColorTheme.kind): string {
  const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
  return themed(hex)[dark ? 'dark' : 'light'];
}

// FNV-1a plus the murmur3 finalizer: plain FNV barely mixes the last chars of short names
// ('g0'..'g99' landed in 3 of 8 slots), and group names are short.
export function hashColor(name: string): string {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return PRESETS[h % PRESETS.length].light;
}

export function nextFreeColor(used: ReadonlySet<string>, name: string): string {
  return PRESETS.find(p => !used.has(p.light))?.light ?? hashColor(name);
}

export function colorName(hex: string): string {
  return preset(hex)?.name ?? hex;
}

// Pick black or white for the higher WCAG 2.1 contrast ratio against a #RRGGBB background.
export function onColor(hex: string): '#000000' | '#FFFFFF' {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#000000' : '#FFFFFF';
}
