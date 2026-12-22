import { describe, expect, it } from "vitest";
import { agrees, topTokens } from "../shared/modelResult";
import { appendWord, applyTemperature, parseWord, sample, tally } from "../shared/words";

const words = (...list: string[]) => list.map((w) => parseWord(w)!);

describe("parseWord", () => {
  it("trims spaces, quotes and trailing punctuation", () => {
    expect(parseWord("  Bed. ")).toEqual({ display: "Bed", norm: "bed" });
    expect(parseWord("don\u2019t")).toEqual({ display: "don't", norm: "don't" });
  });
  it("keeps a lone punctuation mark, which ends or joins a sentence", () => {
    expect(parseWord("...")).toEqual({ display: ".", norm: "." });
  });
  it("rejects more than one word, empty input, symbols and very long strings", () => {
    for (const bad of ["two words", "", "  ", "🙂", "x".repeat(25)]) expect(parseWord(bad)).toBeNull();
  });
});

describe("tally", () => {
  it("counts across capitalization and shows the most common spelling", () => {
    const shares = tally(words("bed", "Bed", "bed", "sleep"));
    expect(shares).toEqual([
      { norm: "bed", display: "bed", count: 3, p: 0.75 },
      { norm: "sleep", display: "sleep", count: 1, p: 0.25 },
    ]);
  });
  it("leaves hidden words out and shares their probability among the rest", () => {
    expect(tally(words("a", "b", "b", "c"), ["b"]).map((s) => s.p)).toEqual([0.5, 0.5]);
  });
});

describe("applyTemperature", () => {
  const base = [{ p: 0.6 }, { p: 0.3 }, { p: 0.1 }];
  const at = (t: number) => applyTemperature(base, t).map((x) => x.p);
  it("changes nothing at 1", () => at(1).forEach((p, i) => expect(p).toBeCloseTo(base[i]!.p)));
  it("keeps only the top word at 0", () => expect(at(0)).toEqual([1, 0, 0]));
  it("sharpens below 1 and flattens above 1", () => {
    expect(at(0.5)[0]).toBeGreaterThan(0.6);
    expect(at(2)[0]).toBeLessThan(0.6);
    expect(at(2)[2]).toBeGreaterThan(0.1);
  });
  it("matches softmax(logits / T)", () => {
    const logits = [2, 1, -1];
    const soft = (t: number) => {
      const e = logits.map((l) => Math.exp(l / t));
      return e.map((x) => x / e.reduce((a, b) => a + b));
    };
    const got = applyTemperature(soft(1).map((p) => ({ p })), 1.7).map((x) => x.p);
    soft(1.7).forEach((p, i) => expect(got[i]).toBeCloseTo(p, 10));
  });
});

it("samples in proportion to probability", () => {
  const items = [{ w: "a", p: 0.7 }, { w: "b", p: 0.3 }];
  expect(sample(items, 0)!.w).toBe("a");
  expect(sample(items, 0.69)!.w).toBe("a");
  expect(sample(items, 0.71)!.w).toBe("b");
  expect(sample(items, 0.9999999)!.w).toBe("b");
  expect(sample([], 0.5)).toBeNull();
});

it("appends words with a space and punctuation without one", () => {
  expect(appendWord("I went to", "bed")).toBe("I went to bed");
  expect(appendWord("I went to bed", ".")).toBe("I went to bed.");
});

it("turns logits into the top tokens plus an exact remainder", () => {
  const { tokens, rest } = topTokens([0, Math.log(5), Math.log(3), 0], (id) => `t${id}`, 2);
  expect(tokens.map((t) => t.text)).toEqual(["t1", "t2"]);
  expect(tokens[0]!.p).toBeCloseTo(0.5);
  expect(rest).toBeCloseTo(0.2);
});

it("refuses broken model output instead of turning it into probabilities", () => {
  const decode = String;
  expect(() => topTokens([0, 0, 0, 0], decode)).toThrow("same number");
  expect(() => topTokens([1, NaN, 2], decode)).toThrow("aren't real");
  const saved = { tokens: [{ text: " over", p: 0.61 }] };
  expect(agrees({ tokens: [{ text: " over", p: 0.58 }] }, saved)).toBe(true);
  expect(agrees({ tokens: [{ text: " over", p: 0.3 }] }, saved)).toBe(false);
  expect(agrees({ tokens: [{ text: "!", p: 0.61 }] }, saved)).toBe(false);
});
