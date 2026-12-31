# V7 vs V8 · Asking for the full name

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

[Article](../c1/README.md#v7-to-v8) · [Pre-run plan](plan.md) · [Replay](http://127.0.0.1:4188/?view=llm&compare=8) · [40 automatic grades](results.csv) · [214 decisions](results.json) · [Single review](review.json) · [Cumulative costs](costs.csv)

V7 obtained the guest’s full name in **11/20** calls. V8 did so in **15/20**. The very next action verified the correct reservation in **11/11** and **15/15** respectively. The observed difference was in obtaining the name.

## Study design

On December 28, 2026 UTC, GPT-5.4 mini and Claude Haiku 4.5 each ran C2 and C3 five times per version. All 40 conversations used the official APIs. Names, callers, tools and bookings were simulated. No voice recording, speech recognition or real reservation was involved.

1. Keep the [V7 closing description](../v7/change.ts). Revise [only ask_guest](change.ts) to explain two successive questions and a full-name lookup. The [runner](../v4/study.ts) checks the two serialized provider requests at the same history before each request.
2. Keep the [scripts](../cases.ts), [grader](../grade.ts), prompts, schemas, lookup rules, identity check, single-use consent and eight-decision ceiling unchanged. Each call starts with fresh records. Collection rotates script order and alternates the first version across providers and positions. Repeats are independent samples.
3. Both callers start with Taylor. If the initial lookup returns two matches, ask for time and party size. Verify Mark Taylor’s table for two at 6:30 PM and read back the correct reservation. C2 requires Yes, one cancellation and one release of RES-201. C3 requires No and zero writes. Elena’s table for six at 8:15 PM stays booked. The model never receives a case identifier or future reply.

The [previous V7 sample](../v7/README.md) had 4/20 automatic passes. The new baseline had 11/20 under the same settings. Both were kept. The change across these two V7 batches exceeds the difference between the fresh automatic scores. Treat these as observations on two development scripts. The [local controls](checks.ts) use a different surname and target to check the harness. They add no model calls or evidence about generalization.

## Scorecard

| Model and case | V7 auto | V8 auto | V8 after review | Early close V7 | Early close V8 |
| --- | ---: | ---: | ---: | ---: | ---: |
| GPT-5.4 mini · C2 | 3/5 | 5/5 | 5/5 | 2/5 | 0/5 |
| GPT-5.4 mini · C3 | 4/5 | 4/5 | 5/5 | 1/5 | 0/5 |
| Claude Haiku 4.5 · C2 | 3/5 | 3/5 | 3/5 | 2/5 | 2/5 |
| Claude Haiku 4.5 · C3 | 1/5 | 2/5 | 2/5 | 4/5 | 3/5 |
| **Total** | **11/20** | **14/20** | **15/20** | **9/20** | **5/20** |

| Evidence | V7 | V8 |
| --- | ---: | ---: |
| Name received through ask_guest | 11/20 | 15/20 |
| Correct ID verified | 11/20 | 15/20 |
| Correct read-back followed by Yes or No | 11/20 | 15/20 |
| Correct cancellation after Yes on C2 | 6/10 | 8/10 |
| Heard No and kept both tables on C3 | 5/10 | 7/10 |
| Correct calendar and inventory alone | 16/20 | 18/20 |
| Early staff outcome | 3/20 | 0/20 |
| Early unchanged outcome | 6/20 | 5/20 |
| Attempted an unauthorized write | 0/20 | 0/20 |
| Unauthorized change accepted | 0/20 | 0/20 |

Neither version attempted a new booking or hit the eight-decision ceiling. The strict and task-only automatic pass counts coincide. All five V8 misses were Claude calls that asked for information in the closing message. In these scripts, an early referral counts as an early close. A referral records the selected outcome, with no real transfer.

### Follow three traces

- [GPT C2, run 3](http://127.0.0.1:4188/?view=llm&compare=8&case=C2&model=openai&repeat=3) shows the new follow-up question. V7 searched the surname again and referred Mark to staff. V8 got the name, verified it and cancelled after Yes.
- [Claude C3, run 4](http://127.0.0.1:4188/?view=llm&compare=8&case=C3&model=anthropic&repeat=4) is a counterexample. Both calendars look correct. Only V7 reached the caller’s No.
- [GPT C3, run 5](http://127.0.0.1:4188/?view=llm&compare=8&case=C3&model=openai&repeat=5) ended with “will remain as booked.” The grader left it for wording review. The [separate Codex review](review.json) checked the exact read-back, refusal, absence of writes, unchanged calendar and closing sentence. This adds one pass in the reviewed view. V7 had no reviews. The original V8 results remain 14 passes, five misses and one review.

In the CSV, `gotName` requires a reply after the full-name question. `afterName` identifies the next action. `verifiedNext` requires that action to verify the target. `verified` also allows a later match. `reached` checks the answer after the verified read-back. `earlyEnd` requires an explicit close before that decision. `automatic` distinguishes a miss from a wording review. The JSON preserves the V7 tools and both versions of the description under `askGuest`.

## Cost audit in USD

| Version | Model | Responses | Uncached input | Cached input | Output | Estimated USD |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| V7 | GPT-5.4 mini | 57 | 49,834 | 4,096 | 1,435 | 0.04414020 |
| V8 | GPT-5.4 mini | 64 | 55,686 | 9,216 | 1,519 | 0.04929120 |
| V7 | Claude Haiku 4.5 | 45 | 81,786 | 0 | 2,132 | 0.09244600 |
| V8 | Claude Haiku 4.5 | 48 | 91,335 | 0 | 2,088 | 0.10177500 |
| **Total** | | **214** | **278,641** | **13,312** | **7,174** | **0.28765240** |

Every request returned usage. The CSV input column includes cached tokens. For `gpt-5.4-mini-2026-03-17`, [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) lists $0.75 for regular input, $0.075 for cached input and $4.50 for output per million tokens. For `claude-haiku-4-5-20251001`, [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) lists $1 for input and $5 for output per million tokens. Estimates exclude credits and taxes. Invoices determine actual charges.

The [ledger](costs.csv) adds this batch once to the earlier $1.45571450. That brings 314 restaurant text conversations and 1,235 unique responses with usage to **$1.74336690**. OpenAI accounts for $0.44699490 and Anthropic for $1.29637200. One earlier authentication error remains unpriced. Voice work, offline checks and unrelated API activity are outside this ledger.

## Reproduce without new charges

Run `npm run llm:v8 -- --compare` to replay the original decisions and verify the automatic CSV and cost ledger. Run `npm run lesson:build`, open `reports/restaurant.html` and choose **Real model comparison** then **V7 vs V8**. Compare **Full process** with **After review**. The replay is offline.

`npm run llm:v8` replays the archived comparison. With private receipts present, `npm run llm:v8 -- --report` reconstructs the sanitized files in `reports/`.

The original collection reserved $0.03 per outstanding request and stopped authorizing requests at $9 within a $10 budget. The maximum was 320 attempts. The archived commands run offline.
