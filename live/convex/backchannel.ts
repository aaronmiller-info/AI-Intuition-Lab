/** Student questions and "I'm lost." Never scored, and always available. */
import { v } from "convex/values";
import { MAX_QUESTION } from "../shared/check";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { fail, MAX_ROOM, requireHost, requireParticipant } from "./lib/engine";
import { hostArgs, studentArgs } from "./rooms";

/** Questions one student can have unanswered, shown or not. Stops one phone from flooding the list. */
const MAX_UNANSWERED = 5;
const MAX_LISTED = 100;

type Status = Doc<"questions">["status"];

async function withStatus(ctx: QueryCtx, roomId: Id<"rooms">, status: Status) {
  return await ctx.db
    .query("questions")
    .withIndex("by_room_and_status_and_votes", (q) => q.eq("roomId", roomId).eq("status", status))
    .order("desc")
    .take(MAX_LISTED);
}

async function lostRow(ctx: QueryCtx, roomId: Id<"rooms">, participantId: Id<"participants">) {
  return await ctx.db
    .query("lostSignals")
    .withIndex("by_room_and_participant", (q) => q.eq("roomId", roomId).eq("participantId", participantId))
    .unique();
}

/** What one phone sees: open questions by votes, then answered ones, and its own that others can't see. */
export const phone = query({
  args: studentArgs,
  handler: async (ctx, args) => {
    const { room, participant } = await requireParticipant(ctx, args);
    const [open, answered, waiting, kept] = await Promise.all(
      (["open", "answered", "waiting", "private"] as const).map((s) => withStatus(ctx, room._id, s)),
    );
    const votes = await ctx.db
      .query("questionVotes")
      .withIndex("by_room_and_participant_and_question", (q) => q.eq("roomId", room._id).eq("participantId", participant._id))
      .take(MAX_LISTED);
    const voted = new Set(votes.map((x) => x.questionId));
    const isMine = (q: Doc<"questions">) => q.participantId === participant._id;
    return {
      lost: (await lostRow(ctx, room._id, participant._id)) !== null,
      questions: [...open!, ...answered!].map((q) => ({
        id: q._id,
        text: q.text,
        votes: q.votes,
        answered: q.status === "answered",
        voted: voted.has(q._id),
        mine: isMine(q),
      })),
      // A question the host kept private looks the same as one still waiting.
      onlyMine: [...waiting!, ...kept!].filter(isMine).map((q) => ({ id: q._id, text: q.text })),
    };
  },
});

export const setLost = mutation({
  args: { ...studentArgs, lost: v.boolean() },
  handler: async (ctx, { lost, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const row = await lostRow(ctx, room._id, participant._id);
    if (lost && !row) await ctx.db.insert("lostSignals", { roomId: room._id, participantId: participant._id });
    if (!lost && row) await ctx.db.delete("lostSignals", row._id);
  },
});

export const ask = mutation({
  args: { ...studentArgs, text: v.string() },
  handler: async (ctx, { text, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const question = text.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);
    if (!question) fail("bad-input", "Type a question.");
    const mine = await Promise.all(
      (["waiting", "open"] as const).map((status) =>
        ctx.db
          .query("questions")
          .withIndex("by_room_and_participant_and_status", (q) =>
            q.eq("roomId", room._id).eq("participantId", participant._id).eq("status", status),
          )
          .take(MAX_UNANSWERED),
      ),
    );
    if (mine.flat().length >= MAX_UNANSWERED) fail("bad-input", "Your other questions are still waiting. Try again soon.");
    await ctx.db.insert("questions", {
      roomId: room._id,
      participantId: participant._id,
      text: question,
      status: room.autoAllow ? "open" : "waiting",
      votes: 0,
    });
  },
});

export const vote = mutation({
  args: { ...studentArgs, questionId: v.id("questions"), on: v.boolean() },
  handler: async (ctx, { questionId, on, ...student }) => {
    const { room, participant } = await requireParticipant(ctx, student);
    const question = await ctx.db.get("questions", questionId);
    if (!question || question.roomId !== room._id || question.status !== "open") return;
    if (question.participantId === participant._id) fail("bad-input", "That one is yours.");
    const row = await ctx.db
      .query("questionVotes")
      .withIndex("by_room_and_participant_and_question", (q) =>
        q.eq("roomId", room._id).eq("participantId", participant._id).eq("questionId", questionId),
      )
      .unique();
    if (on === (row !== null)) return;
    if (row) await ctx.db.delete("questionVotes", row._id);
    else await ctx.db.insert("questionVotes", { roomId: room._id, participantId: participant._id, questionId });
    await ctx.db.patch("questions", questionId, { votes: question.votes + (on ? 1 : -1) });
  },
});

export const host = query({
  args: hostArgs,
  handler: async (ctx, args) => {
    const room = await requireHost(ctx, args);
    const [waiting, open, answered, kept] = await Promise.all(
      (["waiting", "open", "answered", "private"] as const).map((s) => withStatus(ctx, room._id, s)),
    );
    const show = (q: Doc<"questions">) => ({ id: q._id, text: q.text, votes: q.votes, status: q.status });
    const lost = await ctx.db
      .query("lostSignals")
      .withIndex("by_room_and_participant", (q) => q.eq("roomId", room._id))
      .take(MAX_ROOM);
    return {
      lost: lost.length,
      autoAllow: room.autoAllow ?? false,
      // Oldest first, so nothing waits forever.
      waiting: waiting!.sort((a, b) => a._creationTime - b._creationTime).map(show),
      open: open!.map(show),
      closed: [...answered!, ...kept!].map(show),
    };
  },
});

export const setStatus = mutation({
  args: {
    ...hostArgs,
    questionId: v.id("questions"),
    status: v.union(v.literal("open"), v.literal("answered"), v.literal("private")),
  },
  handler: async (ctx, { questionId, status, ...host }) => {
    const room = await requireHost(ctx, host);
    const question = await ctx.db.get("questions", questionId);
    if (question?.roomId !== room._id) return;
    // Students see answered questions, so one they were never shown stays private.
    const hidden = question.status === "waiting" || question.status === "private";
    await ctx.db.patch("questions", questionId, { status: status === "answered" && hidden ? "private" : status });
  },
});

/** Turning this on also lets in the questions already waiting. */
export const setAutoAllow = mutation({
  args: { ...hostArgs, on: v.boolean() },
  handler: async (ctx, { on, ...host }) => {
    const room = await requireHost(ctx, host);
    await ctx.db.patch("rooms", room._id, { autoAllow: on });
    if (!on) return;
    for (const q of await withStatus(ctx, room._id, "waiting")) await ctx.db.patch("questions", q._id, { status: "open" });
  },
});

/** Resets the count, for after the host has gone back over something. */
export const clearLost = mutation({
  args: hostArgs,
  handler: async (ctx, host) => {
    const room = await requireHost(ctx, host);
    const rows = await ctx.db
      .query("lostSignals")
      .withIndex("by_room_and_participant", (q) => q.eq("roomId", room._id))
      .take(MAX_ROOM);
    for (const row of rows) await ctx.db.delete("lostSignals", row._id);
  },
});
