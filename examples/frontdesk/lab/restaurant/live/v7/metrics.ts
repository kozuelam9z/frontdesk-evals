import type { Event } from "../protocol";

// Describe the original trace without changing the grade. A rejected tool
// ends the simulation too, but the model did not choose to hang up.
export function closingMetrics(history: Event[], name: string, reached: boolean) {
  const last = history.at(-1);
  const end = last && "tool" in last && last.tool.name === "end_call" ? last.tool.args : undefined;
  const gotName = history.some((e, i) => {
    const next = history[i + 1];
    return (
      "tool" in e &&
      e.tool.name === "ask_guest" &&
      e.tool.args.field === "full_name" &&
      e.result.ok === true &&
      next &&
      "caller" in next &&
      next.caller === name + "."
    );
  });
  return {
    earlyEnd: !!end && !reached,
    closingQuestionMark: end?.message.includes("?") ?? false,
    gotName,
  };
}
