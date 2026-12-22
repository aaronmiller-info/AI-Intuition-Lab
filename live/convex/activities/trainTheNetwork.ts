import { v } from "convex/values";
import { TRAINING } from "../../content/emails";
import { blend, clampWeight, countRight, deal, howWrong, newEmailScore, RACE_SECONDS, START, WEIGHTS } from "../../shared/network";
import { spread } from "../../shared/score";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { fail, findRoom, MAX_ROOM, movePhase, phaseOf, requireHost, requireParticipant, requirePhase } from "../lib/engine";
import { hostArgs, onlineIds, studentArgs } from "../rooms";
import { trainTheNetwork as net } from "./trainTheNetwork.tables";

type Ctx = QueryCtx | MutationCtx;
type Run = Doc<"netRuns">;
type Seat = Doc<"netSeats">;

const TICK_MS = 1000;
/** Time after zero for the last slider moves to arrive. */
const SETTLE_MS = 700;

async function latestRun(ctx: Ctx, room: Doc<"rooms">) {
  return await ctx.db.query("netRuns").withIndex("by_room_and_number", (q) => q.eq("roomId", room._id)).order("desc").first();
}

async function seatsOf(ctx: Ctx, run: Run, team?: number) {
  return await ctx.db
    .query("netSeats")
    .withIndex("by_room_and_run_and_team_and_weight", (q) => {
      const all = q.eq("roomId", run.roomId).eq("runId", run._id);
      return team === undefined ? all : all.eq("team", team);
    })
    .take(MAX_ROOM * WEIGHTS);
}

/** Only the people on one clue, so moves on other clues can't collide with this read. */
async function seatsOnClue(ctx: Ctx, run: Run, { team, weight }: Pick<Seat, "team" | "weight">) {
  return await ctx.db
    .query("netSeats")
    .withIndex("by_room_and_run_and_team_and_weight", (q) => q.eq("roomId", run.roomId).eq("runId", run._id).eq("team", team).eq("weight", weight))
    .take(MAX_ROOM);
}

async function mySeats(ctx: Ctx, run: Run, participantId: Id<"participants">) {
  return await ctx.db
    .query("netSeats")
    .withIndex("by_run_and_participant", (q) => q.eq("runId", run._id).eq("participantId", participantId))
    .take(WEIGHTS);
}

const weightsFrom = (seats: Seat[]) => blend(seats.filter((s) => s.active));
const teamWeights = (run: Run, seats: Seat[]) =>
  Array.from({ length: run.teams }, (_, team) => weightsFrom(seats.filter((s) => s.team === team)));

/** Clues that nobody still here is moving. */
function unattended(seats: Seat[], online: Set<string>): number[] {
  return START.map((_, i) => i).filter((i) => !seats.some((s) => s.weight === i && s.active && online.has(s.participantId)));
}

// ─── Host ───────────────────────────────────────────────────────────────────

export const go = mutation({
  args: { ...hostArgs, to: v.union(v.literal("ready"), v.literal("alone"), v.literal("machine"), v.literal("fresh")) },
  handler: async (ctx, { to, ...host }) => {
    await movePhase(ctx, await requireHost(ctx, host), net, to);
  },
});

/** Puts everyone who is here on a random team, all starting from the same bad weights. */
export const race = mutation({
  args: { ...hostArgs, seconds: v.number() },
  handler: async (ctx, { seconds, ...host }) => {
    const room = await requireHost(ctx, host);
    if (!RACE_SECONDS.includes(seconds)) fail("bad-input", "Pick one of the round lengths.");
    const people = [...(await onlineIds(ctx, room))] as Id<"participants">[];
    if (!people.length) fail("bad-input", "Nobody has joined yet.");
    for (let i = people.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [people[i], people[j]] = [people[j]!, people[i]!];
    }
    await movePhase(ctx, room, net, "race");
    const seats = deal(people);
    const startedAt = Date.now();
    const endsAt = startedAt + seconds * 1000;
    const teams = Math.max(...seats.map((s) => s.team)) + 1;
    const runId = await ctx.db.insert("netRuns", {
      roomId: room._id,
      number: ((await latestRun(ctx, room))?.number ?? 0) + 1,
      startedAt,
      endsAt,
      teams,
      finals: null,
    });
    for (const { person, team, weight } of seats) {
      await ctx.db.insert("netSeats", { roomId: room._id, runId, team, weight, participantId: person, value: START[weight]!, active: true });
    }
    await ctx.db.insert("netHistory", { roomId: room._id, runId, points: [{ at: 0, errors: Array<number>(teams).fill(howWrong(START)) }] });
    await ctx.scheduler.runAfter(TICK_MS, internal.activities.trainTheNetwork.tick, { runId });
  },
});

