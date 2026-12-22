/**
 * A pretend sorting service for rehearsing Check without a model. It knows the
 * made-up answers and sorts them by their answer key after two seconds. It says
 * nothing about how well a real model sorts; sorting.ts measures that.
 */
import { createServer } from "node:http";
import { MADE_UP, type Want } from "./made-up-answers.ts";

const GROUPS: Record<Want, [kind: string, label: string]> = {
  sound: ["sound", "Everything in the chat affects the answer"],
  partly: ["partly", "A new chat helps it focus"],
  room: ["mistaken", "The chat ran out of room"],
  forgot: ["mistaken", "It forgot the earlier messages"],
  learned: ["mistaken", "It learned from the other topics"],
  smarter: ["mistaken", "A new chat is a smarter model"],
  other: ["mistaken", "The plan would be the same"],
  unclear: ["unclear", "Can't tell what they think"],
};

createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  const answers = [...(JSON.parse(body) as { messages: { content: string }[] }).messages[1]!.content.matchAll(/^\{"number".*$/gm)]
    .map((m) => JSON.parse(m[0]) as { number: number; text: string });
  const groups = Object.entries(GROUPS).map(([want, [kind, label]]) => ({
    kind,
    label,
    answers: answers.filter((a) => (MADE_UP.find((m) => m.text === a.text)?.want ?? "partly") === want).map((a) => a.number),
  }));
  setTimeout(() => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ groups }) } }] }));
  }, 2000);
}).listen(3299, "127.0.0.1", () => console.log("Stand-in sorter on http://127.0.0.1:3299/v1"));
