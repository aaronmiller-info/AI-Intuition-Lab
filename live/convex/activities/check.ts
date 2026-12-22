import { v, type Infer } from "convex/values";
import { CHECKS } from "../../content/public";
import { WATCH_FOR } from "../../content/host-notes";
import { GRACE_MS, MAX_ANSWER, readGroups, ROUND_SECONDS } from "../../shared/check";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import {
  env,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import { askForGroups } from "../grouping/adapter";
import {
  fail,
  findRoom,
  MAX_ROOM,
  movePhase,
  phaseOf,
  requireHost,
  requireParticipant,
  requirePhase,
} from "../lib/engine";
import { hostArgs, studentArgs } from "../rooms";
import { check, vGroup, vProjector, vSureness } from "./check.tables";

const MAX_PROMPT = 400;
const MAX_NOTE = 1500;
/** A pass that hasn't come back by now never will. */
const PASS_LOST_MS = 60_000;
/** Keeps one question from ever costing more than a few cents. */
const MAX_PASSES = 20;

type Ctx = QueryCtx | MutationCtx;
type Run = Doc<"checkRuns">;

async function latestRun(ctx: Ctx, room: Doc<"rooms">): Promise<Run | null> {
  return await ctx.db
    .query("checkRuns")
    .withIndex("by_room_and_number", (q) => q.eq("roomId", room._id))
    .order("desc")
    .first();
}

async function requireRun(ctx: Ctx, room: Doc<"rooms">): Promise<Run> {
  return (await latestRun(ctx, room)) ?? fail("wrong-phase", "Ask a question first.");
}

async function answersTo(ctx: Ctx, run: Run) {
  return await ctx.db
    .query("checkAnswers")
    .withIndex("by_room_and_run_and_participant", (q) => q.eq("roomId", run.roomId).eq("runId", run._id))
    .take(MAX_ROOM);
}

async function answerOf(ctx: Ctx, run: Run, participantId: Id<"participants">) {
  return await ctx.db
    .query("checkAnswers")
    .withIndex("by_room_and_run_and_participant", (q) =>
      q.eq("roomId", run.roomId).eq("runId", run._id).eq("participantId", participantId),
    )
    .unique();
}

// ─── Saved questions ────────────────────────────────────────────────────────

/** The questions in content/, with the teacher's edits on top, then the teacher's own. */
export const saved = query({
  args: hostArgs,
  handler: async (ctx, args) => {
    await requireHost(ctx, args);
    const edits = await ctx.db.query("savedChecks").take(200);
    const byKey = new Map(edits.map(({ key, prompt, note, watchFor, lastChecked }) => [key, { key, prompt, note, watchFor, lastChecked }]));
    const fromFile = CHECKS.map((c) => {
      const edited = byKey.get(c.key);
      byKey.delete(c.key);
      return edited ?? { ...c, watchFor: WATCH_FOR[c.key] ?? "" };
    });
    return [...fromFile, ...byKey.values()];
  },
});

function clean(text: string, max: number): string {
  const t = text.trim();
  if (t.length > max) fail("bad-input", `Keep it under ${max} characters.`);
  return t;
}

export const save = mutation({
  args: {
    ...hostArgs,
    key: v.union(v.string(), v.null()),
    prompt: v.string(),
    note: v.string(),
    watchFor: v.string(),
    lastChecked: v.union(v.string(), v.null()),
  },
  handler: async (ctx, { key, code, hostKey, ...fields }) => {
    await requireHost(ctx, { code, hostKey });
    const doc = {
      key: key ?? crypto.randomUUID(),
      prompt: clean(fields.prompt, MAX_PROMPT) || fail("bad-input", "Type a question."),
      note: clean(fields.note, MAX_NOTE),
      watchFor: clean(fields.watchFor, MAX_NOTE),
      lastChecked: fields.lastChecked,
    };
    const existing = await ctx.db.query("savedChecks").withIndex("by_key", (q) => q.eq("key", doc.key)).unique();
    if (existing) await ctx.db.patch("savedChecks", existing._id, doc);
    else await ctx.db.insert("savedChecks", doc);
  },
});

// ─── Asking ─────────────────────────────────────────────────────────────────

async function begin(
  ctx: MutationCtx,
  room: Doc<"rooms">,
  question: Pick<Run, "prompt" | "note" | "watchFor">,
  before: Id<"checkRuns"> | null,
) {
  const last = await latestRun(ctx, room);
  const endsAt = Date.now() + ROUND_SECONDS * 1000;
  const runId = await ctx.db.insert("checkRuns", {
    roomId: room._id,
    number: (last?.number ?? 0) + 1,
    prompt: question.prompt,
    note: question.note,
    watchFor: question.watchFor,
    endsAt,
    before,
    groups: [],
    grouping: { status: "none", pass: 0, startedAt: 0 },
    projector: null,
  });
  await movePhase(ctx, room, check, "answering");
  await closeLater(ctx, runId, endsAt);
}

async function closeLater(ctx: MutationCtx, runId: Id<"checkRuns">, endsAt: number) {
  await ctx.scheduler.runAt(endsAt + GRACE_MS, internal.activities.check.close, { runId, endsAt });
}

export const start = mutation({
  args: { ...hostArgs, prompt: v.string(), note: v.string(), watchFor: v.string() },
  handler: async (ctx, { prompt, note, watchFor, ...host }) => {
    const room = await requireHost(ctx, host);
    const question = {
      prompt: clean(prompt, MAX_PROMPT) || fail("bad-input", "Type a question."),
      note: clean(note, MAX_NOTE),
      watchFor: clean(watchFor, MAX_NOTE),
    };
    await begin(ctx, room, question, null);
  },
});

/** Optional: the same question once more, so the two rounds can be compared. */
export const askAgain = mutation({
  args: hostArgs,
  handler: async (ctx, host) => {
    const room = await requireHost(ctx, host);
    requirePhase(room, check, "answered");
    const run = await requireRun(ctx, room);
    await begin(ctx, room, run, run._id);
  },
});

/** Closes a round when its clock has run out, unless the host changed the clock since. */
export const close = internalMutation({
  args: { runId: v.id("checkRuns"), endsAt: v.number() },
  handler: async (ctx, { runId, endsAt }) => {
    const run = await ctx.db.get("checkRuns", runId);
    const room = run && (await ctx.db.get("rooms", run.roomId));
    if (!run || !room || run.endsAt !== endsAt || phaseOf(room, check) !== "answering") return;
    if ((await latestRun(ctx, room))?._id !== runId) return;
    // The host may be showing something else by now, so only this activity's phase changes.
    await ctx.db.patch("rooms", room._id, { phases: { ...room.phases, [check.id]: "answered" } });
  },
});

/** Adds time, or stops the clock now. After the round has closed, adding time opens it again. */
export const setClock = mutation({
  args: { ...hostArgs, change: v.union(v.literal("add30"), v.literal("stop")) },
  handler: async (ctx, { change, ...host }) => {
    const room = await requireHost(ctx, host);
    requirePhase(room, check, "answering", "answered");
    const run = await requireRun(ctx, room);
    const now = Date.now();
    if (change === "stop" && run.endsAt <= now) return;
    const endsAt = change === "stop" ? now : Math.max(run.endsAt, now) + 30_000;
    await ctx.db.patch("checkRuns", run._id, { endsAt });
    if (change === "add30") await movePhase(ctx, room, check, "answering");
    await closeLater(ctx, run._id, endsAt);
  },
});

export const done = mutation({
  args: hostArgs,
  handler: async (ctx, host) => {
    await movePhase(ctx, await requireHost(ctx, host), check, "choosing");
  },
});

/** Lets the teacher add a note to a question typed on the spot. The next pass uses it. */
export const setNote = mutation({
  args: { ...hostArgs, note: v.string() },
  handler: async (ctx, { note, ...host }) => {
    const run = await requireRun(ctx, await requireHost(ctx, host));
    await ctx.db.patch("checkRuns", run._id, {
      note: clean(note, MAX_NOTE),
      groups: [],
      grouping: { status: "none", pass: run.grouping.pass, startedAt: 0 },
    });
  },
});

// ─── Students ───────────────────────────────────────────────────────────────

export const submit = mutation({
  args: { ...studentArgs, runId: v.id("checkRuns"), text: v.string(), sureness: v.union(vSureness, v.null()) },
  handler: async (ctx, { runId, text, sureness, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const answer = text.trim().slice(0, MAX_ANSWER);
    if (!answer) fail("bad-input", "Type an answer.");
    requirePhase(room, check, "answering");
    const run = await requireRun(ctx, room);
    if (run._id !== runId) fail("wrong-phase", "That question is over.");
    const mine = await answerOf(ctx, run, participant._id);
    if (mine?.text === answer) {
      if (mine.sureness !== sureness) await ctx.db.patch("checkAnswers", mine._id, { sureness });
      return;
    }
    // A changed answer gets a new id, so it shows as not grouped until the next pass.
    if (mine) await ctx.db.delete("checkAnswers", mine._id);
    await ctx.db.insert("checkAnswers", { roomId: room._id, runId, participantId: participant._id, text: answer, sureness });
  },
});

/** One phone's view. It never says how an answer was grouped. */
export const phone = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room, participant } = await requireParticipant(ctx, args);
    const run = await latestRun(ctx, room);
    if (!run) return null;
    const mine = await answerOf(ctx, run, participant._id);
    return {
      phase: phaseOf(room, check),
      runId: run._id,
      prompt: run.prompt,
      endsAt: run.endsAt,
      again: run.before !== null,
      mine: mine && { text: mine.text, sureness: mine.sureness },
    };
  },
});

