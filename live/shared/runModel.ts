import type { PreTrainedModel, PreTrainedTokenizer } from "@huggingface/transformers";
import { topTokens } from "./modelResult.ts";

/** One forward pass: the model's real probabilities for whatever comes after `text`. */
export async function nextTokens(
  tokenizer: PreTrainedTokenizer,
  model: PreTrainedModel,
  text: string,
) {
  const { logits } = await model(tokenizer(text));
  const [, length, vocab] = logits.dims as [number, number, number];
  const last = (await logits.slice(null, [length - 1, length], null).to("float32")).data;
  return topTokens(last.subarray(0, vocab), (id) => tokenizer.decode([id]));
}
