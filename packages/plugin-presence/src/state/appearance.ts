import type { User } from '@annotorious/core';

export interface Appearance {

  label: string;

  /** Any CSS color **/
  color: string;

  /** Color of the label text. Default: black or white, whichever is easier to read. **/
  textColor: string;

}

// Seaborn "bright" palette
export const DEFAULT_PALETTE = [
  '#ff7c00', // orange
  '#1ac938', // green
  '#e8000b', // red
  '#8b2be2', // purple
  '#9f4800', // brown
  '#f14cc1', // pink
  '#ffc400', // khaki
  '#00d7ff', // cyan
  '#023eff'  // blue
];

const DARK_TEXT = '#111111';

const LIGHT_TEXT = '#ffffff';

/** WCAG relative luminance, or undefined if this isn't a hex color **/
const getLuminance = (color: string): number | undefined => {
  const hex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color.slice(1) : undefined;
  if (!hex) return;

  const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex;

  const [r, g, b] = [0, 2, 4].map(i => {
    const value = parseInt(full.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const getContrast = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Black or white, whichever has more contrast. White, if the color isn't a hex color. **/
export const getTextColor = (color: string) => {
  const luminance = getLuminance(color);
  if (luminance === undefined) return LIGHT_TEXT;

  return getContrast(luminance, 1) >= getContrast(luminance, getLuminance(DARK_TEXT)!)
    ? LIGHT_TEXT : DARK_TEXT;
}

const hash = (str: string) =>
  [...str].reduce((hash, char) => (hash * 31 + char.codePointAt(0)!) >>> 0, 7);

/**
 * Picks colors by user ID, so that a user normally has the same color for everybody, and after
 * reconnecting. Avoids duplicates as long as there are enough colors.
 */
export const createColorPicker = (palette: string[] = DEFAULT_PALETTE) => {
  const assigned = new Map<string, string>();

  const pick = (userId: string): string => {
    const current = assigned.get(userId);
    if (current) return current;

    const start = hash(userId) % palette.length;
    const candidates = [...palette.slice(start), ...palette.slice(0, start)];

    const taken = new Set(assigned.values());
    const color = candidates.find(c => !taken.has(c)) ?? candidates[0]!;

    assigned.set(userId, color);
    return color;
  }

  /** Frees the colors of all users not in this list **/
  const retain = (userIds: Set<string>) =>
    [...assigned.keys()].filter(id => !userIds.has(id)).forEach(id => assigned.delete(id));

  return { pick, retain };
}

/** Users without a name are anonymous guests: their (random) ID wouldn't mean anything to others **/
export const getDefaultLabel = (user: User) => user.name || 'Guest';
