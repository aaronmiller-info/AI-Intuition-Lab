/** A real model's next-token probabilities. Never filled in by hand. */
export type ModelResult = {
  model: string;
  source: "live" | "stored";
  /** When a stored result was computed (YYYY-MM-DD). */
  computedOn?: string;
  tokens: { text: string; p: number }[];
  /** Probability left over for every token not listed. */
  rest: number;
};

/**
 * Runs on the CPU, not the graphics chip. In Chrome on an Apple M5, the 1.5B version
 * returned all zeros on the graphics chip and ran out of memory on the CPU. This one
 * matches Node to within half a point.
 */
export const MODEL = {
  id: "onnx-community/Qwen2.5-0.5B",
  revision: "bae5ceaee026f0d0592858b2bd27645a06f19c42",
  dtype: "q4f16",
  name: "Qwen2.5 0.5B",
  downloadSize: "480 MB",
} as const;

export const TOP_TOKENS = 8;

/** Softmax over one row of logits, keeping the top tokens and the exact remainder. */
export function topTokens(
  logits: ArrayLike<number>,
  decode: (id: number) => string,
  count: number = TOP_TOKENS,
): Pick<ModelResult, "tokens" | "rest"> {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i]! > max) max = logits[i]!;
  // Some graphics chips return all zeros or NaN instead of an error. That isn't a result.
  let varied = false;
  for (let i = 0; i < logits.length; i++) {
    if (!Number.isFinite(logits[i])) throw new Error("The model returned numbers that aren't real.");
    if (logits[i] !== logits[0]) varied = true;
  }
  if (!varied) throw new Error("The model returned the same number for every token.");
  let sum = 0;
  const top: { id: number; w: number }[] = [];
  for (let id = 0; id < logits.length; id++) {
    const w = Math.exp(logits[id]! - max);
    sum += w;
    if (top.length < count || w > top[top.length - 1]!.w) {
      const at = top.findIndex((t) => t.w < w);
      top.splice(at === -1 ? top.length : at, 0, { id, w });
      if (top.length > count) top.pop();
    }
  }
  const tokens = top.map((t) => ({ text: decode(t.id), p: t.w / sum }));
  return { tokens, rest: Math.max(0, 1 - tokens.reduce((a, t) => a + t.p, 0)) };
}

/** True when two runs of the model agree: same top token, and close to the same probability. */
export function agrees(a: Pick<ModelResult, "tokens">, b: Pick<ModelResult, "tokens">): boolean {
  const [x, y] = [a.tokens[0]!, b.tokens[0]!];
  return x.text === y.text && Math.abs(x.p - y.p) < 0.1;
}
