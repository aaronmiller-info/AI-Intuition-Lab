/** Shared pieces for rehearsing a class against the local backend. */
import { mkdirSync, readFileSync } from "node:fs";
import { AxeBuilder } from "@axe-core/playwright";
import { ConvexClient } from "convex/browser";
import { chromium, type Browser, type Page } from "playwright";
import { api } from "../../convex/_generated/api.js";

export const SITE = process.env.SITE ?? "http://localhost:3000";
const BACKEND = "http://127.0.0.1:3210";
export const SHOTS = "shots";
mkdirSync(SHOTS, { recursive: true });

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const between = (a: number, b: number) => a + Math.random() * (b - a);

let failures = 0;
export function check(ok: boolean, what: string) {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
}
export function finish() {
  console.log(failures ? `\n${failures} failed` : "\nall passed");
  process.exit(failures ? 1 : 0);
}

export function connect() {
  return new ConvexClient(BACKEND);
}

/** One simulated phone: its own connection and its own token. */
export class Student {
  client = connect();
  token = crypto.randomUUID() + crypto.randomUUID();
  sessionId = crypto.randomUUID();
  code: string;
  n: number;
  constructor(code: string, n: number) {
    this.code = code;
    this.n = n;
  }
  get auth() {
    return { code: this.code, token: this.token };
  }
  async join() {
    await this.client.mutation(api.rooms.join, this.auth);
    await this.client.mutation(api.rooms.heartbeat, { ...this.auth, sessionId: this.sessionId });
  }
  async drop() {
    await this.client.close();
  }
  /** Comes back the way a reloaded page does: new connection, same stored token. */
  async rejoin() {
    this.client = connect();
    this.sessionId = crypto.randomUUID();
    await this.join();
  }
}

export async function joinAll(code: string, count: number, withinMs: number): Promise<Student[]> {
  const students = Array.from({ length: count }, (_, n) => new Student(code, n));
  await Promise.all(students.map(async (s) => { await sleep(between(0, withinMs)); await s.join(); }));
  return students;
}

export async function openBrowser(): Promise<Browser> {
  return await chromium.launch({ channel: "chrome" });
}

/** Opens a room through the real host page, plus the projector window beside it. */
export async function openRoom(browser: Browser) {
  const laptop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  laptop.setDefaultTimeout(12_000);
  const host = await laptop.newPage();
  watch(host, "host");
  await host.goto(`${SITE}/host#passcode=${readFileSync(".convex/teacher-passcode", "utf8").trim()}`);
  await host.getByRole("button", { name: "Open a room" }).click();
  await host.waitForURL(/\/host\/[A-Z]{4}$/);
  const code = host.url().slice(-4);
  const screen = await laptop.newPage();
  watch(screen, "projector");
  await screen.setViewportSize({ width: 1280, height: 720 });
  await screen.goto(`${SITE}/screen/${code}`);
  const hostKey = await host.evaluate((c) => localStorage.getItem(`lab-live:host:${c}`)!, code);
  return { host, screen, code, hostAuth: { code, hostKey } };
}

export async function openPhone(browser: Browser, path: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  context.setDefaultTimeout(12_000);
  const page = await context.newPage();
  watch(page, "phone");
  await page.goto(SITE + path);
  return page;
}

function watch(page: Page, name: string) {
  page.on("pageerror", (e) => check(false, `${name}: page error: ${e.message}`));
}

export async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Nothing on a phone may spill past the right edge. */
export async function checkWidth(page: Page, name: string) {
  const { scroll, view } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
  check(scroll <= view, `${name} fits ${view}px (content is ${scroll}px)`);
}

/** On the projector, the activity must end above the footer, with nothing cut off. */
export async function checkOverlap(page: Page, name: string) {
  const over = await page.evaluate(() => {
    const foot = document.querySelector(".screen-foot")!.getBoundingClientRect().top;
    const parts = [...document.querySelectorAll(".screen-body *")].map((e) => e.getBoundingClientRect().bottom);
    return Math.round(Math.max(...parts) - foot);
  });
  check(over <= 1, `${name} stays above the footer (${-over}px to spare)`);
}

/** WCAG A and AA rules that can be checked by machine. */
export async function checkA11y(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  check(violations.length === 0, `${name} passes the accessibility scan`);
  for (const v of violations) console.log(`     ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

/** The button a student needs must be on screen without scrolling, and not under the bottom bar. */
export async function checkReachable(page: Page, button: string) {
  const box = (await page.getByRole("button", { name: button }).boundingBox())!;
  const bar = (await page.locator(".student-bar").boundingBox())!;
  check(box.y + box.height <= bar.y, `"${button}" is on screen without scrolling (${Math.round(bar.y - box.y - box.height)}px to spare)`);
}
