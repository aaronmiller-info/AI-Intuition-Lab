import { defineTable } from "convex/server";
import { v } from "convex/values";
import type { Activity } from "../lib/engine";

export const check: Activity = {
  id: "check",
  firstPhase: "choosing",
  next: {
    choosing: ["answering"],
    answering: ["answered", "choosing", "answering"],
    answered: ["answering", "choosing"],
  },
};

export const vSureness = v.union(v.literal("got"), v.literal("sort"), v.literal("lost"));

export const vGroup = v.object({
  kind: v.union(v.literal("sound"), v.literal("partly"), v.literal("mistaken"), v.literal("unclear")),
  label: v.string(),
  answers: v.array(v.id("checkAnswers")),
});

/** What the host put on the projector. A copy, so later grouping can't change it. */
export const vProjector = v.union(
  v.object({ show: v.literal("counts"), rows: v.array(v.object({ label: v.string(), count: v.number() })) }),
  v.object({
    show: v.literal("rounds"),
    rows: v.array(v.object({ label: v.string(), before: v.number(), after: v.number() })),
  }),
  v.object({ show: v.literal("answers"), answers: v.array(v.string()) }),
);

export const checkTables = {
  /** The teacher's edits and additions to the questions in content/. Holds nothing from students. */
  savedChecks: defineTable({
    key: v.string(),
    prompt: v.string(),
    note: v.string(),
    watchFor: v.string(),
    lastChecked: v.union(v.string(), v.null()),
  }).index("by_key", ["key"]),

  checkRuns: defineTable({
    roomId: v.id("rooms"),
    number: v.number(),
    prompt: v.string(),
    note: v.string(),
    watchFor: v.string(),
    endsAt: v.number(),
    /** The earlier round, when this one asks the same question again. */
    before: v.union(v.id("checkRuns"), v.null()),
    groups: v.array(vGroup),
    grouping: v.object({
      status: v.union(v.literal("none"), v.literal("running"), v.literal("done"), v.literal("failed")),
      /** Counts passes. A reply from an older pass is ignored. */
      pass: v.number(),
      startedAt: v.number(),
    }),
    projector: v.union(vProjector, v.null()),
  }).index("by_room_and_number", ["roomId", "number"]),

  checkAnswers: defineTable({
    roomId: v.id("rooms"),
    runId: v.id("checkRuns"),
    participantId: v.id("participants"),
    text: v.string(),
    /** Null when time ran out before the student chose. */
    sureness: v.union(vSureness, v.null()),
  }).index("by_room_and_run_and_participant", ["roomId", "runId", "participantId"]),
};
