import { defineSchema } from "convex/server";
import { beTheModelTables } from "./activities/beTheModel.tables";
import { checkTables } from "./activities/check.tables";
import { trainTheNetworkTables } from "./activities/trainTheNetwork.tables";
import { backchannelTables } from "./backchannel.tables";
import { engineTables } from "./lib/engine.tables";

export default defineSchema({
  ...engineTables,
  ...backchannelTables,
  ...beTheModelTables,
  ...checkTables,
  ...trainTheNetworkTables,
});
