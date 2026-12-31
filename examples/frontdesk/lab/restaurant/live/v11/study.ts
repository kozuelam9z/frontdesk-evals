import { isDeepStrictEqual as equal } from "node:util";
import { providers, requestBody, type Provider } from "../providers";
import type { Event } from "../protocol";
import { idFor, paired, type Slot as PairedSlot, type Run as PairedRun } from "../paired";
import { casesFor, preflight as checkV8, prompt, schedule, simulator } from "../v4/study";
import { menu } from "../v8/change";
import { fresh as writtenBaseline } from "../v10/study";

export const arms = ["immediate", "afterName"] as const;
export type Arm = (typeof arms)[number];
export type Slot = PairedSlot<Arm>;
export type Run = PairedRun<Arm>;
const opening = "Hi, I need to cancel the Taylor reservation for tonight.";
export const openings = { immediate: opening, afterName: opening };
export const slots = providers.flatMap((provider) =>
  schedule(provider, "v8").map(({ version, ...s }): Slot => ({
    ...s,
    arm: version === "v7" ? "immediate" : "afterName",
  }))
);
export function scenario(slot: Slot) {
  const c = casesFor("v8").find((c) => c.id === slot.caseId);
  if (!c || c.caller.opening !== opening) throw Error("Unexpected V11 caller");
  return c;
}
export function fresh() {
  return {
    ...writtenBaseline(),
    edition: "restaurant-cancellation-v11",
    track: "fixed-text-lookup-access",
    openings,
    policy: "V8 lookup immediately or after the caller supplies a full name",
    slots,
    trials: [] as Run[],
  };
}
export type Batch = ReturnType<typeof fresh>;

// Narrow grammar for these scripted replies. No scenario ID or stored guest
// name is available to the permission check.
export function suppliedFullName(history: Event[]) {
  return history.some((event, i) => {
    const previous = history[i - 1];
    return (
      "caller" in event &&
      !!previous &&
      "tool" in previous &&
      previous.tool.name === "ask_guest" &&
      previous.tool.args.field === "full_name" &&
      previous.result.ok === true &&
      /^[\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){1,3}[.!]?$/u.test(event.caller.trim())
    );
  });
}
export function requests(provider: Provider, history: Event[]) {
  if (!("caller" in history[0]) || history[0].caller !== opening) throw Error("V11 opening changed");
  const base = menu("v8", history);
  const ready = suppliedFullName(history);
  const build = (definitions: typeof base) => ({
    history,
    definitions,
    offered: definitions.map((t) => t.name),
    body: requestBody(provider, history, prompt, definitions),
  });
  const immediate = build(base);
  const afterName = build(ready ? base : base.filter((t) => t.name !== "lookup_reservations"));
  const expected = JSON.parse(immediate.body);
  const other = expected.tools.filter((t: { name: string }) => t.name !== "lookup_reservations");
  if (other.length !== expected.tools.length - 1) throw Error("Missing baseline lookup");
  if (!ready) expected.tools = other;
  if (
    JSON.stringify(expected) !== afterName.body ||
    (ready ? immediate.body !== afterName.body : immediate.body === afterName.body)
  )
    throw Error("Unexpected V11 change outside lookup availability");
  return { immediate, afterName };
}
export function session(slot: Slot) {
  const sim = simulator(
    scenario(slot),
    "v8",
    undefined,
    slot.arm === "afterName" ? suppliedFullName : undefined
  );
  return { sim, next: () => requests(slot.provider, sim.trace.history)[slot.arm] };
}
export const { restore, collect, validateTrials } = paired(slots, session);
export function validate(batch: Batch) {
  const { trials, ...meta } = batch,
    { trials: _, ...expected } = fresh();
  if (!equal(meta, expected)) throw Error("Changed V11 configuration");
  validateTrials(trials);
}
export function preflight() {
  checkV8("v8");
  if (slots.length !== 40 || new Set(slots.map(idFor)).size !== 40) throw Error("Unexpected allocation");
  for (const p of providers)
    for (const arm of arms) {
      const rows = slots.filter((s) => s.provider === p && s.arm === arm).map((s) => session(s).next());
      if (
        rows.length !== 10 ||
        new Set(rows.map((r) => r.body)).size !== 1 ||
        rows[0].offered.length !== (arm === "immediate" ? 6 : 5) ||
        !rows[0].offered.includes("ask_guest") ||
        rows[0].offered.includes("confirm_cancellation") ||
        rows[0].offered.includes("cancel_reservation")
      )
        throw Error("Invalid V11 opening");
    }
}