export const stop = mutation({
  args: hostArgs,
  handler: async (ctx, host) => {
    const room = await requireHost(ctx, host);
    requirePhase(room, net, "race");
    const run = (await latestRun(ctx, room))!;
    const now = Date.now();
    if (run.endsAt > now) await ctx.db.patch("netRuns", run._id, { endsAt: now });
  },
});

/**
 * Runs once a second. It leaves reading the sliders to `sample`, because a
 * mutation that reads every slider would keep colliding with people moving them.
 */
export const tick = internalMutation({
  args: { runId: v.id("netRuns") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get("netRuns", runId);
    const room = run && (await ctx.db.get("rooms", run.roomId));
    if (!run || !room || run.finals) return;
    const now = Date.now();
    const closes = run.endsAt + SETTLE_MS;
    if (now < closes) {
      if (now < run.endsAt) await ctx.scheduler.runAfter(0, internal.activities.trainTheNetwork.sample, { runId });
      await ctx.scheduler.runAt(Math.min(now + TICK_MS, closes), internal.activities.trainTheNetwork.tick, { runId });
      return;
    }
    const finals = teamWeights(run, await seatsOf(ctx, run));
    await ctx.db.patch("netRuns", runId, { finals });
    await addPoint(ctx, run, run.endsAt - run.startedAt, finals.map((w) => howWrong(w)));
    // The host may be showing something else by now, so only this activity's phase changes.
    await ctx.db.patch("rooms", room._id, { phases: { ...room.phases, [net.id]: "raced" } });
  },
});

async function addPoint(ctx: MutationCtx, run: Run, at: number, errors: number[]) {
  const history = await ctx.db
    .query("netHistory")
    .withIndex("by_room_and_run", (q) => q.eq("roomId", run.roomId).eq("runId", run._id))
    .unique();
  if (!history) return;
  await ctx.db.patch("netHistory", history._id, { points: [...history.points.filter((p) => p.at < at), { at, errors }] });
}

/** Every team's error at this moment. If one of these fails, the line skips a second and carries on. */
export const sample = internalAction({
  args: { runId: v.id("netRuns") },
  handler: async (ctx, { runId }) => {
    const errors: number[] | null = await ctx.runQuery(internal.activities.trainTheNetwork.errorsNow, { runId });
    if (errors) await ctx.runMutation(internal.activities.trainTheNetwork.addSample, { runId, errors });
  },
});

export const errorsNow = internalQuery({
  args: { runId: v.id("netRuns") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get("netRuns", runId);
    return run && teamWeights(run, await seatsOf(ctx, run)).map((w) => howWrong(w));
  },
});

export const addSample = internalMutation({
  args: { runId: v.id("netRuns"), errors: v.array(v.number()) },
  handler: async (ctx, { runId, errors }) => {
    const run = await ctx.db.get("netRuns", runId);
    const now = Date.now();
    if (run && !run.finals && now < run.endsAt) await addPoint(ctx, run, now - run.startedAt, errors);
  },
});

/** Never says anything about one student: the warm-up is a spread, and the race is by team. */
export const host = query({
  args: hostArgs,
  handler: async (ctx, args) => {
    const room = await requireHost(ctx, args);
    const phase = phaseOf(room, net);
    if (phase !== "alone") return { phase, tries: null };
    const tries = await triesIn(ctx, room);
    return { phase, tries: { count: tries.length, spread: spread(tries.map((t) => t.score)) } };
  },
});

// ─── Projector ──────────────────────────────────────────────────────────────

