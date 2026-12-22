/** One answer in Be the Model: a single word, or a single punctuation mark. */
export const MAX_WORD = 24;

export type Word = { display: string; norm: string };

export function parseWord(raw: string): Word | null {
  const text = raw.normalize("NFC").replace(/[\u2018\u2019]/g, "'").trim();
  if (!text || /\s/.test(text)) return null;
  if (/^[.,!?;:]+$/.test(text)) return { display: text[0]!, norm: text[0]! };
  const display = text
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[^\p{L}\p{N}]+$/u, "");
  if (!display || display.length > MAX_WORD) return null;
  return { display, norm: display.toLowerCase() };
}

export function appendWord(text: string, word: string): string {
  return /^[.,!?;:]$/.test(word) ? text + word : `${text} ${word}`;
}

export type Share = { norm: string; display: string; count: number; p: number };

/** Counts answers by word. The most common spelling is the one shown. */
export function tally(words: Word[], hidden: string[] = []): Share[] {
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const { norm, display } of words) {
    if (hidden.includes(norm)) continue;
    const g = groups.get(norm) ?? { count: 0, spellings: new Map() };
    g.count++;
    g.spellings.set(display, (g.spellings.get(display) ?? 0) + 1);
    groups.set(norm, g);
  }
  const total = [...groups.values()].reduce((n, g) => n + g.count, 0);
  return [...groups]
    .map(([norm, g]) => ({
      norm,
      display: [...g.spellings].sort((a, b) => b[1] - a[1])[0]![0],
      count: g.count,
      p: g.count / total,
    }))
    .sort((a, b) => b.count - a.count || a.norm.localeCompare(b.norm));
}

/**
 * Same operation a language model uses: divide the log-probabilities by the
 * temperature, then renormalize. At 0 only the most likely word is left
 * (a tie is shared equally).
 */
export function applyTemperature<T extends { p: number }>(items: T[], temperature: number): T[] {
  if (items.length === 0) return [];
  const max = Math.max(...items.map((i) => i.p));
  const weights =
    temperature <= 0.01
      ? items.map((i) => (i.p === max ? 1 : 0))
      : items.map((i) => Math.exp(Math.log(i.p / max) / temperature));
  const sum = weights.reduce((a, b) => a + b, 0);
  return items.map((item, i) => ({ ...item, p: weights[i]! / sum }));
}

/** Picks an item in proportion to its probability. `r` is in [0, 1). */
export function sample<T extends { p: number }>(items: T[], r: number): T | null {
  let left = r;
  for (const item of items) {
    left -= item.p;
    if (left < 0) return item;
  }
  return items.findLast((i) => i.p > 0) ?? null;
}
