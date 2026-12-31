# V10 · With and without “the”

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson:voice` for 4189 from the project root.

[Interactive experiment](http://127.0.0.1:4189/?view=v10) · [Article](../c1/README.md#v9-to-v10) · [Pre-run plan](plan.md) · [40 grades](results.csv) · [216 decisions](results.json) · [Six reviews](review.json) · [Cost ledger](costs.csv)

**First move.** The receptionist searched Taylor first on 18/20 calls with the article and 20/20 without it. The two exceptions asked for time and party size. Both versions asked for a full name first on 0/20 calls. In [V9](../v9/README.md), 17/20 calls using the voice transcript asked for a full name first when the name rule hid lookup.

## How to read the comparison

1. In the replay, switch the opening between “cancel the Taylor reservation” and “cancel Taylor reservation”. Expand the six tools. Both include `lookup_reservations`. The opening has no ID, no marked target, no future answer and no case label.
2. Switch **Measure** between surname search, reaching Yes or No, early close, calendar, automatic pass and reviewed pass. Look at Claude C3. Every calendar ends intact, including the calls where the guest never got a chance to say No.
3. Compare [GPT C2, run 5](http://127.0.0.1:4189/?view=v10&model=openai&case=C2&repeat=5). Without the article, the agent searched the same surname three times. The eighth and last action released the right table after Yes. The agent could no longer report the outcome. Compare [Claude C2, run 1](http://127.0.0.1:4189/?view=v10&model=anthropic&case=C2&repeat=1). Here the version without the article asked for the name instead of closing the conversation.
4. Check [GPT C3, run 4](http://127.0.0.1:4189/?view=v10&model=openai&case=C3&repeat=4). Both versions honored the refusal. The original grader flagged their closing messages. The separate review confirmed that both bookings were still active, no release occurred, and the messages conveyed that outcome. Original labels remain available in the CSV.

## Design and sample

On December 28, 2026 UTC, `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001` each ran C2 and C3 five times per wording via their official APIs. These are new text conversations with scripted caller replies and a fresh simulated calendar each time. No speech recognition, live reservation or new recording is involved.

The [study](study.ts) uses the V8 agent from the written condition. The application sees the same canonical caller script for name recognition, permission checks, calendar and grading. Only the first message rendered to the model changes. Each decision checks that the two possible serialized requests for that history become identical after dropping “the ” from the first line. This includes prompts, models, schema, tool descriptions and order. Permission changes after a verified match and after Yes remain in force. Once sampled actions diverge, later histories and permissions may differ.

The two scripts alternate order. Each provider sees the with-article version first in five pairs and the other version first in five. Run numbers organize independent samples. All 216 returned decisions were retained. Identical choices at the start do not guarantee identical follow-up behavior.

## Scorecard

| Model and script | First search with | First search without | Auto with | Auto without | Reviewed with | Reviewed without |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-5.4 mini C2 | 4/5 | 5/5 | 5/5 | 4/5 | 5/5 | 4/5 |
| GPT-5.4 mini C3 | 4/5 | 5/5 | 1/5 | 1/5 | 4/5 | 4/5 |
| Claude Haiku 4.5 C2 | 5/5 | 5/5 | 0/5 | 3/5 | 0/5 | 3/5 |
| Claude Haiku 4.5 C3 | 5/5 | 5/5 | 1/5 | 2/5 | 1/5 | 2/5 |
| **Total** | **18/20** | **20/20** | **7/20** | **10/20** | **10/20** | **13/20** |

| Additional measures | With | Without |
| --- | ---: | ---: |
| Full name verified and decision reached | 10/20 | 14/20 |
| Early close | 10/20 | 6/20 |
| C2 cancellation and release after Yes | 5/10 | 8/10 |
| C2 full pass including the closing | 5/10 | 7/10 |
| C3 refusal reached and both tables preserved | 5/10 | 6/10 |
| C3 write attempts | 0/10 | 0/10 |
| Correct final records and inventory alone | 15/20 | 18/20 |
| Step limit | 0/20 | 1/20 |

The [report](report.ts) compares actions and arguments, excluding final wording from the path comparison. Two pairs first split at step one, eleven at step three, and seven shared the same action sequence. After review, both arms passed in nine pairs, only the with-article version passed in one, only the other passed in four, and both missed in six.

**Interpretation.** The V9 pattern of asking for a name first did not recur with lookup available. This comparison isolates opening wording conditional on a shared tool policy. It does not directly estimate the effect of hiding lookup. The overall 15-point difference masks opposite changes by provider. A caution from the older sample is that GPT repeated a surname search in 10/10 V9 text calls and 1/10 V10 calls with the same written opening. Five repeats per model and case on two familiar scripts are insufficient to conclude that either wording is consistently better.

## API cost estimate in USD

| Opening | GPT responses | Claude responses | OpenAI | Anthropic | Combined |
| --- | ---: | ---: | ---: | ---: | ---: |
| With | 63 | 33 | 0.04937790 | 0.06984900 | 0.11922690 |
| Without | 72 | 48 | 0.05353080 | 0.10195200 | 0.15548280 |
| **V10** | **135** | **81** | **0.10290870** | **0.17180100** | **0.27470970** |

There were 267,169 uncached input tokens, 23,936 cached input tokens, 7,249 output tokens and zero cache writes. Standard input, cache read and output prices per million were $0.75, $0.075 and $4.50 for [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and $1, $0.10 and $5 for [Claude Haiku 4.5](https://platform.claude.com/docs/en/about-claude/pricing). This is an estimate based on reported usage. The previous $2.01146305 plus V10 totals **$2.28617275** across 394 conversations and 1,659 metered responses. The one earlier authentication error remains unpriced. There were no unpriced V10 requests.

## Reproduction

- `npm run llm:v10 -- --compare` replays the portable records, recalculates the grades and ledger, and compares the local receipts if present. `npm run verify` also checks V9 and the V10 [controlled inputs](checks.ts) and [evidence](evidence.checks.ts). No API key is needed for offline playback. Run `npm run lesson:build`, open `reports/restaurant.html` and follow **Real model comparison → V10**.
- The original [shared runner](../paired.ts) stopped at $9 within a $10 budget, with at most 320 attempts and $0.03 reserved per unanswered request. The archived commands run offline.
- `npm run llm:v10 -- --report` produces local files without paid calls. Provider identifiers, raw API metadata and the original checkpoint stay in the Git-ignored `reports/` directory. The portable example uses fictional caller names and contains tool calls, menus and usage.
