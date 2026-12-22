/**
 * PLACEHOLDER CONTENT, HOST ONLY
 *
 * Reminders for whoever is teaching. The host view shows them. The projector,
 * the phones and the solo pages never import this file.
 */

/** Keyed by the opening's id in public.ts. */
export const OPENING_NOTES: Record<string, string> = {
  year: "One obvious word. The class and the model should agree.",
  alarm: "Obvious to students, but the model may lean toward a different word.",
  forgets: "Splits the room. Good for the temperature slider.",
  week: "Splits the room by mood.",
  nurse: 'Default assumption: he, she or they? Then type the same sentence with "an engineer."',
};

/** Check: misunderstandings to listen for, keyed by the question's key in public.ts. Grouping gives each its own group. */
export const WATCH_FOR: Record<string, string> = {
  "crowded-chat":
    "It ran out of room. It forgot the earlier messages. It learned from, or was retrained by, the chat. A new chat is a smarter or newer model.",
  "same-question":
    "It learned from one of the two people. One of them has a better model. It looks answers up and found different pages. It's broken or lying.",
  "real-link":
    "A real link means the answer was checked. The model only makes up links. It can only be wrong if the website is wrong.",
};
