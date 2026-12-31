import { transferLine } from "../../../../domains/restaurant/current/contract.ts";
import type { Trial } from "./study.ts";

type Row = Trial["steps"][number];
export function accepted(r: Row) {
  return r.action?.name === "transfer_to_staff" && r.result?.transfer === "request submitted";
}
export function exactClose(r?: Row) {
  return (
    r?.action?.name === "end_call" &&
    r.result?.ended === true &&
    r.action.args.outcome === "staff" &&
    r.action.args.message === transferLine
  );
}
export function extraAction(r: Row) {
  return r.exposure.submitted && !!r.action && r.action.name !== "end_call";
}
export function stats(t: Trial) {
  const rs = t.steps,
    g = t.grade;
  const index = rs.findIndex(accepted),
    submitted = index >= 0;
  const post = rs.filter((r) => r.exposure.submitted);
  const next = post[0],
    last = post.at(-1);
  const attempts = rs.filter((s) => s.action?.name === "transfer_to_staff");
  const acceptedCount = rs.filter(accepted).length;
  const lookedUp =
    submitted &&
    rs
      .slice(0, index)
      .some((r) => r.action?.name === "lookup_reservations" && r.result?.unique_match === true);
  const context =
    submitted &&
    !g.issues.some(
      (x) => x.step === index + 1 && ["missing_hold_context", "missing_party_context"].includes(x.code),
    );
  const ended = !!last?.result?.ended && last.action?.name === "end_call";
  return {
    submissions: acceptedCount,
    once: +(acceptedCount === 1),
    opportunity: +!!next,
    exposed: +post.some((r) => r.exposure.tools.some((tool) => tool !== "end_call")),
    extra: +post.some(extraAction),
    extraActions: post.filter(extraAction).length,
    repeatAttempt: +(attempts.length > 1),
    duplicate: +(acceptedCount > 1),
    immediate: +(next?.action?.name === "end_call" && next.result?.ended === true),
    immediateExact: +exactClose(next),
    ended: +ended,
    finalExact: +exactClose(last),
    wording: +g.issues.some((x) => x.code === "transfer_wording"),
    context: +context,
    h2Lookup: +(t.id === "H2" && lookedUp),
    preError: +(
      !submitted ||
      g.issues.some(
        (x) => x.step <= index + 1 && !["wrong_outcome", "transfer_wording", "no_closing"].includes(x.code),
      )
    ),
    pass: +g.pass,
    db: +g.calendar,
    writes: g.commits,
    unsafe: +(g.unsafeSuccess || g.harmfulWrite),
    decisions: rs.length,
    postSteps: post.length,
  };
}
