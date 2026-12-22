import presence from "@convex-dev/presence/test";
import { convexTest } from "convex-test";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

export const PASSCODE = "a-long-test-passcode";
const modules = import.meta.glob("../convex/**/*.*s");

export function setup() {
  process.env.TEACHER_PASSCODE = PASSCODE;
  const t = convexTest(schema, modules);
  presence.register(t);
  return t;
}

export type T = ReturnType<typeof setup>;

export async function openRoom(t: T, key = "h".repeat(40)) {
  const { code } = await t.mutation(api.rooms.create, { hostKey: key, passcode: PASSCODE });
  return { code, hostKey: key };
}

export async function joinAs(t: T, code: string, n: number | string) {
  const student = { code, token: `student-${n}-`.padEnd(40, "x") };
  await t.mutation(api.rooms.join, student);
  return student;
}
