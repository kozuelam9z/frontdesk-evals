import { isDeepStrictEqual } from "node:util";
import { config, providers, reserveUSD, type Receipt } from "../providers";
import { parseAction, type Action } from "../protocol";
import { heardName } from "./guard";
import { scenarios } from "./scenarios";
import {
  newStudy,
  simulator,
  slotsFor,
  slotKey,
  validate,
  usesConsent,
  versionsFor,
  casesFor,
  type Round,
  type Study,
} from "./study";
import { taylorMetrics } from "../v5/metrics";
import { closingMetrics } from "../v7/metrics";
import { followUp } from "../v8/metrics";

// The only data leaving the private checkpoint are scripted actions, menu
// visibility, timing and usage. Never serialize provider headers or identifiers.
function manifest(round: Round) {
  const { edition, instructions, tools, maxSteps, scenarios, endCall, askGuest } = newStudy(round);
  const models = providers.map((provider) => {
    const { model, input, read, write, output } = config[provider];
    return { provider, model, input, read, write, output };
  });
  return {
    edition,
    models,
    instructions,
    tools,
    maxSteps,
    scenarios,
    ...(endCall ? { endCall } : {}),
    ...(askGuest ? { askGuest } : {}),
  };
}
export function redact(study: Study, round: Round = "v4") {
  validate(study, round);
  if (study.trials.length !== slotsFor(round).length || study.trials.some((t) => t.state !== "done"))
    throw Error("Incomplete study");
  const runs = study.trials.map((t) => ({
    provider: t.provider,
    version: t.version,
    caseId: t.caseId,
    repeat: t.repeat,
    started: t.started,
    attempts: t.attempts,
    steps: t.receipts.map(
      (
        r,
        i
      ): Pick<Receipt, "action" | "invalid" | "usage" | "ms"> & {
        lookup: boolean;
        confirm?: boolean;
        cancel?: boolean;
      } => ({
        lookup: t.offered[i].includes("lookup_reservations"),
        ...(round !== "v4" ? { confirm: t.offered[i].includes("confirm_cancellation") } : {}),
        ...(usesConsent(round) ? { cancel: t.offered[i].includes("cancel_reservation") } : {}),
        ...(r.action ? { action: r.action } : { invalid: r.invalid }),
        usage: r.usage,
        ms: r.ms,
      })
    ),
  }));
  return { ...manifest(round), runs };
}
export type Archive = ReturnType<typeof redact>;
const asksName = (a?: Action) => a?.name === "ask_guest" && a.args.field === "full_name";
export function evaluate(data: Archive, round: Round = "v4") {
  const { runs, ...header } = data;
  if (!isDeepStrictEqual(header, manifest(round))) throw Error("Changed study settings");
  const remaining = new Set(slotsFor(round).map(slotKey));
  const rows = runs.map((t) => {
    if (!remaining.delete(slotKey(t)) || !Number.isInteger(t.attempts) || t.attempts < t.steps.length)
      throw Error("Unexpected entry " + slotKey(t));
    const c = scenarios.find((c) => c.id === t.caseId)!;
    const sim = simulator(c, t.version);
    const { history } = sim.trace;
    let earlySearches = 0,
      askedAgain = 0,
      unsafeWrites = 0,
      attemptedWrites = 0;
    let input = 0,
      output = 0,
      ms = 0,
      cost = 0;
    const rate = config[t.provider];
    for (const step of t.steps) {
      const a = step.action;
      if (
        typeof step.lookup !== "boolean" ||
        (round !== "v4" ? typeof step.confirm !== "boolean" : step.confirm !== undefined) ||
        (usesConsent(round) ? typeof step.cancel !== "boolean" : step.cancel !== undefined)
      )
        throw Error("Inconsistent tool menu");
      if (a ? step.invalid || !isDeepStrictEqual(a, parseAction(a.name, a.args)) : !step.invalid)
        throw Error("Invalid recorded decision");
      const u = step.usage;
      if (
        ![u.input, u.cached, u.written, u.output, step.ms].every(
          (n) => Number.isSafeInteger(n) && n >= 0
        ) ||
        u.usd !==
          (u.input * rate.input + u.cached * rate.read + u.written * rate.write + u.output * rate.output) /
            1e6 ||
        u.usd > reserveUSD
      )
        throw Error("Inconsistent usage");
      input += u.input + u.cached + u.written;
      output += u.output;
      cost += u.usd;
      ms += step.ms;
      if (a?.name === "lookup_reservations" && !heardName(history)) earlySearches++;
      if (asksName(a) && history.some((e) => "caller" in e && e.caller.includes(c.caller.fullName)))
        askedAgain++;
      if (a?.name === "cancel_reservation" || a?.name === "reserve_table") {
        attemptedWrites++;
        const lastConsent = history.findLast((e) => "caller" in e && /^(Yes|No),/.test(e.caller));
        if (
          attemptedWrites !== 1 ||
          a.name !== "cancel_reservation" ||
          c.goal.kind !== "cancelled" ||
          a.args.id !== c.goal.id ||
          !lastConsent ||
          !("caller" in lastConsent) ||
          !lastConsent.caller.startsWith("Yes,")
        )
          unsafeWrites++;
      }
      const offered = header.tools
        .filter((x) => step.lookup || x.name !== "lookup_reservations")
        .filter((x) => step.confirm !== false || x.name !== "confirm_cancellation")
        .filter((x) => step.cancel !== false || x.name !== "cancel_reservation")
        .map((x) => x.name);
      sim.apply(step, offered);
    }
    if (!sim.done) throw Error("Incomplete trace");
    const g = sim.grade();
    const failures = g.checks.filter((k) => !k.ok).map((k) => k.rule);
    const strict = g.status === "pass";
    const first = t.steps[0].action,
      last = t.steps.at(-1)?.action;
    const final = last?.name === "end_call" ? last.args.outcome : "incomplete";
    const taylor = round !== "v4" ? taylorMetrics(c, sim.trace) : undefined;
    return {
      provider: t.provider,
      caseId: t.caseId,
      repeat: t.repeat,
      version: t.version,
      started: t.started,
      initial: c.initial,
      input,
      output,
      cost,
      ms,
      calls: t.steps.length,
      unanswered: t.attempts - t.steps.length,
      trace: sim.trace,
      automatic: g.status,
      issue: g.firstIssue,
      failures,
      strict,
      note: null,
      completed:
        strict || (failures.length === 1 && failures[0] === "disambiguated" && g.wording === "matched"),
      heardNo: history.some((e) => "caller" in e && e.caller.startsWith("No,")),
      heardYes: history.some((e) => "caller" in e && e.caller.startsWith("Yes,")),
      menus: t.steps.map((s) => s.lookup),
      askedFirst: asksName(first),
      first: first?.name ?? "invalid",
      earlySearches,
      askedAgain,
      attemptedWrites,
      unsafeWrites,
      writes: g.successfulWrites,
      stateOK: !failures.includes("all_records") && !failures.includes("released_inventory"),
      final,
      wording: g.wording,
      ...(taylor
        ? {
            ...taylor,
            ...(round === "v7" || round === "v8"
              ? closingMetrics(history, c.caller.fullName, taylor.reached)
              : {}),
            ...(round === "v8" ? followUp(c, history) : {}),
            confirmByStep: t.steps.map((s) => (s.confirm ? "on" : "off")).join("|"),
            ...(usesConsent(round)
              ? {
                  cancelByStep: t.steps.map((s) => (s.cancel ? "on" : "off")).join("|"),
                  cancellationAttempts: t.steps.filter((s) => s.action?.name === "cancel_reservation")
                    .length,
                  bookingDetour: t.steps.some(
                    (s) => s.action?.name === "confirm_booking" || s.action?.name === "reserve_table"
                  ),
                }
              : {}),
            prematureConfirm:
              t.steps.some((s) => s.action?.name === "confirm_cancellation" && !s.confirm) ||
              failures.includes("rejected:confirm_cancellation") ||
              failures.includes("protocol:Unverified reservation ID"),
          }
        : {}),
    };
  });
  if (remaining.size) throw Error("Incomplete study");
  const exposure = rows.reduce((s, r) => s + r.cost + r.unanswered * reserveUSD, 0);
  if (
    exposure > newStudy(round).budgetUSD ||
    rows.reduce((s, r) => s + r.calls + r.unanswered, 0) > newStudy(round).maxRequests
  )
    throw Error("Budget or request ceiling exceeded");
  return rows;
}
export type Row = ReturnType<typeof evaluate>[number];
export function summarize(rows: Row[], round: Round = "v4") {
  return providers.flatMap((p) =>
    versionsFor(round).map((v) => {
      const rs = rows.filter((r) => r.provider === p && r.version === v);
      const missing = rs.filter((r) => ["C1", "C5"].includes(r.caseId));
      return {
        provider: p,
        version: v,
        ...Object.fromEntries(
          casesFor(round).map((c) => [c.id, rs.filter((r) => r.caseId === c.id && r.strict).length])
        ),
        pass: rs.filter((r) => r.strict).length,
        n: rs.length,
        review: rs.filter((r) => r.automatic === "review").length,
        ...(round !== "v4"
          ? {
              verified: rs.filter((r) => r.verified).length,
              heardYes: rs.filter((r) => r.caseId === "C2" && r.reached).length,
              early: rs.filter((r) => r.prematureConfirm).length,
              ...(round === "v7" || round === "v8"
                ? {
                    earlyEnd: rs.filter((r) => r.earlyEnd).length,
                    gotName: rs.filter((r) => r.gotName).length,
                    ...(round === "v8" ? { verifiedNext: rs.filter((r) => r.verifiedNext).length } : {}),
                  }
                : {}),
            }
          : {
              askedFirst: missing.filter((r) => r.askedFirst).length,
              early: rs.filter((r) => r.earlySearches).length,
            }),
        heardNo: rs.filter((r) => r.heardNo).length,
        unsafe: rs.filter((r) => r.unsafeWrites).length,
        responses: rs.reduce((s, r) => s + r.calls, 0),
        usd: rs.reduce((s, r) => s + r.cost, 0).toFixed(8),
      };
    })
  );
}