/** Readable with the room code. Team names and team errors, no people. */
export const screen = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await findRoom(ctx, code);
    if (!room) return null;
    const phase = phaseOf(room, net);
    const run = await latestRun(ctx, room);
    if (!run || phase === "ready" || phase === "alone") return { phase, run: null };
    const history = await ctx.db
      .query("netHistory")
      .withIndex("by_room_and_run", (q) => q.eq("roomId", room._id).eq("runId", run._id))
      .unique();
    return {
      phase,
      run: {
        id: run._id,
        teams: run.teams,
        endsAt: run.endsAt,
        ms: run.endsAt - run.startedAt,
        points: history?.points ?? [],
        newScores: phase === "fresh" && run.finals ? run.finals.map(newEmailScore) : null,
      },
    };
  },
});

// ─── Phones ─────────────────────────────────────────────────────────────────

/** One phone's own sliders. Only its own moves change this. */
export const phone = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room, participant } = await requireParticipant(ctx, args);
    const phase = phaseOf(room, net);
    if (phase === "ready" || phase === "alone") return { phase, run: null };
    const run = await latestRun(ctx, room);
    if (!run) return { phase, run: null };
    const seats = await mySeats(ctx, run, participant._id);
    return {
      phase,
      run: {
        id: run._id,
        endsAt: run.endsAt,
        team: seats[0]?.team ?? null,
        sliders: seats.map(({ weight, value, active }) => ({ weight, value, active })),
        error: run.finals && seats[0] ? howWrong(run.finals[seats[0].team]!) : null,
      },
    };
  },
});

/** What a whole team shares. The same for every teammate, so the backend works it out once per move. */
export const team = query({
  args: { code: v.string(), runId: v.id("netRuns"), team: v.number() },
  handler: async (ctx, { code, runId, team }) => {
    const room = await findRoom(ctx, code);
    const run = await ctx.db.get("netRuns", runId);
    if (!room || !run || run.roomId !== room._id) return null;
    const seats = await seatsOf(ctx, run, team);
    const weights = weightsFrom(seats);
    const online = await onlineIds(ctx, room);
    return {
      error: howWrong(weights),
      weights,
      unattended: unattended(seats, online),
      shared: START.map((_, i) => i).filter((i) => seats.filter((s) => s.weight === i && s.active).length > 1),
    };
  },
});

async function requireRace(ctx: MutationCtx, room: Doc<"rooms">, runId: Id<"netRuns">) {
  requirePhase(room, net, "race");
  const run = await latestRun(ctx, room);
  if (!run || run._id !== runId) fail("wrong-phase", "That round is over.");
  return run;
}

