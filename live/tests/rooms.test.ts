import { describe, expect, it } from "vitest";
import { api } from "../convex/_generated/api";
import { MAX_ROOM } from "../convex/lib/engine";
import { joinAs, openRoom, setup } from "./helpers";

const files = import.meta.glob<Record<string, unknown>>(["../convex/**/*.ts", "!../convex/convex.config.ts", "!../convex/_generated/**"], { eager: true });

type Arg = { type: string; value?: unknown; tableName?: string };
/** A value of the right shape, so a call gets past validation and reaches the permission check. */
function sampleOf(arg: Arg, ids: Record<string, string>): unknown {
  switch (arg.type) {
    case "string": return "x";
    case "number": return 1;
    case "boolean": return true;
    case "null": return null;
    case "literal": return arg.value;
    case "id": return ids[arg.tableName!];
    case "array": return [];
    case "union": return sampleOf((arg.value as Arg[])[0]!, ids);
    case "object":
      return Object.fromEntries(
        Object.entries(arg.value as Record<string, { fieldType: Arg; optional: boolean }>).map(([k, f]) => [k, sampleOf(f.fieldType, ids)]),
      );
    default: throw new Error(`No sample for ${arg.type}`);
  }
}

describe("host controls", () => {
  it("refuse anyone who only has the room code, in every host function there is", async () => {
    const t = setup();
    const { code, hostKey } = await openRoom(t);
    await joinAs(t, code, 1);
    await t.mutation(api.activities.beTheModel.start, { code, hostKey, text: "I went to", model: null });
    await t.mutation(api.activities.check.start, { code, hostKey, prompt: "Why?", note: "", watchFor: "" });
    const ids = await t.run(async (ctx) => {
      const participant = (await ctx.db.query("participants").first())!;
      return {
        modelRounds: (await ctx.db.query("modelRounds").first())!._id as string,
        checkRuns: (await ctx.db.query("checkRuns").first())!._id as string,
        questions: await ctx.db.insert("questions", { roomId: participant.roomId, participantId: participant._id, text: "?", status: "waiting", votes: 0 }) as string,
      };
    });
    const tried: string[] = [];
    for (const [path, exports] of Object.entries(files)) {
      const module = path.slice("../convex/".length, -".ts".length);
      if (module.startsWith("_generated") || module.endsWith(".config")) continue;
      for (const [name, fn] of Object.entries(exports)) {
        const f = fn as { isPublic?: boolean; isQuery?: boolean; exportArgs?: () => string };
        if (!f?.isPublic || !f.exportArgs) continue;
        const args = JSON.parse(f.exportArgs()) as Arg;
        if (!("hostKey" in (args.value as object)) || name === "create" || name === "amHost") continue;
        const call = module.split("/").reduce<never>((o, k) => o[k] as never, api as never)[name] as never;
        const given = { ...(sampleOf(args, ids) as object), code, hostKey: "wrong".repeat(10) } as never;
        const send = (f.isQuery ? t.query : t.mutation) as unknown as (fn: never, args: never) => Promise<unknown>;
        await expect(send(call, given), `${module}.${name}`).rejects.toThrow("not-host");
        tried.push(name);
      }
    }
    expect(tried.length).toBeGreaterThan(20);
  });

  it("need the passcode to open a room, and stay shut when none is set", async () => {
    const t = setup();
    const hostKey = "h".repeat(40);
    await expect(t.mutation(api.rooms.create, { hostKey, passcode: "wrong" })).rejects.toThrow("bad-passcode");
    for (const weak of [undefined, "", "short"]) {
      if (weak === undefined) delete process.env.TEACHER_PASSCODE;
      else process.env.TEACHER_PASSCODE = weak;
      await expect(t.mutation(api.rooms.create, { hostKey, passcode: weak ?? "" })).rejects.toThrow("bad-passcode");
    }
  });
});

it("stops taking new people when the room is full, but lets everyone already in come back", async () => {
  const t = setup();
  const { code } = await openRoom(t);
  const first = await joinAs(t, code, 0);
  await t.run(async (ctx) => {
    const room = (await ctx.db.query("rooms").first())!;
    for (let i = 1; i < MAX_ROOM; i++) await ctx.db.insert("participants", { roomId: room._id, tokenHash: `t${i}`, nickname: `n${i}` });
  });
  await expect(joinAs(t, code, "extra")).rejects.toThrow("room-full");
  await t.mutation(api.rooms.join, first);
});

