import { v } from "convex/values";
import { matchScore, spread } from "../../shared/score";
import { appendWord, applyTemperature, parseWord, sample, tally } from "../../shared/words";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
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
import { beTheModel, vModelResult } from "./beTheModel.tables";

const MAX_TEXT = 300;

async function latestRound(ctx: QueryCtx | MutationCtx, room: Doc<"rooms">) {
  return await ctx.db
    .query("modelRounds")
    .withIndex("by_room_and_number", (q) => q.eq("roomId", room._id))
    .order("desc")
    .first();
}

async function requireRound(ctx: MutationCtx, room: Doc<"rooms">) {
  return (await latestRound(ctx, room)) ?? fail("wrong-phase", "Start a sentence first.");
}

async function wordOf(
  ctx: QueryCtx | MutationCtx,
  roundId: Id<"modelRounds">,
  participantId: Id<"participants">,
) {
  return await ctx.db
    .query("modelWords")
    .withIndex("by_round_and_participant", (q) =>
      q.eq("roundId", roundId).eq("participantId", participantId),
    )
    .unique();
}

function matchScores(round: Doc<"modelRounds">, words: Doc<"modelWords">[]): number[] {
  return words.map((w) => matchScore(round.model, w.norm)).filter((s) => s !== null);
}

async function wordsIn(ctx: QueryCtx | MutationCtx, round: Doc<"modelRounds">) {
  return await ctx.db
    .query("modelWords")
    .withIndex("by_round_and_participant", (q) => q.eq("roundId", round._id))
    .take(MAX_ROOM);
}

/** What the projector shows. Readable with the room code, so it holds no words until the reveal. */
export const screen = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await findRoom(ctx, code);
    const round = room && (await latestRound(ctx, room));
    if (!room || !round) return null;
    const words = await wordsIn(ctx, round);
    const phase = phaseOf(room, beTheModel);
    const base = { phase, roundId: round._id, text: round.text, answered: words.length };
    if (phase !== "revealed") return { ...base, revealed: null };
    return {
      ...base,
      revealed: {
        shares: tally(words, round.hidden),
        temperature: round.temperature,
        picks: round.picks,
        model: round.model,
      },
    };
  },
});

/** One phone's view: the sentence and its own answer, nobody else's. */
export const phone = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room, participant } = await requireParticipant(ctx, args);
    const round = await latestRound(ctx, room);
    if (!round) return null;
    const mine = await wordOf(ctx, round._id, participant._id);
    const phase = phaseOf(room, beTheModel);
    const score = phase === "revealed" && mine ? matchScore(round.model, mine.norm) : null;
    return {
      phase,
      match: score === null ? null : { score, last: await lastMatch(ctx, round, participant._id) },
      roundId: round._id,
      text: round.text,
      mine: mine?.display ?? null,
    };
  },
});

/** The same student's score from the most recent earlier round that has one. */
async function lastMatch(
  ctx: QueryCtx,
  round: Doc<"modelRounds">,
  participantId: Id<"participants">,
): Promise<number | null> {
  const earlier = await ctx.db
    .query("modelRounds")
    .withIndex("by_room_and_number", (q) => q.eq("roomId", round.roomId).lt("number", round.number))
    .order("desc")
    .take(5);
  for (const r of earlier) {
    const word = await wordOf(ctx, r._id, participantId);
    const score = word && matchScore(r.model, word.norm);
    if (score !== null) return score;
  }
  return null;
}

/** Asked for only when a student taps to compare. */
export const middle = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room } = await requireParticipant(ctx, args);
    const round = await latestRound(ctx, room);
    if (!round || phaseOf(room, beTheModel) !== "revealed") return null;
    return spread(matchScores(round, await wordsIn(ctx, round)))?.middle ?? null;
  },
});

export const host = query({
  args: hostArgs,
  handler: async (ctx, args) => {
    const room = await requireHost(ctx, args);
    const round = await latestRound(ctx, room);
    const phase = phaseOf(room, beTheModel);
    if (!round) return { phase, round: null };
    const words = await wordsIn(ctx, round);
    return {
      phase,
      round: {
        id: round._id,
        text: round.text,
        temperature: round.temperature,
        picks: round.picks,
        hidden: round.hidden,
        model: round.model,
        answered: words.length,
        all: tally(words),
        shares: tally(words, round.hidden),
        matchSpread: phase === "revealed" ? spread(matchScores(round, words)) : null,
      },
    };
  },
});

