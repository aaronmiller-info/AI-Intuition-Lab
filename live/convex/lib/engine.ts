import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

/** The most students one room reads at a time. */
export const MAX_ROOM = 200;

/** What an activity tells the engine about itself. */
export type Activity = {
  id: string;
  firstPhase: string;
  /** Which phases the host may move to from each phase. */
  next: Record<string, string[]>;
};

export type ErrorCode =
  | "no-room"
  | "not-host"
  | "not-joined"
  | "room-full"
  | "wrong-phase"
  | "bad-input"
  | "bad-passcode";

export function fail(code: ErrorCode, message: string): never {
  throw new ConvexError({ code, message });
}

export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function findRoom(ctx: Ctx, code: string): Promise<Doc<"rooms"> | null> {
  return await ctx.db
    .query("rooms")
    .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
    .unique();
}

export async function requireRoom(ctx: Ctx, code: string): Promise<Doc<"rooms">> {
  return (await findRoom(ctx, code)) ?? fail("no-room", "This room has ended.");
}

export async function isHost(room: Doc<"rooms">, hostKey: string): Promise<boolean> {
  return room.hostKeyHash === (await sha256(hostKey));
}

/** Every host-only function starts here. The room code alone never passes. */
export async function requireHost(
  ctx: Ctx,
  { code, hostKey }: { code: string; hostKey: string },
): Promise<Doc<"rooms">> {
  const room = await requireRoom(ctx, code);
  if (!(await isHost(room, hostKey))) fail("not-host", "This browser isn't the host.");
  return room;
}

export async function findParticipant(ctx: Ctx, room: Doc<"rooms">, token: string) {
  const tokenHash = await sha256(token);
  return await ctx.db
    .query("participants")
    .withIndex("by_room_and_token", (q) => q.eq("roomId", room._id).eq("tokenHash", tokenHash))
    .unique();
}

export async function requireParticipant(
  ctx: Ctx,
  { code, token }: { code: string; token: string },
) {
  const room = await requireRoom(ctx, code);
  const participant = await findParticipant(ctx, room, token);
  if (!participant) fail("not-joined", "Join the room first.");
  return { room, participant };
}

export function phaseOf(room: Doc<"rooms">, activity: Activity): string {
  return room.phases[activity.id] ?? activity.firstPhase;
}

export function requirePhase(room: Doc<"rooms">, activity: Activity, ...phases: string[]) {
  if (!phases.includes(phaseOf(room, activity))) {
    fail("wrong-phase", "The room has already moved on.");
  }
}

/** Moves an activity to a new phase and puts it on screen. */
export async function movePhase(
  ctx: MutationCtx,
  room: Doc<"rooms">,
  activity: Activity,
  to: string,
) {
  const from = phaseOf(room, activity);
  if (!activity.next[from]?.includes(to)) {
    fail("wrong-phase", `Can't go from ${from} to ${to}.`);
  }
  await ctx.db.patch("rooms", room._id, {
    activity: activity.id,
    phases: { ...room.phases, [activity.id]: to },
  });
}
