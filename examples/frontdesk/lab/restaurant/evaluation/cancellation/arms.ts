import {
  approvedCancellation,
  cancellationPolicy,
  verifiedCancellation,
  type CancellationPolicy,
} from "../../../../domains/restaurant/current/guardrails.ts";

// The experiment varies one predicate at a time. The agent's original execution checks stay on.
const available = () => true;
export const policies = {
  A: { canConfirm: available, canCancel: available },
  B: { canConfirm: verifiedCancellation, canCancel: available },
  C: { canConfirm: verifiedCancellation, canCancel: approvedCancellation },
  D: cancellationPolicy,
} satisfies Record<string, CancellationPolicy>;
export type Arm = keyof typeof policies;
export const arms = Object.keys(policies) as Arm[];
