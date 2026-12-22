import { AutoModelForCausalLM, AutoTokenizer, env, type PreTrainedModel, type PreTrainedTokenizer } from "@huggingface/transformers";
import stored from "@/content/stored-model-results.json";
import { agrees, MODEL } from "@/shared/modelResult";
import { nextTokens } from "@/shared/runModel";

export type ToWorker = { type: "load" } | { type: "run"; id: number; text: string };
export type FromWorker =
  | { type: "progress"; fraction: number }
  | { type: "ready" }
  | { type: "failed"; reason: string }
  | { type: "result"; id: number; result: Awaited<ReturnType<typeof nextTokens>> | null };

/**
 * The library asks the network whether the tokenizer file exists, and forgets
 * the pinned revision when it does. We know it exists, so answer here. Without
 * this, a downloaded model won't load when the network is down.
 */
const realFetch = env.fetch;
env.fetch = async (input, init) =>
  String(input).endsWith("/resolve/main/tokenizer_config.json") ? new Response("") : await realFetch(input, init);

const post = (message: FromWorker) => self.postMessage(message);
let loaded: { tokenizer: PreTrainedTokenizer; model: PreTrainedModel } | null = null;

async function load() {
  const { id, revision, dtype } = MODEL;
  const tokenizer = await AutoTokenizer.from_pretrained(id, { revision });
  const model = await AutoModelForCausalLM.from_pretrained(id, {
    revision,
    dtype,
    device: "wasm",
    progress_callback: (p) => {
      if (p.status === "progress_total") post({ type: "progress", fraction: p.progress / 100 });
    },
  });
  // Before trusting this browser, check the model against a saved result.
  const [text, saved] = Object.entries(stored)[0]!;
  if (!agrees(await nextTokens(tokenizer, model, text), saved)) {
    throw new Error("This computer's result doesn't match the saved one.");
  }
  loaded = { tokenizer, model };
}

let queue: Promise<void> = Promise.resolve();

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  queue = queue.then(async () => {
    try {
      if (data.type === "load") {
        if (!loaded) await load();
        post({ type: "ready" });
      } else {
        const result = loaded && (await nextTokens(loaded.tokenizer, loaded.model, data.text));
        post({ type: "result", id: data.id, result });
      }
    } catch (error) {
      console.error(error);
      if (data.type === "load") post({ type: "failed", reason: String(error) });
      else post({ type: "result", id: data.id, result: null });
    }
  });
};