export const submit = mutation({
  args: { ...studentArgs, roundId: v.id("modelRounds"), word: v.string() },
  handler: async (ctx, { roundId, word, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const parsed = parseWord(word);
    if (!parsed) fail("bad-input", "Type one word.");
    const round = await ctx.db.get("modelRounds", roundId);
    if (!round || round.roomId !== room._id || (await latestRound(ctx, room))?._id !== roundId) {
      fail("wrong-phase", "That round is over.");
    }
    requirePhase(room, beTheModel, "answering");
    const mine = await wordOf(ctx, roundId, participant._id);
    if (mine) await ctx.db.patch("modelWords", mine._id, parsed);
    else {
      await ctx.db.insert("modelWords", {
        roomId: room._id,
        roundId,
        participantId: participant._id,
        ...parsed,
      });
    }
  },
});

/** Starts a new sentence from an opening. */
export const start = mutation({
  args: { ...hostArgs, text: v.string(), model: v.union(vModelResult, v.null()) },
  handler: async (ctx, { text, model, ...args }) => {
    const room = await requireHost(ctx, args);
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean || clean.length > MAX_TEXT) fail("bad-input", "Type the start of a sentence.");
    await newRound(ctx, room, clean, model);
    await movePhase(ctx, room, beTheModel, "answering");
  },
});

async function newRound(
  ctx: MutationCtx,
  room: Doc<"rooms">,
  text: string,
  model: Doc<"modelRounds">["model"],
) {
  const last = await latestRound(ctx, room);
  await ctx.db.insert("modelRounds", {
    roomId: room._id,
    number: (last?.number ?? 0) + 1,
    text,
    temperature: last?.temperature ?? 1,
    picks: [],
    hidden: last?.hidden ?? [],
    model,
  });
}

/** close → stop taking words; reveal → projector shows them; reopen → take words again; choose → back to the openings. */
export const step = mutation({
  args: {
    ...hostArgs,
    to: v.union(
      v.literal("closed"),
      v.literal("revealed"),
      v.literal("answering"),
      v.literal("choosing"),
    ),
  },
  handler: async (ctx, { to, ...args }) => {
    const room = await requireHost(ctx, args);
    if (to === "answering") requirePhase(room, beTheModel, "closed");
    await movePhase(ctx, room, beTheModel, to);
  },
});

/** The host's browser runs the model and sends its result for the current sentence. */
export const setModel = mutation({
  args: { ...hostArgs, roundId: v.id("modelRounds"), model: vModelResult },
  handler: async (ctx, { roundId, model, ...args }) => {
    const room = await requireHost(ctx, args);
    if (model.tokens.length > 20) fail("bad-input", "Too many tokens.");
    const round = await ctx.db.get("modelRounds", roundId);
    if (round?.roomId === room._id) await ctx.db.patch("modelRounds", roundId, { model });
  },
});

export const setHidden = mutation({
  args: { ...hostArgs, norm: v.string(), hidden: v.boolean() },
  handler: async (ctx, { norm, hidden, ...args }) => {
    const room = await requireHost(ctx, args);
    const round = await requireRound(ctx, room);
    const others = round.hidden.filter((h) => h !== norm);
    await ctx.db.patch("modelRounds", round._id, {
      hidden: hidden ? [...others, norm] : others,
      // A hidden word can't stay on the projector as a drawn word.
      picks: hidden ? round.picks.filter((p) => parseWord(p)?.norm !== norm) : round.picks,
    });
  },
});

export const setTemperature = mutation({
  args: { ...hostArgs, temperature: v.number() },
  handler: async (ctx, { temperature, ...args }) => {
    const room = await requireHost(ctx, args);
    const round = await requireRound(ctx, room);
    await ctx.db.patch("modelRounds", round._id, {
      temperature: Math.min(2, Math.max(0, temperature)),
    });
  },
});

/** Draws one word from the class's distribution at the current temperature. */
export const draw = mutation({
  args: hostArgs,
  handler: async (ctx, args) => {
    const room = await requireHost(ctx, args);
    requirePhase(room, beTheModel, "revealed");
    const round = await requireRound(ctx, room);
    const shares = applyTemperature(tally(await wordsIn(ctx, round), round.hidden), round.temperature);
    const picked = sample(shares, Math.random());
    if (!picked) fail("wrong-phase", "There are no words to draw from.");
    await ctx.db.patch("modelRounds", round._id, { picks: [...round.picks, picked.display].slice(-20) });
    return picked.display;
  },
});

/** Adds the last drawn word to the sentence and asks for the next one. */
export const nextRound = mutation({
  args: hostArgs,
  handler: async (ctx, args) => {
    const room = await requireHost(ctx, args);
    requirePhase(room, beTheModel, "revealed");
    const round = await requireRound(ctx, room);
    const word = round.picks.at(-1);
    if (!word) fail("wrong-phase", "Draw a word first.");
    await newRound(ctx, room, appendWord(round.text, word), null);
    await movePhase(ctx, room, beTheModel, "answering");
  },
});
