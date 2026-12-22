/** Rehearses Check, questions and "I'm lost" with 35 students. Needs `npm run class` running. */
import { api } from "../../convex/_generated/api.js";
import { MADE_UP } from "./made-up-answers.ts";
import { between, check, checkA11y, checkOverlap, checkReachable, checkWidth, connect, finish, joinAll, openBrowser, openPhone, openRoom, shot, sleep, Student } from "./room.ts";

const c = api.activities.check;
const back = api.backchannel;
const texts = [...MADE_UP.map((a) => a.text), "too many things at once", "it focuses on the trip", "the recipe might leak in"];
const browser = await openBrowser();
const { host, screen, code, hostAuth } = await openRoom(browser);
const db = connect();
const phone = await openPhone(browser, `/r/${code}`);
await phone.getByRole("button", { name: "Join" }).click();
const students = await joinAll(code, 33, 2000);

await host.getByRole("button", { name: "Check", exact: true }).click();
await host.getByText("Tap a question to ask it").waitFor();
await shot(host, "host-check-list");
await shot(screen, "projector-check-ready");
const tapped = performance.now();
await host.getByRole("button", { name: /One chat has your trip plans/ }).first().click();
await phone.getByPlaceholder("A sentence or two").waitFor();
console.log(`One tap to the question on a phone: ${Math.round(performance.now() - tapped)} ms`);
await shot(phone, "phone-check-empty");
await checkWidth(phone, "phone question");
await checkReachable(phone, "Send");
await checkA11y(phone, "phone question");
const runId = (await db.query(c.host, hostAuth)).run!.id;

const levels = ["got", "sort", "lost"] as const;
const waits: number[] = [];
const sends = students.map(async (s, i) => {
  if (i === 0) { await sleep(500); await s.drop(); await sleep(3000); await s.rejoin(); }
  else await sleep(between(0, 6000));
  const t = performance.now();
  await s.client.mutation(c.submit, { ...s.auth, runId, text: texts[i]!, sureness: levels[i % 3]! });
  waits.push(performance.now() - t);
});
const late = new Student(code, 33);
const lateDone = sleep(3000).then(async () => {
  await late.join();
  check((await late.client.query(c.phone, late.auth))?.phase === "answering", "late joiner gets the open question");
  await late.client.mutation(c.submit, { ...late.auth, runId, text: texts[33]!, sureness: "sort" });
});

// This phone reloads halfway through typing, then never presses Send. The clock running out sends it.
await phone.getByPlaceholder("A sentence or two").fill("the other stuff pulls it off topic");
await phone.reload();
const box = phone.getByPlaceholder("A sentence or two");
await box.waitFor();
check((await box.inputValue()) === "the other stuff pulls it off topic", "a reload keeps the half-typed answer");
await phone.getByRole("radio", { name: "Sort of" }).check();
await shot(phone, "phone-check-typed");
await phone.getByRole("button", { name: "Questions" }).click();
await phone.getByLabel("Ask one").fill("Does it read the whole chat every time?");
await shot(phone, "phone-questions");
await checkWidth(phone, "phone questions");
await phone.getByRole("button", { name: "Send" }).click();
await phone.getByText("Only your teacher can see it").waitFor();
await phone.getByRole("button", { name: "Back" }).click();
check((await box.inputValue()) === "the other stuff pulls it off topic", "asking a question keeps the half-typed answer");
await phone.getByRole("button", { name: "I'm lost" }).click();

await sleep(2500);
await shot(host, "host-check-running");
await shot(screen, "projector-check-running");
await Promise.all([...sends, lateDone]);
const all = (await db.query(c.host, hostAuth)).run!;
check(all.answers.length === 34, `34 answers stored before time ran out (${all.answers.length})`);
check(!JSON.stringify(await db.query(c.screen, { code })).includes("soup"), "projector data holds no answers");
console.log(`Slowest single send: ${Math.round(Math.max(...waits))} ms`);

await host.getByRole("button", { name: "Stop now" }).click();
await phone.getByText("Thanks. Look up.").waitFor({ timeout: 8000 });
await host.getByRole("button", { name: "Ask again" }).waitFor();
const closed = (await db.query(c.host, hostAuth)).run!;
check(closed.answers.some((a) => a.text === "the other stuff pulls it off topic"), "an unsent answer goes in when time runs out");
check(closed.answers.length === 35, `35 answers, none lost (${closed.answers.length})`);
await shot(phone, "phone-check-done");

