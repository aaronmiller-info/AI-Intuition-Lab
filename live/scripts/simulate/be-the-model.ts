/** Rehearses Be the Model with 35 students. Needs `npm run class` running. */
import { api } from "../../convex/_generated/api.js";
import { between, check, checkOverlap, checkWidth, connect, finish, joinAll, openBrowser, openPhone, openRoom, shot, sleep, Student } from "./room.ts";

const btm = api.activities.beTheModel;
const WORDS = ["class", "class", "class", "Class", "work", "work", "school", "school", "church", "everything", "my", "practice", "breakfast", "the"];

const browser = await openBrowser();
const opened = performance.now();
const { host, screen, code, hostAuth } = await openRoom(browser);
const db = connect();
await shot(screen, "projector-join");

const phone = await openPhone(browser, `/r/${code}`);
await phone.getByRole("button", { name: "Join" }).waitFor();
await shot(phone, "phone-join");
await checkWidth(phone, "phone join");
await phone.getByRole("button", { name: "Join" }).click();

const joinStart = performance.now();
const students = await joinAll(code, 33, 3000);
console.log(`33 joined in ${Math.round(performance.now() - joinStart)} ms`);
await screen.getByText("34 here").waitFor({ timeout: 5000 });
check(true, "projector counts 34 here");

await host.getByRole("button", { name: "Be the Model" }).click();
await host.getByText("Pick a sentence to start").waitFor();
await shot(host, "host-model-choose");
await host.getByRole("button", { name: /late for/ }).click();
await phone.getByLabel("What's the next word?").waitFor();
await shot(phone, "phone-model-answer");
await checkWidth(phone, "phone answer");

const round = (await db.query(btm.host, hostAuth)).round!;
const sent = new Map<number, string>();
const dropped = students[0]!;
const submitStart = performance.now();
const waits: number[] = [];
const submissions = students.map(async (s) => {
  const word = WORDS[s.n % WORDS.length]!;
  if (s === dropped) {
    // Connection dies before answering, comes back three seconds later, then answers.
    await sleep(500);
    await s.drop();
    await sleep(3000);
    await s.rejoin();
  } else await sleep(between(0, 4000));
  const t = performance.now();
  await s.client.mutation(btm.submit, { ...s.auth, roundId: round.id, word });
  waits.push(performance.now() - t);
  sent.set(s.n, word.toLowerCase());
});

// A late joiner arrives mid-round and still gets the sentence.
const late = new Student(code, 34);
const lateDone = sleep(2500).then(async () => {
  await late.join();
  const view = await late.client.query(btm.phone, late.auth);
  check(view?.text === round.text && view.phase === "answering", "late joiner sees the current sentence");
  await late.client.mutation(btm.submit, { ...late.auth, roundId: round.id, word: "class" });
  sent.set(34, "class");
});

// The real phone loses signal, sends while offline, then gets signal back.
await phone.context().setOffline(true);
await phone.evaluate(() => window.dispatchEvent(new Event("offline")));
await phone.getByLabel("What's the next word?").fill("breakfast");
await phone.getByRole("button", { name: "Send" }).click();
await sleep(1500);
await shot(phone, "phone-offline");
await phone.context().setOffline(false);
await phone.getByText("Sent.").waitFor({ timeout: 15000 });
sent.set(35, "breakfast");
await Promise.all([...submissions, lateDone]);
const all = [...sent.values()];
console.log(`${all.length} answers sent in ${Math.round(performance.now() - submitStart)} ms; slowest single send ${Math.round(Math.max(...waits))} ms`);

const got = (await db.query(btm.host, hostAuth)).round!;
const counts = (list: string[]) => JSON.stringify(Object.entries(Object.groupBy(list, (w) => w)).map(([w, l]) => [w, l!.length]).sort());
check(got.answered === 35, `35 answers stored (${got.answered})`);
check(counts(got.all.flatMap((w) => Array<string>(w.count).fill(w.norm))) === counts(all), "every stored word matches what was sent");
const before = JSON.stringify(await db.query(btm.screen, { code }));
check(!before.includes("breakfast"), "projector data holds no words before the reveal");
await shot(screen, "projector-model-counting");

await host.getByRole("listitem").filter({ hasText: "everything" }).getByRole("button", { name: "Hide" }).click();
await shot(host, "host-model-answers");
await host.getByRole("button", { name: "Stop answers" }).click();

// Reveal: from the click to the moment the last phone and the projector have it.
const clients = [...students, late];
const seen = Promise.all(clients.map((s) => new Promise<number>((done) => {
  const stop = s.client.onUpdate(btm.phone, s.auth, (v) => {
    if (v?.phase !== "revealed") return;
    done(performance.now());
    stop();
  });
})));
await host.getByRole("button", { name: "Reveal" }).waitFor();
const t0 = performance.now();
await host.getByRole("button", { name: "Reveal" }).click();
await screen.getByText("Our class").waitFor();
const onScreen = performance.now() - t0;
const last = Math.max(...(await seen)) - t0;
console.log(`Reveal: projector in ${Math.round(onScreen)} ms, last of ${clients.length} phones in ${Math.round(last)} ms`);
console.log(`Opening the room to first reveal: ${((performance.now() - opened) / 1000).toFixed(1)} s of simulated class`);
await sleep(500);
check(!(await screen.innerText("body")).includes("everything\n"), "hidden word stays off the projector");
await shot(screen, "projector-model-reveal");

await checkOverlap(screen, "projector reveal");
for (const t of ["0", "2"]) {
  await host.getByRole("slider").fill(t);
  await sleep(700);
  await shot(screen, `projector-model-temp-${t}`);
}
await host.getByRole("slider").fill("1");
await phone.getByText("Your match with the model").waitFor();
await phone.getByRole("button", { name: "See the middle of the room" }).click();
await phone.getByText("Middle of the room:").waitFor();
await shot(phone, "phone-model-score");
await checkWidth(phone, "phone score");

await host.getByRole("button", { name: "Draw a word" }).click();
await host.getByRole("button", { name: "Draw again" }).click();
await sleep(600);
await shot(screen, "projector-model-drawn");
await shot(host, "host-model-drawn");
await host.getByRole("button", { name: "Next word" }).click();
await phone.getByLabel("What's the next word?").waitFor();
await sleep(300);
await shot(screen, "projector-model-round2");

// Reload keeps the same person.
const name = await phone.locator("header strong").innerText();
await phone.reload();
await phone.locator("header strong").waitFor();
check((await phone.locator("header strong").innerText()) === name, "a reloaded phone is the same person");

await host.getByRole("button", { name: "End and delete" }).click();
await host.getByRole("button", { name: "Delete", exact: true }).click();
await screen.getByText("This room has ended.").waitFor();
await phone.getByText(`No room ${code}`).waitFor();
check(true, "deleting the room ends it everywhere");
await browser.close();
finish();
