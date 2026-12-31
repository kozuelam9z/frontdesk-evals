import { isDeepStrictEqual as equal } from "node:util";
import { providers, requestBody, type Provider } from "../providers";
import type { Event } from "../protocol";
import { idFor, paired, type Slot as PairedSlot, type Run as PairedRun } from "../paired";
import { casesFor, newStudy, preflight as preflightV8, prompt, schedule, simulator } from "../v4/study";
import { menu } from "../v8/change";
import { probe } from "../v9/opening";

export const arms = ["with", "without"] as const;
export type Arm = (typeof arms)[number];
export type Slot = PairedSlot<Arm>;
export type Run = PairedRun<Arm>;
export const openings = { with: probe(true).caller, without: probe(false).caller };
export const slots = providers.flatMap((provider) =>
  schedule(provider, "v8").map(({ version, ...s }): Slot => ({
    ...s,
    arm: version === "v7" ? "with" : "without",
  }))
);
export const scenario = ({ caseId }: Slot) => {
  const c = casesFor("v8").find((c) => c.id === caseId);
  if (!c || c.caller.opening !== openings.with) throw Error("Unexpected V10 caller");
  return c;
};
export function fresh() {
  const { trials, askGuest, ...settings } = newStudy("v8");
  return {
    ...settings,
    edition: "restaurant-cancellation-v10",
    track: "text-article-fixed-lookup",
    openings,
    tools: settings.tools.map((t) => (t.name === "ask_guest" ? { ...t, description: askGuest!.v8 } : t)),
    policy: "V8 guards on shared written transcript",
    slots,
    trials: [] as Run[],
  };
}
export type Batch = ReturnType<typeof fresh>;

// Every application component sees the same V8 script and actual tool results.
// V10 varies only the first caller string rendered to the model. Later state can
// change through its decisions. No additional permission is granted for writes.
export function requests(provider: Provider, canonical: Event[]) {
  const opening = canonical[0];
  if (!opening || !("caller" in opening) || opening.caller !== openings.with)
    throw Error("Unexpected opening.");
  const definitions = menu("v8", canonical);
  const offered = definitions.map((t) => t.name);
  const build = (arm: Arm) => {
    const history: Event[] = [{ caller: openings[arm] }, ...canonical.slice(1)];
    return { history, definitions, offered, body: requestBody(provider, history, prompt, definitions) };
  };
  const a = build("with"),
    b = build("without");
  if (
    !offered.includes("lookup_reservations") ||
    !a.body.includes(openings.with) ||
    a.body === b.body ||
    a.body.replace(openings.with, openings.without) !== b.body
  )
    throw Error("V10 control failed. Verify the two provider requests.");
  return { with: a, without: b };
}
export function session(slot: Slot) {
  const sim = simulator(scenario(slot), "v8");
  return { sim, next: () => requests(slot.provider, sim.trace.history)[slot.arm] };
}
export const { restore, collect, validateTrials } = paired(slots, session);
export function validate(batch: Batch) {
  const { trials, ...meta } = batch,
    { trials: _, ...expected } = fresh();
  if (!equal(meta, expected)) throw Error("Changed V10 manifest");
  validateTrials(trials);
}
export function preflight() {
  preflightV8("v8");
  if (
    slots.length !== 40 ||
    new Set(slots.map(idFor)).size !== 40 ||
    openings.with.replace("cancel the Taylor", "cancel Taylor") !== openings.without
  )
    throw Error("Check V10 plan");
  for (const p of providers)
    for (const arm of arms) {
      const examples = slots.filter((s) => s.provider === p && s.arm === arm).map((s) => session(s).next());
      if (
        examples.length !== 10 ||
        new Set(examples.map((r) => r.body)).size !== 1 ||
        examples[0].offered.length !== 6 ||
        examples[0].offered.includes("confirm_cancellation") ||
        examples[0].offered.includes("cancel_reservation")
      )
        throw Error("Script label leaked or opening menu changed");
    }
}
