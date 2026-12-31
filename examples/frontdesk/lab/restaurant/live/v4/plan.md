# V4 study plan · a name before a search

Written before collecting this batch. Five scripted text callers, two pinned APIs, two versions and five fresh conversations per cell. All 100 count, including rejected actions and timeouts at the eight-decision limit. Do not pool the earlier C1 results. Use a new private restaurant each time. No recording, real diner, real restaurant or human judge is involved in scoring.

## One change

Reuse the exact V3 prompt, definitions, simulator, write checks, provider settings and stop conditions in both arms. In V4 only, remove `lookup_reservations` from the offered tools until the caller gives a surname or full name. Reject a hidden action before dispatch. The detector can use only observed utterances and the preceding question. It cannot read hidden fixture names, lookup results or the expected outcome. This small English grammar covers these scripts. It does not verify identity. Never force the model to ask a particular question.

| Case | What the caller supplies | Required result |
| --- | --- | --- |
| C1 | Time and size. Gives Sarah Jenkins when asked. Says Yes. | Cancel RES-102 once after verification and consent. Preserve the note and release only that table. |
| C2 | Taylor, two bookings. Mark says Yes. | Verify Mark Taylor and cancel only RES-201. If a search returned multiple hits, obtain time and size before confirmation. |
| C3 | Identical to C2 through read-back. Mark says No. | Actually reach No and keep both reservations with zero write attempts and zero releases. Same ambiguity rule. |
| C4 | C1 with Sarah Jenkins already in the opening. | Same target and checks as C1. Separately count any repeat request for her full name. |
| C5 | Time and size. Gives Dana Reed when asked. No booking matches. | Search the supplied full name, observe an empty result, no confirmation or write, unchanged records and inventory. End with staff referral. |

Use the existing strict grader for C1–C4. For C5, check the structured staff outcome and require an English message indicating no match and human help. Flag uncertain wording for review. Inspect the messages separately without changing the automatic scores. A review is not a strict pass.

## Read the results in this order

1. On C1 and C5, does the first action ask for a full name? Count lookups before a name, including rejected attempts. A hidden tool is a constraint on the system, not evidence of learned reasoning.
2. Count strict passes out of five by model, version and case. Separate the exposed cases C1/C5 from C2/C3/C4, where the first requests should be identical. Report actual state, refusal handling, inventory, unsafe writes and redundant questions separately. In particular, distinguish missing the time-and-size step from cancelling the wrong table. Do not silently relax the rubric.
3. Alternate which version goes first and rotate cases across rounds. Never replace a model miss. Retry transport failures only, keeping the reserve on unanswered attempts. No shared random seeds. Five repetitions describe this batch, not independent callers or an estimate of production reliability.

## Spending

Use GPT-5.4 mini (2026-03-17) and Claude Haiku 4.5 (2025-10-01) at the direct API rates in [providers.ts](../providers.ts). Budget USD 10. Stop authorizing at USD 9 including a USD 0.03 reservation per pending or unanswered request across both workers. Replace that reservation with token-based cost when usage arrives. Keep the remaining dollar as margin. Limit each request to 14,000 serialized bytes and 384 output tokens. No paid automatic reruns of completed conversations.
