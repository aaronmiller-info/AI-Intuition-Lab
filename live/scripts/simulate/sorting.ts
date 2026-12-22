/**
 * Sorts the made-up answers with whatever service is in GROUPING_BASE_URL,
 * GROUPING_MODEL and GROUPING_API_KEY, and reports where it goes wrong.
 */
import { CHECKS } from "../../content/public.ts";
import { WATCH_FOR } from "../../content/host-notes.ts";
import { askForGroups } from "../../convex/grouping/adapter.ts";
import { readGroups } from "../../shared/check.ts";
import { MADE_UP, type Want } from "./made-up-answers.ts";

const service = { baseUrl: process.env.GROUPING_BASE_URL!, model: process.env.GROUPING_MODEL!, apiKey: process.env.GROUPING_API_KEY };
const runs = Number(process.argv[2] ?? 3);
const { prompt, note } = CHECKS[0]!;
const MISTAKES: Want[] = ["room", "forgot", "learned", "smarter", "other"];
const misses = new Map<string, number>();

for (let run = 1; run <= runs; run++) {
  // A different order each time, since order can change the result.
  const answers = MADE_UP.map((a) => ({ ...a, at: Math.random() })).sort((a, b) => a.at - b.at);
  const start = performance.now();
  const reply = await askForGroups(service, { prompt, note, watchFor: WATCH_FOR["crowded-chat"]!, answers: answers.map((a) => a.text), earlierLabels: [] });
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  const groups = readGroups(reply, answers);
  if (!groups) { console.log(`Run ${run}: unusable reply after ${seconds} s`); continue; }
  let right = 0;
  let pure = 0;
  for (const g of groups) {
    const wants = g.answers.map((a) => a.want);
    // A misunderstanding group stands for whichever misunderstanding most of it holds.
    const main = MISTAKES.map((m) => [m, wants.filter((w) => w === m).length] as const).sort((a, b) => b[1] - a[1])[0]!;
    if (g.kind === "mistaken" && main[1] > 0) pure++;
    for (const a of g.answers) {
      const got: Want = g.kind === "mistaken" ? main[0] : g.kind;
      if (got === a.want || got === a.or) right++;
      else {
        const line = `${a.want} → ${g.kind} "${g.label}": ${a.text}`;
        misses.set(line, (misses.get(line) ?? 0) + 1);
      }
    }
  }
  const sorted = groups.reduce((n, g) => n + g.answers.length, 0);
  console.log(`Run ${run}: ${right} of ${answers.length} where a careful teacher would put them, ${answers.length - sorted} left out, ${seconds} s`);
  for (const g of groups) console.log(`   ${g.kind.padEnd(8)} ${String(g.answers.length).padStart(2)}  ${g.label}`);
}
console.log("\nMisplaced (times out of runs):");
for (const [line, n] of [...misses].sort((a, b) => b[1] - a[1])) console.log(`  ${n}/${runs}  ${line}`);
