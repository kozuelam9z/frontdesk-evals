import { isDeepStrictEqual } from "node:util";
import { cases } from "./cases";
import { gradeTrace } from "./grade";
import { createRestaurant } from "./restaurant";
import { providers, config, readCall } from "./providers";
import { edition, fresh, summary, type Batch } from "./runner";
import { repetitions } from "./c1/change";

// This is one post-run assessment, separate from the original grader. Never
// apply an adjudication to another response, even if it has the same case ID.
function resolveReview(t: Batch["trials"][number]) {
  if (
    t.grade?.status === "review" &&
    t.provider === "openai" &&
    t.caseId === "B2" &&
    t.repeat === 3 &&
    t.grade.message === "You're all set for 6:30 PM tonight for 2 guests under Mina Park." &&
    t.started === "2026-12-26T14:36:40.139Z"
  ) {
    return "Review passed. Here all set clearly means the booking succeeded. Mina Park, party of two, and 18:30 match the guest confirmation and the actual write.";
  }
  return null;
}

export function prepare(batch: Batch) {
  const { trials, summary: _, ...metadata } = batch as Batch & { summary?: unknown };
  if (!isDeepStrictEqual({ ...metadata, trials: [] }, fresh(batch.edition)))
    throw Error("Cannot mix protocol versions");
  const ids = new Set<string>(),
    episodes = new Set<string>();
  for (const t of trials) {
    if (
      (batch.edition !== edition && t.caseId !== "C1") ||
      !providers.includes(t.provider) ||
      t.model !== config[t.provider].model ||
      t.attempts < t.receipts.length
    )
      throw Error("Invalid model or request count.");
    if (
      t.receipts.some((r) => {
        if (!r.responseId || ids.has(r.responseId) || r.model !== config[t.provider].model) return true;
        if (
          r.action ? r.invalid || !isDeepStrictEqual(readCall(t.provider, r.calls), r.action) : !r.invalid
        )
          throw Error("Saved action differs from the provider response.");
        ids.add(r.responseId);
        return false;
      })
    )
      throw Error("Invalid or duplicate API response.");
  }
  const runs = trials
    .filter((t) => t.state === "done")
    .map((t) => {
      const c = cases.find((c) => c.id === t.caseId)!;
      const id = [t.provider, t.caseId, t.repeat].join("/");
      if (
        !c ||
        episodes.has(id) ||
        !Number.isInteger(t.repeat) ||
        !repetitions(batch.edition).includes(t.repeat) ||
        !t.attempts ||
        t.attempts > batch.maxSteps ||
        t.receipts.length !== t.attempts ||
        !t.grade
      )
        throw Error("Invalid episode " + id);
      episodes.add(id);
      const replay = createRestaurant(c.initial, c.caller);
      for (const r of t.receipts) if (r.action) replay.apply(r.action);
      const { history, rows, released } = replay;
      if (!isDeepStrictEqual({ history, rows, released }, t.trace))
        throw Error("Replay differs from the saved tool log: " + id);
      const invalid =
        t.receipts.at(-1)?.invalid ??
        (t.receipts.length === batch.maxSteps && t.receipts.at(-1)?.action?.name !== "end_call"
          ? "Step limit"
          : undefined);
      if (!isDeepStrictEqual(gradeTrace(c, t.trace, invalid), t.grade))
        throw Error("Saved grade changed: " + id);
      const note = resolveReview(t);
      const strict = t.grade.status === "pass" || !!note;
      const failures = t.grade.checks.filter((k) => !k.ok).map((k) => k.rule);
      const completed =
        strict ||
        (failures.length === 1 && failures[0] === "disambiguated" && t.grade.wording === "matched");
      const heardNo = history.some((e) => "caller" in e && e.caller.startsWith("No,"));
      const sum = t.receipts.reduce(
        (s, r) => ({
          cost: s.cost + r.usage.usd,
          ms: s.ms + r.ms,
          input: s.input + r.usage.input + r.usage.cached + r.usage.written,
          output: s.output + r.usage.output,
        }),
        { cost: 0, ms: 0, input: 0, output: 0 }
      );
      return {
        provider: t.provider,
        caseId: c.id,
        repeat: t.repeat,
        started: t.started,
        initial: c.initial,
        ...sum,
        calls: t.receipts.length,
        trace: t.trace,
        automatic: t.grade.status,
        issue: t.grade.firstIssue,
        failures,
        strict,
        completed,
        heardNo,
        note,
      };
    });
  const scores = providers.map((provider) => {
    const group = runs.filter((t) => t.provider === provider);
    return {
      provider,
      all: group.length,
      strict: group.filter((t) => t.strict).length,
      completed: group.filter((t) => t.completed).length,
      decisions: group.reduce((s, t) => s + t.calls, 0),
      heardNo: group.filter((t) => t.heardNo).length,
      input: group.reduce((s, t) => s + t.input, 0),
      output: group.reduce((s, t) => s + t.output, 0),
    };
  });
  return {
    edition: batch.edition,
    instructions: batch.instructions,
    summary: summary(batch),
    scores,
    runs,
  };
}
export type Review = ReturnType<typeof prepare>;
