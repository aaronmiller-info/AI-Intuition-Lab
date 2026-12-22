import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { countRows, ROUND_SECONDS, readGroups } from "../shared/check";
import { joinAs, openRoom, setup, type T } from "./helpers";

const check = api.activities.check;
const question = { prompt: "Why start a new chat?", note: "Everything in the chat counts.", watchFor: "It ran out of room." };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const k of ["GROUPING_BASE_URL", "GROUPING_MODEL", "GROUPING_API_KEY"]) delete process.env[k];
});

async function asked(t: T, texts: string[] = []) {
  const host = await openRoom(t);
  await t.mutation(check.start, { ...host, ...question });
  const runId = (await t.query(check.host, host)).run!.id;
  const students = [];
  for (const [i, text] of texts.entries()) {
    const s = await joinAs(t, host.code, i);
    await t.mutation(check.submit, { ...s, runId, text, sureness: "sort" });
    students.push(s);
  }
  return { host, runId, students };
}
const run = async (t: T, host: { code: string; hostKey: string }) => (await t.query(check.host, host)).run!;
const phase = async (t: T, host: { code: string; hostKey: string }) => (await t.query(check.host, host)).phase;
async function pass(t: T, ms: number) {
  vi.advanceTimersByTime(ms);
  await t.finishInProgressScheduledFunctions();
}

describe("the clock", () => {
  it("closes the round by itself, a moment after zero", async () => {
    const t = setup();
    const { host, runId } = await asked(t);
    const s = await joinAs(t, host.code, "s");
    await pass(t, ROUND_SECONDS * 1000 + 1000);
    await t.mutation(check.submit, { ...s, runId, text: "Just in time", sureness: null });
    await pass(t, 3000);
    expect(await phase(t, host)).toBe("answered");
    await expect(t.mutation(check.submit, { ...s, runId, text: "Too late", sureness: null })).rejects.toThrow("wrong-phase");
    expect((await run(t, host)).answers.map((a) => a.text)).toEqual(["Just in time"]);
  });

  it("ignores the old end time after the host adds 30 seconds", async () => {
    const t = setup();
    const { host } = await asked(t);
    await t.mutation(check.setClock, { ...host, change: "add30" });
    await pass(t, ROUND_SECONDS * 1000 + 5000);
    expect(await phase(t, host)).toBe("answering");
    await pass(t, 30_000);
    expect(await phase(t, host)).toBe("answered");
  });

  it("can stop early, then open again", async () => {
    const t = setup();
    const { host } = await asked(t);
    await t.mutation(check.setClock, { ...host, change: "stop" });
    await pass(t, 3000);
    expect(await phase(t, host)).toBe("answered");
    await t.mutation(check.setClock, { ...host, change: "add30" });
    expect(await phase(t, host)).toBe("answering");
  });

  it("closes quietly when the host has moved to another activity", async () => {
    const t = setup();
    const { host } = await asked(t);
    await t.mutation(api.rooms.showActivity, { ...host, activity: "be-the-model" });
    await pass(t, ROUND_SECONDS * 1000 + 3000);
    expect((await t.query(api.rooms.view, { code: host.code }))!.activity).toBe("be-the-model");
  });
});

describe("the projector", () => {
  it("shows no answers until the host puts them there, and only what they picked", async () => {
    const t = setup();
    const { host, runId, students } = await asked(t, ["zebra answer", "quokka answer"]);
    const seen = async () => JSON.stringify([await t.query(check.screen, { code: host.code }), await t.query(check.phone, students[1]!)]);
    expect(await seen()).not.toContain("zebra");
    await t.mutation(check.project, { ...host, runId, projector: { show: "answers", answers: ["zebra answer"] } });
    const screen = JSON.stringify(await t.query(check.screen, { code: host.code }));
    expect(screen).toContain("zebra");
    expect(screen).not.toContain("quokka");
    await t.mutation(check.project, { ...host, runId, projector: null });
    expect(await seen()).not.toContain("zebra");
  });
});

