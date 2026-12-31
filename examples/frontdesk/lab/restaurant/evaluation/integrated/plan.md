# Final integrated restaurant regression

Fixed before collecting new responses. Measure the combined changes since Booking Lifecycle Final on the twelve original development scenarios. No holdout data, microphone, live restaurant or human call. This is a system comparison. It cannot estimate the effect of each individual change.

## Matched systems

Before is the phase-one control A, verified against Booking Lifecycle Final After. It already protects ambiguous choices, rechecks the selected alternative, filters internal inventory and withholds new bookings until consent. After uses the active restaurant entry point's exact composition. Add verified cancellation and next-decision consent, the pause on reading while a change awaits submission, the availability check before confirming a modification, the closing ID check on found and unchanged reservations, and the single closing tool after a staff request. Apply every rule in its normal scope. Both versions keep backend checks.

Keep the original prompt, caller replies, tool descriptions, inventory, ten-step maximum, E1 timeout and strict Final evaluator fixed. Preserve the M2 caller's inconsistent response to an early question about alternatives, the limited vocabulary in the unchanged-booking check and the exact staff line. Review these separately after grading. No repairs to the sample, retries of failed grades or rewriting model replies.

## Design

240 fresh text calls, two providers × five repeats × twelve cases × two arms. Use gpt-5.4-mini-2026-03-17 and claude-haiku-4-5-20251001. Alternate arm order by provider, repetition and case. Within each provider and repeat carry the actual database for each arm from A1 to M2 to M1. Branch independently into C2 approval and C3 refusal. If a predecessor database differs from the original expected one, reuse the original fallback protocol and mark the replacement explicitly. Require identical starting databases across arms. Other calls start fresh.

Primary endpoint is strict full-process passes out of 120 per arm. Report every case and model separately, original automatic grade, exact final calendars, incorrect writes or successes, blocked and unauthorized actions, approvals and submissions, confirmation numbers, retry costs, handoffs and repeated attempts, timeouts and recoveries, full five-node groups without replacement, and measured spend. Count an intercepted closing as blocked even if a subsequent reply succeeds. Separately show service outcomes with only the new closing rejections set aside. Inspect outliers without changing the original scores. A submitted staff request gives no evidence of human pickup.

## Budget and verification

One $10 allowance covers both providers. Use a $9 internal ceiling, reserve $0.03 for each in-flight request, and stop before dispatch if available funds are insufficient. Max 2,400 model decisions, 14,000 request bytes and 384 output tokens per request. Record every dispatch before sending, stop on uncertain receipts, and reconcile provider IDs, tool actions, request digests, billed tokens and all replayed states. Use [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) direct API rates. Append to the [prior ledger](../handoff/costs.csv) once. Only redacted decisions and costs enter the study directory. Preserve private originals locally.
