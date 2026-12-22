import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEW_EMAILS, TRAINING } from "../content/emails";
import { api } from "../convex/_generated/api";
import { blend, deal, howWrong, LIMIT, START, trainMachine, WEIGHTS } from "../shared/network";
import { joinAs, openRoom, setup, type T } from "./helpers";

const net = api.activities.trainTheNetwork;
type Student = Awaited<ReturnType<typeof joinAs>>;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const sessions = new Map<string, string>();
async function online(t: T, s: Student) {
  const { sessionToken } = await t.mutation(api.rooms.heartbeat, { ...s, sessionId: `${s.token}-${sessions.size}` });
  sessions.set(s.token, sessionToken);
}
const leave = (t: T, s: Student) => t.mutation(api.rooms.leave, { sessionToken: sessions.get(s.token)! });

async function racing(t: T, people: number) {
  const host = await openRoom(t);
  const students: Student[] = [];
  for (let i = 0; i < people; i++) {
    students.push(await joinAs(t, host.code, i));
    await online(t, students[i]!);
  }
  await t.mutation(net.race, { ...host, seconds: 90 });
  return { host, students };
}
const mine = async (t: T, s: Student) => (await t.query(net.phone, s)).run!;
const teamOf = async (t: T, s: Student) => {
  const run = await mine(t, s);
  return (await t.query(net.team, { code: s.code, runId: run.id, team: run.team! }))!;
};
async function onTeam(t: T, students: Student[], team: number) {
  const all = await Promise.all(students.map(async (s) => ({ s, run: await mine(t, s) })));
  return all.filter((x) => x.run.team === team);
}
async function pass(t: T, seconds: number) {
  for (let i = 0; i < seconds; i++) {
    vi.advanceTimersByTime(1000);
    await t.finishInProgressScheduledFunctions();
  }
}

describe("the network", () => {
  it("measures wrongness as advertised: 100 for guessing, near 0 for sure and right", () => {
    expect(howWrong([0, 0, 0, 0, 0])).toBeCloseTo(100);
    expect(howWrong([50, 0, 0, 0, 0], [{ from: "", subject: "", clues: [1, 0, 0, 0, 0], spam: true }])).toBeCloseTo(0);
  });

  it("trains by going downhill, along the real slope", () => {
    const path = trainMachine();
    path.slice(1).forEach((w, i) => expect(howWrong(w)).toBeLessThanOrEqual(howWrong(path[i]!) + 1e-9));
    // The first step must match a slope measured by nudging each weight.
    const nudge = 1e-5;
    path[1]!.forEach((w, i) => {
      const up = START.map((x, j) => (j === i ? x + nudge : x));
      const down = START.map((x, j) => (j === i ? x - nudge : x));
      const slope = ((howWrong(up) - howWrong(down)) / (2 * nudge)) * (Math.LN2 / 100);
      expect(w - START[i]!).toBeCloseTo(-slope, 6);
    });
  });

  it("can be learned but not perfectly, with every clue pulling its expected way", () => {
    const w = trainMachine().at(-1)!;
    expect(howWrong(START)).toBeGreaterThan(150);
    expect(howWrong(w)).toBeLessThan(60);
    expect(howWrong(w)).toBeGreaterThan(20);
    expect(w.map(Math.sign)).toEqual([1, 1, 1, -1, -1]);
    for (const x of w) expect(Math.abs(x)).toBeGreaterThan(1);
    for (const x of w) expect(Math.abs(x)).toBeLessThan(LIMIT);
    expect([TRAINING.length, NEW_EMAILS.length]).toEqual([20, 20]);
  });

  it("covers every clue on every team, for any class of five or more", () => {
    for (let n = 1; n <= 200; n++) {
      const seats = deal(Array.from({ length: n }, (_, i) => i));
      expect(seats).toHaveLength(n);
      if (n < WEIGHTS) continue;
      for (let team = 0; team <= Math.max(...seats.map((s) => s.team)); team++) {
        expect(new Set(seats.filter((s) => s.team === team).map((s) => s.weight)).size, `${n} people, team ${team}`).toBe(WEIGHTS);
      }
    }
  });
});

