import { defineTable } from "convex/server";
import { v } from "convex/values";
import type { Activity } from "../lib/engine";

/** The host can stop after any step, skip the warm-up, or race again. */
export const trainTheNetwork: Activity = {
  id: "train-the-network",
  firstPhase: "ready",
  next: {
    ready: ["alone", "race"],
    alone: ["race", "ready"],
    race: ["raced"],
    raced: ["race", "machine", "ready"],
    machine: ["fresh", "race", "ready"],
    fresh: ["race", "ready"],
  },
};

export const trainTheNetworkTables = {
  netRuns: defineTable({
    roomId: v.id("rooms"),
    number: v.number(),
    startedAt: v.number(),
    endsAt: v.number(),
    teams: v.number(),
    /** Each team's weights when time ran out. Null while the race is on. */
    finals: v.union(v.array(v.array(v.number())), v.null()),
  }).index("by_room_and_number", ["roomId", "number"]),

  /** One row per slider, so two people moving at once never touch the same row. */
  netSeats: defineTable({
    roomId: v.id("rooms"),
    runId: v.id("netRuns"),
    team: v.number(),
    weight: v.number(),
    participantId: v.id("participants"),
    value: v.number(),
    /** False once a teammate has taken over for someone who left. Moving the slider turns it back on. */
    active: v.boolean(),
  })
    .index("by_room_and_run_and_team_and_weight", ["roomId", "runId", "team", "weight"])
    .index("by_run_and_participant", ["runId", "participantId"]),

  /** Every team's error, once a second, for the lines on the projector. */
  netHistory: defineTable({
    roomId: v.id("rooms"),
    runId: v.id("netRuns"),
    points: v.array(v.object({ at: v.number(), errors: v.array(v.number()) })),
  }).index("by_room_and_run", ["roomId", "runId"]),

  /** Warm-up scores. Each student sees their own. The host sees only the spread. */
  netTries: defineTable({
    roomId: v.id("rooms"),
    participantId: v.id("participants"),
    score: v.number(),
    last: v.union(v.number(), v.null()),
  }).index("by_room_and_participant", ["roomId", "participantId"]),
};
