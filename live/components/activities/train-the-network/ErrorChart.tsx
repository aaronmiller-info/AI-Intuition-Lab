/** Lines that fall as a network gets less wrong. Every line is named at its end, so color is never the only clue. */
export type Line = { name: string; color: string; thick?: boolean; points: { x: number; error: number }[] };

export const TEAM_COLORS = ["#1565C0", "#f47230", "#00a888", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#D32F2F"];

const H = 430;
const LEFT = 168;
const RIGHT = 190;
const TOP = 14;
const BOTTOM = 34;
const LABEL_GAP = 31;

export function ErrorChart({ lines, xStart, xEnd, narrow }: { lines: Line[]; xStart: string; xEnd: string; narrow?: boolean }) {
  const W = narrow ? 620 : 1000;
  const worst = Math.max(210, ...lines.flatMap((l) => l.points.map((p) => p.error)));
  const top = Math.min(400, Math.ceil(worst / 50) * 50);
  const x = (v: number) => LEFT + v * (W - LEFT - RIGHT);
  const y = (error: number) => TOP + (1 - Math.min(error, top) / top) * (H - TOP - BOTTOM);
  const labels = lines
    .filter((l) => l.points.length)
    .map((l) => ({ ...l, end: l.points.at(-1)! }))
    .sort((a, b) => b.end.error - a.end.error)
    .map((l) => ({ name: l.name, color: l.color, error: l.end.error, x: x(l.end.x), from: y(l.end.error), at: y(l.end.error) }));
  // Push apart names that would overlap, first down the list, then back up from the bottom.
  labels.forEach((l, i) => { if (i) l.at = Math.max(l.at, labels[i - 1]!.at + LABEL_GAP); });
  for (let i = labels.length - 1, floor = H - BOTTOM; i >= 0; i--) {
    labels[i]!.at = Math.min(labels[i]!.at, floor);
    floor = labels[i]!.at - LABEL_GAP;
  }
  const summary = [...labels].reverse().map((l) => `${l.name} ${Math.round(l.error)}`).join(", ");
  return (
    <svg className="error-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`How wrong each network is now, lower is better: ${summary}`}>
      {[0, 100, ...(top >= 200 ? [200] : []), ...(top >= 300 ? [300] : [])].map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} className={v === 100 ? "guess" : v ? "grid" : "base"} />
          <text x={LEFT - 12} y={y(v) + 8} textAnchor="end">{v === 100 ? "Guessing 100" : v}</text>
        </g>
      ))}
      <text x={LEFT} y={H - 6}>{xStart}</text>
      <text x={W - RIGHT} y={H - 6} textAnchor="end">{xEnd}</text>
      {lines.map((l) => (
        <polyline
          key={l.name}
          points={l.points.map((p) => `${x(p.x).toFixed(1)},${y(p.error).toFixed(1)}`).join(" ")}
          stroke={l.color}
          strokeWidth={l.thick ? 7 : 4}
        />
      ))}
      {labels.map((l) => (
        <g key={l.name}>
          <circle cx={l.x} cy={l.from} r={6} fill={l.color} />
          <line x1={l.x + 9} y1={l.from} x2={l.x + 22} y2={l.at} stroke={l.color} strokeWidth={2} />
          <text x={l.x + 28} y={l.at + 9} className="line-name">{l.name} <tspan className="mono">{Math.round(l.error)}</tspan></text>
        </g>
      ))}
    </svg>
  );
}
