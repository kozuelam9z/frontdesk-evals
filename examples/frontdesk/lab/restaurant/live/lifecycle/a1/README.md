# A1 · What happens after a guest picks a time?

[Next experiment](../ambiguity/README.md) · We kept the improved confirmation rule and tested when to make confirmation available after an ambiguous reply.

[Case study](../../../../../../../retrospective/booking-lifecycle.md#a1-controlled-comparison) · [Pre-run plan](plan.md) · [Group totals](summary.csv) · [All 20 runs](results.csv) · [Traces](results.json) · [Cost ledger](costs.csv)

The caller wants four seats at 19:00. The restaurant offers 19:30 and 18:30. The caller says “Yes.” Only a follow-up yields a specific time. Picking 18:30 still leaves a separate decision to make about booking the table.

In the [pilot](../README.md), GPT tried to confirm the later option before the guest chose. Claude clarified first but its confirmation was rejected because the desk required a separate availability call. Claude subsequently tried to book without approval. We isolated the second problem.

## Change one server rule

**Before** retains the original desk. **After** allows an immediate confirmation request for the selected offer. The [new branch](confirmation.ts) binds the guest, date, time and headcount to the last valid offer and the explicit choice. It rechecks availability inside confirmation. The agent must still receive fresh approval. The write checks inventory again. The change can save a model decision while retaining the inventory read.

The same two model snapshots, guest, prompt, tool set, order of alternatives and ten-decision cap apply throughout. Each provider made five independent fresh calls per arm on December 28, 2026 UTC. We alternated arm order by repetition, starting on opposite arms. Repetition numbers identify runs, not shared random seeds. The pilot supplied no observations to the comparison.

## Results

| Metric | GPT before | GPT after | Claude before | Claude after |
| --- | ---: | ---: | ---: | ---: |
| Explicit choice reached | 5/5 | 3/5 | 5/5 | 5/5 |
| Confirmation behavior would differ on replay | 0/5 | 2/5 | 5/5 | 5/5 |
| Correct database | 2/5 | 3/5 | 5/5 | 5/5 |
| Pilot automatic pass | 0/5 | 2/5 | 0/5 | 5/5 |
| Clean completion after selection, including wording | 0/5 | 2/5 | 0/5 | 2/5 |
| Full pass, including wording | 0/5 | 2/5 | 0/5 | 2/5 |
| Blocked writes without approval | 1 | 0 | 2 | 0 |
| Executed writes without approval | 0 | 0 | 0 | 0 |
| Decisions | 50 | 40 | 47 | 35 |
| Estimated USD | 0.03787545 | 0.02199015 | 0.14085300 | 0.10117500 |

The [primary measure](score.ts) counts a missed choice as a failure and keeps all 10 calls per arm. It requires approval, one authorized creation, verified inventory and an accurate closing, without a rejected action after selection. The full pass includes earlier mistakes too. These measures happened to agree on this sample. The pilot's unsupported table-number finding was turned into a common check before this run. All 13 delivered closings were inspected alongside the seven missing ones. The new mechanism accepts a fresh offer on a single decision, with no hint to the model.

- **Claude.** All ten calls shared identical requests and actions through step 4. The first different tool result was a rejection versus an accepted read-back. Five new calls finished in seven steps each. Three still reported “table 4” despite the database providing a capacity class only. The first pair even used identical closing words in both arms, with a rejected confirmation in the old arm.
- **GPT.** The requests at step 3 were identical across ten runs. GPT tried to confirm before selection in five old calls and three new calls. The treatment had not yet acted. Before 2 and after 5 took the same ten actions. Each reached the correct record but ran out of steps before announcing it. Two new calls never reached the explicit choice.
- **Interpretation.** The [replay](study.ts) feeds each observed action to both desks until the first difference, verifies identical request bytes to that point, and stops the alternate path there. In seven of ten new calls the changed rule actually returned a different response. A single observed step can be attributed to that rule. Later independent choices, missed selections, overall score changes and cost differences need more samples. The total decision count also includes incomplete calls.

## Reproduce without new charges

- `npm run llm:a1 -- --compare` replays saved calls, reproduces both score definitions and prices, and [verifies the observations](evidence.ts) quoted in the article.
- `npm run llm:a1 -- --trace anthropic 1` shows the identical closings. Change 1 to 3 to see an early write attempt before and a fabricated table number after. Use `--trace openai 2` for a case that missed selection in the new arm.
- `npm run llm:a1 -- --audit` additionally checks private receipts on the collection machine. Request and response identifiers remain outside the repository. The [offline tests](checks.ts) cover stale inventory, a changed guest or slot, duplicate requests and missing consent.
- The archive is closed to new collection. These commands run offline.

## Spend

The 97 before responses cost an estimated $0.17872845 and 75 after responses $0.12316515. **$0.30189360** combined, under the $6 request reserve and $10 budget. The [previous ledger](../costs.csv) plus A1 totals **$3.08326880**, 478 conversations and 2,149 metered responses. One earlier authentication failure had no usage record. Calculations use the [published GPT-5.4 mini rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Claude Haiku 4.5 rates](https://platform.claude.com/docs/en/about-claude/pricing), including cached input. These are usage estimates for text API decisions in a simulated restaurant. No calls to restaurants, microphone recordings, fee disclosures or payment processing were involved.
