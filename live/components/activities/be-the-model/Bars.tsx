import type { ModelResult } from "@/shared/modelResult";
import { applyTemperature, type Share } from "@/shared/words";

const ROWS = 6;
const percent = (p: number) => (p > 0 && p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

type Row = { key: string; label: string; p: number; mark?: "picked" | "shared" };

function Rows({ rows, rest }: { rows: Row[]; rest: number }) {
  const max = Math.max(...rows.map((r) => r.p), 0.01);
  return (
    <ol className="bars">
      {rows.map((r) => (
        <li key={r.key} className={r.mark}>
          <span className="bar-word">{r.label}</span>
          <span className="bar-track"><span className="bar" style={{ width: `${(r.p / max) * 100}%` }} /></span>
          <span className="bar-p mono">{percent(r.p)}</span>
        </li>
      ))}
      {rest >= 0.005 && (
        <li className="bar-rest">
          <span className="bar-word">all others</span>
          <span />
          <span className="bar-p mono">{percent(rest)}</span>
        </li>
      )}
    </ol>
  );
}

/** The class's words as probabilities, reshaped by the temperature. */
export function ClassBars({ shares, temperature, picked, rows = ROWS }: { shares: Share[]; temperature: number; picked?: string; rows?: number }) {
  const all = applyTemperature(shares, temperature);
  const top = all.slice(0, rows);
  const pick = all.find((s) => s.display === picked);
  if (pick && !top.includes(pick)) top.splice(-1, 1, pick);
  const rest = 1 - top.reduce((sum, s) => sum + s.p, 0);
  return (
    <Rows
      rest={rest}
      rows={top.map((s) => ({ key: s.norm, label: s.display, p: s.p, mark: s === pick ? "picked" : undefined }))}
    />
  );
}

/** Shows a token as it really is: a piece of text, not always a whole word. */
function tokenLabel(text: string): string {
  if (/^\s*\n/.test(text)) return "(new line)";
  if (text.trim() === "") return "(space)";
  return /^[\p{L}\p{N}]/u.test(text) ? `+${text}` : text.trim();
}

export function ModelBars({ model, shares, rows = ROWS }: { model: ModelResult; shares: Share[]; rows?: number }) {
  const top = model.tokens.slice(0, rows);
  const said = new Set(shares.map((s) => s.norm));
  return (
    <Rows
      rest={1 - top.reduce((sum, t) => sum + t.p, 0)}
      rows={top.map((t, i) => ({
        key: `${i}${t.text}`,
        label: tokenLabel(t.text),
        p: t.p,
        mark: said.has(t.text.trim().toLowerCase()) ? "shared" : undefined,
      }))}
    />
  );
}

export function matchNote(score: number): string {
  return score === 0 ? "The model didn't expect that word. People often surprise it." : "100 is the model's favorite word.";
}

export function modelSource(model: ModelResult): string {
  return model.source === "live" ? "running live" : `saved ${model.computedOn}`;
}
