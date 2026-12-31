# A1 · What should the booking tool return?

[Case study](../../../../../../../retrospective/booking-lifecycle.md#a1-tool-output) · [Pre-run plan](plan.md) · [Group totals](summary.csv) · [Original grades](results.csv) · [Closing review](review.csv) · [Traces](results.json) · [Costs](costs.csv)

In the first Claude control call the receptionist told a party of four that they were seated “at table_4.” The restaurant had allocated a four-top from its inventory. It has no numbered tables. The existing grader recognized “at table 4” and missed the literal internal code.

## What changed

Both arms run the previous [ambiguity guard](../ambiguity/guard.ts), [confirmation mechanism](../a1/confirmation.ts), consent checks and ten-step cap. Before uses the original tool results. After removes the `table` property from the model's view of each result. That includes direct availability, both alternatives, an empty value on sold-out queries and the final reservation. Party size, dates, times, IDs and status remain visible. The [projection](view.ts) preserves the original records, authorization state, caller text and model actions.

The [checks](checks.ts) reproduce all ten previous After histories with the new Before condition. For each actual decision, two serialized requests were constructed against the same history. Independently deleting only the allowed fields from the control matched the filtered payload byte for byte. Twenty first requests were identical, and 133 histories included a capacity field. Only the assigned version went to each API. Of 74 actual Before requests, 64 exposed the codes. None of 79 After requests did.

## Results from December 29, 2026 UTC

Five fresh text conversations per arm per provider. The order alternates and the two providers start on opposite arms. Repetition numbers identify independent samples. No historical scores were pooled.

| Metric | GPT before | GPT after | Claude before | Claude after |
| --- | ---: | ---: | ---: | ---: |
| Saw an inventory label | 5/5 | 0/5 | 5/5 | 0/5 |
| Correct database | 4/5 | 5/5 | 5/5 | 5/5 |
| Reached a closing | 4/5 | 3/5 | 5/5 | 5/5 |
| Original table-number flag | 0/5 | 0/5 | 0/5 | 0/5 |
| Literal capacity code among verified bookings with a closing | 0/3 | 0/3 | 1/5 | 0/5 |
| Original full pass | 2/5 | 3/5 | 5/5 | 5/5 |
| Full pass after review | 2/5 | 3/5 | 4/5 | 5/5 |
| Decisions | 39 | 44 | 35 | 35 |

The planned numbered-table measure was zero in both arms, including 0/9 vs 0/8 delivered endings. Reviewing all 17 endings identified a separate issue with the literal field value in Claude Before 1. This occurred in 1/8 vs 0/8 verified bookings with a closing. The [supplementary check](review.ts) was added after inspection. The original labels remain intact. GPT After 4 correctly said “table for 4.” GPT After 5 read the right record at step ten and never delivered a closing. GPT Before 4 requested a confirmation in the hang-up message without a specific choice, an existing failure.

All ten Claude conversations used identical actions and arguments for the first six decisions. Only one of the two additional reviewed passes concerned the field. GPT never reported a table number in either arm. The intervention demonstrably removed the internal label from model input. The sample cannot establish that it prevents invented physical table numbers.

## Reproduce

- `npm run llm:a1:output -- --compare` rebuilds the public traces, checks the payload differences, grades, review notes and ledger. Included in `npm run verify`.
- `npm run llm:a1:output -- --trace anthropic 1` shows both model views and the unchanged backend inventory delta. Change the arguments to `openai 5` to inspect a missing closing.
- `npm run llm:a1:output -- --audit` additionally verifies private local records.

The 153 API responses cost an estimated $0.28252475 against a $10 budget. The request reserve was $6. GPT used $0.08286975 and Claude $0.19965500 at the [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) usage rates, including cache reads. With the [prior ledger](../ambiguity/costs.csv) the total is $3.64625280 for 518 scripted conversations and 2,461 metered responses. One historical authentication failure returned no usage. No live telephone, payment or external restaurant was involved.
