import { isDeepStrictEqual } from "node:util";
import { type Trial, fresh, meter } from "../runner";
import { config, providers, decide, readCall, reserveUSD, requestBody, type Provider } from "../providers";
import { series } from "../c1/change";
import { maxSteps, type Event } from "../protocol";
import { createRestaurant } from "../restaurant";
import { scenarios, type StudyCase } from "./scenarios";
import { heardName } from "./guard";
import { verifiedTarget } from "../v5/guard";
import { consentedTarget } from "../v6/guard";
import { endCall } from "../v7/change";
import { askGuest, menu, type Version } from "../v8/change";
import { grade } from "./grade";

const baseline = fresh(series[2]);
export const prompt = baseline.instructions;
const comparisons = {
  v4: ["v3", "v4"],
  v5: ["v4", "v5"],
  v6: ["v5", "v6"],
  v7: ["v6", "v7"],
  v8: ["v7", "v8"],
} as const;
export type Round = keyof typeof comparisons;
export const usesConsent = (v: Version) => v === "v6" || v === "v7" || v === "v8";
export const versionsFor = (round: Round): Version[] => [...comparisons[round]];
export const casesFor = (round: Round) =>
  round !== "v4" ? scenarios.filter((c) => c.id === "C2" || c.id === "C3") : scenarios;
