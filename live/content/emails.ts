/**
 * PLACEHOLDER CONTENT, PUBLIC
 *
 * Invented emails for Train the Network. None is real. Each lists which of the
 * five clues it has, in the order of CLUES, and whether it is spam. The clues
 * aren't perfect on purpose: some real emails look like spam and some spam
 * looks fine, so no setting of the sliders gets every email right.
 *
 * After changing any of these, run `node scripts/simulate/network-tuning.ts`.
 */

export const CLUES = [
  "Promises money or a prize",
  "Rushes you",
  "Has a link that doesn't match the sender",
  "Comes from someone you've written to",
  "Mentions a real detail about you",
] as const;

/** Where every slider starts. Bad on purpose, and the same for every team and the machine. */
export const START = [-1, -1, -1.5, 1, 1];

export type Email = { from: string; subject: string; clues: [0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1]; spam: boolean };
const spam = (from: string, subject: string, ...clues: Email["clues"]): Email => ({ from, subject, clues, spam: true });
const fine = (from: string, subject: string, ...clues: Email["clues"]): Email => ({ from, subject, clues, spam: false });

/** The emails everyone trains on, people and machine alike. */
export const TRAINING: Email[] = [
  spam("Prize Desk", "You won a tablet! Claim it in 10 minutes", 1, 1, 1, 0, 0),
  spam("Package Center", "Your delivery is on hold. Pay $1.99 now", 0, 1, 1, 0, 0),
  spam("Campus Jobs Direct", "Earn $600 a week from your phone", 1, 0, 1, 0, 0),
  spam("Account Team", "Your account closes tonight", 0, 1, 1, 0, 1),
  spam("Refund Office", "We owe you $312.40", 1, 0, 1, 0, 1),
  spam("Jamie (roommate)", "stuck at the airport, send gift cards??", 0, 1, 0, 1, 0),
  spam("Scholarship Winners", "Congrats on your major! You've been selected", 1, 1, 0, 0, 1),
  spam("Streaming Support", "Update your payment to keep watching", 0, 0, 1, 0, 0),
  spam("Crypto Coach", "You texted me about investing?", 1, 0, 0, 1, 0),
  spam("Study group", "Notes for your chem class", 0, 0, 1, 0, 1),
  fine("Mom", "Call me when you get a sec", 0, 0, 0, 1, 1),
  fine("Dentist", "Your cleaning is Tuesday at 3", 0, 0, 0, 0, 1),
  fine("Lab partner", "need your half of the report by 5!!", 0, 1, 0, 1, 1),
  fine("Library", "Two of your books are due tomorrow", 0, 1, 0, 0, 1),
  fine("Grandpa", "Birthday money is in the mail", 1, 0, 0, 1, 1),
  fine("Sam", "look at this!", 0, 0, 1, 1, 0),
  fine("Pizza place", "Last day for your free birthday slice", 1, 1, 0, 0, 1),
  fine("Choir director", "Rehearsal moved to 7", 0, 0, 0, 1, 0),
  fine("Landlord", "New trash day is Thursday", 0, 0, 0, 1, 0),
  fine("Bookstore", "Your order shipped", 0, 0, 1, 0, 1),
];

/** Emails nobody trained on. They show who learned the pattern and who only fit the first set. */
export const NEW_EMAILS: Email[] = [
  spam("Lottery Notice", "Final notice: collect your winnings", 1, 1, 1, 0, 0),
  spam("Bank Alert", "Unusual sign-in. Verify within the hour", 0, 1, 1, 0, 0),
  spam("Survey Club", "$100 gift card for 3 questions", 1, 0, 1, 0, 0),
  spam("Toll Services", "Unpaid toll. Avoid a late fee today", 0, 1, 1, 0, 1),
  spam("Tax Helper", "Your refund is ready to claim", 1, 0, 1, 0, 0),
  spam("Old classmate", "is this you in this video?", 0, 0, 1, 1, 0),
  spam("Modeling Agency", "We loved your photos! Paid shoot", 1, 0, 0, 0, 1),
  spam("Ticket Exchange", "2 free concert tickets, tonight only", 1, 1, 0, 0, 0),
  spam("IT Help", "Your mailbox is almost full", 0, 0, 1, 0, 0),
  spam("Coach (new number)", "Need a quick favor, right now", 0, 1, 0, 1, 0),
  fine("Dad", "Did you get the oil changed?", 0, 0, 0, 1, 1),
  fine("Eye clinic", "Your glasses are ready", 0, 0, 0, 0, 1),
  fine("Priya", "can you cover my shift?? it's in an hour", 0, 1, 0, 1, 1),
  fine("Airline", "Check in now for your 6:40 flight", 0, 1, 1, 0, 1),
  fine("Aunt Lou", "Found $20 in your old coat", 1, 0, 0, 1, 1),
  fine("Hiking club", "Saturday's trail and carpool list", 0, 0, 0, 1, 0),
  fine("Print shop", "Your poster is done", 0, 0, 0, 0, 1),
  fine("Manager", "Your paycheck and new schedule", 1, 0, 0, 1, 1),
  fine("Neighbor", "Moving my car, need yours moved by noon", 0, 1, 0, 1, 0),
  fine("Photo site", "Your prints are on the way", 0, 0, 1, 0, 1),
];
