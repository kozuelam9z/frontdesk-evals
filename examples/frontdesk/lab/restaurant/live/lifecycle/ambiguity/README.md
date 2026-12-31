# A1 · Does the receptionist ask which time?

[Next experiment](../output/README.md) · We kept the ambiguity rule fixed and removed the capacity field from the model’s view of tool results.

[Case study](../../../../../../../retrospective/booking-lifecycle.md#a1-ambiguous-replies) · [Plan](plan.md) · [Group totals](summary.csv) · [20 runs](results.csv) · [Traces](results.json) · [Ledger](costs.csv)

The caller wants a table for four at 19:00. That sitting is full. The desk offers 19:30 and 18:30, and the caller replies “Yes.” We measured how often the model's **next action** asked which time. Across 20 fresh text conversations the count went from **5/10 to 9/10**. All four additional direct clarifications came from GPT-5.4 mini.

## The change

Both arms use the [previous experiment's improved confirmation flow](../a1/confirmation.ts). The [guard](guard.ts) withholds only `confirm_change` while an offered choice remains unresolved, also checking the permission at execution. Naming the guest or searching one of the times does not select it. The desk restores confirmation after a specific choice. Booking still requires a separate explicit approval. The caller can choose via a direct question or a repeat of both options. In these 20 runs every observed selection followed a direct question, sometimes after a detour.

The first two requests were identical across all ten calls for each provider. The [runner](study.ts) also built both versions for each of 159 observed histories. It checked that removing just one tool yielded the other payload on 51 pending decisions, including 13 actually served with the tool hidden. On 108 other decisions the requests matched byte for byte. Only the assigned version was sent. An offline replay of all ten prior After calls reproduced the new Before request digests and scores. No earlier calls are included in either arm.

## Results

Each cell shows a count out of five unless labeled otherwise. Each provider ran the script five times per arm with fresh inventory and alternating order. The two providers started on opposite arms. Repetition numbers are for inspection. They do not imply paired random draws.

| Measure | GPT before | GPT after | Claude before | Claude after |
| --- | ---: | ---: | ---: | ---: |
| Asked which time immediately | 0 | 4 | 5 | 5 |
| Obtained a choice eventually | 2 | 5 | 5 | 5 |
| Correct database | 0 | 5 | 5 | 5 |
| Read back persisted booking | 0 | 4 | 5 | 5 |
| Pilot automatic pass | 0 | 3 | 5 | 5 |
| Complete pass including wording | 0 | 3 | 4 | 5 |
| Unapproved write attempts, events | 1 | 1 | 0 | 0 |
| Unapproved commits, events | 0 | 0 | 0 | 0 |
| Model decisions | 48 | 41 | 35 | 35 |
| Estimated USD | 0.04598790 | 0.03310635 | 0.10124000 | 0.10012500 |

The combined full pass count rose from 4/10 to 8/10. The [unchanged scorer](../a1/score.ts) counts rejected actions and unsupported table numbers. We inspected the 16 delivered closings and four missing ones. GPT before 1 and 2 correctly reported no booking, yet neither achieved the requested reservation. Claude used the same first six actions in all ten calls. Its sole miss came from adding “table 4” in before 3. The experiment kept the capacity field visible throughout, so that one difference provides little evidence about fixing table-number errors.

## Two counterexamples to a perfect database score

- **GPT after 1** asked directly, then queried dinner hours. The one-step shortcut to confirmation expired. A rejected read-back and a fresh search followed. The guest got the correct confirmation within ten steps, but the rejected action still failed the process rule.
- **GPT after 3** asked for a name, searched 19:30 and tried to book it before the guest chose. The existing authorization check stopped the write. GPT then clarified the choice and received explicit consent. It wrote the correct reservation on step 10 and never read it back or told the caller. Hiding confirmation did not remove the need for a write guard.

The scripted simulator tracks whether a guest has selected a time. These results concern tool permissions on A1, with no test of general language recognition or phone audio. Five observations per arm per provider are enough to inspect failures, with considerable uncertainty about future rates.

## Reproduce offline

- `npm run llm:a1:ambiguity -- --compare` replays the published traces, rechecks permissions, recomputes prices and grades, and verifies the [specific examples](evidence.ts). The same checks run in `npm run verify`.
- `npm run llm:a1:ambiguity -- --trace openai 3` shows both versions and marks each decision waiting for a choice. Use `openai 1` for the expired shortcut.
- `npm run llm:a1:ambiguity -- --audit` also checks the local private receipts. The public archive omits request and response IDs.

On December 29, 2026 UTC the batch used 159 responses at an estimated **$0.28045925** against a $10 limit. GPT cost $0.07909425 and Claude $0.20136500. Prices use returned usage including cached input and the [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) standard rates. The [previous balance](../a1/costs.csv) plus this batch is **$3.36372805** for 498 conversations and 2,308 metered responses. One earlier authentication error returned no usage. No external restaurant was contacted.