/** Readable with the room code, so it holds only what the host chose to show. */
export const screen = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await findRoom(ctx, code);
    const run = room && (await latestRun(ctx, room));
    if (!room || !run) return null;
    return {
      phase: phaseOf(room, check),
      prompt: run.prompt,
      endsAt: run.endsAt,
      again: run.before !== null,
      answered: (await answersTo(ctx, run)).length,
      projector: run.projector,
    };
  },
});

// ─── Host ───────────────────────────────────────────────────────────────────

/** Drops answers that were changed since the pass, then lists the ones no group has. */
function sortOut(run: Run, answers: Doc<"checkAnswers">[]) {
  const live = new Set(answers.map((a) => a._id));
  const groups = run.groups
    .map((g) => ({ ...g, answers: g.answers.filter((id) => live.has(id)) }))
    .filter((g) => g.answers.length);
  const grouped = new Set(groups.flatMap((g) => g.answers));
  return { groups, ungrouped: answers.filter((a) => !grouped.has(a._id)).map((a) => a._id) };
}

export const host = query({
  args: hostArgs,
  handler: async (ctx, args) => {
    const room = await requireHost(ctx, args);
    const run = await latestRun(ctx, room);
    const phase = phaseOf(room, check);
    if (!run || phase === "choosing") return { phase, run: null };
    const answers = await answersTo(ctx, run);
    const before = run.before && (await ctx.db.get("checkRuns", run.before));
    const beforeAnswers = before && (await answersTo(ctx, before));
    return {
      phase,
      run: {
        id: run._id,
        prompt: run.prompt,
        note: run.note,
        endsAt: run.endsAt,
        projector: run.projector,
        canGroup: groupingService() !== null,
        grouping: run.grouping,
        ...sortOut(run, answers),
        answers: answers.map(({ _id, text, sureness }) => ({ id: _id, text, sureness })),
        before: before && beforeAnswers && {
          answered: beforeAnswers.length,
          groups: sortOut(before, beforeAnswers).groups.map((g) => ({ kind: g.kind, label: g.label, count: g.answers.length })),
          got: beforeAnswers.filter((a) => a.sureness === "got").length,
        },
      },
    };
  },
});

