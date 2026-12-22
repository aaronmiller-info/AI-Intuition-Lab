/**
 * Runs the model on every opening sentence and stores its real numbers. Then it
 * adds the model's own most likely token and repeats, so a person working alone
 * can watch the sentence grow without downloading the model.
 */
import { writeFileSync } from "node:fs";
import { AutoModelForCausalLM, AutoTokenizer, env } from "@huggingface/transformers";
import { OPENINGS } from "../content/public.ts";
import { MODEL, type ModelResult } from "../shared/modelResult.ts";
import { nextTokens } from "../shared/runModel.ts";

env.cacheDir = "./.models";
const { id, revision, dtype, name } = MODEL;
console.log(`Loading ${name} (${MODEL.downloadSize} the first time)…`);
const tokenizer = await AutoTokenizer.from_pretrained(id, { revision });
const model = await AutoModelForCausalLM.from_pretrained(id, { revision, dtype });
const computedOn = new Date().toISOString().slice(0, 10);

/** Words the saved path grows by. */
const STEPS = 6;
const results: Record<string, ModelResult> = {};
for (const { text: opening } of OPENINGS) {
  let text = opening;
  for (let step = 0; step <= STEPS; step++) {
    const found = await nextTokens(tokenizer, model, text);
    results[text] = { model: name, source: "stored", computedOn, ...found };
    const next = found.tokens[0]!.text;
    if (/\n|<\|/.test(next)) break;
    if (step < STEPS) text += next;
  }
  const { tokens } = results[opening]!;
  console.log(`${opening} … ${tokens.slice(0, 4).map((t) => `${t.text.trim()} ${(t.p * 100).toFixed(1)}%`).join(", ")}`);
  console.log(`   → ${text}`);
}
writeFileSync("content/stored-model-results.json", JSON.stringify(results, null, 2) + "\n");
