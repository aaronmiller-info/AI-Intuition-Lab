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

// ─── Check ──────────────────────────────────────────────────────────────────

/**
 * `note` says what a sound answer includes. A person working alone reads it
 * after answering, and a live room's answers are grouped against it.
 * `lastChecked` is the day someone last confirmed the note is still true.
 */
export type CheckQuestion = { key: string; prompt: string; note: string; lastChecked: string | null };

export const CHECKS: CheckQuestion[] = [
  {
    key: "crowded-chat",
    prompt:
      "One chat has your trip plans, a class paper and a recipe in it. It all still fits. Why might a new chat with only the trip details give a better plan?",
    note: "Everything in the chat can influence the answer. Unrelated material can make the details that matter harder to use, even when there's plenty of room left.",
    lastChecked: "2026-12-22",
  },
  {
    key: "same-question",
    prompt: "You and a friend ask the same question in new chats and get different answers. Why?",
    note: "The model gives every possible next piece of text a probability, then picks one with some chance involved. One different pick early on changes everything after it. The apps may also be adding different things, such as saved memories or settings.",
    lastChecked: "2026-12-22",
  },
  {
    key: "real-link",
    prompt: "It says the garden is open until 6 and links a real source. How could it still be wrong?",
    note: "A real link doesn't prove the page says that. The model may have misread the page, mixed it up with another one, or never opened it. The page itself may be out of date or about a different day or place. The way to know is to open the link and look.",
    lastChecked: "2026-12-22",
  },
];
