---
name: frontdesk-evals
description: Design and replay Frontdesk restaurant, salon and dental scenarios to diagnose receptionist behavior. Use for caller corrections, confirmation policy, calendar evidence and paired text or voice error analysis.
---

# Frontdesk Evals

Work from the repository root. The paths below are relative to `examples/frontdesk/`. Keep public examples fictional.

## Set the target before seeing the reply

- Read the relevant rules in `agent/business.ts` and `agent/session.ts`. Label the caller's latest request, the next acceptable action, permitted write count and expected calendar state independently of the planner. Distinguish clarification, refusal, staff review and a completed booking.
- For corrections, vary one field, reverse the direction and vary word order. Preserve the other fields. Check the offered slot **before** sending the next yes. A scripted yes can endorse an offer the caller never wanted.
- For restaurant cases, keep party size separate from clock time. For salon cases, check stylist, duration and closing time. For clinic cases, check identity verification precedes lookup and change. After a read timeout, expect review without a second write.

## Replay and diagnose

- Use the fixed date and a fresh session for each variant. Start with `eval/cases.ts` for end states or `lab/experiment.ts` for mid-call checks. Keep targets out of the planner. Inspect the first divergence in the caller text, parsed turn, offer, consent, tool results, calendar and spoken reply.
- Compare the goal with the trace and separately run `audit` from `eval/audit.ts` for internal consistency. To test the grader, change a copy of a known good trace, assert the intended check fails and verify the clean control still passes. Count these separately from agent cases.
- Record a baseline, make one scoped change, replay the same inputs and inspect both improvements and regressions. Keep fresh validation examples apart from cases used for tuning.
- For restaurant cancellations, use `npm run eval:cancel` for the current code. Keep referrals and tool-enabled cancellations separate. For voice comparisons retain the original transcript unchanged for both planners. If the score itself is in doubt, switch to the [benchmark audit](../frontdesk-benchmark-audit/SKILL.md) and freeze the trace before changing the grader.

## Report evidence

Run `npm test` for the shipped bundles. After editing core code, use `npm run verify` to rebuild and test. Run `npm run build:lab` to exercise the correction study against source and rebuild its page. Report numerators, denominators, scenario IDs and one counterexample. Identify offline rules, model text and recorded audio as separate tracks. Browser narration does not test speech recognition. Provider runs are metered and need the user's authorization.
