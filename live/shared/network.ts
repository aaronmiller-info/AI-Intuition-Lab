import { CLUES, NEW_EMAILS, START, TRAINING, type Email } from "../content/emails.ts";

export { START };

/**
 * The smallest useful neural network: one neuron. Multiply each clue by its
 * weight, add them up, and squash the sum to a chance between 0 and 1.
 */
export const WEIGHTS = CLUES.length;
export const LIMIT = 5;
export const MACHINE_STEPS = 300;
const LEARNING_RATE = 1;

export const clampWeight = (w: number) => Math.min(LIMIT, Math.max(-LIMIT, w));

/** The network's chance that an email is spam. */
export function chance(weights: number[], email: Email): number {
  const sum = email.clues.reduce<number>((s, clue, i) => s + clue * weights[i]!, 0);
  return 1 / (1 + Math.exp(-sum));
}

/**
 * How wrong the network is: average log loss, scaled so that 0 is perfect and
 * 100 is what you'd get by saying "50-50" every time.
 */
export function howWrong(weights: number[], emails: Email[] = TRAINING): number {
  const total = emails.reduce((sum, e) => {
    const p = chance(weights, e);
    return sum - Math.log(Math.max(1e-9, e.spam ? p : 1 - p));
  }, 0);
  return (100 * total) / emails.length / Math.LN2;
}

export const isRight = (weights: number[], email: Email) => chance(weights, email) > 0.5 === email.spam;
export const countRight = (weights: number[], emails: Email[]) => emails.filter((e) => isRight(weights, e)).length;
export const newEmailScore = (weights: number[]) => countRight(weights, NEW_EMAILS);

/** Real gradient descent from the same start as the teams. Returns the weights after every step. */
export function trainMachine(steps = MACHINE_STEPS): number[][] {
  const path = [[...START]];
  for (let step = 0; step < steps; step++) {
    const w = path.at(-1)!;
    const slope = w.map((_, i) =>
      TRAINING.reduce((sum, e) => sum + (chance(w, e) - (e.spam ? 1 : 0)) * e.clues[i]!, 0) / TRAINING.length);
    path.push(w.map((x, i) => clampWeight(x - LEARNING_RATE * slope[i]!)));
  }
  return path;
}

/** The weight each clue gets when several people share it: the average of their sliders. */
export function blend(seats: { weight: number; value: number }[]): number[] {
  return START.map((start, i) => {
    const values = seats.filter((s) => s.weight === i).map((s) => s.value);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : start;
  });
}

// ─── Teams ──────────────────────────────────────────────────────────────────

export const RACE_SECONDS = [60, 90, 120];
/** The most teams a chart can show and still be read from the back row. */
export const TEAMS = ["Owls", "Foxes", "Bears", "Otters", "Hawks", "Wolves", "Crabs", "Moose"];

/** One person per clue. Leftover people share a clue with a teammate. */
export const teamCount = (people: number) => Math.min(TEAMS.length, Math.max(1, Math.floor(people / WEIGHTS)));

/** Deals people out so that teams, and the clues in each team, are as even as they can be. */
export function deal<P>(people: P[]): { person: P; team: number; weight: number }[] {
  const teams = teamCount(people.length);
  return people.map((person, i) => ({ person, team: i % teams, weight: Math.floor(i / teams) % WEIGHTS }));
}
