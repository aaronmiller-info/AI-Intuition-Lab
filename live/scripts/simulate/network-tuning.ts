/**
 * Plays many made-up rooms of Train the Network without a server, to see
 * whether the emails make a fair, learnable game. Nothing here changes a score.
 *
 * Each pretend student moves one slider about every 1.5 seconds and sees the
 * team's error half a second later. Kinds of student:
 *   careful   keeps a move that helped, undoes one that didn't, uses smaller moves near the end
 *   sensible  first reads the clue and pushes it the way it sounds, by a random amount, then acts like ordinary
 *   ordinary  the same as careful, but misjudges one move in four, because teammates are moving too
 *   careless  shoves the slider somewhere at random now and then, and never looks
 */
import { NEW_EMAILS, START, TRAINING } from "../../content/emails.ts";
import { blend, clampWeight, countRight, howWrong, newEmailScore, trainMachine } from "../../shared/network.ts";

type Kind = "sensible" | "careful" | "ordinary" | "careless";
const MOVES = 60; // 90 seconds
const random = Math.random;

function playTeam(kinds: Kind[]) {
  const seats = kinds.map((kind, i) => ({ kind, weight: i % 5, value: START[i % 5]!, dir: random() < 0.5 ? 1 : -1 }));
  for (const s of seats) if (s.kind === "sensible") s.value = [1, 1, 1, -1, -1][s.weight]! * (1 + 3.5 * random());
  for (let t = 4; t < MOVES; t++) {
    const before = howWrong(blend(seats));
    // Everyone moves at about the same time, so each person sees the sum of everyone's moves.
    const old = seats.map((s) => s.value);
    for (const s of seats) {
      if (random() < (s.kind === "careless" ? 0.8 : 0.4)) continue;
      const size = s.kind === "careless" ? 6 * random() : (2 * (1 - t / MOVES) + 0.2) * random();
      s.value = clampWeight(s.value + s.dir * size);
    }
    const helped = howWrong(blend(seats)) < before;
    seats.forEach((s, i) => {
      if (s.kind === "careless") { s.dir = random() < 0.5 ? 1 : -1; return; }
      const thinksHelped = (s.kind === "ordinary" || s.kind === "sensible") && random() < 0.25 ? !helped : helped;
      if (!thinksHelped) { s.value = old[i]!; s.dir *= -1; }
    });
  }
  return blend(seats);
}

const machine = trainMachine().at(-1)!;
const best = howWrong(machine);
console.log(`Start: ${howWrong(START).toFixed(0)} wrong, ${countRight(START, TRAINING)}/${TRAINING.length} training, ${newEmailScore(START)}/${NEW_EMAILS.length} new`);
console.log(`Machine: ${best.toFixed(1)} wrong, ${countRight(machine, TRAINING)}/${TRAINING.length} training, ${newEmailScore(machine)}/${NEW_EMAILS.length} new. Weights ${machine.map((w) => w.toFixed(1)).join(", ")}`);
const longer = trainMachine(5000).at(-1)!;
console.log(`Machine with 5,000 steps: ${howWrong(longer).toFixed(1)} wrong, weights ${longer.map((w) => w.toFixed(1)).join(", ")}`);

const ROOMS = 400;
const mixes: [string, () => Kind[]][] = [
  ["sensible", () => Array(5).fill("sensible")],
  ["sensible, 1 careless", () => ["careless", ...Array(4).fill("sensible")].sort(() => random() - 0.5) as Kind[]],
  ["all careful", () => Array(5).fill("careful")],
  ["ordinary", () => Array(5).fill("ordinary")],
  ["ordinary, 1 careless", () => ["careless", ...Array(4).fill("ordinary")].sort(() => random() - 0.5) as Kind[]],
  ["ordinary, 3 careless", () => [...Array(3).fill("careless"), "ordinary", "ordinary"].sort(() => random() - 0.5) as Kind[]],
  ["all careless", () => Array(5).fill("careless")],
];
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]!;
console.log("\nOne team, 90 s".padEnd(27) + "middle error   within 10 of machine   new emails: beat / tie / lose to machine");
for (const [name, mix] of mixes) {
  const results = Array.from({ length: ROOMS * 5 }, () => playTeam(mix()));
  const errors = results.map((w) => howWrong(w));
  const share = (test: (i: number) => boolean) => `${Math.round((100 * results.filter((_, i) => test(i)).length) / results.length)}%`;
  const m = newEmailScore(machine);
  console.log(`${name.padEnd(26)}${middle(errors).toFixed(0).padStart(8)}${share((i) => errors[i]! < best + 10).padStart(20)}${share((i) => newEmailScore(results[i]!) > m).padStart(25)} / ${share((i) => newEmailScore(results[i]!) === m)} / ${share((i) => newEmailScore(results[i]!) < m)}`);
}
let closest = 0;
let topped = 0;
let allClose = 0;
for (let r = 0; r < ROOMS; r++) {
  // Six teams, one student in six careless.
  const teams = Array.from({ length: 6 }, () => playTeam(Array.from({ length: 5 }, () => (random() < 1 / 6 ? "careless" : "sensible"))));
  const errors = teams.map((w) => howWrong(w));
  if (Math.min(...errors) < best + 10) closest++;
  if (errors.every((e) => e < best + 10)) allClose++;
  if (Math.max(...teams.map(newEmailScore)) > newEmailScore(machine)) topped++;
}
const pct = (n: number) => `${Math.round((100 * n) / ROOMS)}%`;
console.log(`\nRooms of six teams, one student in six careless and the rest sensible: at least one team within 10 of the machine in ${pct(closest)}; every team in ${pct(allClose)}; some team beats the machine on new emails in ${pct(topped)}.`);
