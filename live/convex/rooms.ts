import { Presence } from "@convex-dev/presence";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { ACTIVITIES, ROOM_TABLES } from "./activities/registry";
import {
  fail,
  findParticipant,
  findRoom,
  isHost,
  MAX_ROOM,
  requireHost,
  requireParticipant,
  requireRoom,
  sha256,
} from "./lib/engine";
import { randomNickname } from "./lib/nicknames";

const presence = new Presence(components.presence);
const HEARTBEAT_MS = 5_000;

/** No vowels, so a code never spells anything. No letters that look alike. */
const CODE_LETTERS = "BCDFGHJKMNPQRSTVWXZ";

export const hostArgs = { code: v.string(), hostKey: v.string() };
export const studentArgs = { code: v.string(), token: v.string() };

/** Long enough that guessing isn't practical. A shorter one is treated as not set. */
const MIN_PASSCODE = 16;

export const create = mutation({
  args: { hostKey: v.string(), passcode: v.string() },
  handler: async (ctx, { hostKey, passcode }) => {
    if (hostKey.length < 32) fail("bad-input", "The host key is too short.");
    // Always required, even on a laptop: phones on the same Wi-Fi can reach this backend too.
    const expected = env.TEACHER_PASSCODE ?? "";
    if (expected.length < MIN_PASSCODE || passcode !== expected) {
      fail("bad-passcode", "That passcode didn't work.");
    }
    let code: string;
    do {
      code = Array.from(
        { length: 4 },
        () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)],
      ).join("");
    } while (await findRoom(ctx, code));
    await ctx.db.insert("rooms", {
      code,
      hostKeyHash: await sha256(hostKey),
      activity: null,
      phases: {},
    });
    return { code };
  },
});

/** Anyone with the code can read this. It holds nothing private. */
export const view = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await findRoom(ctx, code);
    return room && { code: room.code, activity: room.activity };
  },
});

/** Everyone whose phone is connected right now. */
export async function onlineIds(ctx: QueryCtx | MutationCtx, room: Doc<"rooms">): Promise<Set<string>> {
  return new Set((await presence.listRoom(ctx, room._id, true, MAX_ROOM)).map((p) => p.userId));
}

export const headcount = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await findRoom(ctx, code);
    return room ? (await onlineIds(ctx, room)).size : 0;
  },
});

/** True only for the browser that opened the room. */
export const amHost = query({
  args: hostArgs,
  handler: async (ctx, { code, hostKey }) => {
    const room = await findRoom(ctx, code);
    if (!room) return { exists: false, host: false };
    return { exists: true, host: await isHost(room, hostKey) };
  },
});

export const me = query({
  args: studentArgs,
  handler: async (ctx, { code, token }) => {
    const room = await findRoom(ctx, code);
    const participant = room && (await findParticipant(ctx, room, token));
    return participant && { nickname: participant.nickname };
  },
});

/** Safe to repeat: the same phone always comes back as the same person. */
export const join = mutation({
  args: studentArgs,
  handler: async (ctx, { code, token }) => {
    const room = await requireRoom(ctx, code);
    if (token.length < 32) fail("bad-input", "The join token is too short.");
    const existing = await findParticipant(ctx, room, token);
    if (existing) return { nickname: existing.nickname };
    const others = await ctx.db
      .query("participants")
      .withIndex("by_room_and_token", (q) => q.eq("roomId", room._id))
      .take(MAX_ROOM);
    if (others.length >= MAX_ROOM) fail("room-full", "This room is full.");

    const taken = new Set(others.map((p) => p.nickname));
    let nickname = randomNickname();
    for (let tries = 0; tries < 20 && taken.has(nickname); tries++) nickname = randomNickname();
    await ctx.db.insert("participants", {
      roomId: room._id,
      tokenHash: await sha256(token),
      nickname,
    });
    return { nickname };
  },
});

export const heartbeat = mutation({
  args: { ...studentArgs, sessionId: v.string() },
  handler: async (ctx, { code, token, sessionId }) => {
    const { room, participant } = await requireParticipant(ctx, { code, token });
    const { sessionToken } = await presence.heartbeat(
      ctx,
      room._id,
      participant._id,
      sessionId,
      HEARTBEAT_MS,
    );
    return { sessionToken };
  },
});

/** Called as a phone closes the page, so it can't carry the student token. */
export const leave = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    await presence.disconnect(ctx, sessionToken);
  },
});

/** Countdowns are set by the server's clock. Each screen asks once, to learn how far off its own clock is. */
export const clock = mutation({ args: {}, handler: async () => Date.now() });

export const showActivity = mutation({
  args: { ...hostArgs, activity: v.union(v.string(), v.null()) },
  handler: async (ctx, { activity, ...host }) => {
    const room = await requireHost(ctx, host);
    if (activity !== null && !ACTIVITIES[activity]) fail("bad-input", "No such activity.");
    await ctx.db.patch("rooms", room._id, { activity });
  },
});

export const deleteRoom = mutation({
  args: hostArgs,
  handler: async (ctx, host) => {
    const room = await requireHost(ctx, host);
    await ctx.db.delete("rooms", room._id);
    await presence.removeRoom(ctx, room._id);
    await purgeBatch(ctx, room._id);
  },
});

export const purge = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => await purgeBatch(ctx, roomId),
});

const PURGE_BATCH = 1000;
type RoomTable = keyof typeof ROOM_TABLES;

/** Deletes up to one batch of a room's rows, and schedules another pass if any are left. */
async function purgeBatch(ctx: MutationCtx, roomId: Id<"rooms">) {
  let left = PURGE_BATCH;
  for (const [table, index] of Object.entries(ROOM_TABLES) as [RoomTable, never][]) {
    const rows = await ctx.db
      .query(table)
      .withIndex(index, (q) => q.eq("roomId" as never, roomId as never))
      .take(left);
    for (const row of rows) await ctx.db.delete(table, row._id as never);
    left -= rows.length;
    if (left === 0) {
      await ctx.scheduler.runAfter(0, internal.rooms.purge, { roomId });
      return;
    }
  }
}
