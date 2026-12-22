import type { Activity } from "../lib/engine";
import { beTheModel } from "./beTheModel.tables";
import { check } from "./check.tables";

/** Add an activity here, its tables in schema.ts, and its views in components/activities. */
export const ACTIVITIES: Record<string, Activity> = {
  [beTheModel.id]: beTheModel,
  [check.id]: check,
};

/**
 * Every table that holds room data, with an index that starts with roomId.
 * Deleting a room empties them all. A test checks that none is missing.
 */
export const ROOM_TABLES = {
  participants: "by_room_and_token",
  questions: "by_room_and_status_and_votes",
  questionVotes: "by_room_and_participant_and_question",
  lostSignals: "by_room_and_participant",
  modelRounds: "by_room_and_number",
  modelWords: "by_room",
  checkRuns: "by_room_and_number",
  checkAnswers: "by_room_and_run_and_participant",
} as const;