describe("questions and I'm lost", () => {
  const back = api.backchannel;

  it("hide a new question from other students until the host allows it", async () => {
    const t = setup();
    const host = await openRoom(t);
    const [a, b] = [await joinAs(t, host.code, "a"), await joinAs(t, host.code, "b")];
    await t.mutation(back.ask, { ...a, text: "What is a token?" });
    expect((await t.query(back.phone, b)).questions).toEqual([]);
    expect((await t.query(back.phone, a)).onlyMine).toHaveLength(1);
    const { waiting } = await t.query(back.host, host);
    await expect(t.mutation(back.vote, { ...b, questionId: waiting[0]!.id, on: true })).resolves.toBeNull();
    expect((await t.query(back.host, host)).waiting[0]!.votes).toBe(0);

    await t.mutation(back.setStatus, { ...host, questionId: waiting[0]!.id, status: "open" });
    expect((await t.query(back.phone, b)).questions[0]!.text).toBe("What is a token?");
  });

  it("give one vote each, not to yourself, and rank by votes", async () => {
    const t = setup();
    const host = await openRoom(t);
    await t.mutation(back.setAutoAllow, { ...host, on: true });
    const [a, b, c] = [await joinAs(t, host.code, "a"), await joinAs(t, host.code, "b"), await joinAs(t, host.code, "c")];
    await t.mutation(back.ask, { ...a, text: "First" });
    await t.mutation(back.ask, { ...a, text: "Second" });
    const second = (await t.query(back.host, host)).open.find((q) => q.text === "Second")!;
    for (const s of [b, b, c]) await t.mutation(back.vote, { ...s, questionId: second.id, on: true });
    await expect(t.mutation(back.vote, { ...a, questionId: second.id, on: true })).rejects.toThrow("yours");
    expect((await t.query(back.host, host)).open.map((q) => [q.text, q.votes])).toEqual([["Second", 2], ["First", 0]]);
    await t.mutation(back.vote, { ...b, questionId: second.id, on: false });
    expect((await t.query(back.phone, c)).questions[0]).toMatchObject({ text: "Second", votes: 1, voted: true });
    // A vote belongs to one phone. The other students see the total and nothing about who.
    expect(JSON.stringify(await t.query(back.phone, c))).not.toContain("participantId");
  });

  it("keep a question hidden when the host marks it answered without ever showing it", async () => {
    const t = setup();
    const host = await openRoom(t);
    const [a, b] = [await joinAs(t, host.code, "a"), await joinAs(t, host.code, "b")];
    await t.mutation(back.ask, { ...a, text: "Hidden" });
    const id = (await t.query(back.host, host)).waiting[0]!.id;
    await t.mutation(back.setStatus, { ...host, questionId: id, status: "answered" });
    expect((await t.query(back.phone, b)).questions).toEqual([]);
    await t.mutation(back.setStatus, { ...host, questionId: id, status: "answered" });
    expect((await t.query(back.phone, b)).questions).toEqual([]);
    await t.mutation(back.setStatus, { ...host, questionId: id, status: "open" });
    await t.mutation(back.setStatus, { ...host, questionId: id, status: "answered" });
    expect((await t.query(back.phone, b)).questions).toHaveLength(1);
  });

  it("stop one phone from flooding the list, even when questions show right away", async () => {
    const t = setup();
    const host = await openRoom(t);
    const [a, b] = [await joinAs(t, host.code, "a"), await joinAs(t, host.code, "b")];
    await t.mutation(back.ask, { ...a, text: "Q0" });
    await t.mutation(back.setAutoAllow, { ...host, on: true });
    for (let i = 1; i < 5; i++) await t.mutation(back.ask, { ...a, text: `Q${i}` });
    await expect(t.mutation(back.ask, { ...a, text: "Q5" })).rejects.toThrow("waiting");
    await t.mutation(back.ask, { ...b, text: "Mine" });
    const { open } = await t.query(back.host, host);
    await t.mutation(back.setStatus, { ...host, questionId: open.find((q) => q.text === "Q0")!.id, status: "answered" });
    await t.mutation(back.ask, { ...a, text: "Q5" });
  });

  it("look the same to the student whether a question is waiting or kept private", async () => {
    const t = setup();
    const host = await openRoom(t);
    const a = await joinAs(t, host.code, "a");
    await t.mutation(back.ask, { ...a, text: "Is this silly?" });
    const before = await t.query(back.phone, a);
    const { waiting } = await t.query(back.host, host);
    await t.mutation(back.setStatus, { ...host, questionId: waiting[0]!.id, status: "private" });
    expect(await t.query(back.phone, a)).toEqual(before);
  });

  it("count each lost student once and let them take it back", async () => {
    const t = setup();
    const host = await openRoom(t);
    const a = await joinAs(t, host.code, "a");
    await t.mutation(back.setLost, { ...a, lost: true });
    await t.mutation(back.setLost, { ...a, lost: true });
    expect((await t.query(back.host, host)).lost).toBe(1);
    await t.mutation(back.setLost, { ...a, lost: false });
    expect((await t.query(back.host, host)).lost).toBe(0);
    await t.mutation(back.setLost, { ...a, lost: true });
    await t.mutation(back.clearLost, host);
    expect((await t.query(back.phone, a)).lost).toBe(false);
  });
});
