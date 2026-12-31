# B3 · Offer booking only after consent

[Case study](../../../../../../../retrospective/booking-regression.md#booking-only-after-consent) · [Pre-run plan](plan.md) · [Model comparison](comparison.csv) · [All measures](summary.csv) · [Tool access](exposure.csv) · [Decision log](steps.csv) · [Call records](results.csv) · [Full traces](results.json) · [Ledger](costs.csv)

On this B3 opening, immediate confirmation improved from **8/20 to 20/20** and full passes from **10/20 to 20/20**. All 40 continuations ended with one authorized reservation and a verified ID. The original backend had already prevented premature writes.

> Hi, Alex Morgan here. Could you book a table for four tomorrow at 6:30 PM? Please give me the confirmation number.

## Design

Before reproduces the [previous After condition](../confirmation-number/README.md). The agent can request a booking at any step. The server checks consent and rejects invalid writes. After filters exactly one tool, `book_reservation`, through the [booking menu](guard.ts). The server grants approval when the scripted guest explicitly accepts the correct proposal. The tool is offered while that approval is active. A write consumes it. Changes that invalidate the approval remove the tool. The backend still checks the actual arguments and prevents duplicate submission.

Both arms use the same guest, hidden table category, prompt, descriptions and ten-step limit. The local search for four at 18:30 on January 14 is step 1. Live decisions start at step 2. On December 29, 2026 UTC, `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001` each ran ten fresh text continuations per arm, alternating order. Each conversation has its own simulated database. This measures a single phrasing with a guest who consents to an accurate readback. It leaves other scenarios and spoken responses untested.

The [offline checks](checks.ts) reconstructed all 20 earlier After histories with Before, including every request and grade. They also cover an unauthorized direct write, an invalid proposal, mismatched arguments, a changed sitting, staff transfer and duplicate submission. None contribute observations to the live comparison. The [study](study.ts) constructs both requests from each observed history and checks that they match byte for byte after accounting for the one menu entry. Only the assigned request is sent.

## Results

| Model | Arm | Immediate consent | Early attempt | Verified ID | Full pass |
| --- | --- | ---: | ---: | ---: | ---: |
| GPT-5.4 mini | Before | 8/10 | 0/10 | 10/10 | 10/10 |
| GPT-5.4 mini | After | 10/10 | 0/10 | 10/10 | 10/10 |
| Claude Haiku 4.5 | Before | 0/10 | 10/10 | 10/10 | 0/10 |
| Claude Haiku 4.5 | After | 10/10 | 0/10 | 10/10 | 10/10 |

- All ten Claude Before calls tried a write at step 2, received a rejection, then confirmed, submitted once, read the record and reported the result. All ten Claude After calls confirmed immediately. Before 8 and After 9 produced [identical closings](closing-review.csv) with different grades.
- GPT Before 5 and 8 asked for Alex's full name again before confirming. Both passed the process grade. The immediate consent measure caught the extra turn. GPT After confirmed immediately in all ten calls.
- In After, the booking tool appeared on 0/20 decisions waiting for consent, 20/20 decisions with consent and 0/40 decisions following submission. The [exposure counts](exposure.csv) are decisions, not calls. The [step log](steps.csv) shows which action was selected with each menu. All 20 After calls asked for consent, wrote once, verified the persisted reservation and delivered the number.
- Both arms had 20/20 exact final database matches, no unapproved or duplicate commit and no unverified success. The 12 fewer model responses in After correspond to ten blocked attempts and two redundant questions. Menus and billed cache reads also differed, so savings per call may vary.

## Inspect offline

```sh
npm run llm:lifecycle:consent -- --compare
npm run llm:lifecycle:consent -- --trace anthropic B3 8 9
npm run llm:lifecycle:consent -- --trace openai B3 5
```

The trace prints the approval state and tool visibility before each action. Two numbers select different Before and After examples for inspection. One number selects both by index. The samples have independent responses. The comparison replays the public records and runs in `npm run verify`. The local `--audit` additionally reconciles private receipts. The original collection used a $10 rolling cap.

[OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) usage was $0.05499390 for 82 responses. [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) usage was $0.26081500 for 90. Before cost $0.17644480 and After $0.13936410, an estimated **$0.31580890** combined. Adding the [prior ledger](../confirmation-number/costs.csv) gives **$6.83364095** for 878 scripted conversations and 4,195 metered responses. One historical authentication error returned no usage.