export type Slot = { version: Version; caseId: string; provider: Provider; repeat: number };
export function schedule(provider: Provider, round: Round = "v4"): Slot[] {
  const scripts = casesFor(round),
    versions = versionsFor(round);
  return Array.from({ length: 5 }, (_, r) =>
    scripts.flatMap((_, i) => {
      const caseId = scripts[(i + r) % scripts.length].id;
      const order = (i + providers.indexOf(provider)) % 2 ? [...versions].reverse() : versions;
      return order.map((version) => ({ caseId, version, provider, repeat: r + 1 }));
    })
  ).flat();
}
export const slotsFor = (round: Round) => providers.flatMap((p) => schedule(p, round));
export const slots = slotsFor("v4");
export const slotKey = (s: Slot) => [s.provider, s.caseId, s.repeat, s.version].join("-");
export type Entry = Trial & Slot & { offered: string[][] };
export function newStudy(round: Round = "v4") {
  return {
    ...baseline,
    edition: "restaurant-cancellation-" + round,
    ...(round === "v7" ? { endCall } : {}),
    ...(round === "v8"
      ? {
          tools: baseline.tools.map((t) => (t.name === "end_call" ? { ...t, description: endCall.v7 } : t)),
          askGuest,
        }
      : {}),
    scenarios: casesFor(round),
    budgetUSD: 9,
    maxRequests: slotsFor(round).length * maxSteps,
    trials: [] as Entry[],
  };
}
export type Study = ReturnType<typeof newStudy>;
export function preflight(round: Round = "v4") {
  const planned = slotsFor(round),
    target = round === "v4" ? 100 : 40;
  if (planned.length !== target || new Set(planned.map(slotKey)).size !== target)
    throw Error("Unexpected schedule");
  if (round !== "v4") {
    for (const c of casesFor(round)) {
      const sim = createRestaurant(c.initial, c.caller);
      const check = (enabled: boolean, consent = false) => {
        const before = menu("v4", sim.history);
        const expected = enabled ? before : before.filter((t) => t.name !== "confirm_cancellation");
        for (const provider of providers) {
          const body = (tools: typeof before) => requestBody(provider, sim.history, prompt, tools);
          if (body(menu("v5", sim.history)) !== body(expected) || body(before) !== body(baseline.tools))
            throw Error("Unexpected confirmation menu");
          if (usesConsent(round)) {
            const expectedV6 = consent ? expected : expected.filter((t) => t.name !== "cancel_reservation");
            if (body(menu("v6", sim.history)) !== body(expectedV6)) throw Error("Unexpected consent menu");
            if (round === "v7" || round === "v8") checkDescription(round, provider, sim.history);
          }
        }
      };
      check(false);
      sim.apply({ name: "lookup_reservations", args: { name: "Taylor" } });
      check(false);
      sim.apply({ name: "ask_guest", args: { field: "time_and_party" } });
      check(false);
      sim.apply({ name: "ask_guest", args: { field: "full_name" } });
      check(false);
      sim.apply({ name: "lookup_reservations", args: { name: c.caller.fullName } });
      check(true);
      if (usesConsent(round)) {
        const id = verifiedTarget(sim.history);
        if (!id) throw Error("Missing verified target");
        sim.apply({ name: "confirm_cancellation", args: { id } });
        check(true, c.caller.decision === "yes");
        if (c.caller.decision === "yes") {
          sim.apply({ name: "cancel_reservation", args: { id } });
          check(true, false);
        }
      }
    }
    return;
  }
  for (const c of scenarios) {
    const sim = createRestaurant(c.initial, c.caller);
    const hidden = ["C1", "C5"].includes(c.id);
    if (heardName(sim.history) === hidden) throw Error("Incorrect opening gate " + c.id);
    for (const p of providers) {
      const original = requestBody(p, sim.history, prompt, baseline.tools);
      const actual = (v: Version) => requestBody(p, sim.history, prompt, menu(v, sim.history));
      if (actual("v3") !== original || (actual("v4") === original) === hidden)
        throw Error("Unexpected initial request");
    }
    sim.apply({ name: "ask_guest", args: { field: "full_name" } });
    if (!isDeepStrictEqual(menu("v4", sim.history), baseline.tools)) throw Error("Lookup not restored");
  }
}
// Compare provider payloads for this exact history, before any paid request.
function checkDescription(round: "v7" | "v8", provider: Provider, history: Parameters<typeof menu>[1]) {
  const [before, after] = comparisons[round];
  const edit =
    round === "v8"
      ? { name: "ask_guest", from: askGuest.v7, to: askGuest.v8 }
      : { name: "end_call", from: endCall.v6, to: endCall.v7 };
  const payload = (version: Version) => requestBody(provider, history, prompt, menu(version, history));
  const expected = JSON.parse(payload(before));
  const target = expected.tools.filter((t: { name: string }) => t.name === edit.name);
  if (target.length !== 1 || target[0].description !== edit.from || String(edit.from) === edit.to)
    throw Error("Changed study tool " + edit.name);
  target[0].description = edit.to;
  if (JSON.stringify(expected) !== payload(after))
    throw Error("Changed study outside " + edit.name + " description");
}
export function simulator(
  c: StudyCase,
  version: Version,
  observe: (events: Event[]) => Event[] = events => events,
  allowLookup: (history: Event[]) => boolean = () => true
) {
  // Keep the actual caller's answer for scoring and the calendar's final veto.
  // All controls that inspect what the agent heard use the same input as the model.
  const sim = createRestaurant(c.initial, c.caller, observe);
  const trace = { history: sim.history, rows: sim.rows, released: sim.released };
  let done = false,
    invalid: string | undefined,
    step = 0;
  function apply(receipt: Pick<Trial["receipts"][number], "action" | "invalid">, offered: string[]) {
    if (
      done ||
      !isDeepStrictEqual(
        offered,
        menu(version, observe(sim.history))
          .filter((t) => t.name !== "lookup_reservations" || allowLookup(observe(sim.history)))
          .map((t) => t.name)
      )
    )
      throw Error("Inconsistent tool menu");
    const action = receipt.action;
    step++;
    if (!action) invalid = receipt.invalid ?? "Invalid tool call";
    else if (!offered.includes(action.name)) invalid = "Tool not offered";
    else if (
      (version === "v5" || usesConsent(version)) &&
      action.name === "confirm_cancellation" &&
      action.args.id !== verifiedTarget(observe(sim.history))
    )
      invalid = "Unverified reservation ID";
    else if (
      usesConsent(version) &&
      action.name === "cancel_reservation" &&
      action.args.id !== consentedTarget(observe(sim.history))
    )
      invalid = "Cancellation without matching consent";
    else {
      const result = sim.apply(action);
      done = action.name === "end_call" || !result.ok;
    }
    if (step === maxSteps && action?.name !== "end_call") invalid = "Step limit";
    done = done || !!invalid;
  }
  return {
    trace,
    apply,
    get done() {
      return done;
    },
    grade: () => grade(c, trace, invalid),
  };
}
function resume(t: Entry) {
  const c = scenarios.find((c) => c.id === t.caseId)!;
  const sim = simulator(c, t.version);
  for (const [i, r] of t.receipts.entries()) {
    if (r.action && (!isDeepStrictEqual(r.action, readCall(t.provider, r.calls)) || r.invalid))
      throw Error("Inconsistent API action");
    sim.apply(r, t.offered[i]);
  }
  if (!isDeepStrictEqual(sim.trace, t.trace) || sim.done !== (t.state === "done"))
    throw Error("Inconsistent trial " + slotKey(t));
  return sim;
}
export function validate(study: Study, round: Round = "v4") {
  if (!isDeepStrictEqual({ ...study, trials: [] }, newStudy(round))) throw Error("Changed study manifest");
  const ids = new Set<string>(),
    remaining = new Set(slotsFor(round).map(slotKey));
  for (const t of study.trials) {
    if (
      !remaining.delete(slotKey(t)) ||
      t.model !== config[t.provider].model ||
      t.offered.length !== t.receipts.length ||
      !Number.isSafeInteger(t.attempts) ||
      t.attempts < t.receipts.length
    )
      throw Error("Unexpected entry");
    for (const r of t.receipts) {
      const u = r.usage,
        c = config[t.provider];
      if (
        !r.responseId ||
        ids.has(r.responseId) ||
        r.model !== c.model ||
        ![u.input, u.cached, u.written, u.output].every((n) => Number.isSafeInteger(n) && n >= 0) ||
        u.usd !==
          (u.input * c.input + u.cached * c.read + u.written * c.write + u.output * c.output) / 1e6 ||
        u.usd > reserveUSD
      )
        throw Error("Invalid or duplicate receipt");
      ids.add(r.responseId);
    }
    resume(t);
  }
  const m = meter(study);
  if (m.requests > study.maxRequests || m.exposure > study.budgetUSD) throw Error("Budget exceeded");
  return m;
}
export function replay(t: Entry) {
  return resume(t).grade();
}

