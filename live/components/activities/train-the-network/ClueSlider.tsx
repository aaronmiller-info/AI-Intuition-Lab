"use client";

import type { CSSProperties } from "react";
import { CLUES } from "@/content/emails";
import { LIMIT } from "@/shared/network";

const words = (value: number) =>
  Math.abs(value) < 0.05 ? "doesn't count" : `${Math.abs(value).toFixed(1)} toward ${value > 0 ? "spam" : "fine"}`;

/** Colors the track from the middle out: red toward spam, blue toward fine. */
function fill(value: number): CSSProperties {
  const end = 50 + (50 * value) / LIMIT;
  const [from, to] = value < 0 ? [end, 50] : [50, end];
  return { "--from": `${from}%`, "--to": `${to}%`, "--side": value < 0 ? "var(--blue)" : "var(--red)" } as CSSProperties;
}

/** One weight, in plain words: how much this clue counts, and which way. */
export function ClueSlider({ weight, value, onChange, big }: {
  weight: number;
  value: number;
  onChange: (value: number) => void;
  big?: boolean;
}) {
  return (
    <label className={`clue${big ? " big" : ""}`}>
      <span className="clue-name">{CLUES[weight]}</span>
      <input
        type="range"
        min={-LIMIT}
        max={LIMIT}
        step={0.1}
        value={value}
        style={fill(value)}
        aria-valuetext={words(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="ends" aria-hidden="true"><span>Counts toward fine</span><span>Counts toward spam</span></span>
    </label>
  );
}
