import { defineTable } from "convex/server";
import { v } from "convex/values";

export const engineTables = {
  rooms: defineTable({
    code: v.string(),
    /** SHA-256 of the key that only the host's browser holds. */
    hostKeyHash: v.string(),
    /** The activity on screen, or null while the class is joining. */
    activity: v.union(v.string(), v.null()),
    /** Each activity keeps its own phase, so the host can leave one and come back. */
    phases: v.record(v.string(), v.string()),
    /** Show new student questions to the room without the host allowing each one. */
    autoAllow: v.optional(v.boolean()),
  }).index("by_code", ["code"]),

  participants: defineTable({
    roomId: v.id("rooms"),
    /** SHA-256 of a random token kept on the phone. It lets a phone rejoin as itself. */
    tokenHash: v.string(),
    nickname: v.string(),
  })
    .index("by_room_and_token", ["roomId", "tokenHash"]),
};
