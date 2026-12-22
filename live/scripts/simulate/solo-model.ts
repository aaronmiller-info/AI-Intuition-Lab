/** Checks the solo page with no backend: keyboard only, a 375px phone, and an accessibility scan. */
import { check, checkA11y, checkWidth, finish, openBrowser, openPhone, shot } from "./room.ts";

const browser = await openBrowser();
const page = await openPhone(browser, "/learn");
const outside: string[] = [];
page.on("request", (r) => { if (!r.url().startsWith("http://localhost:3000/")) outside.push(r.url()); });
page.on("websocket", (w) => outside.push(w.url()));
await checkWidth(page, "activity list");
await checkA11y(page, "activity list");
await page.getByRole("link", { name: /Be the Model/i }).click();
await page.getByLabel("What's the next word?").waitFor();
await shot(page, "solo-model-start");
await checkA11y(page, "solo start");

await page.keyboard.type("over");
await page.keyboard.press("Enter");
await page.getByText(/Your match:/).waitFor();
check(await page.evaluate(() => document.activeElement?.textContent?.includes("Your match") ?? false), "focus moves to the result");
await page.screenshot({ path: "shots/solo-model-result.png", fullPage: true });
await checkWidth(page, "solo result");
await checkA11y(page, "solo result");

await page.keyboard.press("Tab");
await page.keyboard.press("Enter");
await page.getByLabel("What's the next word?").waitFor();
check(true, "keyboard alone reaches the next word");
await page.reload();
await page.getByLabel("What's the next word?").waitFor();
check(outside.length === 0, `nothing left the page (${outside.join(", ") || "no outside requests"})`);
await browser.close();
finish();
