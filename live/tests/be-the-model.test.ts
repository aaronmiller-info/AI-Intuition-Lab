import { describe, expect, it } from "vitest";
import { api, components } from "../convex/_generated/api";
import { ROOM_TABLES } from "../convex/activities/registry";
import schema from "../convex/schema";
import { joinAs, openRoom, setup, type T } from "./helpers";

const btm = api.activities.beTheModel;
const model = { model: "test", source: "stored" as const, tokens: [{ text: " bed", p: 0.6 }], rest: 0.4 };

/** Read from the schema, so a new table can't be forgotten when a room is deleted. */
const roomTables = (Object.keys(schema.tables) as (keyof typeof schema.tables)[]).filter(
  (name) => "roomId" in (schema.tables[name].validator as { fields: object }).fields,
);

async function startRound(t: T) {
  const host = await openRoom(t);
  await t.mutation(btm.start, { ...host, text: "I went to", model });
  const { round } = await t.query(btm.host, host);
  return { host, roundId: round!.id };
}

describe("room engine", () => {
  it("brings the same phone back as the same person", async () => {
    const t = setup();
    const { code } = await openRoom(t);
    const student = await joinAs(t, code, 1);
    const first = await t.query(api.rooms.me, student);
    expect(await t.mutation(api.rooms.join, student)).toEqual(first);
    expect(await t.run((ctx) => ctx.db.query("participants").collect())).toHaveLength(1);
  });

  it("refuses every host function to someone with only the room code", async () => {
    const t = setup();
    const { host, roundId } = await startRound(t);
    const fake = { code: host.code, hostKey: "x".repeat(40) };
    const student = await joinAs(t, host.code, 1);
    const attempts = [fake, { code: host.code, hostKey: student.token }].flatMap((h) => [
      () => t.query(btm.host, h),
      () => t.mutation(btm.start, { ...h, text: "x", model: null }),
      () => t.mutation(btm.step, { ...h, to: "closed" }),
      () => t.mutation(btm.setModel, { ...h, roundId, model }),
      () => t.mutation(btm.setHidden, { ...h, norm: "a", hidden: true }),
      () => t.mutation(btm.setTemperature, { ...h, temperature: 1 }),
      () => t.mutation(btm.draw, h),
      () => t.mutation(btm.nextRound, h),
      () => t.mutation(api.rooms.showActivity, { ...h, activity: null }),
      () => t.mutation(api.rooms.deleteRoom, h),
    ]);
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow("not-host");
  });

  it("needs a passcode anywhere but this computer", async () => {
    const t = setup();
    process.env.CONVEX_CLOUD_URL = "https://example.convex.cloud";
    await expect(openRoom(t)).rejects.toThrow("bad-passcode");
  });

  it("deletes everything the room stored", async () => {
    const t = setup();
    const { host, roundId } = await startRound(t);
    const student = await joinAs(t, host.code, 1);
    await t.mutation(api.rooms.heartbeat, { ...student, sessionId: "s1" });
    await t.mutation(btm.submit, { ...student, roundId, word: "bed" });
    const roomId = await t.run(async (ctx) => (await ctx.db.query("rooms").first())!._id);
    await t.mutation(api.rooms.deleteRoom, host);
    for (const table of ["rooms", ...roomTables] as const) {
      expect(await t.run((ctx) => ctx.db.query(table).collect()), table).toEqual([]);
    }
    expect(await t.query(components.presence.public.listRoom, { roomId })).toEqual([]);
    await expect(t.mutation(btm.submit, { ...student, roundId, word: "bed" })).rejects.toThrow("no-room");
  });
});

it("knows about every table that belongs to a room", () => {
  expect(Object.keys(ROOM_TABLES).sort()).toEqual([...roomTables].sort());
});

