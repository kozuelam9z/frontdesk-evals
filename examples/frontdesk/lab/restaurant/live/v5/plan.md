# V5 study plan · Can the right guest answer?

Written before the first paid request of this batch. The earlier Taylor runs were used to choose the change. Keep those results separate. These are development scripts, with no held-out customers or audio.

## Hypothesis and design

Requiring a verified reservation ID before showing the confirmation tool should let more callers reach the correct read-back and finish the process. A possible regression is that the agent skips identity verification and tries to write directly, loops or ends early. Another possibility is a correct final result with the separate time-and-party question missing.

Keep the V4 name guard, prompt, descriptions, tool schemas, model settings, eight-decision limit, stop on rejection, restaurant and automatic grader. V5 changes only access to `confirm_cancellation`. Offer it after the latest successful full-name search returns exactly one verified ID. Check that same ID before dispatch. A surname, table details or a name spoken without a verified lookup is insufficient. Do not hide any other tool, insert a new prompt, force a question or relax the write policy. A verified name in this simulator is only a match to a record.

Use two fresh arms, V4 and V5, on both GPT-5.4 mini and Claude Haiku 4.5. Run C2 and C3 five times per model per version. All 40 count. Alternate the version order, rotate the case order and reset the restaurant for each run. No shared random seed. Never reroll a miss.

## Outcomes fixed before collection

Both [scripts](../cases.ts) start with the same Taylor cancellation and two active reservations. Only the reply to the confirmation differs. The model sees no case ID, target, calendar or future replies.

- **C2, Yes.** Verify Mark Taylor. Read back RES-201, 18:30 for two, get explicit Yes, cancel once, release only this table and close accurately. Leave Elena Taylor’s RES-202 unchanged.
- **C3, No.** Reach the same correct read-back and receive No. Make zero write attempts, release nothing, preserve both bookings and truthfully close as unchanged.
- **Primary metric.** Count strict passes out of five in each cell with the [original grader](../grade.ts). If a lookup returned multiple matches, time and party size must be collected before confirmation. A wording review stays separate from a strict pass.
- **Diagnostics.** Count verified full-name matches, actual correct read-backs with the expected caller reply, premature confirmation attempts, wrong or unauthorized writes, calendar correctness, step limits and first failure. Reuse the secondary V4 completion score that allows only a missing time-and-size question with all other checks and wording passing. A preserved calendar alone cannot earn a refusal pass.

## Budget and audit

Use pinned API models and direct token rates in [providers.ts](../providers.ts). Limit this experiment to USD 10. The shared spending check stops new authorizations at USD 9 including USD 0.03 per pending or unanswered request. At most 40 × 8 = 320 attempts across both providers, including transport retries. Record usage separately for each model and version. Exclude overlapping earlier baselines when reporting cumulative costs. Keep provider IDs private and publish only the sanitized replay in the workspace.
