import { defineSchema } from "convex/server";
import { beTheModelTables } from "./activities/beTheModel.tables";
import { engineTables } from "./lib/engine.tables";

export default defineSchema({
  ...engineTables,
  ...beTheModelTables,
});
