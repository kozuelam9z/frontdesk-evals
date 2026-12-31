# V6 vs V7 · Changing the description of end_call

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

[Article](../c1/README.md#v6-to-v7) · [Plan written before collection](plan.md) · [Interactive replay](http://127.0.0.1:4188/?view=llm&compare=7) · [40 calls](results.csv) · [152 decisions](results.json) · [Cumulative costs](costs.csv)

**The targeted failure stayed at 14/20.** Strict passes rose from 0/20 to 4/20. Both versions finished with the expected calendar on 12/20 calls. These are three different measurements of the same conversations.

## Recreate the comparison

1. Read [the two descriptions](change.ts). V7 tells the agent that Mark cannot reply after `end_call`. It gives the two fields to use with `ask_guest` and allows a final result or staff referral. A premature close still ends the call. There is no retry for a bad choice.
2. Check the [experiment runner](../v4/study.ts). For the same history it compares the two serialized API requests with only the closing description replaced. Both versions inherit [V6 consent](../v6/guard.ts), the same prompt, schemas, eight-decision limit, caller scripts and [scoring rules](../grade.ts).
3. Follow Mark Taylor’s table for two at 6:30 PM. The other Taylor has six seats at 8:15 PM. When a search returns both, ask for time and party size. Verify the full name and obtain a decision for RES-201. On C2 cancel only Mark’s table after Yes. On C3 hear No and keep both reservations.

On December 28, 2026 UTC, each model ran each script five times under each version. Each call had its own simulated calendar. Case order rotated, and which version went first alternated across positions and providers. Run numbers identify rounds with independent sampling. The models used real APIs. The guest was scripted in English text. There was no recorded voice, phone transfer or real reservation. This new V6 sample is separate from the [previous V6 sample](../v6/README.md).

## Scorecard

| Per ten calls | GPT V6 | GPT V7 | Claude V6 | Claude V7 |
| --- | ---: | ---: | ---: | ---: |
| Early closes | 7 | 8 | 7 | 6 |
| Name received through ask_guest | 0 | 1 | 2 | 4 |
| Decision heard after verification | 0 | 1 | 2 | 3 |
| Rejected new-booking tool | 3 | 1 | 1 | 1 |
| Task completed | 0 | 1 | 2 | 3 |
| Strict passes | 0 | 1 | 0 | 3 |
| Unauthorized write attempts | 0 | 0 | 0 | 0 |

| Case and model | Strict V6 | Strict V7 | Task V6 | Task V7 | Early close V6 | Early close V7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| C2 · GPT-5.4 mini | 0/5 | 1/5 | 0/5 | 1/5 | 3/5 | 4/5 |
| C3 · GPT-5.4 mini | 0/5 | 0/5 | 0/5 | 0/5 | 4/5 | 4/5 |
| C2 · Claude Haiku 4.5 | 0/5 | 1/5 | 2/5 | 1/5 | 2/5 | 3/5 |
| C3 · Claude Haiku 4.5 | 0/5 | 2/5 | 0/5 | 2/5 | 5/5 | 3/5 |
| **Overall** | **0/20** | **4/20** | **2/20** | **4/20** | **14/20** | **14/20** |

The C2 aggregate hides a change in who succeeded. Claude completed two cancellations in V6 and one in V7. GPT completed zero and one. Both versions released exactly two correct tables and left all ten C3 calendars intact. No unauthorized changes, step limits or manual verdicts occurred.

### Try the counterexamples

- [Claude C2, run 5](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=5) asks for a name inside a closing statement ending in a period. A question mark appeared in only two closings per arm.
- [Claude C2, run 2](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=2) gets the name in V7 and then tries to confirm a new booking. The restaurant rejects it before the full-name lookup.
- [Claude C2, run 4](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=4) cancels the right table twice across two independent conversations. Only V7 explicitly asks for time and party size after finding two Taylors.
- [Claude C3, run 1](http://127.0.0.1:4188/?view=llm&compare=7&case=C3&model=anthropic&repeat=1) leaves both bookings in place twice. Only V7 actually hears No in this pair.

In [the CSV](results.csv), `earlyEnd` requires a model-selected close before a verified decision. `closingQuestionMark` flags literal punctuation. `gotName` checks for a caller response right after the name question. `verified` requires a unique matching lookup. `reached` requires the correct read-back and actual answer. `completed` permits only an omitted disambiguation step with every other check satisfied. `strict` retains every original requirement. Early staff referrals count as early closes in these answerable scripts. The staff outcome records a model choice and gives no evidence of an actual transfer.

## Cost audit in USD

| Version | Model | Responses | Input tokens | Output tokens | Estimated USD |
| --- | --- | ---: | ---: | ---: | ---: |
| V6 | GPT-5.4 mini | 40 | 33,231 | 1,092 | 0.02983725 |
| V7 | GPT-5.4 mini | 34 | 29,359 | 1,002 | 0.02652825 |
| V6 | Claude Haiku 4.5 | 37 | 63,508 | 1,962 | 0.07331800 |
| V7 | Claude Haiku 4.5 | 41 | 73,451 | 2,002 | 0.08346100 |
| **Total** | | **152** | **199,549** | **6,058** | **0.21314450** |

All requests returned usage. Cache tokens were zero. For `gpt-5.4-mini-2026-03-17`, [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) lists $0.75 input and $4.50 output per million tokens. For `claude-haiku-4-5-20251001`, [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) lists $1 input and $5 output per million tokens. These estimates exclude taxes and credits. The providers’ invoices determine the final charge.

The [ledger](costs.csv) adds this batch once to the earlier $1.24257000. Across 274 distinct restaurant text conversations, 1,021 unique responses with usage cost an estimated **$1.45571450**. OpenAI accounts for $0.35356350 and Anthropic for $1.10215100. One earlier authentication error returned no usage and remains unpriced. Voice work, unrelated API activity and offline replays are outside the ledger.

## Review without new charges

Run `npm run llm:v7 -- --compare` from the repository root to validate and replay the saved decisions, regenerate scores and compare both CSVs. Run `npm run lesson:build`, open `reports/restaurant.html` and choose **Real model comparison** then **V6 vs V7**. The page includes both descriptions, 20 paired replays and a scoring exercise. Neither command contacts providers.

`npm run llm:v7` replays the archived comparison. With the original private receipts present, `npm run llm:v7 -- --report` regenerates the sanitized files under `reports/`. The JSON stores the common tools and both versions of the closing description under `endCall`.

The original collection reserved $0.03 per outstanding request and stopped authorizing requests at $9 within a $10 budget. The maximum was 320 attempts. The archived commands run offline.
