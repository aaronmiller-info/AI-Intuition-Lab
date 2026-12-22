import { defineTable } from "convex/server";
import { v } from "convex/values";
import type { Activity } from "../lib/engine";

export const beTheModel: Activity = {
  id: "be-the-model",
  firstPhase: "choosing",
  next: {
    choosing: ["answering"],
    answering: ["closed", "choosing"],
    closed: ["answering", "revealed", "choosing"],
    revealed: ["answering", "choosing"],
  },
};

export const vModelResult = v.object({
  model: v.string(),
  source: v.union(v.literal("live"), v.literal("stored")),
  computedOn: v.optional(v.string()),
  tokens: v.array(v.object({ text: v.string(), p: v.number() })),
  rest: v.number(),
});

export const beTheModelTables = {
  modelRounds: defineTable({
    roomId: v.id("rooms"),
    number: v.number(),
    text: v.string(),
    temperature: v.number(),
    /** Words drawn from the class's distribution, oldest first. */
    picks: v.array(v.string()),
    /** Normalized words the host has hidden. Carried from round to round. */
    hidden: v.array(v.string()),
    /** A real model's result for `text`, or null when there isn't one. */
    model: v.union(vModelResult, v.null()),
  }).index("by_room_and_number", ["roomId", "number"]),

  modelWords: defineTable({
    roomId: v.id("rooms"),
    roundId: v.id("modelRounds"),
    participantId: v.id("participants"),
    display: v.string(),
    norm: v.string(),
  })
    .index("by_room", ["roomId"])
    .index("by_round_and_participant", ["roundId", "participantId"]),
};
