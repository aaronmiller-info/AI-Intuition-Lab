import { defineTable } from "convex/server";
import { v } from "convex/values";

/** Questions and "I'm lost" work during every activity, so they belong to the room, not to one activity. */
export const backchannelTables = {
  questions: defineTable({
    roomId: v.id("rooms"),
    participantId: v.id("participants"),
    text: v.string(),
    /** Only "open" and "answered" questions are visible to other students. */
    status: v.union(v.literal("waiting"), v.literal("open"), v.literal("answered"), v.literal("private")),
    votes: v.number(),
  })
    .index("by_room_and_status_and_votes", ["roomId", "status", "votes"])
    .index("by_room_and_participant_and_status", ["roomId", "participantId", "status"]),

  questionVotes: defineTable({
    roomId: v.id("rooms"),
    participantId: v.id("participants"),
    questionId: v.id("questions"),
  }).index("by_room_and_participant_and_question", ["roomId", "participantId", "questionId"]),

  /** One row while a student is lost. */
  lostSignals: defineTable({
    roomId: v.id("rooms"),
    participantId: v.id("participants"),
  }).index("by_room_and_participant", ["roomId", "participantId"]),
};
