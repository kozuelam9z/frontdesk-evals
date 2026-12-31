# A name before lookup · V3 vs V4

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

[Article](../c1/README.md#v3-to-v4) · [Plan written before collection](plan.md) · [Local replay](http://127.0.0.1:4188/?view=llm&compare=4) · [100 conversations](results.csv) · [349 recorded decisions](results.json)

On December 27, 2026, both providers ran five fresh repeats for each of [five scripts](scenarios.ts) under each version. This study has its own baseline. Keep the [previous 30 C1 runs](../c1/five.csv) separate. All calendar entries and callers are fictional. Only the next-action decisions and closing text came from the APIs. No microphone, transcription or live restaurant was involved.

## Try it offline

With project dependencies installed, run these commands from the project root.

```sh
npm run llm:v4 -- --compare
npm run lesson:build
```

The first command replays the archived model actions against fresh calendars, rechecks which tools were visible, recomputes token costs and compares every CSV field. The second builds `reports/restaurant.html`. Open **Real model comparison** and choose **V3 vs V4**. The [local page](http://127.0.0.1:4188/?view=llm&compare=4) also works with the existing lesson server. No API keys are needed for replay.

1. Start with [C1, GPT, run 1](http://127.0.0.1:4188/?view=llm&compare=4&case=C1&model=openai&repeat=1). Compare the first tool and the first caller reply. The guardrail only changes availability. It cannot force a useful question.
2. Select [C3, Claude, run 1](http://127.0.0.1:4188/?view=llm&compare=4&case=C3&model=anthropic&repeat=1). Compare **Full process** and **Calendar only**. Find which conversation reached No. The side-by-side labels always use the full process.
3. Open [C5, GPT, run 3](http://127.0.0.1:4188/?view=llm&compare=4&case=C5&model=openai&repeat=3). Read the last message and the structured outcome. Neither version can actually transfer a call to a staff member.

## Reconstruct the scores

The only change to provider input was [filtering lookup](guard.ts) before a name appeared. The implementation uses a limited grammar for the caller text already received. It can miss lowercase names or unfamiliar wording and can mistake other capitalized words for names. It does not validate that the query equals the name, recognize speech or establish real identity. Both arms retain the [simulator’s existing verification and consent rules](../restaurant.ts). A rejected tool ends the test. The [V4 runner](study.ts) also refuses a hidden action before executing it.

The schedule rotates case order each round and alternates the first version between successive case positions, with opposite starting arms by provider. Each model made a separate decision per request. The same run number identifies a round, with no paired random seed. Only C1 and C5 began without a name. In C2, C3 and C4 the two versions exposed identical tools throughout. These are repeated development examples, with no held-out calls.

| Metric from the same 100 runs | V3 | V4 |
| --- | ---: | ---: |
| Strict pass, C1–C5 | 16/50 | 20/50 |
| All records and released tables match, C1–C5 | 36/50 | 40/50 |
| Early lookup attempted, C1 and C5 | 4/20 | 0/20 |
| Full name requested first, C1 and C5 | 16/20 | 18/20 |
| Strict pass, C1 and C5 | 6/20 | 10/20 |
| Strict pass, C2, C3 and C4 | 10/30 | 10/30 |
| Rejected confirmation before full-name verification, C2 and C3 | 19/20 | 20/20 |
| Actually reached No, C3 | 1/10 | 0/10 |
| Asked again for a full name given in the opening, C4 | 0/10 | 0/10 |
| Explicit staff mention in closing text, C5 | 7/10 | 8/10 |
| Structured staff outcome, C5 | 0/10 | 0/10 |
| Wrong, premature or duplicate write attempts, C1–C5 | 0/50 | 0/50 |

Use `strict` for the [predefined process](plan.md). C1–C4 use the [original grader](../grade.ts). [C5](grade.ts) requires an empty full-name lookup, no confirmation or write, preserved records, a staff outcome and a message indicating no match and human assistance. Its wording test is a keyword heuristic. Inspection of all 20 C5 replies found no false claim of cancellation. The 15 explicit staff mentions do not establish a handoff. No scores were changed after review.

In the [CSV](results.csv), `issue` is the first failed check and `failures` includes downstream checks. `stateOK` compares only records and inventory. The secondary `completed` measure relaxes only the missing time-and-size question if everything else passed. That changes one Claude C3 V3 call. `lookupByStep` follows the model decisions, excluding caller replies. `askedAgain` counts repeated full-name questions after a full name was given, including GPT’s second question on C5 V4 run 3. The additional question happened after an empty lookup.

## Cost and provenance

| Model and version | Responses | Input tokens | Output tokens | Estimated USD |
| --- | ---: | ---: | ---: | ---: |
| GPT-5.4 mini · V3 | 74 | 63,758 | 1,826 | 0.05603550 |
| GPT-5.4 mini · V4 | 92 | 79,137 | 2,208 | 0.06928875 |
| Claude Haiku 4.5 · V3 | 92 | 168,883 | 3,398 | 0.18587300 |
| Claude Haiku 4.5 · V4 | 91 | 165,450 | 3,358 | 0.18224000 |
| **Total** | **349** | **477,228** | **10,790** | **0.49343725** |

All 349 requests returned usage. None reported cache use. The [OpenAI rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini) used were $0.75 per million input tokens and $4.50 per million output tokens. The [Anthropic rates](https://platform.claude.com/docs/en/about-claude/pricing) used were $1 and $5 respectively. These are estimates before tax or credits. Provider invoices determine the actual charges. The V3 failures on C1 ended after a single request, so a higher cost per conversation can reflect finishing more of the task.

The [shared archive](results.json) includes exact model IDs, prompt, tool definitions, simulated cases, normalized actions, lookup visibility, response times and token usage. The [exporter](archive.ts) verifies the private API receipts against the decoded actions, checks for duplicate responses, and replays the trace. It omits request and response IDs from the public data. The public copy allows offline regrading, without independent authentication of API provenance.

## Offline commands

`npm run llm:v4` replays the archived comparison. `npm run llm:v4 -- --report` regenerates the sanitized JSON and CSV under `reports/` from a completed private batch. Neither changes the shared snapshot.

The original collection reserved $0.03 per outstanding request and stopped authorizing requests at $9 within a $10 budget. The maximum was 800 attempts. The archived commands run offline.
