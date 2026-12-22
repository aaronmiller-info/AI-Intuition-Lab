/** Checks the solo page with no backend: keyboard only, a 375px phone, and an accessibility scan. */
import { check, checkA11y, checkWidth, finish, openBrowser, openPhone } from "./room.ts";

const browser = await openBrowser();
const page = await openPhone(browser, "/learn/train-the-network");
const outside: string[] = [];
page.on("request", (r) => { if (!r.url().startsWith("http://localhost:3000/") || r.method() !== "GET") outside.push(r.url()); });
page.on("websocket", (w) => outside.push(w.url()));
await checkA11y(page, "solo sliders");
await checkWidth(page, "solo sliders");
const wrong = async () => Number(await page.locator(".team-error strong").innerText());
const start = await wrong();
await page.screenshot({ path: "shots/solo-net.png" });
const targets = [2, 2, 3, -2, -3];
const sliders = page.getByRole("slider");
check((await sliders.count()) === 5, "one person gets all five sliders");
for (const [i, t] of targets.entries()) {
  await sliders.nth(i).focus();
  const now = Number(await sliders.nth(i).inputValue());
  for (let k = 0; k < Math.round(Math.abs(t - now) * 10); k++) await page.keyboard.press(t > now ? "ArrowRight" : "ArrowLeft");
}
const end = await wrong();
check(end < 60 && start > 150, `the keyboard alone gets from ${start} to ${end}`);
await page.getByText(/20 training emails/).click();
await page.screenshot({ path: "shots/solo-net-emails.png", fullPage: true });
await page.getByRole("button", { name: /Let the machine try/ }).focus();
await page.keyboard.press("Enter");
await page.getByRole("heading", { name: "The machine starts where you did" }).waitFor();
check(await page.evaluate(() => !!document.activeElement?.textContent?.startsWith("The machine starts")), "focus moves to the machine's turn");
await page.getByRole("button", { name: "Skip to the end" }).click();
await page.getByText(/The machine got to/).waitFor();
await page.screenshot({ path: "shots/solo-net-machine.png", fullPage: true });
await checkWidth(page, "machine step");
await checkA11y(page, "machine step");
await page.getByRole("button", { name: "Try both on new emails" }).click();
await page.getByText(/The machine got 17 right/).waitFor();
await page.screenshot({ path: "shots/solo-net-fresh.png", fullPage: true });
await checkA11y(page, "new emails");
await page.getByRole("button", { name: /Start over/ }).click();
await page.getByText(/Last time you got to/).waitFor();
check((await wrong()) === start, "starting over begins from the same place");
check(outside.length === 0, `nothing left the page (${outside.join(", ") || "no outside requests"})`);
await browser.close();
finish();
