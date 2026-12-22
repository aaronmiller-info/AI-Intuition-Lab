"use client";

import { useState, type ReactNode } from "react";

/** A student's own score. The room's middle stays hidden until they ask for it. */
export function ScoreCard({ label, score, outOf, last, note, Middle }: {
  label: string;
  score: number;
  outOf: number;
  last: number | null;
  note?: ReactNode;
  Middle: () => ReactNode;
}) {
  const [showing, setShowing] = useState(false);
  const change = last === null ? null : score - last;
  return (
    <section className="score-card">
      <h2>{label}</h2>
      <p className="score"><strong className="mono">{score}</strong> out of {outOf}</p>
      {change !== null && (
        <p>{change === 0 ? "Same as your last try." : `${change > 0 ? "Up" : "Down"} ${Math.abs(change)} from your last try.`}</p>
      )}
      {note && <p className="hint">{note}</p>}
      {showing ? <Middle /> : <button className="btn small" onClick={() => setShowing(true)}>See the middle of the room</button>}
      <p className="hint">Only you can see this.</p>
    </section>
  );
}

export function MiddleLine({ middle }: { middle: number | null | undefined }) {
  if (middle === undefined) return <p className="hint">…</p>;
  return <p>{middle === null ? "Not enough scores to compare yet." : <>Middle of the room: <strong className="mono">{middle}</strong></>}</p>;
}
