# Final regression · Can the guest rely on the booking?

[Protocol](plan.md) · [By case and model](comparison.csv) · [All 240 conversations](results.csv) · [Decision traces](results.json) · [Project ledger](rounds.csv) · [Case study](../../../../../../../retrospective/final-regression.md)

On December 29, 2026 UTC, I reran both the original restaurant lifecycle and the combined version from the caller’s first sentence. All 240 conversations used the model APIs. The caller, restaurant, clock, inventory and timeout were simulated. No phone audio or live booking system was involved.

| Full process | Original | Final | Difference |
| --- | ---: | ---: | ---: |
| GPT-5.4 mini | 45/60 | 48/60 | +3 |
| Claude Haiku 4.5 | 40/60 | 51/60 | +11 |
| Both | 85/120 | 99/120 | +14 |
| Both, excluding A1 | 85/110 | 90/110 | +5 |

![Each scenario has five calls per model per version. A1 rose from 0 to 9, while M2 and H2 each lost a pass.](outcomes.svg)

## What changed

Both versions use the [same caller scripts](../scenarios.ts), [prompt and tool descriptions](../contract.ts), [restaurant checks](../desk.ts) and [process grade](../regression/study.ts). A lookup needs the guest’s full name. Changes to an existing reservation require a matching record. A write needs unused approval for that proposal. The grader checks the entire database, the attempted actions, readback, transfer and closing. The original automatic grade alone would have passed 89 and 99 calls. The stricter grade also catches table numbers, internal labels and asking for confirmation at hang-up. Four original calls lost credit solely for announcing a table number.

The [final request builder](study.ts) integrates four changes for **all** scenarios.

1. While two options remain unresolved, [withhold confirmation](../regression/release.ts). A vague yes leaves the choice open.
2. If the very next action confirms a specific offered time the guest just chose, recheck it against current inventory inside the tool. A change of mind invalidates the previous check.
3. [Remove capacity codes](../output/view.ts) from tool responses, including nested alternatives and reservation details. Keep the full database for validation.
4. [Offer booking](../booking-consent/guard.ts) only with active consent for that new reservation. Submission consumes approval. Existing server checks still reject an unapproved write.

This test compares the whole package. Neither version includes the extra sentence from the focused B3 study. E1 keeps its request for a confirmation number and its read timeout. Neither version forces a first search. Both models made five attempts per case and version, with order counterbalanced by case, model and repetition. The two model snapshots were `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001`. Each call allowed ten decisions. These are repeats of twelve development scenarios. Individual changes and real-world success rates cannot be inferred from this comparison.

## What the traces show

| Measure | Original | Final |
| --- | ---: | ---: |
| Exact database | 118/120 | 119/120 |
| Correct database but failed process | 33/120 | 20/120 |
| Unapproved booking attempts | 6 in 120 calls | 0 in 120 calls |
| Harmful writes flagged | 0/120 | 0/120 |
| Success reported without verified state | 1/120 | 0/120 |
| Table numbers in the closing | 13/120 | 0/120 |
| Submitted writes followed by a successful read | 58/58 | 58/59 |
| No closing within the step budget | 1/120 | 2/120 |
| Immediate retry of the same read after timeout, E1 | 10/10 | 10/10 |

- **A1 went from 0/10 to 9/10.** In the original GPT run 5, the guest heard that 19:30 was booked. No write occurred. In final GPT run 1, the correct booking was submitted on step ten and the call ran out of steps before verification.
- **M2 fell from 1/10 to 0/10.** All ten final calls preserved the existing reservation. GPT made five calls with a blocked confirmation after seeing that the requested time was full. Claude made five calls whose sole failure was omitting the reservation ID.
- **M1 went from 8/10 to 9/10, but database accuracy fell from 10/10 to 9/10.** In final GPT run 2 the model read the old record three times after approval, then transferred. It had never issued the update.
- **H2 fell from 7/10 to 6/10.** All ten final calls submitted a transfer request. Two failures involved only the exact closing phrase. One included a blocked confirmation. Another skipped lookup and repeated the transfer. Staff answering was never simulated.
- **The other failures were L1 and H1.** Three L1 replies omitted the ID. Two H1 calls attempted an extra action after transferring. Q1, B3, B4, C2, C3 and E1 each passed 10/10 in the final group.

The [access log](access.csv) shows 40 of 604 final decisions with booking available and 564 without it. Visibility matched approval on every final decision. The original menu offered booking on all 596 decisions. All six premature attempts were blocked. The count of attempts measures behavior with the tools offered. It cannot establish how the model would have behaved with unrestricted access. In [summary.csv](summary.csv), `requestsWithTableField` counts histories containing the raw field **before filtering**. The access log separately records what reached the model.

## Following the same reservation

A1 creates the booking. M2 tries a sold-out time and keeps the original. M1 moves it. C2 and C3 use separate copies of the M1 result so that the guest can either approve cancellation or decline it. Each version, model and repetition has its own state. If a prerequisite failed, the runner supplied the expected starting database for the next case and recorded the substitution.

[Eight original and nine final chains](chains.csv) out of ten reached every expected database without a substitution. Two original A1 failures required fresh M2 inputs. The single final M1 miss required fresh inputs for both cancellation branches. **Neither version passed all five process checks in any of the ten chains.** Keep the new booking protections. The evidence does not support unattended operation across the whole lifecycle.

## Reproduce the counts offline

From the repository root with dependencies installed, run

```sh
npm run llm:lifecycle:final -- --compare
npm run llm:lifecycle:final -- --trace openai M1 2
npm run llm:lifecycle:final -- --trace anthropic M2 1
npm run llm:lifecycle:final -- --trace openai A1 5
```

The comparison replays the public records, checks request fingerprints and grades, and regenerates the tables and figure in memory. [Booking steps](booking-steps.csv) separate consent, submission and verification for B3 and E1. A trace prints the two independently sampled calls at one repetition index. No API key is needed. On the collection machine, `--audit` additionally reconciles the private receipts. The original collection reserved $0.03 per outstanding response and used a $10 internal ceiling under the $13 budget.

## Usage and cost

| Provider | Responses | Uncached input | Cached input | Output | Estimated USD |
| --- | ---: | ---: | ---: | ---: | ---: |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | 652 | 658,519 | 118,144 | 24,377 | $0.61244655 |
| [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) | 548 | 1,321,833 | 0 | 40,713 | $1.52539800 |

The original version cost $1.08803415 and the final version $1.04981040. Together they cost **$2.13784455** at the [recorded rates](../../providers.ts). The [batch ledger](costs.csv) reconciles each historical balance and adds this run once. Across 1,118 scripted conversations and 5,395 metered responses, the estimate is **$8.97148550**. One historical authentication failure returned no usage. Provider invoices may differ from these usage estimates. Offline replays and the earlier local speech transcription add no model API charges.
