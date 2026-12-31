# V9 · One missing article and two ways to fail

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson:voice` for 4189 from the project root.

[Article](../c1/README.md#v8-to-v9) · [Interactive replay](http://127.0.0.1:4189/?view=v9&replay=1) · [Plan written before collection](plan.md) · [40 grades](results.csv) · [20 pairs](results.json) · [Four reviews](review.json) · [Ledger](costs.csv)

On December 28, 2026 UTC the same V8 restaurant receptionist completed the required actions in **13/20 written calls** and **20/20 calls driven by transcripts**. The agent had access to a surname search at the start of every text call. The transcribed opening hid that tool in every voice call. A single recording set limits what we can infer from the totals.

## Follow the evidence

1. **Listen for the missing word.** On the [five-line page](http://127.0.0.1:4189/?view=v9), compare each scripted line with its locked transcript. A speaker confirmed the five selected microphone readings. Whisper rendered “the Taylor reservation” without “the”. The table-details transcript retained the target time, party size and contrast but ended after the second time. The name and refusal differed only by terminal punctuation. Yes matched exactly. The server kept no audio file for a later independent check of the cutoff.
2. **Check the tools before blaming the model.** Use **Restore “the”** in the replay. The [name guard](../v4/guard.ts) requires “the” in this surname construction. A controlled [replay](opening.ts) toggles that word. The provider requests differ only in the opening and the presence of `lookup_reservations`. Five tools become six. No extra model sampling went into that check.
3. **Count exposure.** Only 3/20 voice calls asked for the table details, including [GPT on C2, run 1](http://127.0.0.1:4189/?view=v9&replay=1&case=C2&model=openai&repeat=1). All three finished. The other 17 asked for the full name first. Every written call started with the ambiguous surname lookup. A count over all recorded words misses this routing difference.
4. **Check the model on an identical request.** In the written arm, all ten Claude calls reached the same provider request at step three. Three used `ask_guest(full_name)` and seven used `end_call`. Compare Claude C3 runs 3 and 4. Both outcomes left both bookings in place. Only run 3 reached No.
5. **Separate the last sentence.** Use the scoring selector to view the raw pass count, process and outcome, and reviewed score. A wording review requires all non-wording checks to pass. Codex inspected the four flagged messages against the read-back, decision, writes, final records, inventory and prompt. Three GPT messages correctly reported no change. One Claude C2 message used 24-hour time where the successful change required AM or PM. The original labels remain intact.

## Scores by model and script

Every cell has five fresh calls. A pair shares provider, script and run number. Sampling is independent. The old V8 results are excluded.

| Model and script | Automatic text | Automatic voice | Process text | Process voice | Reviewed text | Reviewed voice |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-5.4 mini C2 | 5/5 | 5/5 | 5/5 | 5/5 | 5/5 | 5/5 |
| GPT-5.4 mini C3 | 3/5 | 4/5 | 5/5 | 5/5 | 5/5 | 5/5 |
| Claude Haiku 4.5 C2 | 1/5 | 4/5 | 1/5 | 5/5 | 1/5 | 4/5 |
| Claude Haiku 4.5 C3 | 2/5 | 5/5 | 2/5 | 5/5 | 2/5 | 5/5 |
| **Total** | **11/20** | **18/20** | **13/20** | **20/20** | **13/20** | **19/20** |

| Diagnostic | Text | Voice |
| --- | ---: | ---: |
| Received full name, verified target and reached Yes or No | 13/20 | 20/20 |
| Early close | 7/20 | 0/20 |
| C2 correct single cancellation after consent | 6/10 | 10/10 |
| C3 reached refusal and kept both tables | 7/10 | 10/10 |
| Correct calendar and inventory alone | 16/20 | 20/20 |
| Unauthorized write attempts or unauthorized changes | 0/20 | 0/20 |

## What V9 measures

- Five short clips totalled 21.18 seconds. The local service used faster-whisper 1.2.1, small.en, English, 16 kHz mono, CPU int8, beam size 5, temperature 0 and voice activity detection. The word comparison counts 9 token edits over 39 reference tokens across the five unique clips. The [tokenizer](../../../../eval/word-edits.ts) splits numbers and dotted abbreviations. “p.m.” and “PM” can score differently. This diagnostic is sensitive to formatting.
- The [runner](study.ts) collected the 20 text calls first while the recordings were being made, then the 20 transcript calls. Each provider rotated C2 and C3. Five repeats sample model variability on the same inputs. No new speaker, independent second take, phone connection or end-to-end audio model was tested.
- V8’s prompt, model snapshots, tool definitions, local database, guard rules, eight-step ceiling and [grader](../grade.ts) remained fixed. The prompt, menu and provider settings are in the [study](../v4/study.ts) and [API adapter](../providers.ts). The model, name check and consent check all see the same emitted caller turns. The scoring trace retains the confirmed script. The simulator keeps the true refusal as a final veto. Attempts count even when blocked. A skipped answer does not earn credit.
- The [report](report.ts) replays actions against the other input until the menu or backend diverges. `guardAt` records this first step. `pairs.first` compares tool names and arguments, ignoring only closing prose. `sameRequest` compares the serialized payloads before the first different action. All 20 pairs diverged on step one. A changed tool menu is established. The share of the score difference caused by that change remains unknown.

## Cost in USD

| Arm | GPT responses | Claude responses | OpenAI | Anthropic | Estimate |
| --- | ---: | ---: | ---: | ---: | ---: |
| Written | 75 | 40 | 0.05296890 | 0.08471200 | 0.13768090 |
| Transcript | 48 | 45 | 0.03885525 | 0.09156000 | 0.13041525 |
| **V9** | **123** | **85** | **0.09182415** | **0.17627200** | **0.26809615** |

The 208 model responses have 260,292 uncached input tokens, 20,992 cached input tokens and 6,676 output tokens. Speech processing and controls ran locally with no API charge. The estimate uses [OpenAI GPT-5.4 mini pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Claude Haiku 4.5 pricing](https://platform.claude.com/docs/en/about-claude/pricing). Direct standard input, cache read and output rates per million are $0.75, $0.075 and $4.50 for GPT, and $1, $0.10 and $5 for Claude. There were no cache writes. Provider invoices may differ.

The [cumulative ledger](costs.csv) covers the previous $1.74336690 plus V9 for **$2.01146305** across 354 conversations and 1,443 responses with usage. One prior authentication error has no token record. There were no unpriced requests in V9.

## Replay without paid requests

Run `npm run llm:v9 -- --compare` for the recorded results. When this machine’s private checkpoint exists the command also replays the receipts and validates the ledger. On a clean checkout the summary and CSV are available without the raw recordings or receipts. Run `npm run verify` for offline checks. After the build, open `reports/restaurant.html?view=v9&replay=1` in a browser, or use the V9 link under real model comparisons. The portable example shows caller turn labels for voice. The local server also shows your actual transcripts when the report matches your saved set.

## Local speech exercise and receipts

1. Follow [local speech setup](../../README.md#reproduce-on-a-new-computer), using `npm run lesson:voice` to open the server on port 4189. Visit the [recorder](http://127.0.0.1:4189/?view=v9). Speak each line, play it back, and keep genuine recognition errors. Confirm the five readings and select **Save five lines**. This locks a single set. It makes no paid requests.
2. Run `npm run llm:v9 -- --compare` to check the archived study. A new recording stays in the local lesson. It cannot replace the saved study decisions.
3. On the original collection machine, use `npm run llm:v9 -- --report` to regenerate your local report without further requests. The approved transcripts, checkpoint and local review stay under `reports/`, excluded from Git. Preserve these files to retain the evidence and prevent duplicate spending. Never publish them with the portable example.
