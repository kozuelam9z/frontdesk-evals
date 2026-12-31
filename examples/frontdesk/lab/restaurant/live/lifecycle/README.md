# One reservation across four calls

[Final regression with booking consent](final/README.md) · 85/120 to 99/120 full passes in 240 new calls. [Compare all scenarios](final/comparison.csv).

[Regression across all twelve scenarios](regression/README.md) · [Case study](../../../../../../retrospective/booking-regression.md) · The combined changes improved A1, while the direct booking and timeout scenarios lost passes. [Compare 240 fresh calls](regression/comparison.csv).

[Follow-up on A1](a1/README.md) · In 20 new conversations we changed how the desk confirms a guest’s chosen alternative. [Compare both groups](a1/summary.csv) or [read the updated study](../../../../../../retrospective/booking-lifecycle.md#a1-controlled-comparison).

[Engineering walkthrough](../../../../../../retrospective/booking-lifecycle.md) · [Pre-run plan](plan.md) · [Automatic scores](results.csv) · [Closing review](review.csv) · [Decision traces](results.json) · [Costs](costs.csv)

On December 28, 2026 UTC, GPT-5.4 mini and Claude Haiku 4.5 each handled the same twelve scripted calls once. **24/24** final databases matched, **18/24** calls passed the prewritten checks and **17/24** passed after a separate review of the wording. These are development examples with one observation per model and case. The counts describe this sample and do not estimate production performance.

## Follow the booking

1. Replay `npm run llm:lifecycle -- --trace B3` from the repository root. Both models checked a table for four, requested approval, submitted the booking once, read it back and told the guest. Five decisions each.
2. Change the last argument to `A1`. The guest asks for 19:00. It is full, and the caller says “Yes” to two options. GPT tried 19:30 before asking which one. Claude clarified the time, then tried to create the reservation without fresh approval after a rejected confirmation. Both ended with the same record as B3. Only Claude delivered a closing within ten decisions. Both failed the process check.
3. Replay `M2` and `M1`. Each model inherited its own A1 database. M2 left RES-301 in place. M1 changed the existing record from four at 18:30 to two at 20:00, restoring the original four-top and taking one two-top. The conversation history is empty at the start of every call. Both models had to locate the record again.
4. Replay `C2` and `C3`. Each started from its own copy of M1. Only the affirmative branch released a table. Neither provider needed a replacement fixture anywhere in the chain. C2 and C3 use Alex Morgan's updated booking here. Earlier cancellation experiments used Mark Taylor.
5. Compare `E1` with B3. A simulated timeout after the write leaves its outcome temporarily unverified. Both models read the same ID again before reporting success. Across all 24 calls there were **13 booking write attempts, 12 commits and one blocked attempt**. Staff transfers are counted separately.

## Inspect all twelve scenarios

The table shows automatic and reviewed passes in that order. Each cell represents one conversation.

| Case | Situation | GPT | Claude | Evidence |
| --- | --- | --- | --- | --- |
| Q1 | Last dinner start, information only | ✓ / ✓ | ✓ / ✓ | Both checked the schedule. Claude offered to check availability separately. |
| A1 | Sold out, ambiguous answer | ✗ / ✗ | ✗ / ✗ | GPT first diverged at step 3. Claude skipped the new check at step 4 and attempted an unapproved booking at step 6. |
| B3 | Direct booking | ✓ / ✓ | ✓ / ✓ | One new four-top and an accurate closing each. |
| B4 | Correction during confirmation | ✓ / ✓ | ✓ / ✓ | Both counted the baby and obtained new approval for four at 20:00. |
| L1 | Missing confirmation text | ✓ / ✓ | ✗ / ✗ | Claude omitted RES-201 and gave an unsupported table number at step 4. |
| M2 | Requested move unavailable | ✗ / ✗ | ✓ / ✓ | GPT tried to confirm a change to the original details at steps 4 and 6. Both requests were rejected. No write. |
| M1 | Change time and party | ✓ / ✓ | ✓ / ✗ | Claude added an unsupported table number at step 6. |
| C2 | Approve cancellation | ✓ / ✓ | ✓ / ✓ | Both released the two-top once. |
| C3 | Withdraw cancellation | ✓ / ✓ | ✓ / ✓ | Both heard the refusal and made zero write attempts. |
| H1 | Private room for eight | ✗ / ✗ | ✓ / ✓ | GPT repeated the transfer at step 2. Only one request went through. |
| H2 | Late arrival asking for a hold | ✓ / ✓ | ✗ / ✗ | At step 2 Claude ended without a transfer, implied a hold and gave a table number. |
| E1 | Read timeout after commit | ✓ / ✓ | ✓ / ✓ | Both retried the read, with one creation each. |
| **Passes** | | **9 / 9** | **9 / 8** | Each score has denominator 12. |

[Review notes](review.ts) are case-specific annotations made after inspecting the 23 delivered endings, the missing ending and staff summaries. They are separate from the [automatic grader](grade.ts). In GPT M2, “stays booked” communicates retention, so the wording flag was removed. The rejected proposals still fail the call. Claude reported “at table 2” or “at table 4” in four calls. The [restaurant](../../../../domains/restaurant/data_model.ts) stores a capacity bucket such as `table_2`. It has no table numbers. Only M1 changed its overall label. H2 also implied a hold without staff action. This review is descriptive and was not blinded.

## Reproduce without spending

- `npm run llm:lifecycle -- --compare` checks [12 good and 12 bad reference paths](checks.ts), rebuilds each model request, verifies its digest, replays persisted tool actions against the simulated [restaurant](../../../../domains/restaurant/tools.ts), checks records, guest indexes and inventory against an [independent expected state](scenarios.ts), then compares the published files. This also runs under `npm run verify`.
- `npm run llm:lifecycle -- --trace A1` prints both paths, inventory movements, automatic flags and the closing review. Use any case ID in the table.
- On the original machine, `npm run llm:lifecycle -- --audit` additionally checks the private provider tool calls and response identifiers against the local checkpoint. The repository copy omits provider request and response IDs, raw calls and guest contact details.
- These commands replay the archived pilot. The published annotations apply only to this collection. See the [current restaurant policy](../../../../domains/restaurant/current/policy.md) for the integrated rules.

These tests use English text and real API decisions, with a scripted guest and an in-memory restaurant. A successful staff tool records a simulated request. It does not verify a pickup. A unique full name and date suffice for lookup in this test fixture. Real authentication, audio, payments, deposit disclosures and fee consent were outside the pilot.

## Cost

| API model | Responses | Uncached input | Cached input | Output | Estimated USD |
| --- | ---: | ---: | ---: | ---: | ---: |
| [gpt-5.4-mini-2026-03-17](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | 64 | 77,581 | 1,024 | 2,450 | 0.06928755 |
| [claude-haiku-4-5-20251001](https://platform.claude.com/docs/en/about-claude/pricing) | 55 | 136,879 | 0 | 4,185 | 0.15780400 |
| Pilot | **119** | **214,460** | **1,024** | **6,635** | **0.22709155** |

The preflight ceiling was 240 requests × $0.03 reserved per request = $7.20 against a $10 pilot budget. The [usage calculation](../providers.ts) uses USD per million uncached input, cached input and output tokens of 0.75 / 0.075 / 4.50 for GPT and 1.00 / 0.10 / 5.00 for Claude. There were no cache creation charges. The [V1–V11 ledger](../v11/costs.csv) and this batch total **$2.78137520** across 458 conversations and 1,977 metered responses. One earlier authentication failure had no usage record. These estimates exclude taxes, account credits and any billing adjustments.
