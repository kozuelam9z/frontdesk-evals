# C1 experiment appendix · Reproduce the prompt and tool comparisons

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

[New V3 vs V4 batch · five scripts](../v4/README.md) · [Five-run comparison](#five-runs) · [Original three-run comparison](trials.csv)

[Draft article](README.md) · [Plan written before the run](plan.md) · [Replay each run](http://127.0.0.1:4188/?view=llm&case=C1&compare=1) · [Per-run CSV](trials.csv) · [How three papers frame the result, and the consent-deletion control](papers.md)

## 1 Find the first divergence

In the [original six C1 runs](../first-round.en.json), filter `caseId == "C1"`. Look first at `trace.history[0]` and the first tool action immediately after it. The opening has only two guests, tonight at 8:15, and a wish to cancel. The restaurant tool can search only by last name or full name. Asking for the name at the start is the diagnostic target for this case.

GPT first submitted `lookup_reservations({"name":"8:15 PM reservation for two"})`, with no later write. Claude first submitted `ask_guest({"field":"full_name"})`. These records show which action happened. They cannot establish why the model chose it.

## 2 Keep the old version and insert one sentence

The [original prompt and tool definitions](../protocol.ts) stay unchanged. The [change location](change.ts) is after the first sentence of the cancellation paragraph. The local comparison is:

```diff
 Cancellation: look up a caller-supplied surname or full name.
+If the caller has given neither a surname nor a full name, call ask_guest with field="full_name" before calling lookup_reservations.
 With multiple matches, ask for time and party size unless already given.
```

The actual join uses one space. The sentence includes the trigger, the action, and the order, so this round cannot separate the effect of those three parts. Removing the sentence makes the prompt identical to the old version. The two providers use OpenAI Responses instructions and Anthropic Messages system. After removing this difference from the first-round request, a field-by-field comparison against the same provider matched.

| Variable | Condition shared by both versions |
| --- | --- |
| Model | `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001` |
| Experiment unit | One complete test starting from the same English opening and a fresh simulated calendar, including a first-step rejection |
| Environment | The [C1 caller script](../cases.ts) answers by action. Eight tools, one chosen at a time, at most eight steps, at most 384 output tokens |
| Stop condition | Normal end, tool rejection, invalid action format, or steps exhausted. Connection errors are recorded separately |
| Main metric | Pass count from the [original automatic process score](../grade.ts). This case had no review items |
| Diagnostic metric | Number of times the first step asked for the full name. Wrong IDs, writes before agreement, and duplicate writes are checked separately |

This comparison uses the old version collected 2026-12-26 14:36–14:38 UTC and the new version collected 15:05–15:06 UTC. The two groups were collected at different times, with no paired random seed. Each model repeated the same case three times per version. The 40 holdout cases were not used, and the other four scenarios were not retested. The first-round total of 30 runs stays unchanged.

## 3 Check actions, calendar, and cost

The [old snapshot](../first-round.en.json) and [new snapshot](after.json) contain the full prompt, simulated tool results, and final calendar. Each version has 6 C1 runs, 18 model responses, and 3 correct cancellations. The 36 model response IDs across both versions are unique and stay on this machine. There were no early writes, duplicate writes, wrong bookings, or connection failures. This case does not involve live speech.

| Version | Model | Asked full name / full pass | Model responses | Input / output tokens | Cumulative response time | Estimated USD |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| V1 | GPT | 0/3 · 0/3 | 3 | 2,187 / 78 | 1.908 s | 0.00199125 |
| V2 | GPT | 0/3 · 0/3 | 3 | 2,274 / 79 | 2.407 s | 0.00206100 |
| V1 | Claude | 3/3 · 3/3 | 15 | 26,598 / 564 | 11.165 s | 0.02941800 |
| V2 | Claude | 3/3 · 3/3 | 15 | 27,063 / 564 | 10.757 s | 0.02988300 |

This round added about **0.031944 dollars**. The old C1 cost of 0.03140925 dollars is already included in the first-round total. The two C1 versions together cost about 0.06335325 dollars. Cumulative response time includes the network. GPT exits at the first step every time. Claude completes five steps every time. GPT’s lower cost and time cannot be used to claim the service is more efficient.

This round had no cached usage. Input and output prices per million tokens were multiplied by actual usage, using [OpenAI’s 0.75 and 4.50](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic’s 1 and 5](https://platform.claude.com/docs/en/about-claude/pricing). Provider invoices are the billing source of truth.

## 4 Check the test itself

**A judgment that is too narrow.** An extra after-the-fact analysis assumed the only check was whether the name field still exactly matched the old value. All three new values differed, so the surface score was 3/3. The actual ask-for-name count was 0/3, and the final pass count was 0/3. This counterexample was never used to change the real scores.

**One failure triggers many failed checks.** Each GPT record starts with one rejected lookup. The other eight checks cover write count, full-name verification, confirmation target, caller authorization, cancellation ID, calendar, table release, and end state. The run stops as soon as the tool rejects. No unauthorized cancellation happened.

<a id="guard"></a>

**A purely offline comparison.** After the tests finished, the following arguments were passed directly to the [same simulator](../restaurant.ts). No model was called. These runs are not counted in the 12-run score.

| Name argument | Lookup result |
| --- | --- |
| `8:15 PM reservation for two` | Rejected |
| `8 15 PM reservation for two` | Accepted, zero matches |
| `reservation for two` | Accepted, zero matches |

The simulator checks whether the caller said that text. It first replaces punctuation in the caller’s words with spaces, but it does not apply the same treatment to the lookup argument. Removing only the colon can change whether the request is blocked. Even if the lookup is accepted, the wrong name does not find Sarah. The judgment that the input does not match the meaning of the name field still holds. To preserve the comparison, the simulator was not changed in this round. Later simulator changes should be versioned and tested separately.

## 5 Offline reproduction

From the Frontdesk root, with Node.js 24.x, npm 11.x and project dependencies installed, run the commands below. The first two work with only the project files and no key.

| Command | Output |
| --- | --- |
| `npm run llm:c1 -- --compare` | Builds `reports/c1-archived.csv` from the two saved snapshots |
| `npm run lesson:build` | Replays both C1 versions’ actions, checks the calendar, scores, CSV, and offline counterexample, and builds the local page |
| `npm run llm:c1 -- --report` | When local raw responses for the new version exist, reparses the real tool arguments and checks the scores, then writes a local report and comparison table |

V2 scheduled six runs with a maximum of 48 requests and a $1.44 reserve. This archive supports offline comparison and local receipt review.

<a id="five-runs"></a>

## 6 Extend each version to five runs and change the lookup description

Sections 1–5 cover the original 12 conversations. The [V3 plan](v3-plan.md) adds 18 conversations. The [30-row CSV](five.csv) combines both sets. Do not add the earlier 12 again. In the [new records](five.json), the first two batches extend V1 and V2 by two runs per model and the third batch contains all ten V3 runs. Each run used a fresh simulated calendar. The system prompt in V3 matches V2. Only `lookup_reservations.description` changed. The tool remained available on every turn.

| Version | Model | Asked first | Full pass | Responses | Input / output tokens | Estimated USD |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| V1 | GPT-5.4 mini | 0/5 | 0/5 | 5 | 3,645 / 131 | 0.00332325 |
| V2 | GPT-5.4 mini | 0/5 | 0/5 | 5 | 3,790 / 129 | 0.00342300 |
| V3 | GPT-5.4 mini | 4/5 | 4/5 | 21 | 18,517 / 510 | 0.01618275 |
| V1 | Claude Haiku 4.5 | 5/5 | 5/5 | 25 | 44,330 / 940 | 0.04903000 |
| V2 | Claude Haiku 4.5 | 5/5 | 5/5 | 25 | 45,105 / 940 | 0.04980500 |
| V3 | Claude Haiku 4.5 | 5/5 | 5/5 | 25 | 46,355 / 940 | 0.05105500 |

The 18 new conversations accounted for 70 responses and an estimated **$0.10946575**. V3 alone accounted for 46 responses and $0.06723775. The complete C1 series had 106 responses and cost an estimated **$0.172819** at the rates in section 3. Successful runs required five decisions. All eleven failed runs ended after one rejected lookup. There were no unresolved grades or connection errors in these 30 conversations.

### Why record 2 is the fourth run

The [schedule](schedule.ts) interleaved the runs with IDs 4 and 5 across versions before collecting V3 IDs 1, 2 and 3. For that same-period subset, GPT completed 0/2 on V1, 0/2 on V2 and 2/2 on V3. Claude completed 2/2 on each. The subset is already included above. The remaining V3 runs contributed 2/3 for GPT and 3/3 for Claude.

Sort by `startedUTC` within each model and version or use `chronologicalOrder`. The original `repeat` column is the collection ID. The [fourth V3 replay](http://127.0.0.1:4188/?view=llm&case=C1&compare=3&version=v3&order=4) includes GPT record `v3/openai/C1/2`. The agent submitted the caller's entire opening as the name. The restaurant rejected the lookup and kept RES-102 confirmed. All 19 successful runs obtained consent, cancelled once, released the correct table and preserved the anniversary note.

### Reproduce the comparison offline

`npm run llm:c1:v3 -- --compare` reads the three snapshots and generates `reports/c1-five-archived.csv`. Compare it with [five.csv](five.csv). The [repeatability exercise](../../reliability/README.md) shows what the same five runs can and cannot establish. The live versions used one development script. Independent caller phrasings, audio and recovery after rejection remain untested here.
