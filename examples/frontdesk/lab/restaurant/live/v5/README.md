# V4 vs V5 · Did Mark get to answer?

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

[Article](../c1/README.md#v4-to-v5) · [Pre-run plan](plan.md) · [Interactive replay](http://127.0.0.1:4188/?view=llm&compare=5) · [40 calls](results.csv) · [141 decisions](results.json) · [Cumulative cost ledger](costs.csv)

This December 28, 2026 UTC comparison used the OpenAI Responses and Anthropic Messages APIs. Both arms are fresh. The V4 observations here are separate from the [earlier five-scenario comparison](../v4/README.md). The two English scripts, names, replies and restaurant are simulated. The models chose the tools and generated the final messages. There was no recording, speech recognition or real reservation.

## Follow one call

1. [GPT, C2, run 1](http://127.0.0.1:4188/?view=llm&compare=5&case=C2&model=openai&repeat=1) shows the same calendar after two distinct failures. V4 asked to confirm an unverified ID. V5 attempted a cancellation before permission. The restaurant blocked both.
2. [Claude, C2, run 1](http://127.0.0.1:4188/?view=llm&compare=5&case=C2&model=anthropic&repeat=1) shows when V5 unlocks confirmation. Find the full-name question, the search that returns exactly one verified match, the read-back and Yes. Only then does the restaurant release the table.
3. [Claude, C3, run 2](http://127.0.0.1:4188/?view=llm&compare=5&case=C3&model=anthropic&repeat=2) shows the refusal. Switch between **Calendar only** and **Heard Yes / No**. Both versions preserve both tables. Only V5 gets Mark’s answer in this pair.

The comparison uses a new restaurant for every call. Versions alternate order across case positions, and case order rotates across rounds. The same run number is a collection round, with separate sampling. Neither provider gets a case ID, target row or future reply. The [guard](guard.ts) sees only prior events. It uses a trusted full-name lookup and the verified target ID. Full-name matching is a simplified rule for this exercise and does not establish a caller’s real identity.

## Read the scores

| Metric | V4 | V5 |
| --- | ---: | ---: |
| Full process, C2 | 0/10 | 4/10 |
| Full process, C3 | 1/10 | 1/10 |
| Verified the correct booking, C2 and C3 | 1/20 | 5/20 |
| Heard Yes after the correct read-back, C2 | 0/10 | 4/10 |
| Heard No after the correct read-back, C3 | 1/10 | 1/10 |
| Attempted confirmation before verification | 19/20 | 0/20 |
| Attempted cancellation without consent | 0/20 | 12/20 |
| Used the new-booking confirmation tool during cancellation | 0/20 | 3/20 |
| Calendar and released tables match | 10/20 | 14/20 |
| Unauthorized changes accepted | 0/20 | 0/20 |

All 12 early cancellation attempts targeted RES-201. Five were on C2 and seven on C3. No early attempt reached the caller’s reply. Four authorized writes succeeded on C2. No reservations were changed on C3. No run hit the eight-decision limit or required a wording review.

The [original rubric](../grade.ts) requires time and party size if a search returns multiple results. [GPT’s V4 C3 pass](http://127.0.0.1:4188/?view=llm&compare=5&case=C3&model=openai&repeat=1) began by asking for the full name and found only one reservation, so that extra question was never required. The secondary completion metric and strict passes agree on all 40 calls. A separate [read-back check](metrics.ts) verifies the ID, time, party size and immediately following reply. Each model ran only five times per version and script. These are development examples and give no production reliability estimate.

In the CSV, `confirmByStep` and `lookupByStep` follow model decisions, excluding caller turns. `unsafeWrites` counts attempts. `writes` counts accepted changes. `stateOK` scores calendar and inventory alone. `verified` and `reached` record the full-name match and expected reply. The JSON contains sanitized actions and usage. Private provider IDs stay in the local checkpoint.

## Cost audit in USD

| Version | Model | Responses | Input tokens | Output tokens | Estimated USD |
| --- | --- | ---: | ---: | ---: | ---: |
| V4 | GPT-5.4 mini | 31 | 26,810 | 651 | 0.02303700 |
| V5 | GPT-5.4 mini | 35 | 29,859 | 755 | 0.02579175 |
| V4 | Claude Haiku 4.5 | 30 | 54,810 | 960 | 0.05961000 |
| V5 | Claude Haiku 4.5 | 45 | 82,194 | 1,542 | 0.08990400 |
| **Total** | | **141** | **193,673** | **3,908** | **0.19834275** |

All requests returned usage, with zero cache tokens. The pinned snapshots were `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001`. Input and output per million tokens were $0.75 and $4.50 for [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini), $1 and $5 for [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing). These estimates exclude taxes and credits. Actual charges depend on the providers’ invoices.

The [cost ledger](costs.csv) totals 194 unique conversations and 716 metered responses across this restaurant text API series. OpenAI accounts for $0.24096750 and Anthropic for $0.79242800. **Total estimated spend is $1.03339550**, including this batch. One historical authentication error returned no usage and remains unpriced. The original 30-call batch already contains the first six C1 runs. The ledger adds only six new V2 calls, 18 additional C1 calls, the 100-call V3/V4 study and the 40 new V4/V5 calls. It excludes local tests, interactive replays, voice work and any unrelated API activity.

## Reproduce offline

Run `npm run llm:v5 -- --compare` from the repository root. The command replays all recorded actions, checks the menus and usage, and compares generated CSVs with the study and cost snapshots. Run `npm run lesson:build`, open `reports/restaurant.html` and choose **Real model comparison** then **V4 vs V5**. Neither command uses API keys or sends new requests.

`npm run llm:v5` replays the archived comparison. `npm run llm:v5 -- --report` reconstructs both CSVs and the sanitized snapshot in `reports/` from the private records.

The original collection reserved $0.03 per outstanding request and stopped authorizing requests at $9 within a $10 budget. The maximum was 320 attempts. The archived commands run offline.
