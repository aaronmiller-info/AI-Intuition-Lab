/** What Check's server, screens and solo page share. */

export const ROUND_SECONDS = 90;
/** Time between zero on the clock and closing, so phones can send unfinished answers. */
export const GRACE_MS = 2500;
export const MAX_ANSWER = 400;
export const MAX_QUESTION = 280;

export type Sureness = "got" | "sort" | "lost";
export const SURENESS: { value: Sureness; label: string }[] = [
  { value: "got", label: "Got it" },
  { value: "sort", label: "Sort of" },
  { value: "lost", label: "Lost" },
];

export type GroupKind = "sound" | "partly" | "mistaken" | "unclear";
export type Group<Id> = { kind: GroupKind; label: string; answers: Id[] };

const KINDS: GroupKind[] = ["sound", "partly", "mistaken", "unclear"];
const MAX_GROUPS = 24;
const MAX_LABEL = 90;

/** What fits on the projector. */
const MAX_ROWS = 6;

/** Biggest groups first. Small ones past what fits are added together, so no count goes missing. */
export function countRows(groups: { label: string; count: number }[]) {
  const rows = [...groups].sort((a, b) => b.count - a.count);
  if (rows.length <= MAX_ROWS) return rows;
  const rest = rows.slice(MAX_ROWS - 1);
  return [...rows.slice(0, MAX_ROWS - 1), { label: "Other answers", count: rest.reduce((n, r) => n + r.count, 0) }];
}

/**
 * Turns a model's reply into groups. Each answer lands in at most one group,
 * numbers that don't exist are dropped, and answers the model skipped stay
 * out, so the host sees them as not grouped. Null if the reply isn't usable.
 */
export function readGroups<Id>(reply: string, ids: Id[]): Group<Id>[] | null {
  let data: unknown;
  try {
    data = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
  } catch {
    return null;
  }
  const raw = (data as { groups?: unknown }).groups;
  if (!Array.isArray(raw)) return null;
  const used = new Set<number>();
  const groups: Group<Id>[] = [];
  for (const g of raw as { kind?: unknown; label?: unknown; answers?: unknown }[]) {
    const kind = KINDS.find((k) => k === g?.kind);
    if (!kind || typeof g.label !== "string" || !g.label.trim() || !Array.isArray(g.answers)) continue;
    const mine = g.answers.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= ids.length && !used.has(n));
    for (const n of new Set(mine)) used.add(n);
    if (!mine.length) continue;
    const label = g.label.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL);
    const answers = [...new Set(mine)].map((n) => ids[n - 1]!);
    const same = groups.find((o) => o.kind === kind && o.label.toLowerCase() === label.toLowerCase());
    if (same) same.answers.push(...answers);
    else if (groups.length < MAX_GROUPS) groups.push({ kind, label, answers });
  }
  if (!groups.length) return null;
  return groups.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.answers.length - a.answers.length);
}
