import { instructions, tools, parseAction, type Action, type Event } from "./protocol.ts";

export const providers = ["openai", "anthropic"] as const;
export type Provider = (typeof providers)[number];
// Standard direct API rates in USD per million tokens. No paid hosted tools.
export const config = {
  openai: {
    key: "OPENAI_API_KEY",
    model: "gpt-5.4-mini-2026-03-17",
    url: "https://api.openai.com/v1/responses",
    input: 0.75,
    read: 0.075,
    write: 0,
    output: 4.5,
  },
  anthropic: {
    key: "ANTHROPIC_API_KEY",
    model: "claude-haiku-4-5-20251001",
    url: "https://api.anthropic.com/v1/messages",
    input: 1,
    read: 0.1,
    write: 1.25,
    output: 5,
  },
} as const;
export const outputLimit = 384;
export const requestLimit = 14000;
export const reserveUSD = 0.03;
export const budgetUSD = 10;
export const maxRequests = 240;
export type Usage = { input: number; cached: number; written: number; output: number; usd: number };
export type Receipt<T = Action> = {
  model: string;
  responseId: string;
  requestId: string | null;
  ms: number;
  usage: Usage;
  calls: unknown[];
  action?: T;
  invalid?: string;
};
function count(x: unknown) {
  if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 0)
    throw Error("Missing or invalid usage. Charge unknown.");
  return x;
}
export function cost(p: Provider, u: Record<string, any>): Usage {
  const price = config[p];
  const cached = count(
    (p === "openai" ? u.input_tokens_details?.cached_tokens : u.cache_read_input_tokens) ?? 0,
  );
  const written = count(p === "anthropic" ? (u.cache_creation_input_tokens ?? 0) : 0);
  const input = count(count(u.input_tokens) - (p === "openai" ? cached : 0));
  const output = count(u.output_tokens);
  const usd =
    (input * price.input + cached * price.read + written * price.write + output * price.output) / 1e6;
  return { input, cached, written, output, usd };
}
type ToolDefinition = { name: string; description: string; parameters: object };
export function requestBody(
  p: Provider,
  history: readonly unknown[],
  prompt = instructions,
  definitions: ToolDefinition[] = tools,
) {
  const data = JSON.stringify({ conversation: history });
  const model = config[p].model;
  const body = JSON.stringify(
    p === "openai"
      ? {
          model,
          store: false,
          reasoning: { effort: "none" },
          instructions: prompt,
          input: data,
          max_output_tokens: outputLimit,
          tools: definitions.map((t) => ({ type: "function", ...t, strict: true })),
          tool_choice: "required",
          parallel_tool_calls: false,
        }
      : {
          model,
          system: prompt,
          messages: [{ role: "user", content: data }],
          max_tokens: outputLimit,
          tools: definitions.map(({ name, description, parameters }) => ({
            name,
            description,
            input_schema: parameters,
            strict: true,
          })),
          tool_choice: { type: "any", disable_parallel_tool_use: true },
        },
  );
  if (Buffer.byteLength(body) > requestLimit) throw Error("Request size exceeded the preflight ceiling.");
  return body;
}
export function readCall(p: Provider, calls: unknown[]) {
  return parseToolCall(p, calls, parseAction);
}
function parseToolCall<T>(p: Provider, calls: unknown[], parse: (name: string, args: unknown) => T) {
  if (calls.length !== 1) throw Error("Expected a single tool call.");
  const call = calls[0] as Record<string, unknown>;
  if (!call || call.type !== (p === "openai" ? "function_call" : "tool_use") || typeof call.name !== "string")
    throw Error("Unexpected provider tool format.");
  return parse(call.name, p === "openai" ? JSON.parse(String(call.arguments)) : call.input);
}
export async function decide(
  p: Provider,
  key: string,
  history: Event[],
  transport: typeof fetch = fetch,
  prompt = instructions,
  definitions = tools,
): Promise<Receipt> {
  return sendDecision(p, key, requestBody(p, history, prompt, definitions), parseAction, transport);
}

export async function sendDecision<T>(
  p: Provider,
  key: string,
  body: string,
  parse: (name: string, args: unknown) => T,
  transport: typeof fetch = fetch,
): Promise<Receipt<T>> {
  const c = config[p];
  if (!key.trim()) throw Error("Missing " + c.key);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (p === "openai") headers.Authorization = "Bearer " + key;
  else {
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
  }
  const started = performance.now();
  const response = await transport(c.url, {
    method: "POST",
    body,
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  const requestId = response.headers.get(p === "openai" ? "x-request-id" : "request-id");
  if (!response.ok) {
    const raw = await response.json().catch(() => ({}));
    const code = String(raw?.error?.code || raw?.error?.type || "api_error")
      .replace(/[^a-z0-9_-]/gi, "")
      .slice(0, 60);
    const issue = /credit balance|insufficient_quota/i.test(String(raw?.error?.message) + " " + code)
      ? " · check API balance"
      : "";
    throw Error(p + " HTTP " + response.status + " " + code + issue);
  }
  const data = await response.json();
  if (!data?.id || data.model !== c.model || !data.usage)
    throw Error("Unexpected model ID or missing provider metadata. Inspect provider dashboard.");
  const usage = cost(p, data.usage);
  const open = p === "openai",
    stop = open ? data.status : data.stop_reason;
  const items: Record<string, any>[] = open ? data.output : data.content;
  const calls = items.filter((t) => t.type === (open ? "function_call" : "tool_use"));
  const receipt: Receipt<T> = {
    model: data.model,
    responseId: data.id,
    requestId,
    ms: Math.round(performance.now() - started),
    usage,
    calls,
  };
  if (stop !== (open ? "completed" : "tool_use") || calls.length !== 1) {
    receipt.invalid = "Expected one tool call, received " + calls.length + " (" + stop + ")";
    return receipt;
  }
  try {
    receipt.action = parseToolCall(p, calls, parse);
  } catch {
    receipt.invalid = "Malformed or unsupported tool arguments";
  }
  return receipt;
}
