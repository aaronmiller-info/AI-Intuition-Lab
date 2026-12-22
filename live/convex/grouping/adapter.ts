import { buildMessages, REPLY_SCHEMA, type GroupingInput } from "./prompt.ts";

/**
 * The one place that talks to a model. Any service with an OpenAI-style
 * /chat/completions address works, including Ollama on this computer. To use a
 * service with a different shape, replace this file.
 */
export type GroupingService = { baseUrl: string; model: string; apiKey?: string };

const TIMEOUT_MS = 40_000;

/** Returns the model's reply as text. Throws if the service fails or is too slow. */
export async function askForGroups(service: GroupingService, input: GroupingInput): Promise<string> {
  const response = await fetch(`${service.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(service.apiKey && { Authorization: `Bearer ${service.apiKey}` }),
    },
    body: JSON.stringify({
      model: service.model,
      messages: buildMessages(input),
      response_format: { type: "json_schema", json_schema: { name: "groups", strict: true, schema: REPLY_SCHEMA } },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // The body could repeat what was sent, so only the status goes into the error.
  if (!response.ok) throw new Error(`The grouping service answered ${response.status}.`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}