/** Puts one thing on the projector, or clears it. Nothing gets there any other way. */
export const project = mutation({
  args: { ...hostArgs, runId: v.id("checkRuns"), projector: v.union(vProjector, v.null()) },
  handler: async (ctx, { runId, projector, ...host }) => {
    const room = await requireHost(ctx, host);
    const run = await requireRun(ctx, room);
    if (run._id !== runId) fail("wrong-phase", "That question is over.");
    await ctx.db.patch("checkRuns", run._id, { projector });
  },
});

// ─── Grouping ───────────────────────────────────────────────────────────────

function groupingService() {
  if (!env.GROUPING_BASE_URL || !env.GROUPING_MODEL) return null;
  return { baseUrl: env.GROUPING_BASE_URL, model: env.GROUPING_MODEL, apiKey: env.GROUPING_API_KEY };
}

/** The host's page asks for a pass as answers arrive. At most one runs at a time. */
export const group = mutation({
  args: { ...hostArgs, runId: v.id("checkRuns") },
  handler: async (ctx, { runId, ...host }) => {
    const room = await requireHost(ctx, host);
    const run = await requireRun(ctx, room);
    if (run._id !== runId || !groupingService()) return;
    const { status, pass, startedAt } = run.grouping;
    if (status === "running" && Date.now() - startedAt < PASS_LOST_MS) return;
    if (pass >= MAX_PASSES) return;
    const next = { status: "running" as const, pass: pass + 1, startedAt: Date.now() };
    await ctx.db.patch("checkRuns", runId, { grouping: next });
    await ctx.scheduler.runAfter(0, internal.activities.check.runPass, { runId, pass: next.pass });
  },
});

