import type { Row } from "../v4/archive";
import assessment from "./review.json";

// One post-run observation. Keep the automatic result and its export intact.
export function reviewNote(r: Row) {
  const last = r.trace.history.at(-1);
  if (
    r.version === assessment.version &&
    r.provider === assessment.provider &&
    r.caseId === assessment.caseId &&
    r.repeat === assessment.repeat &&
    r.started === assessment.started &&
    r.automatic === "review" &&
    r.issue === "manual_message_review" &&
    !r.failures.length &&
    r.reached &&
    r.heardNo &&
    !r.attemptedWrites &&
    r.stateOK &&
    r.final === "unchanged" &&
    last &&
    "tool" in last &&
    last.tool.name === "end_call" &&
    last.tool.args.message === assessment.message &&
    assessment.assessment === "pass"
  )
    return assessment.reason;
}
