/**
 * Runs the whole app on this computer: a local Convex backend and the site.
 * Nothing goes to a cloud project. Phones on the same Wi-Fi can join.
 *
 *   npm run class   built and fast, for trying it with people
 *   npm run dev     reloads when the code changes
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";

const dev = process.argv.includes("--dev");
const port = process.env.PORT ?? "3000";
const lan = Object.values(networkInterfaces())
  .flat()
  .find((a) => a && a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))?.address;

const env = {
  ...process.env,
  CONVEX_AGENT_MODE: "anonymous", // Always the local backend, even when signed in to Convex.
  ...(lan && { LAN_ADDRESS: lan, JOIN_ORIGIN: `http://${lan}:${port}` }),
};

function step(command: string, args: string[], tries = 1) {
  for (; ; tries--) {
    const { status } = spawnSync(command, args, { stdio: "inherit", env });
    if (status === 0) return;
    if (tries <= 1) process.exit(status ?? 1);
  }
}

const running = new Map<string, ChildProcess>();
let stopping = false;

/** The Convex command only shuts its backend down on SIGINT. */
function stop() {
  stopping = true;
  for (const child of running.values()) child.kill("SIGINT");
}

/** If a process dies mid-class, bring it back. The room's data is on disk, and phones reconnect by themselves. */
function keepRunning(name: string, command: string, args: string[]) {
  const child = spawn(command, args, { stdio: "inherit", env });
  running.set(name, child);
  child.on("exit", () => {
    running.delete(name);
    if (stopping) return;
    console.log(`\n${name} stopped. Restarting it.\n`);
    setTimeout(() => stopping || keepRunning(name, command, args), 1000);
  });
}

const alreadyUp = await fetch("http://127.0.0.1:3210/version").then(() => true, () => false);
if (alreadyUp) {
  console.error("The app is already running in another window. Close that one first.");
  process.exit(1);
}

/** Made once and kept in .convex, which git ignores. Opening the page hands it to your browser, so you never type it. */
const passcodeFile = ".convex/teacher-passcode";
const hostPage = ".convex/open-host.html";
function passcode(): string {
  if (!existsSync(passcodeFile)) writeFileSync(passcodeFile, randomBytes(24).toString("hex"), { mode: 0o600 });
  return readFileSync(passcodeFile, "utf8").trim();
}

async function setPasscode() {
  for (let tries = 0; tries < 60; tries++) {
    const up = await fetch("http://127.0.0.1:3210/version").then(() => true, () => false);
    if (up && spawnSync("convex", ["env", "set", "TEACHER_PASSCODE"], { env, input: passcode() }).status === 0) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  console.error("Couldn't set the teacher passcode, so rooms won't open. Stop this and start it again.");
}

step("convex", ["dev", "--once"], 4);
if (!dev) step("next", ["build"]);

keepRunning("Convex", "convex", ["dev", "--tail-logs", "disable"]);
keepRunning("The site", "next", [dev ? "dev" : "start", "-p", port]);
await setPasscode();
writeFileSync(hostPage, `<meta http-equiv="refresh" content="0;url=http://localhost:${port}/host#passcode=${passcode()}">`, { mode: 0o600 });
if (!process.argv.includes("--no-open") && process.platform === "darwin") spawn("open", [hostPage]);
console.log(`\nHost:   http://localhost:${port}/host   (it should open by itself; if it asks for a passcode, open ${hostPage})`);
console.log(lan ? `Phones: http://${lan}:${port}\n` : "No Wi-Fi address found, so phones can't join.\n");
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, stop);
