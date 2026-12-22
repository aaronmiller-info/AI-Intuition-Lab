import presence from "@convex-dev/presence/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    /** Needed to open a room on any deployment that isn't on this computer. */
    TEACHER_PASSCODE: v.optional(v.string()),
  },
});
app.use(presence);
export default app;
