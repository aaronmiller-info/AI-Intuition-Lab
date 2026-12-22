import type { Activity } from "../lib/engine";
import { beTheModel } from "./beTheModel.tables";

/** Add an activity here, its tables in schema.ts, and its views in components/activities. */
export const ACTIVITIES: Record<string, Activity> = {
  [beTheModel.id]: beTheModel,
};

/**
 * Every table that holds room data, with an index that starts with roomId.
 * Deleting a room empties them all. A test checks that none is missing.
 */
export const ROOM_TABLES = {
  participants: "by_room_and_token",
  modelRounds: "by_room_and_number",
  modelWords: "by_room",
} as const;