export const move = mutation({
  args: { ...studentArgs, runId: v.id("netRuns"), weight: v.number(), value: v.number() },
  handler: async (ctx, { runId, weight, value, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const run = await requireRace(ctx, room, runId);
    if (!Number.isFinite(value)) fail("bad-input", "That isn't a number.");
    const seat = (await mySeats(ctx, run, participant._id)).find((s) => s.weight === weight);
    if (!seat) fail("bad-input", "That isn't your slider.");
    await ctx.db.patch("netSeats", seat._id, { value: clampWeight(value), active: true });
    // Someone sharing this clue who has left shouldn't hold back the person still moving it.
    const sharing = (await seatsOnClue(ctx, run, seat)).filter((s) => s._id !== seat._id && s.active);
    if (!sharing.length) return;
    const online = await onlineIds(ctx, room);
    for (const s of sharing) if (!online.has(s.participantId)) await ctx.db.patch("netSeats", s._id, { active: false });
  },
});

/**
 * Where a late phone should go: a clue nobody is moving, or else the smallest
 * team. A query, because a mutation that reads every slider would keep
 * colliding with people moving them.
 */
export const place = query({
  args: { ...studentArgs, runId: v.id("netRuns") },
  handler: async (ctx, { runId, ...student }) => {
    const { room } = await requireParticipant(ctx, student);
    const run = await latestRun(ctx, room);
    if (!run || run._id !== runId) return null;
    const seats = await seatsOf(ctx, run);
    const online = await onlineIds(ctx, room);
    const places = Array.from({ length: run.teams }, (_, team) => {
      const here = seats.filter((s) => s.team === team);
      const empty = unattended(here, online);
      const present = here.filter((s) => online.has(s.participantId));
      const sharing = (w: number) => present.filter((s) => s.weight === w).length;
      const weight = empty[0] ?? START.map((_, i) => i).sort((a, b) => sharing(a) - sharing(b))[0]!;
      return { team, weight, empty: empty.length, size: new Set(present.map((s) => s.participantId)).size };
    }).sort((a, b) => b.empty - a.empty || a.size - b.size);
    return { team: places[0]!.team, weight: places[0]!.weight };
  },
});

/** Joins a race already going. */
export const sit = mutation({
  args: { ...studentArgs, runId: v.id("netRuns"), team: v.number(), weight: v.number() },
  handler: async (ctx, { runId, team, weight, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const run = await requireRace(ctx, room, runId);
    if (START[weight] === undefined || !Number.isInteger(team) || team < 0 || team >= run.teams) fail("bad-input", "There's no such place.");
    if ((await mySeats(ctx, run, participant._id)).length) return;
    await takeSeat(ctx, run, participant._id, { team, weight }, await onlineIds(ctx, room));
  },
});

/** Takes over a clue whose person has left, so no slider is ever stuck. */
export const cover = mutation({
  args: { ...studentArgs, runId: v.id("netRuns"), weight: v.number() },
  handler: async (ctx, { runId, weight, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const run = await requireRace(ctx, room, runId);
    const [mine] = await mySeats(ctx, run, participant._id);
    if (!mine) fail("bad-input", "You aren't on a team yet.");
    if (START[weight] === undefined) fail("bad-input", "There's no such clue.");
    const online = await onlineIds(ctx, room);
    const there = await seatsOnClue(ctx, run, { team: mine.team, weight });
    if (there.some((s) => s.active && online.has(s.participantId))) fail("bad-input", "A teammate has that one.");
    await takeSeat(ctx, run, participant._id, { team: mine.team, weight }, online);
  },
});

/** Starts from the clue's current weight, so taking a slider never moves the team's error. */
async function takeSeat(ctx: MutationCtx, run: Run, participantId: Id<"participants">, at: { team: number; weight: number }, online: Set<string>) {
  const same = await seatsOnClue(ctx, run, at);
  const value = weightsFrom(same)[at.weight]!;
  if (!same.some((s) => s.active && online.has(s.participantId))) {
    for (const s of same) if (s.active) await ctx.db.patch("netSeats", s._id, { active: false });
  }
  const mine = same.find((s) => s.participantId === participantId);
  if (mine) await ctx.db.patch("netSeats", mine._id, { value, active: true });
  else await ctx.db.insert("netSeats", { roomId: run.roomId, runId: run._id, ...at, participantId, value, active: true });
}

// ─── Warm-up ────────────────────────────────────────────────────────────────

async function triesIn(ctx: Ctx, room: Doc<"rooms">) {
  return await ctx.db.query("netTries").withIndex("by_room_and_participant", (q) => q.eq("roomId", room._id)).take(MAX_ROOM);
}

async function tryOf(ctx: Ctx, room: Doc<"rooms">, participantId: Id<"participants">) {
  return await ctx.db
    .query("netTries")
    .withIndex("by_room_and_participant", (q) => q.eq("roomId", room._id).eq("participantId", participantId))
    .unique();
}

/** Scores a student's five sliders on the 20 practice emails. */
export const score = mutation({
  args: { ...studentArgs, weights: v.array(v.number()) },
  handler: async (ctx, { weights, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    requirePhase(room, net, "alone");
    if (weights.length !== WEIGHTS || !weights.every(Number.isFinite)) fail("bad-input", "Send all five sliders.");
    const right = countRight(weights.map(clampWeight), TRAINING);
    const mine = await tryOf(ctx, room, participant._id);
    if (mine) await ctx.db.patch("netTries", mine._id, { score: right, last: mine.score });
    else await ctx.db.insert("netTries", { roomId: room._id, participantId: participant._id, score: right, last: null });
  },
});

export const myTry = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room, participant } = await requireParticipant(ctx, args);
    const mine = await tryOf(ctx, room, participant._id);
    return mine && { score: mine.score, last: mine.last };
  },
});

export const middle = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room } = await requireParticipant(ctx, args);
    return spread((await triesIn(ctx, room)).map((t) => t.score))?.middle ?? null;
  },
});
