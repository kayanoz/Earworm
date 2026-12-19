import { isBlackKey } from './music/notes';

export interface KeyRect {
  midi: number;
  x: number;
  w: number;
  black: boolean;
}

export interface KeyboardLayout {
  low: number;
  high: number;
  whiteWidth: number;
  blackWidth: number;
  keys: KeyRect[];
  rectOf: (midi: number) => KeyRect | undefined;
}

/** Expand a pitch range outward so it starts and ends on white keys, with a minimum span. */
export function fitRange(lowest: number, highest: number, minSpan = 24): { low: number; high: number } {
  let low = Math.max(21, Math.min(lowest, highest) - 2);
  let high = Math.min(108, Math.max(lowest, highest) + 2);
  while (high - low < minSpan) {
    if (low > 21) low--;
    if (high - low < minSpan && high < 108) high++;
    if (low === 21 && high === 108) break;
  }
  // Start on C or F and end on B or E for a natural-looking keyboard.
  while (low > 21 && ![0, 5].includes(low % 12)) low--;
  while (high < 108 && ![4, 11].includes(high % 12)) high++;
  return { low, high };
}

export function layoutKeyboard(low: number, high: number, width: number): KeyboardLayout {
  let whiteCount = 0;
  for (let m = low; m <= high; m++) if (!isBlackKey(m)) whiteCount++;
  const whiteWidth = width / Math.max(1, whiteCount);
  const blackWidth = whiteWidth * 0.62;
  const keys: KeyRect[] = [];
  const map = new Map<number, KeyRect>();
  let wi = 0;
  for (let m = low; m <= high; m++) {
    let rect: KeyRect;
    if (isBlackKey(m)) {
      rect = { midi: m, x: wi * whiteWidth - blackWidth / 2, w: blackWidth, black: true };
    } else {
      rect = { midi: m, x: wi * whiteWidth, w: whiteWidth, black: false };
      wi++;
    }
    keys.push(rect);
    map.set(m, rect);
  }
  return { low, high, whiteWidth, blackWidth, keys, rectOf: (m) => map.get(m) };
}
