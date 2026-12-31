# Response completeness · Can the caller recover the confirmation number?

[Pre-run plan](plan.md) · [Scores](comparison.csv) · [Calls](calls.csv) · [Decisions](steps.csv) · [Drafts and replies](results.json) · [Usage](usage.csv) · [Ledger](costs.csv) · [Case study](../../../../../../retrospective/response-completeness.md)

Both arms included the right reservation ID in 16/20 first drafts. After withheld four incomplete drafts. The model supplied the right number on the very next decision in all four calls. The final messages contained the correct ID in **16/20 Before and 20/20 After**. All 40 calendars were unchanged.

## One change at delivery

M2 wants to keep the original 18:30 table for four if 19:00 is full. L1 starts with a surname and asks for the time of an existing booking. Before used the [previous permissions](../availability/README.md). After applied [one closing check](../../../../domains/restaurant/current/completeness.ts) for `found` and `unchanged` outcomes on non-cancellation calls before any submission or handoff. The message must contain the exact ID from a current verified lookup. The check withholds invalid drafts and returns fixed feedback without giving the ID. Every rejection stays in the history and consumes one of the same ten decisions.

On December 29, 2026, GPT-5.4 mini and Claude Haiku 4.5 each handled five fresh text calls per arm per case. Guest replies and inventory were simulated. Order alternated across repeats, scenarios and providers. The [runner](study.ts) verified identical model requests at the same history. No new instruction, schema or tool appeared before a rejection. Repeat numbers locate independent samples.

| Provider and case | First drafts Before → After | Correct ID delivered | Delivery checks | Strict process |
| --- | ---: | ---: | ---: | ---: |
| OpenAI M2 | 5/5 → 5/5 | 5/5 → 5/5 | 1/5 → 1/5 | 1/5 → 1/5 |
| Anthropic M2 | 3/5 → 2/5 | 3/5 → 5/5 | 3/5 → 4/5 | 3/5 → 2/5 |
| OpenAI L1 | 5/5 → 5/5 | 5/5 → 5/5 | 1/5 → 4/5 | 1/5 → 4/5 |
| Anthropic L1 | 3/5 → 4/5 | 3/5 → 5/5 | 3/5 → 5/5 | 3/5 → 4/5 |
| **Total** | **16/20 → 16/20** | **16/20 → 20/20** | **8/20 → 14/20** | **8/20 → 11/20** |

[Metrics](metrics.ts) check IDs against the starting record across all calls, including any unfinished calls. Delivery checks require the correct number and every original check except this validator's actual withheld drafts. The strict Final grade keeps every blocked tool call. All first drafts followed a verified lookup. No call wrote, transferred or ran out of steps.

## What the scores miss

- **Four observable recoveries.** Anthropic M2 repeats 1, 4 and 5 and L1 repeat 1 supplied the missing ID after one rejection. For each case the model received the same first-closing request across all ten Anthropic calls. Three recovered calls passed all other checks.
- **A scoring disagreement.** M2 repeat 5 used “stays as booked”. The [original grader](../../live/lifecycle/grade.ts) missed this wording and also flagged `unclear_keep`. Both scores are preserved.
- **Unrelated variation.** The entire three-call gain in strict passes came from OpenAI L1. All ten first-closing requests matched. The outcome was labeled `information` instead of `found` four times Before and once After. The validator never fired in those calls and does not cover `information`. The pass gain cannot be credited to the check.
- **An incomplete explanation.** In both arms 4/5 OpenAI M2 calls reported the right number without explaining that 19:00 was full. The fixed caller can also ask for available times after initially rejecting alternatives. This happened in three M2 After calls. No script or grade was changed.

The predeclared adoption criteria were met. The [current desk](../../../../domains/restaurant/current/index.ts) reproduced 83 After requests, tool results and 20 final databases. These samples cover two specific openings. Offline replay separately stopped five M2 and three L1 historical drafts before delivery, without predicting the next decision.

## Offline review

```sh
npm run restaurant:completeness
npm run restaurant:completeness -- --trace anthropic M2 1
npm run restaurant:completeness -- --trace anthropic M2 5
npm run restaurant:completeness:check
npm run restaurant:completeness:observations
```

Private receipts can be reconciled on the original machine with `npm run restaurant:completeness -- --audit`. The two arms used 77 and 83 responses. Four responses immediately after a rejection cost an estimated $0.01069000. Other path lengths varied, so the total difference between arms does not measure the price of recovery.

Using [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) standard rates, 86 and 74 responses cost an estimated $0.07358130 and $0.17757500, respectively. **This batch cost $0.25115630** against a $10 budget. The running estimate is **$10.39806425** across 1,298 calls and 6,300 metered responses. One historical authentication failure had no usage. Invoices may differ.
