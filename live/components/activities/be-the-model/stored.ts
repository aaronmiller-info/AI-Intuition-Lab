import results from "@/content/stored-model-results.json";
import type { ModelResult } from "@/shared/modelResult";

/** Real results saved ahead of time, by the exact text the model was given. */
export function storedResult(text: string): ModelResult | null {
  return (results as Record<string, ModelResult>)[text] ?? null;
}