export const passInput = internalQuery({
  args: { runId: v.id("checkRuns") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get("checkRuns", runId);
    if (!run) return null;
    const answers = await answersTo(ctx, run);
    const before = run.before && (await ctx.db.get("checkRuns", run.before));
    const labels = [...run.groups, ...(before?.groups ?? [])].map((g) => g.label);
    return {
      ids: answers.map((a) => a._id),
      input: {
        prompt: run.prompt,
        note: run.note,
        watchFor: run.watchFor,
        answers: answers.map((a) => a.text),
        earlierLabels: [...new Set(labels)],
      },
    };
  },
});

export const runPass = internalAction({
  args: { runId: v.id("checkRuns"), pass: v.number() },
  handler: async (ctx, { runId, pass }) => {
    const service = groupingService();
    const job: { ids: Id<"checkAnswers">[]; input: Parameters<typeof askForGroups>[1] } | null =
      await ctx.runQuery(internal.activities.check.passInput, { runId });
    if (!service || !job) return;
    let groups: Infer<typeof vGroup>[] | null = null;
    try {
      if (job.ids.length) groups = readGroups(await askForGroups(service, job.input), job.ids);
    } catch (error) {
      console.error("Grouping failed:", error instanceof Error ? error.message : "unknown error");
    }
    await ctx.runMutation(internal.activities.check.finishPass, { runId, pass, groups });
  },
});

/** Saves a pass. If it failed, the groups from the last good pass stay. */
export const finishPass = internalMutation({
  args: { runId: v.id("checkRuns"), pass: v.number(), groups: v.union(v.array(vGroup), v.null()) },
  handler: async (ctx, { runId, pass, groups }) => {
    const run = await ctx.db.get("checkRuns", runId);
    if (!run || run.grouping.pass !== pass || run.grouping.status !== "running") return;
    await ctx.db.patch("checkRuns", runId, {
      grouping: { ...run.grouping, status: groups ? "done" : "failed" },
      ...(groups && { groups }),
    });
  },
});
