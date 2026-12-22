/** Checks the solo page with no backend: keyboard only, a 375px phone, and an accessibility scan. */
import { check, checkA11y, checkWidth, finish, openBrowser, openPhone } from "./room.ts";

const browser = await openBrowser();
const page = await openPhone(browser, "/learn/check");
const outside: string[] = [];
page.on("request", (r) => { if (!r.url().startsWith("http://localhost:3000/") || r.method() !== "GET") outside.push(r.url()); });
page.on("websocket", (w) => outside.push(w.url()));
await checkA11y(page, "solo question");
await page.getByRole("textbox").focus();
await page.keyboard.type("too much other stuff in there");
await page.keyboard.press("Tab");
await page.keyboard.press("Enter");
await page.getByRole("heading", { name: "A sound answer includes" }).waitFor();
check(await page.evaluate(() => document.activeElement?.textContent === "A sound answer includes"), "focus moves to the note");
await page.keyboard.press("Tab");
await page.keyboard.press("Tab");
await page.keyboard.press("Enter");
await page.screenshot({ path: "shots/solo-check.png", fullPage: true });
await checkWidth(page, "solo result");
await checkA11y(page, "solo result");
await page.getByRole("button", { name: "Say it again" }).click();
await page.getByText("Your first answer: too much other stuff in there").waitFor();
check(true, "a second try shows the first");
check(outside.length === 0, `nothing left the page (${outside.join(", ") || "no outside requests"})`);
await browser.close();
finish();