describe("sorting", () => {
  function service(reply: (numbers: number) => unknown, status = 200) {
    process.env.GROUPING_BASE_URL = "http://model.test/v1";
    process.env.GROUPING_MODEL = "test";
    const calls: { url: string; body: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: string; headers: Record<string, string> }) => {
      calls.push({ url, body: init.body, headers: init.headers });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply(calls.length)) } }] }), { status });
    });
    return calls;
  }
  async function sort(t: T, host: { code: string; hostKey: string }, runId: Awaited<ReturnType<typeof asked>>["runId"]) {
    await t.mutation(check.group, { ...host, runId });
    await pass(t, 10);
  }

  it("sends only the question, the notes and the answers", async () => {
    const calls = service(() => ({ groups: [{ kind: "sound", label: "It all counts", answers: [1] }] }));
    const t = setup();
    const { host, runId } = await asked(t, ["everything counts"]);
    await sort(t, host, runId);
    expect(calls).toHaveLength(1);
    const { nickname, _id } = await t.run(async (ctx) => (await ctx.db.query("participants").first())!);
    for (const secret of [nickname, _id, host.code, host.hostKey, runId]) expect(calls[0]!.body).not.toContain(secret);
    expect(calls[0]!.body).toContain("everything counts");
    expect((await run(t, host)).groups[0]).toMatchObject({ kind: "sound", label: "It all counts" });
  });

  it("never tells a phone how its answer was sorted", async () => {
    service(() => ({ groups: [{ kind: "mistaken", label: "It ran out of room", answers: [1] }] }));
    const t = setup();
    const { host, runId, students } = await asked(t, ["no space left"]);
    const before = await t.query(check.phone, students[0]!);
    await sort(t, host, runId);
    expect((await run(t, host)).groups).toHaveLength(1);
    expect(await t.query(check.phone, students[0]!)).toEqual(before);
  });

  it("shows a changed answer as not sorted yet", async () => {
    service(() => ({ groups: [{ kind: "mistaken", label: "It ran out of room", answers: [1, 2] }] }));
    const t = setup();
    const { host, runId, students } = await asked(t, ["no space", "full"]);
    await sort(t, host, runId);
    await t.mutation(check.submit, { ...students[0]!, runId, text: "everything counts", sureness: "got" });
    const now = await run(t, host);
    expect(now.groups[0]!.answers).toHaveLength(1);
    expect(now.ungrouped).toHaveLength(1);
    expect(now.answers).toHaveLength(2);
  });

  it("keeps the last good groups when a later sort fails", async () => {
    service((n) => (n === 1 ? { groups: [{ kind: "sound", label: "It all counts", answers: [1] }] } : "nonsense"));
    const t = setup();
    const { host, runId } = await asked(t, ["everything counts"]);
    await sort(t, host, runId);
    await sort(t, host, runId);
    const now = await run(t, host);
    expect(now.grouping.status).toBe("failed");
    expect(now.groups).toHaveLength(1);
  });

  it("leaves a plain list when no service is set up", async () => {
    const t = setup();
    const { host, runId } = await asked(t, ["a", "b"]);
    await sort(t, host, runId);
    const now = await run(t, host);
    expect([now.canGroup, now.grouping.status, now.ungrouped.length]).toEqual([false, "none", 2]);
  });
});

describe("reading a model's reply", () => {
  const ids = ["a", "b", "c"];
  it("puts each answer in one group, drops made-up numbers, and leaves skipped answers out", () => {
    const reply = JSON.stringify({
      groups: [
        { kind: "mistaken", label: "Ran out of room", answers: [2, 2, 9, 0, "1"] },
        { kind: "sound", label: "All of it counts", answers: [1, 2] },
        { kind: "nonsense", label: "x", answers: [3] },
      ],
    });
    expect(readGroups(`Here you go:\n${reply}`, ids)).toEqual([
      { kind: "sound", label: "All of it counts", answers: ["a"] },
      { kind: "mistaken", label: "Ran out of room", answers: ["b"] },
    ]);
  });
  it("keeps every group when the model splits them finely", () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ kind: "mistaken", label: `Idea ${i}`, answers: [i + 1] }));
    expect(readGroups(JSON.stringify({ groups: many }), many.map((_, i) => `a${i}`))).toHaveLength(11);
  });

  it("folds small groups together on the projector without losing a count", () => {
    const rows = countRows([5, 1, 4, 1, 9, 1, 2, 1].map((count, i) => ({ label: `g${i}`, count })));
    expect(rows.map((r) => r.count)).toEqual([9, 5, 4, 2, 1, 3]);
    expect(rows.at(-1)!.label).toBe("Other answers");
  });

  it("gives up on replies that aren't groups", () => {
    for (const bad of ["", "sorry", "{}", '{"groups":[]}', '{"groups":"all"}', "{bad json}"]) expect(readGroups(bad, ids), bad).toBeNull();
  });
});

it("saves edits to a question over the one in the file, for the next room too", async () => {
  const t = setup();
  const host = await openRoom(t);
  const [first] = await t.query(check.saved, host);
  await t.mutation(check.save, { ...host, ...first!, note: "My note", lastChecked: "2027-01-08" });
  await t.mutation(api.rooms.deleteRoom, host);
  const next = await openRoom(t, "k".repeat(40));
  const saved = await t.query(check.saved, next);
  expect(saved[0]).toEqual({ ...first, note: "My note", lastChecked: "2027-01-08" });
  expect(saved.filter((q) => q.key === first!.key)).toHaveLength(1);
});