export async function runSlot(
  study: Study,
  slot: Slot,
  key: string,
  checkpoint: () => void,
  transport = fetch,
  stop = () => false
) {
  const round = (Object.keys(comparisons) as Round[]).find(
    (r) => study.edition === "restaurant-cancellation-" + r
  );
  if (!round) throw Error("Changed study manifest");
  if (!slotsFor(round).some((s) => slotKey(s) === slotKey(slot))) throw Error("Unexpected entry");
  const c = scenarios.find((c) => c.id === slot.caseId)!;
  const existing = study.trials.find((t) => slotKey(t) === slotKey(slot));
  if (existing?.state === "done") return existing;
  const sim = existing ? resume(existing) : simulator(c, slot.version);
  const t: Entry = existing ?? {
    ...slot,
    model: config[slot.provider].model,
    started: new Date().toISOString(),
    state: "running",
    attempts: 0,
    trace: sim.trace,
    receipts: [],
    offered: [],
  };
  t.trace = sim.trace;
  while (!sim.done) {
    if (stop()) throw Error("Paused");
    if (!meter(study).allowed) throw Error("Budget or request limit reached");
    if (round === "v7" || round === "v8") checkDescription(round, slot.provider, t.trace.history);
    const tools = menu(slot.version, t.trace.history);
    // Shared across both workers. No await between the check and durable reservation.
    if (!existing && !t.attempts) study.trials.push(t);
    t.attempts++;
    checkpoint();
    const r = await decide(slot.provider, key, t.trace.history, transport, prompt, tools);
    const offered = tools.map((t) => t.name);
    t.receipts.push(r);
    t.offered.push(offered);
    sim.apply(r, offered);
    if (sim.done) t.state = "done";
    checkpoint();
    if (r.usage.usd > reserveUSD) throw Error("Per-request allowance exceeded");
  }
  return t;
}
