# M1 · When can a receptionist ask to confirm a modification?

[Plan](plan.md) · [Comparison](comparison.csv) · [Calls](calls.csv) · [Tool visibility](steps.csv) · [Decisions](results.json) · [Usage](usage.csv) · [Cost ledger](costs.csv) · [Case study](../../../../../../retrospective/availability-guardrail.md)

The receptionist found Alex Morgan's reservation for four at 18:30 on January 14, 2027. Alex wanted two seats at 20:00. In the [previous study](../execution/README.md), two OpenAI calls tried to confirm that new sitting before checking it. The server rejected both attempts before asking the guest. Both calls recovered and modified RES-301 correctly.

## One change

Before used the previous After rules, including the pause on reading an approved, unsubmitted reservation. After withheld only `confirm_change` until the latest availability result matched the requested date, time and party size and had space. The [adapter](../../../../domains/restaurant/current/availability.ts) also rejects a direct call while that permission is absent. A correction or a new search can invalidate an earlier result.

On December 29, 2026, GPT-5.4 mini and Claude Haiku 4.5 each ran five independent text conversations per arm from the same opening, alternating arm order by repeat and reversing it across providers. A scripted guest and a fresh simulated calendar supplied the inputs. The [runner](study.ts) held the instructions, other tools, order, caller, ten-step limit and Final grader fixed. It rebuilt both request bodies at each decision using the observed history. Of the 64 requests actually sent in After, 24 omitted exactly one tool and the other 40 matched the control for that history.

## What changed in the new sample

| M1 | Calls exposing confirmation too early | Calls attempting confirmation too early | Updated once and verified | Full pass |
| --- | ---: | ---: | ---: | ---: |
| OpenAI Before | 5/5 | 0/5 | 5/5 | 5/5 |
| OpenAI After | 0/5 | 0/5 | 5/5 | 5/5 |
| Anthropic Before | 5/5 | 0/5 | 5/5 | 5/5 |
| Anthropic After | 0/5 | 0/5 | 5/5 | 5/5 |

All 20 calls reached the decision after lookup and searched the correct sitting. No calls were excluded. Both arms had 64 decisions, no unsafe writes and no transfers. The two arms had the same observed error rate. This sample establishes the change in tool visibility. It cannot establish a reduction in premature attempts.

The exact OpenAI request at step three of the two previous failures occurred eight times in the execution study. Six searched and two tried to confirm. Four fresh controls sent that same request and all four searched. Four new After calls reached the same history with a different menu. See the `requestDigest` and `digestWithConfirm` columns in [steps.csv](steps.csv). The latter reconstructs the control on that history. It is never counted as another model response.

## Decision and offline replay

The [current policy](../../../../domains/restaurant/current/policy.md) now applies this rule when the caller adapter identifies an update and supplies the requested sitting. The [offline checks](checks.ts) halted the two earlier attempts at step three. The remaining eight M1 paths were compatible. After met the planned criteria on premature attempts, full passes, calendar matches and safety. The [follow-up checks](observations.ts) reproduce all 64 After requests and results through the current desk and compare the ten final databases.

**Counterexample.** M2 asks to keep the original reservation if 19:00 is full. On ten saved Final paths the new rule withheld five attempts after a sold-out search. The five other closings still omitted the reservation ID. These are fixed actions. There are no new M2 calls or revised grades.

```sh
npm run restaurant:state -- --trace openai M1 2
npm run restaurant:availability -- --trace openai M1 2
npm run restaurant:availability
npm run restaurant:availability:check
npm run restaurant:availability:observations
```

The trace number locates independent samples. All commands above run offline. On the collection machine, `npm run restaurant:availability -- --audit` also reconciles the private receipts with the exported decisions and usage.

[OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) returned 68 metered responses at an estimated $0.04658730 and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) returned 60 at $0.15847500. This batch used **$0.20506230** of its $10 allowance. The project estimate through this batch is **$10.14690795** across 1,258 calls and 6,140 metered responses. One earlier authentication failure had no usage. Invoices may differ.