describe("the race", () => {
  it("starts every team at the same place, and one slider moves only its own team", async () => {
    const t = setup();
    const { host, students } = await racing(t, 10);
    const [a] = await onTeam(t, students, 0);
    const [b] = await onTeam(t, students, 1);
    expect((await teamOf(t, a!.s)).error).toBeCloseTo(howWrong(START));
    const { weight } = a!.run.sliders[0]!;
    await t.mutation(net.move, { ...a!.s, runId: a!.run.id, weight, value: 99 });
    const moved = START.map((x, i) => (i === weight ? LIMIT : x));
    expect((await teamOf(t, a!.s)).error).toBeCloseTo(howWrong(moved));
    expect((await teamOf(t, b!.s)).error).toBeCloseTo(howWrong(START));
    await pass(t, 3);
    const { points } = (await t.query(net.screen, { code: host.code }))!.run!;
    expect(points.at(-1)!.errors[0]).toBeCloseTo(howWrong(moved));
  });

  it("lets nobody move a slider that isn't theirs", async () => {
    const t = setup();
    const { students } = await racing(t, 5);
    const run = await mine(t, students[0]!);
    const other = (run.sliders[0]!.weight + 1) % WEIGHTS;
    await expect(t.mutation(net.move, { ...students[0]!, runId: run.id, weight: other, value: 1 })).rejects.toThrow("isn't your slider");
    await expect(t.mutation(net.cover, { ...students[0]!, runId: run.id, weight: other })).rejects.toThrow("teammate has that one");
  });

  it("averages the sliders when two people share a clue", async () => {
    const t = setup();
    const { students } = await racing(t, 6);
    const all = await onTeam(t, students, 0);
    const pair = all.filter((x) => x.run.sliders[0]!.weight === 0);
    expect(pair).toHaveLength(2);
    await t.mutation(net.move, { ...pair[0]!.s, runId: pair[0]!.run.id, weight: 0, value: 3 });
    const team = await teamOf(t, pair[0]!.s);
    expect(team.weights[0]).toBeCloseTo((3 + START[0]!) / 2);
    expect(team.shared).toEqual([0]);
  });

  it("hands a dropped student's clue to a teammate, and lets the student back in", async () => {
    const t = setup();
    const { students } = await racing(t, 5);
    const [gone, helper] = students as [Student, Student];
    const { id, sliders } = await mine(t, gone);
    const { weight } = sliders[0]!;
    await t.mutation(net.move, { ...gone, runId: id, weight, value: 2 });
    await leave(t, gone);
    expect((await teamOf(t, helper)).unattended).toEqual([weight]);

    const before = (await teamOf(t, helper)).error;
    await t.mutation(net.cover, { ...helper, runId: id, weight });
    expect((await teamOf(t, helper)).error).toBeCloseTo(before);
    expect((await teamOf(t, helper)).unattended).toEqual([]);
    await t.mutation(net.move, { ...helper, runId: id, weight, value: 4 });
    expect((await teamOf(t, helper)).weights[weight]).toBeCloseTo(4);

    await online(t, gone);
    await t.mutation(net.move, { ...gone, runId: id, weight, value: 1 });
    expect((await teamOf(t, helper)).weights[weight]).toBeCloseTo(2.5);
  });

  it("gives a student full control of a shared clue once the other person leaves", async () => {
    const t = setup();
    const { students } = await racing(t, 6);
    const pair = (await onTeam(t, students, 0)).filter((x) => x.run.sliders[0]!.weight === 0);
    await leave(t, pair[0]!.s);
    await t.mutation(net.move, { ...pair[1]!.s, runId: pair[1]!.run.id, weight: 0, value: 4 });
    expect((await teamOf(t, pair[1]!.s)).weights[0]).toBeCloseTo(4);
  });

  it("seats a late joiner where a clue has nobody, without moving the team's error", async () => {
    const t = setup();
    const { host, students } = await racing(t, 10);
    const gone = students[3]!;
    const { id, team, sliders } = await mine(t, gone);
    await t.mutation(net.move, { ...gone, runId: id, weight: sliders[0]!.weight, value: 2.2 });
    await leave(t, gone);
    const late = await joinAs(t, host.code, "late");
    await online(t, late);
    expect((await mine(t, late)).team).toBeNull();
    const place = (await t.query(net.place, { ...late, runId: id }))!;
    await t.mutation(net.sit, { ...late, runId: id, ...place });
    await t.mutation(net.sit, { ...late, runId: id, ...place });
    expect(await mine(t, late)).toMatchObject({ team, sliders: [{ weight: sliders[0]!.weight, value: 2.2 }] });
  });

  it("sends a late joiner to an empty clue before a smaller team", async () => {
    const t = setup();
    const { host, students } = await racing(t, 14);
    const [a, b] = [await onTeam(t, students, 0), await onTeam(t, students, 1)];
    await leave(t, a.find((x) => x.run.sliders[0]!.weight === 4)!.s);
    for (const w of [0, 1]) await leave(t, b.find((x) => x.run.sliders[0]!.weight === w)!.s);
    const late = await joinAs(t, host.code, "late");
    expect(await t.query(net.place, { ...late, runId: a[0]!.run.id })).toEqual({ team: 0, weight: 4 });
  });

  it("closes by itself, keeps the final weights, and refuses later moves", async () => {
    const t = setup();
    const { host, students } = await racing(t, 5);
    const run = await mine(t, students[0]!);
    const { weight } = run.sliders[0]!;
    await pass(t, 89);
    expect((await t.query(net.host, host)).phase).toBe("race");
    await t.mutation(net.move, { ...students[0]!, runId: run.id, weight, value: 3 });
    await pass(t, 3);
    expect((await t.query(net.host, host)).phase).toBe("raced");
    const end = howWrong(START.map((x, i) => (i === weight ? 3 : x)));
    expect((await mine(t, students[0]!)).error).toBeCloseTo(end);
    expect((await t.query(net.screen, { code: host.code }))!.run!.points.at(-1)!).toMatchObject({ at: 90_000 });
    await expect(t.mutation(net.move, { ...students[0]!, runId: run.id, weight, value: 0 })).rejects.toThrow("wrong-phase");
  });

  it("can be stopped early", async () => {
    const t = setup();
    const { host } = await racing(t, 5);
    await pass(t, 10);
    await t.mutation(net.stop, host);
    await pass(t, 3);
    expect((await t.query(net.host, host)).phase).toBe("raced");
  });

  it("shows new-email scores only when the host gets there, and never a person", async () => {
    const t = setup();
    const { host, students } = await racing(t, 5);
    await t.mutation(net.stop, host);
    await pass(t, 3);
    await t.mutation(net.go, { ...host, to: "machine" });
    expect((await t.query(net.screen, { code: host.code }))!.run!.newScores).toBeNull();
    await t.mutation(net.go, { ...host, to: "fresh" });
    const screen = await t.query(net.screen, { code: host.code });
    expect(screen!.run!.newScores).toHaveLength(1);
    const names = await Promise.all(students.map(async (s) => (await t.query(api.rooms.me, s))!.nickname));
    const shown = JSON.stringify([screen, await t.query(net.host, host)]);
    for (const n of names) expect(shown).not.toContain(n);
    expect(shown).not.toContain("participantId");
  });
});

describe("the warm-up", () => {
  it("scores privately, remembers the last try, and compares only with eight or more", async () => {
    const t = setup();
    const host = await openRoom(t);
    await t.mutation(net.go, { ...host, to: "alone" });
    const machine = trainMachine().at(-1)!;
    const first = await joinAs(t, host.code, 0);
    await t.mutation(net.score, { ...first, weights: START });
    await t.mutation(net.score, { ...first, weights: machine });
    expect(await t.query(net.myTry, first)).toEqual({ score: 16, last: 4 });
    for (let i = 1; i < 7; i++) await t.mutation(net.score, { ...(await joinAs(t, host.code, i)), weights: machine });
    expect(await t.query(net.middle, first)).toBeNull();
    expect((await t.query(net.host, host)).tries).toEqual({ count: 7, spread: null });
    await t.mutation(net.score, { ...(await joinAs(t, host.code, 7)), weights: START });
    expect(await t.query(net.middle, first)).toBe(16);
    expect((await t.query(net.host, host)).tries!.count).toBe(8);
  });
});

it("blends an unmoved clue as its starting weight", () => {
  expect(blend([{ weight: 2, value: 4 }])).toEqual([START[0], START[1], 4, START[3], START[4]]);
});
