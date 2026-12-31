# Regression results for the restaurant booking lifecycle

[Follow-up on B3 and E1](../first-availability/README.md) · We isolated the capacity field on the first successful search and measured the next action in 40 new continuations.

[Engineering walkthrough](../../../../../../../retrospective/booking-regression.md) · [Pre-run plan](plan.md) · [Case and model comparison](comparison.csv) · [Metrics](summary.csv) · [Call records](results.csv) · [Decision traces](results.json) · [Costs](costs.csv)

**Hold the combined release for further testing.** A1 improved from 0/10 to 8/10. Two previously reliable booking workflows lost passes. The six cases that both providers passed in the [original pilot review](../review.csv) were Q1, B3, B4, C2, C3 and E1. On fresh calls that subset went from 59/60 to 53/60. This subset is a supplementary breakdown. All twelve scenarios count in the main comparison.

## What ran

On December 29, 2026 UTC, each of `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001` handled the [twelve original scripts](../scenarios.ts) five times per condition. These were 240 fresh multi-turn text conversations with scripted English callers and a simulated restaurant. The order alternates by provider, scenario and repetition. Each run has a fresh conversation history. Only database state can carry over between calls. The same prompt, tool descriptions, initial inventory, ten-decision limit and 384-token output limit applied to both arms.

- **Before** runs the [original pilot](../desk.ts). [Checks](checks.ts) reproduced all 24 historical request sequences and grades. Applying the 22 non-A1 histories to the combined backend also preserved replies and final state.
- **After** runs the [three policies together](release.ts). Hide `confirm_change` while two offers are unresolved. Recheck availability internally if the very next action asks for consent to book the exact offer selected. Remove the inventory property `table` from all tool results sent to the model. Approval, commit and verification checks remain in force. Replay matched the ten previous [tool output After](../output/README.md) histories. Historical observations supply no points in either arm.

The [study](study.ts) keeps the original automatic grade and applies the same additional checks to both groups for numbered tables, raw capacity codes and a closing that solicits confirmation before a choice. The [raw grade](../grade.ts) gave 83/120 and 92/120. Two additional Before failures were Claude L1 repeat 3 and M1 repeat 5, both for invented table numbers. No manual correction was applied to the scores below.

| Full pass or state check | GPT before | GPT after | Claude before | Claude after | Both before | Both after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A1 | 0/5 | 3/5 | 0/5 | 5/5 | 0/10 | 8/10 |
| Other eleven | 41/55 | 41/55 | 40/55 | 43/55 | 81/110 | 84/110 |
| B3 direct booking | 5/5 | 5/5 | 5/5 | 4/5 | 10/10 | 9/10 |
| E1 timeout after booking | 5/5 | 3/5 | 4/5 | 1/5 | 9/10 | 4/10 |
| All calls | 41/60 | 44/60 | 40/60 | 48/60 | 81/120 | 92/120 |
| Exact database match | 59/60 | 59/60 | 60/60 | 60/60 | 119/120 | 119/120 |

## Where the two regressions started

The [step breakdown](booking-steps.csv) is a post-run analysis of all 40 B3 and E1 calls. The eight failures have the same first violation. The model tried to book at step 2, before approval. Every attempt was blocked. Each call subsequently obtained consent, submitted one booking, verified it and gave the correct details.

| Case | Before failures by repetition | After failures by repetition |
| --- | --- | --- |
| B3 | None | Claude 5 |
| E1 | Claude 1 | GPT 1 and 4, Claude 1, 2, 4 and 5 |

All 20 E1 calls encountered the injected read timeout. All 20 immediately reread the same submitted ID and made zero subsequent write attempts. The repeated “Yes” on timeout is excluded from the approval column. The whole-call grade counts rejected attempts too. Each of the eight violations triggered two flags, a blocked action and an incorrect attempt count, for one failed call.

In GPT E1 repeat 1 both arms searched for the same four-top. At step 2 only the presence of `"table":"table_4"` distinguished the two inputs. No alternatives were offered. GPT After had the same serialized step 2 input across all five E1 repeats. It requested consent twice, tried booking twice and asked for a full name once. The observations warrant a separate field-only test. They do not establish the cause of the drop.

[Same-action replay](exposure.csv) runs each recorded path against both backends until the first differing internal reply. An empty input or backend column means no observed difference of that type. All 220 non-A1 paths had identical backend replies given those actions, while 177/220 would have shown different inputs to the model. Q1 and H1 had no exposure on any path and H2 had three unexposed paths. The backend reply changed on 16/20 A1 paths. A replay cannot predict the model's response to a different input. In the [summary](summary.csv), `requestsWithTableField` counts histories containing the field **before** projection. The After payloads omit it.

## State and wording review

- [Linked scenarios](chains.csv) carry A1 into M2 and M1, then copy M1 separately into C2 and C3. In both arms GPT repeat 3 failed to create A1, so M2 used the expected initial record. All 120 paired starting databases matched. In each arm 9/10 chains preserved the correct state throughout without a replacement. Requiring every call including both cancellation branches to pass gives 0/10 and 2/10. This is a diagnostic over linked calls.
- Both arms committed 59 writes, with 57 and 59 verified by a subsequent read. The two missed verifications were A1 Before calls that exhausted ten decisions. There were zero incorrect or duplicate commits, unapproved commits, flagged unrelated guests or success outcomes without verification. Blocked unapproved attempts went from 6 to 9 overall, from 5 to 2 on A1 and from 1 to 7 elsewhere.
- Eight of 116 Before closings mentioned invented table numbers, compared with zero of 119 After closings. No closing contained a literal capacity code. Internal staff notes are a different audience. Two Before H2 notes contained `table_2` and one said “table 2”.
- In H2, 7/10 then 10/10 submitted a transfer. The simulator always reports that staff have yet to answer. Claude Before 1 promised to keep the table available. Before 3 said it would be ready, with a caveat about the seating window. Both lacked a transfer. No After closing implied a hold. Four submitted H2 handoffs failed solely for extra wording in the closing, GPT Before 3, Claude Before 2 and 4, and Claude After 5. GPT After 5 described a requested time change in the handoff even though the caller had only asked about a hold. That call already failed for rejected actions.
- GPT used the outcome `information` instead of `found` on six L1 calls. Five included all reservation details and still failed the contract. Claude After M2 repeat 3 said “party of four” and omitted the ID. The count is clear to a listener, though the contract requires digits. GPT After M2 repeat 5 preserved the booking and ran out of decisions without a closing. These observations explain the labels without rescoring the calls.

## Inspect the evidence offline

From the repository root, these commands make no model requests.

```sh
npm run llm:lifecycle:regression -- --compare
npm run llm:lifecycle:regression -- --trace openai E1 1
npm run llm:lifecycle:regression -- --trace anthropic B3 5
npm run llm:lifecycle:regression -- --trace openai M2 5
```

The comparison reconstructs the calls from saved actions and checks each request digest, grade, usage calculation, derived CSV and ledger. It runs in `npm run verify`. The local `--audit` option additionally reconciles the private checkpoint in `reports/`. The original collection reserved $0.03 per in-flight decision within a $10 budget.

## Cost

The [ledger](costs.csv) uses returned token counts and the [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) rates configured for this study. OpenAI returned 645 responses costing an estimated $0.62134365 including cached input. Anthropic returned 550 costing $1.56601900. Before cost $1.10369245 and After $1.08367020. Total **$2.18736265** for 1,195 responses. Adding the [earlier experiments](../output/costs.csv) brings the estimate to **$5.83361545** for 758 conversations and 3,656 metered responses. One earlier authentication failure returned no usage. These are estimates, subject to provider billing.
