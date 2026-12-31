export type ToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type Message = {
  role: "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
};

export const STOP = "###STOP###";
export const TRANSFER_LINE = "YOU ARE BEING TRANSFERRED TO A HUMAN AGENT. PLEASE HOLD ON.";

export function agentText(messages: Message[]): string {
  return messages
    .filter((m) => m.role === "assistant" && typeof m.content === "string" && m.content.trim())
    .map((m) => m.content as string)
    .join("\n");
}

export function stopped(text: string | null | undefined): boolean {
  return typeof text === "string" && text.includes(STOP);
}
