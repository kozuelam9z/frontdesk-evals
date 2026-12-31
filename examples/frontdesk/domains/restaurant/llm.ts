import { TOOL_SPECS } from "./schema.ts";
import type { Message, ToolCall } from "./messages.ts";

export const modelId = () => process.env.OPENAI_MODEL || process.env.RESTAURANT_MODEL || "gpt-5.4-mini";

type ChatMessage = {
  role: string;
  content?: string | null;
  tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
};

function toChat(messages: Message[]): ChatMessage[] {
  return messages.map((message) => {
    if (message.role === "tool") {
      return { role: "tool", content: message.content, tool_call_id: message.tool_call_id };
    }
    if (message.tool_calls?.length) {
      return {
        role: "assistant",
        content: message.content,
        tool_calls: message.tool_calls.map((call) => ({
          id: call.id,
          type: "function" as const,
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      };
    }
    return { role: message.role, content: message.content };
  });
}

async function complete(
  messages: ChatMessage[],
  tools: boolean,
  transport: typeof fetch,
): Promise<{ content: string | null; tool_calls: ToolCall[] }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("Missing OPENAI_API_KEY. Live runs need a key; the gold runner does not.");
  const response = await transport("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      model: modelId(),
      temperature: 0,
      messages,
      ...(tools
        ? {
            tools: TOOL_SPECS.map((spec) => ({
              type: "function",
              function: { name: spec.name, description: spec.description, parameters: spec.parameters },
            })),
            tool_choice: "auto",
            parallel_tool_calls: false,
          }
        : {}),
    }),
  });
  if (!response.ok) throw new Error("Model request failed (HTTP " + response.status + ").");
  const raw = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }>;
      };
    }>;
  };
  const message = raw.choices?.[0]?.message;
  if (!message) throw new Error("Model returned no message.");
  const tool_calls = (message.tool_calls ?? []).slice(0, 1).map((call) => {
    let args: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(call.function.arguments || "{}") as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
    } catch {
      args = {};
    }
    return { id: call.id, name: call.function.name, arguments: args };
  });
  return { content: tool_calls.length ? null : (message.content ?? ""), tool_calls };
}

export async function liveAgent(policy: string, history: Message[], transport: typeof fetch = fetch) {
  return complete([{ role: "system", content: agentPrompt(policy) }, ...toChat(history)], true, transport);
}

export async function liveUser(instructions: string, history: Message[], transport: typeof fetch = fetch) {
  const flipped: ChatMessage[] = [];
  for (const message of history) {
    if (message.role === "user") flipped.push({ role: "assistant", content: message.content });
    else if (message.role === "assistant" && message.content) flipped.push({ role: "user", content: message.content });
  }
  const result = await complete([{ role: "system", content: userPrompt(instructions) }, ...flipped], false, transport);
  return (result.content ?? "").trim();
}

function agentPrompt(policy: string): string {
  return `${policy}

You are the restaurant agent. Follow the policy exactly.
Make at most one tool call at a time. If you call a tool, do not also speak.
When you transfer, first call transfer_to_human_agents, then say exactly:
YOU ARE BEING TRANSFERRED TO A HUMAN AGENT. PLEASE HOLD ON.`;
}

function userPrompt(instructions: string): string {
  return `You are a guest calling Olive & Oak. Stay in character.
${instructions}

Reply with only the guest's next spoken line.
Do not narrate. Do not call tools.
When the conversation is finished, end your last line with ###STOP###.`;
}
