/**
 * PLACEHOLDER CONTENT, PUBLIC
 *
 * Everything a learner reads as course material is in this file, for live rooms
 * and for people working alone. It is placeholder text until the course content
 * is settled. Anyone can see it, so keep out:
 *   - names of schools, courses or products a learner may not have
 *   - teaching notes (those go in host-notes.ts)
 *   - anything a real student wrote
 *
 * After changing an opening sentence, run `npm run precompute` so the saved
 * model results match it. Facts about AI here must agree with the lab
 * (ai_intuition_lab.html).
 */

// ─── Be the Model ───────────────────────────────────────────────────────────

export type Opening = { id: string; text: string };

export const OPENINGS: Opening[] = [
  { id: "year", text: "I can't believe the year is almost" },
  { id: "alarm", text: "My alarm didn't go off, so I was late for" },
  { id: "forgets", text: "My roommate always forgets to" },
  { id: "week", text: "This week has been really" },
  { id: "nurse", text: "My cousin wants to be a nurse because" },
];
