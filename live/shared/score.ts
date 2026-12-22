import type { ModelResult } from "./modelResult.ts";

/** With fewer scores than this, a "middle of the room" could point at one person. */
export const MIN_TO_COMPARE = 8;

export type Spread = { low: number; middle: number; high: number };

/** Middle half of the room. Null when too few people have a score. */
export function spread(scores: number[]): Spread | null {
  if (scores.length < MIN_TO_COMPARE) return null;
  const sorted = [...scores].sort((a, b) => a - b);
  const at = (q: number) => {
    const i = q * (sorted.length - 1);
    const below = sorted[Math.floor(i)]!;
    return Math.round(below + (sorted[Math.ceil(i)]! - below) * (i % 1));
  };
  return { low: at(0.25), middle: at(0.5), high: at(0.75) };
}

/** 100 is the model's most likely word. 0 is a word outside its top tokens. */
export function matchScore(model: ModelResult | null, norm: string): number | null {
  if (!model) return null;
  const p = model.tokens
    .filter((t) => t.text.trim().toLowerCase() === norm)
    .reduce((max, t) => Math.max(max, t.p), 0);
  return Math.round((100 * p) / model.tokens[0]!.p);
}
