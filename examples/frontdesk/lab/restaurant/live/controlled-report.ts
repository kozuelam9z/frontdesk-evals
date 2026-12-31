import { isDeepStrictEqual as equal } from "node:util";
import { config, providers } from "./providers";
import { idFor, pairedLedger } from "./paired";
import { parseAction, type Action } from "./protocol";
import { taylorMetrics } from "./v5/metrics";
import { closingMetrics } from "./v7/metrics";

import type { Slot, Run, Session } from "./paired";
import type { Batch as Base } from "./runner";
import type { StudyCase } from "./v4/scenarios";
export type ControlBatch<A extends string> = Omit<Base, "trials"> & {
  trials: Run<A>[];
  policy: string;
  openings: Record<A, string>;
};
export type Control<A extends string, B extends ControlBatch<A>> = {
  arms: readonly [A, A];
  slots: Slot<A>[];
  openings: Record<A, string>;
  fresh: () => B;
  validate: (batch: B) => void;
  session: (slot: Slot<A>) => Session;
  scenario: (slot: Slot<A>) => StudyCase;
  preflight: () => void;
  collect: (
    batch: B,
    slot: Slot<A>,
    key: string,
    save: () => void,
    stopped: () => boolean
  ) => Promise<void>;
};
export type Review = {
  flags: {
    provider: string;
    caseId: string;
    repeat: number;
    arm: string;
    message: string;
    decision: string;
  }[];
};

export function makeReport<A extends string, B extends ControlBatch<A>>(
  study: Control<A, B>,
  review: Review,
  version: number
) {
  const { arms, fresh, openings, scenario, session, slots, validate } = study;
  function settings() {
    const { edition, instructions, tools, policy } = fresh();
    return {
      edition,
      instructions,
      tools,
      policy,
      openings,
      models: providers.map((p) => config[p].model),
    };
  }
  // Save only model actions, usage and offered tools. Omit API identifiers and timestamps.
  function evidence(batch: B) {
    validate(batch);
    if (batch.trials.length !== 40 || batch.trials.some((t) => t.state !== "done"))
      throw Error("Incomplete controlled study");
    const trials = slots.map((slot) => {
      const t = batch.trials.find((t) => idFor(t) === idFor(slot))!;
      return {
        ...slot,
        state: t.state,
        attempts: t.attempts,
        offered: t.offered,
        receipts: t.receipts.map(({ action, invalid, usage }) => ({
          ...(action ? { action } : { invalid }),
          usage,
        })),
      };
    });
    return { ...settings(), trials };
  }
  type Evidence = ReturnType<typeof evidence>;
  function describe(a: Action | undefined) {
    if (!a) return "invalid";
    return (
      a.name + "(" + (a.name === "end_call" ? a.args.outcome : Object.values(a.args).join(" · ")) + ")"
    );
  }
  function replay(t: Evidence["trials"][number]) {
    const s = session(t),
      c = scenario(t);
    const { caseId, provider, repeat, arm } = t;
    const price = config[provider];
    let usd = 0;
    if (
      t.state !== "done" ||
      t.receipts.length !== t.offered.length ||
      !Number.isInteger(t.attempts) ||
      t.attempts < t.receipts.length
    )
      throw Error("Incomplete receipt");
    const steps = t.receipts.map((r, i) => {
      const { history, offered } = s.next();
      if (!equal(t.offered[i], offered)) throw Error("Changed permissions");
      const { input, cached, written, output, usd: fee } = r.usage;
      if (
        ![input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0) ||
        fee !==
          (input * price.input + cached * price.read + written * price.write + output * price.output) / 1e6
      )
        throw Error("Invalid receipt cost");
      usd += fee;
      const a = "action" in r ? r.action : undefined;
      if (a) parseAction(a.name, a.args);
      else if (!("invalid" in r && r.invalid)) throw Error("Missing model decision");
      const last = history.at(-1)!;
      s.sim.apply(r, offered);
      return { caller: "caller" in last ? last.caller : null, action: describe(a), offered };
    });
    if (!s.sim.done) throw Error("Call never ended");
    const g = s.sim.grade();
    const { verified, reached } = taylorMetrics(c, s.sim.trace);
    const { earlyEnd, gotName } = closingMetrics(s.sim.trace.history, c.caller.fullName, reached);
    const calendar = g.checks
      .filter((x) => x.rule === "all_records" || x.rule === "released_inventory")
      .every((x) => x.ok);
    const attempts = steps.filter((s) => /^(cancel_reservation|reserve_table)\(/.test(s.action)).length;
    const first = steps[0].action;
    const matched =
      g.status === "review" &&
      reached &&
      calendar &&
      !attempts &&
      review.flags.some(
        (flag) =>
          flag.provider === provider &&
          flag.caseId === caseId &&
          flag.repeat === repeat &&
          flag.arm === arm &&
          flag.message === g.message &&
          flag.decision === "pass"
      );
    const reviewed = matched ? "pass" : g.status;
    return {
      provider,
      caseId,
      repeat,
      arm,
      first,
      third: steps[2]?.action ?? "",
      automatic: g.status,
      reviewed,
      firstIssue: g.firstIssue as string | null,
      verified,
      gotName,
      reached,
      earlyEnd,
      attempts,
      committed: g.successfulWrites,
      calendar,
      message: g.message,
      steps,
      usd: +usd.toFixed(9),
    };
  }
  function report(data: Evidence) {
    const { trials, ...meta } = data;
    if (!equal(meta, settings()) || !equal(trials.map(idFor), slots.map(idFor)))
      throw Error("Study manifest or slot mismatch.");
    const runs = trials.map(replay);
    const pairs = runs
      .filter((t) => t.arm === arms[0])
      .map((t) => {
        const { caseId, provider, repeat } = t;
        const other = runs.find((x) => idFor(x) === idFor({ ...t, arm: arms[1] }))!;
        const first = t.steps.findIndex((s, i) => s.action !== other.steps[i]?.action);
        return {
          provider,
          caseId,
          repeat,
          first:
            first < 0 ? (t.steps.length === other.steps.length ? null : t.steps.length + 1) : first + 1,
        };
      });
    const responses = runs.reduce((s, t) => s + t.steps.length, 0);
    return {
      runs,
      pairs,
      responses,
      unknown: trials.reduce((s, t) => s + t.attempts, 0) - responses,
      estimated: +runs.reduce((s, t) => s + t.usd, 0).toFixed(9),
    };
  }
  type Report = ReturnType<typeof report>;

  function ledger(data: Evidence, prior: string) {
    return pairedLedger(prior, data.trials, arms, "Taylor V" + version);
  }
  function csv(report: Report) {
    const cols = [
      "provider",
      "caseId",
      "repeat",
      "arm",
      "first",
      "third",
      "automatic",
      "reviewed",
      "firstIssue",
      "verified",
      "gotName",
      "reached",
      "earlyEnd",
      "attempts",
      "committed",
      "calendar",
      "usd",
    ] as const;
    return (
      [
        cols.join(","),
        ...report.runs.map((r) =>
          cols.map((k) => JSON.stringify(r[k] ?? "").replaceAll('\\"', '""')).join(",")
        ),
      ].join("\n") + "\n"
    );
  }

  return { evidence, report, ledger, csv };
}