describe("be the model", () => {
  it("shows no words to the projector or other phones before the reveal", async () => {
    const t = setup();
    const { host, roundId } = await startRound(t);
    const a = await joinAs(t, host.code, "a");
    const b = await joinAs(t, host.code, "b");
    await t.mutation(btm.submit, { ...a, roundId, word: "zebra" });
    for (const to of [null, "closed"] as const) {
      if (to) await t.mutation(btm.step, { ...host, to });
      const seen = JSON.stringify([
        await t.query(btm.screen, { code: host.code }),
        await t.query(btm.phone, b),
      ]);
      expect(seen).not.toContain("zebra");
      expect(seen).not.toContain("0.6");
    }
    expect((await t.query(btm.screen, { code: host.code }))!.answered).toBe(1);
  });

  it("lets a student change an answer without counting twice, until answers close", async () => {
    const t = setup();
    const { host, roundId } = await startRound(t);
    const a = await joinAs(t, host.code, "a");
    await t.mutation(btm.submit, { ...a, roundId, word: "bed" });
    await t.mutation(btm.submit, { ...a, roundId, word: "sleep" });
    expect((await t.query(btm.host, host)).round!.all).toMatchObject([{ norm: "sleep", count: 1 }]);
    await t.mutation(btm.step, { ...host, to: "closed" });
    await expect(t.mutation(btm.submit, { ...a, roundId, word: "bed" })).rejects.toThrow("wrong-phase");
  });

  it("keeps a hidden word off the projector and out of the draw", async () => {
    const t = setup();
    const { host, roundId } = await startRound(t);
    for (const [who, word] of [["a", "rude"], ["b", "Rude"], ["c", "bed"]] as const) {
      await t.mutation(btm.submit, { ...(await joinAs(t, host.code, who)), roundId, word });
    }
    await t.mutation(btm.setHidden, { ...host, norm: "rude", hidden: true });
    await t.mutation(btm.step, { ...host, to: "closed" });
    await t.mutation(btm.step, { ...host, to: "revealed" });
    const screen = await t.query(btm.screen, { code: host.code });
    expect(JSON.stringify(screen).toLowerCase()).not.toContain("rude");
    expect(screen!.revealed!.shares).toMatchObject([{ norm: "bed", p: 1 }]);
    for (let i = 0; i < 10; i++) expect(await t.mutation(btm.draw, host)).toBe("bed");
  });

  it("grows the sentence with the drawn word and drops the old model result", async () => {
    const t = setup();
    const { host, roundId } = await startRound(t);
    const a = await joinAs(t, host.code, "a");
    await t.mutation(btm.submit, { ...a, roundId, word: "bed" });
    await t.mutation(btm.step, { ...host, to: "closed" });
    await t.mutation(btm.step, { ...host, to: "revealed" });
    await t.mutation(btm.draw, host);
    await t.mutation(btm.nextRound, host);
    const { round, phase } = await t.query(btm.host, host);
    expect(phase).toBe("answering");
    expect(round).toMatchObject({ text: "I went to bed", model: null, answered: 0 });
    await expect(t.mutation(btm.submit, { ...a, roundId, word: "late" })).rejects.toThrow("wrong-phase");
  });
});

describe("private match score", () => {
  const live = { model: "test", source: "live" as const, tokens: [{ text: " work", p: 0.4 }, { text: " school", p: 0.2 }], rest: 0.4 };

  async function play(students: number) {
    const t = setup();
    const host = await openRoom(t);
    const all = [];
    for (let i = 0; i < students; i++) all.push(await joinAs(t, host.code, i));
    for (const pick of ["school", "work"]) {
      await t.mutation(btm.start, { ...host, text: `I was late for ${pick}`, model: live });
      const roundId = (await t.query(btm.host, host)).round!.id;
      for (const s of all) await t.mutation(btm.submit, { ...s, roundId, word: pick });
      expect((await t.query(btm.phone, all[0]!))!.match).toBeNull();
      await t.mutation(btm.step, { ...host, to: "closed" });
      await t.mutation(btm.step, { ...host, to: "revealed" });
    }
    return { t, host, all };
  }

  it("shows a student their score and their change, only after the reveal", async () => {
    const { t, all } = await play(1);
    expect((await t.query(btm.phone, all[0]!))!.match).toEqual({ score: 100, last: 50 });
  });

  it("compares with the room only when at least 8 have a score", async () => {
    const few = await play(7);
    expect(await few.t.query(btm.middle, few.all[0]!)).toBeNull();
    expect((await few.t.query(btm.host, few.host)).round!.matchSpread).toBeNull();
    const enough = await play(8);
    expect(await enough.t.query(btm.middle, enough.all[0]!)).toBe(100);
  });
});
