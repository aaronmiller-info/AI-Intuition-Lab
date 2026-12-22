/** Loads the real model in Chrome and runs it. The first run downloads 480 MB into .models/chrome-profile. */
import { chromium } from "playwright";
import { check, finish, SITE } from "./room.ts";

const context = await chromium.launchPersistentContext(".models/chrome-profile", { channel: "chrome", viewport: { width: 1280, height: 900 } });
const page = context.pages()[0] ?? (await context.newPage());
page.on("pageerror", (e) => check(false, `page error: ${e.message}`));

async function ask(text: string) {
  await page.getByLabel("Your own sentence start").fill(text);
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await page.getByLabel("What's the next word?").fill("sleep");
  const start = performance.now();
  await page.keyboard.press("Enter");
  await page.getByText(/Your match:/).waitFor({ timeout: 60_000 });
  const rows = await page.locator(".theirs .bars li").allInnerTexts();
  check((await page.locator(".theirs .hint").innerText()).includes("running live"), `"${text}" answered live in ${Math.round(performance.now() - start)} ms: ${rows.slice(0, 3).join(", ").replaceAll("\n", " ")}`);
}

await page.goto(`${SITE}/learn/be-the-model`);
const start = performance.now();
const button = page.getByRole("button", { name: /Download the model/ });
const own = page.getByLabel("Your own sentence start");
await button.or(own).or(page.getByText(/Downloading the model/)).first().waitFor();
if (await button.isVisible()) await button.click();
await own.waitFor({ timeout: 25 * 60_000 });
console.log(`Model ready in ${((performance.now() - start) / 1000).toFixed(1)} s`);
await ask("Before the test I always");

// Reload with the model host blocked: it must come from the browser's own copy.
await context.route(/huggingface|hf\.co/, (r) => r.abort());
await page.reload();
const again = performance.now();
await own.waitFor({ timeout: 120_000 });
console.log(`After a reload with no download site: ready in ${((performance.now() - again) / 1000).toFixed(1)} s`);
await ask("My favorite thing about winter is the");
await context.close();
finish();