// Questions: three students ask, the host lets two through, others vote.
const asks = ["Is a new chat always better?", "What counts as related?", "Can I just tell it to ignore the recipe?"];
await Promise.all(asks.map((text, i) => students[i]!.client.mutation(back.ask, { ...students[i]!.auth, text })));
await Promise.all(students.slice(0, 5).map((s) => s.client.mutation(back.setLost, { ...s.auth, lost: true })));
check((await students[9]!.client.query(back.phone, students[9]!.auth)).questions.length === 0, "new questions are hidden from other students");
const rail = host.getByRole("complementary", { name: "Lost and questions" });
await rail.getByRole("listitem").filter({ hasText: "always better" }).getByRole("button", { name: "Show students" }).click();
await rail.getByRole("listitem").filter({ hasText: "counts as related" }).getByRole("button", { name: "Show students" }).click();
await sleep(300);
const open = (await students[9]!.client.query(back.phone, students[9]!.auth)).questions;
check(open.length === 2, "allowed questions reach the room");
const related = open.find((q) => q.text.includes("related"))!;
const voteStart = performance.now();
await Promise.all(students.slice(5, 30).map((s) => s.client.mutation(back.vote, { ...s.auth, questionId: related.id, on: true })));
const votes = (await db.query(back.host, hostAuth)).open[0]!;
check(votes.text.includes("related") && votes.votes === 25, `25 votes at once all count (${votes.votes}, ${Math.round(performance.now() - voteStart)} ms)`);
await phone.getByRole("button", { name: /Questions \(2\)/ }).click();
await phone.getByText("From the room").waitFor();
await shot(phone, "phone-questions-open");
await checkA11y(phone, "phone questions");

// With a sorting service set up, wait for the groups. Without one, this shows the plain list.
if (all.canGroup) {
  const t = performance.now();
  await host.getByText("Every answer is sorted.").or(host.getByRole("button", { name: "Sort again" })).first().waitFor({ timeout: 60_000 });
  console.log(`Sorted ${((performance.now() - t) / 1000).toFixed(1)} s after the wait began`);
}
await host.mouse.move(0, 0);
await shot(host, "host-check-glance");
await checkA11y(host, "host view");
await host.getByRole("button", { name: "See every answer" }).click();
await host.screenshot({ path: "shots/host-check-deeper.png", fullPage: true });
await host.locator(".answers").getByText("The paper and recipe are noise").click();
await host.getByText("it ran out of tokens", { exact: true }).click();
await host.getByRole("button", { name: "Put 2 on the projector" }).click();
await screen.getByText("it ran out of tokens").waitFor();
check(!(await screen.innerText("body")).includes("soup"), "only the picked answers are on the projector");
await sleep(300);
await shot(screen, "projector-check-answers");
await checkOverlap(screen, "picked answers");
await host.getByRole("button", { name: all.canGroup ? "Show group counts" : "Show how sure" }).click();
await sleep(500);
await shot(screen, "projector-check-counts");
await checkOverlap(screen, "counts");
await host.getByRole("button", { name: "Take it down" }).click();

if (all.canGroup) {
  await host.getByRole("button", { name: "Ask again" }).click();
  await sleep(500);
  const again = (await db.query(c.host, hostAuth)).run!.id;
  await Promise.all(students.map((s, i) => s.client.mutation(c.submit, { ...s.auth, runId: again, text: i < 22 ? texts[i % 7]! : texts[i]!, sureness: i < 22 ? "got" : "sort" })));
  await host.getByRole("button", { name: "Stop now" }).click();
  await host.getByRole("button", { name: "Show both rounds" }).waitFor({ timeout: 60_000 });
  await sleep(1000);
  await shot(host, "host-check-again");
  await host.getByRole("button", { name: "Show both rounds" }).click();
  await sleep(500);
  await shot(screen, "projector-check-rounds");
  await checkOverlap(screen, "both rounds");
}
await host.getByRole("button", { name: "End and delete" }).click();
await host.getByRole("button", { name: "Delete", exact: true }).click();
await screen.getByText("This room has ended.").waitFor();
check(true, "deleting the room ends it");
await browser.close();
finish();
