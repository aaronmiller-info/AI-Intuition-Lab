/** Rehearses Train the Network with 35 students. Needs `npm run class` running. */
import { api } from "../../convex/_generated/api.js";
import { START, TEAMS } from "../../shared/network.ts";
import { between, check, checkA11y, checkOverlap, checkWidth, connect, finish, joinAll, openBrowser, openPhone, openRoom, shot, sleep, Student } from "./room.ts";

const net = api.activities.trainTheNetwork;
const browser = await openBrowser();
const { host, screen, code, hostAuth } = await openRoom(browser);
const db = connect();
const phone = await openPhone(browser, `/r/${code}`);
await phone.getByRole("button", { name: "Join" }).click();
const students = await joinAll(code, 33, 2000);

await host.getByRole("button", { name: "Train the Network" }).click();
await screen.getByText("Spam or fine?").waitFor();
await sleep(400);
await shot(screen, "projector-net-ready");
await checkOverlap(screen, "opening screen");
await shot(host, "host-net-ready");

// Warm-up, alone.
await host.getByRole("button", { name: "Warm up alone first" }).click();
await phone.getByRole("button", { name: /Score it/ }).click();
await phone.getByText("out of 20").waitFor();
await phone.getByLabel("Promises money or a prize").fill("3");
await phone.getByLabel(/link that doesn't match/).fill("3");
await phone.getByRole("button", { name: /Score it/ }).click();
await phone.getByText(/from your last try/).waitFor();
check((await phone.getByText("Middle of the room:").count()) === 0, "the middle of the room stays hidden until asked for");
await phone.screenshot({ path: "shots/phone-net-alone.png", fullPage: true });
await checkWidth(phone, "warm-up phone");
await checkA11y(phone, "warm-up phone");
await Promise.all(students.map((s) => s.client.mutation(net.score, { ...s.auth, weights: START.map(() => between(-4, 4)) })));
await host.getByText(/Half the room is between/).waitFor();
await phone.getByRole("button", { name: "See the middle of the room" }).click();
await phone.getByText("Middle of the room:").waitFor();
await shot(host, "host-net-alone");

// The race. Every pretend student hill-climbs on what a phone would show, a moment late.
await host.getByRole("radio", { name: "60 seconds" }).check({ force: true });
await host.getByRole("button", { name: "Start the team race" }).click();
await phone.getByText("How wrong your team is").waitFor();
await sleep(500);
await shot(phone, "phone-net-race");
await checkWidth(phone, "race phone");
await checkA11y(phone, "race phone");
const sliderBox = (await phone.getByRole("slider").first().boundingBox())!;
const bar = (await phone.locator(".student-bar").boundingBox())!;
check(sliderBox.y + sliderBox.height < bar.y, "the slider is on screen without scrolling");

const { run } = await db.query(net.phone, students[0]!.auth);
const runId = run!.id;
type Live = { s: Student; team: number; weight: number; value: number; error: number; stop?: () => void };
const live: Live[] = [];
for (const s of students) {
  const { run } = await s.client.query(net.phone, s.auth);
  live.push({ s, team: run!.team!, weight: run!.sliders[0]!.weight, value: run!.sliders[0]!.value, error: 0 });
}
check(new Set(live.map((l) => l.team)).size === 6, `six teams from 34 people (${new Set(live.map((l) => l.team)).size})`);
const watch = (l: Live) => { l.stop = l.s.client.onUpdate(net.team, { code, runId, team: l.team }, (t) => { if (t) l.error = t.error; }); };
live.forEach(watch);
await sleep(500);

const sends: number[] = [];
const seen: number[] = [];
let moves = 0;
let failed = 0;
let going = true;
async function send(l: Live, value: number) {
  const t = performance.now();
  try {
    await l.s.client.mutation(net.move, { ...l.s.auth, runId, weight: l.weight, value });
    moves++;
    sends.push(performance.now() - t);
  } catch (e) {
    if (going && !String(e).includes("wrong-phase")) { failed++; console.log("     move failed:", String(e).slice(0, 200)); }
  }
}
async function play(l: Live, i: number) {
  let direction = Math.random() < 0.5 ? 1 : -1;
  // Most people read the clue and first push it the way it sounds.
  const careless = i % 6 === 0;
  if (!careless) { await sleep(between(1500, 5000)); l.value = [1, 1, 1, -1, -1][l.weight]! * between(1, 4.5); if (going) await send(l, l.value); await sleep(1000); }
  while (going) {
    const before = l.error;
    const from = l.value;
    const to = Math.max(-5, Math.min(5, from + direction * between(0.2, 1.5)));
    // A drag: four positions, 300 ms apart, as a phone sends them.
    for (let k = 1; k <= 4 && going; k++) { await send(l, from + ((to - from) * k) / 4); await sleep(300); }
    l.value = to;
    await sleep(between(300, 900));
    if (careless) continue; // Careless: never checks whether it helped.
    if (l.error > before) { l.value = from; if (going) await send(l, from); direction *= -1; await sleep(300); }
  }
}
// Someone who has a clue to themselves, so losing them leaves it with nobody.
const alone = live.findIndex((l) => live.filter((o) => o.team === l.team && o.weight === l.weight).length === 1 && live.filter((o) => o.team === l.team).length >= 6);
const [dropper] = live.splice(alone, 1) as [Live];
const helper = live.find((l) => l.team === dropper.team)!;
const playing = live.map(play);

// How long from one person moving a slider to a teammate seeing the error change, under full load.
const probe = async () => {
  for (let n = 0; n < 25 && going; n++) {
    const l = live[n % live.length]!;
    const t = performance.now();
    const was = l.error;
    const waitFor = new Promise<void>((done) => { const timer = setInterval(() => { if (l.error !== was || !going) { clearInterval(timer); done(); } }, 1); });
    await send(l, l.value + 0.05);
    await waitFor;
    seen.push(performance.now() - t);
    await sleep(500);
  }
};
const probing = probe();

// One student drops. A teammate takes the clue. The student comes back.
await dropper.s.client.mutation(net.move, { ...dropper.s.auth, runId, weight: dropper.weight, value: 1.5 });
dropper.stop!();
const droppedAt = performance.now();
await dropper.s.drop();
const late = new Student(code, 99);
void (async () => {
  while (going) { // The others keep saying they're here, as real phones do.
    await Promise.all(live.map((l) => l.s.client.mutation(api.rooms.heartbeat, { ...l.s.auth, sessionId: l.s.sessionId }).catch(() => {})));
    await sleep(5000);
  }
})();
await sleep(6000);
await shot(screen, "projector-net-race-early");

// The real phone moves its slider with the keyboard and sees its team's error change.
const slider = phone.getByRole("slider").first();
await slider.focus();
for (let i = 0; i < 12; i++) await phone.keyboard.press("ArrowRight");
await phone.reload();
await phone.getByRole("slider").first().waitFor();
const mine = (await phone.getByRole("slider").first().inputValue());
check(!START.includes(Number(mine)), `after a reload the phone still has its slider where it left it (${mine})`);

let open: number[] = [];
while (performance.now() - droppedAt < 40_000 && !open.length) {
  open = (await db.query(net.team, { code, runId, team: dropper.team }))!.unattended;
  await sleep(250);
}
check(open.includes(dropper.weight), `the dropped student's clue is offered to teammates (${((performance.now() - droppedAt) / 1000).toFixed(0)} s after a phone dies)`);
await helper.s.client.mutation(net.cover, { ...helper.s.auth, runId, weight: dropper.weight });
await helper.s.client.mutation(net.move, { ...helper.s.auth, runId, weight: dropper.weight, value: -2 });
check((await db.query(net.team, { code, runId, team: dropper.team }))!.weights[dropper.weight] === -2, "the teammate now controls it fully");
await dropper.s.rejoin();
const back = (await dropper.s.client.query(net.phone, dropper.s.auth)).run!;
check(back.team === dropper.team && back.sliders[0]!.weight === dropper.weight, "the dropped student comes back to the same team and clue");
await late.join();
const place = (await late.client.query(net.place, { ...late.auth, runId }))!;
await late.client.mutation(net.sit, { ...late.auth, runId, ...place });
check((await late.client.query(net.phone, late.auth)).run!.team !== null, "a late joiner gets a team and a slider");
await shot(phone, "phone-net-race-late");
await shot(screen, "projector-net-race");
await checkOverlap(screen, "race");
await shot(host, "host-net-race");

await host.getByRole("button", { name: "Let the machine try" }).waitFor({ timeout: 60_000 });
going = false;
await Promise.all([...playing, probing]);
live.forEach((l) => l.stop!());
const mid = (list: number[], q: number) => Math.round([...list].sort((a, b) => a - b)[Math.floor(q * (list.length - 1))]!);
check(failed === 0, `${moves} slider moves, ${failed} failed`);
console.log(`A move reaches the server and back: middle ${mid(sends, 0.5)} ms, 95th percentile ${mid(sends, 0.95)} ms, slowest ${mid(sends, 1)} ms`);
console.log(`Move to a changed error on a phone (${seen.length} tries): middle ${mid(seen, 0.5)} ms, slowest ${mid(seen, 1)} ms`);
const after = (await db.query(net.screen, { code }))!.run!;
const gaps = after.points.slice(1).map((p, i) => p.at - after.points[i]!.at);
check(Math.max(...gaps) < 2000, `the lines got a point about every second (${after.points.length} points, longest gap ${Math.max(...gaps)} ms)`);
console.log(`Final errors: ${after.points.at(-1)!.errors.map((e, i) => `${TEAMS[i]} ${Math.round(e)}`).join(", ")}`);
await phone.getByText("Time. Look up.").waitFor();
await sleep(500);
await shot(phone, "phone-net-raced");
await shot(screen, "projector-net-raced");
await host.getByRole("button", { name: "Let the machine try" }).click();
await sleep(7000);
await shot(screen, "projector-net-machine-mid");
await sleep(9000);
await shot(screen, "projector-net-machine");
await checkOverlap(screen, "machine");
await host.getByRole("button", { name: "Try the new emails" }).click();
await screen.getByText("nobody trained on").waitFor();
await sleep(500);
await shot(screen, "projector-net-fresh");
await checkOverlap(screen, "new emails");
await shot(host, "host-net-fresh");
await checkA11y(host, "host view");
await checkA11y(screen, "projector");
await host.getByRole("button", { name: "End and delete" }).click();
await host.getByRole("button", { name: "Delete", exact: true }).click();
await screen.getByText("This room has ended.").waitFor();
check(true, "deleting the room ends it");
await browser.close();
finish();
