import type { Environment, Reservation, Task } from "./data_model.ts";
import { get_environment } from "./environment.ts";
import { liveAgent, liveUser } from "./llm.ts";
import { STOP, TRANSFER_LINE, agentText, stopped, type Message, type ToolCall } from "./messages.ts";
import { scoreTask, type Score } from "./score.ts";

export type AgentFn = (history: Message[], env: Environment) => Promise<{ content: string | null; tool_calls: ToolCall[] }>;
export type UserFn = (history: Message[], task: Task) => Promise<string>;

export type Simulation = {
  id: string;
  messages: Message[];
  score: Score;
  termination: "user_stop" | "agent_stop" | "max_steps";
};

const MAX_STEPS = 40;
const MAX_TOOLS_PER_TURN = 8;

/** The reference agent asks before it writes, so it meets the same bar as a model. */
function readback(name: string, args: Record<string, unknown>, env: Environment): string {
  const row = { ...env.db.reservations[String(args.reservation_id)], ...args } as Reservation;
  const verb = { book_reservation: "book", update_reservation: "change this to", cancel_reservation: "cancel" }[name];
  return `Shall I ${verb} a table for ${row.party_size} on ${row.date} at ${row.time}?`;
}

export function goldAgent(task: Task): AgentFn {
  const pending = [...(task.evaluation_criteria?.actions ?? [])].filter((action) => (action.requestor ?? "assistant") === "assistant");
  const changes = pending.some((action) => /^(book|update|cancel)_/.test(action.name));
  let spoken = false;
  let asked = false;
  return async (_history, env) => {
    if (pending[0] && /^(book|update|cancel)_/.test(pending[0].name) && !asked) {
      asked = true;
      return { content: readback(pending[0].name, pending[0].arguments, env), tool_calls: [] };
    }
    const next = pending.shift();
    if (next) return { content: null, tool_calls: [{ id: next.action_id, name: next.name, arguments: next.arguments }] };
    if (spoken) return { content: "Is there anything else?", tool_calls: [] };
    spoken = true;
    const extras = task.evaluation_criteria?.communicate_info ?? [];
    const transfer =
      extras.includes(TRANSFER_LINE) ||
      (task.evaluation_criteria?.actions ?? []).some((action) => action.name === "transfer_to_human_agents");
    const lines = [transfer ? TRANSFER_LINE : changes ? "The requested change is complete." : "No change was made.", ...extras.filter((line) => line !== TRANSFER_LINE)];
    return { content: lines.join(" "), tool_calls: [] };
  };
}

export function goldUser(task: Task): UserFn {
  let started = false;
  return async (history) => {
    if (!started) {
      started = true;
      const info = task.user_scenario.instructions;
      return [info.reason_for_call, info.known_info].filter(Boolean).join(" ");
    }
    const last = [...history].reverse().find((message) => message.role === "assistant" && message.content);
    if (last?.content && /complete|no change|transferred|unavailable|cannot|held|leave/i.test(last.content)) return `Thank you. ${STOP}`;
    if (history.filter((message) => message.role === "user").length > 6) return STOP;
    return "Yes, please go ahead.";
  };
}

export function liveAgentFn(env: Environment): AgentFn {
  return (history) => liveAgent(env.policy, history);
}

export function liveUserFn(): UserFn {
  return (history, task) => {
    const info = task.user_scenario.instructions;
    const text = [
      `Domain: ${info.domain}`,
      `Reason for call: ${info.reason_for_call}`,
      info.known_info ? `Known info: ${info.known_info}` : "",
      info.unknown_info ? `Unknown info: ${info.unknown_info}` : "",
      `Task instructions: ${info.task_instructions}`,
    ]
      .filter(Boolean)
      .join("\n");
    return liveUser(text, history);
  };
}

async function takeTools(agent: AgentFn, env: Environment, messages: Message[]): Promise<boolean> {
  for (let i = 0; i < MAX_TOOLS_PER_TURN; i++) {
    const turn = await agent(messages, env);
    if (turn.tool_calls.length) {
      const call = turn.tool_calls[0];
      messages.push({ role: "assistant", content: null, tool_calls: [call] });
      let result: unknown;
      try {
        result = env.tools.call(call.name, call.arguments);
      } catch (error) {
        result = { error: error instanceof Error ? error.message : String(error) };
      }
      messages.push({
        role: "tool",
        content: typeof result === "string" ? result : JSON.stringify(result),
        tool_call_id: call.id,
        name: call.name,
      });
      continue;
    }
    messages.push({ role: "assistant", content: turn.content ?? "" });
    return (turn.content ?? "").includes(TRANSFER_LINE);
  }
  messages.push({ role: "assistant", content: "I need to stop here." });
  return false;
}

export async function runTask(task: Task, agent: AgentFn, user: UserFn): Promise<Simulation> {
  const env = get_environment();
  const boundAgent: AgentFn = (history) => agent(history, env);
  const messages: Message[] = [];
  messages.push({ role: "assistant", content: "Hi, this is Ava at Olive & Oak. How can I help?" });
  let termination: Simulation["termination"] = "max_steps";
  for (let step = 0; step < MAX_STEPS; step++) {
    const spoken = await user(messages, task);
    messages.push({ role: "user", content: spoken });
    if (stopped(spoken)) {
      termination = "user_stop";
      break;
    }
    const transferred = await takeTools(boundAgent, env, messages);
    if (transferred || agentText(messages).includes(TRANSFER_LINE)) {
      termination = "agent_stop";
      break;
    }
  }
  return { id: task.id, messages, score: scoreTask(task, messages, env.tools.hash()), termination };
}

export async function runSuite(tasks: Task[], mode: "gold" | "live"): Promise<Simulation[]> {
  const out: Simulation[] = [];
  for (const task of tasks) {
    const env = get_environment();
    const agent = mode === "live" ? liveAgentFn(env) : goldAgent(task);
    const user = mode === "live" ? liveUserFn() : goldUser(task);
    out.push(await runTask(task, agent, user));
  }
  return out;
}
