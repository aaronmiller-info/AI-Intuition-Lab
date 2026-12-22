import presence from "@convex-dev/presence/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    /** Needed to open a room. At least 16 characters. `npm run class` sets it for you on your own computer. */
    TEACHER_PASSCODE: v.optional(v.string()),
    /** Where Check sends answers to be grouped. Leave unset to show answers in a plain list. */
    GROUPING_BASE_URL: v.optional(v.string()),
    GROUPING_MODEL: v.optional(v.string()),
    GROUPING_API_KEY: v.optional(v.string()),
  },
});
app.use(presence);
export default app;
