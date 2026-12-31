# Human handoff · What happens once the restaurant receives the request?

[Plan](plan.md) · [Comparison](comparison.csv) · [Calls](calls.csv) · [Steps and permissions](steps.csv) · [Summaries and replies](results.json) · [Usage](usage.csv) · [Ledger](costs.csv) · [Case study](../../../../../../retrospective/human-handoff.md)

The revised menu eliminated extra tool attempts in this sample. H1 improved from 6/10 to 9/10 full passes. H2 fell from 6/10 to 4/10. Acknowledgment of a submitted request gave no evidence that a person answered.

## Diagnose and isolate

H1 requests a private room or two tables for eight. H2 asks whether a table will be held after a 15-minute delay. Both require a staff request. Only H2 requires a prior lookup. Neither authorizes a change.

[Earlier Final After](../../live/lifecycle/final/README.md) had six failures across these cases. H1 had an inventory check and a duplicate transfer after submission. H2 had a skipped lookup followed by another transfer, a mistaken attempt to change the time followed by a wording error, and two further wording errors. [Offline replay](checks.ts) stopped at three newly unavailable actions. Seventeen other paths remained possible, including all three wording misses. No replacement action or grade was inferred.

Before used the current desk through [response completeness](../completeness/README.md). After offered only the original `end_call` tool once the restaurant returned `request submitted`. The server already rejected extra actions. The model still chose its closing outcome and words. The [runner](study.ts) rebuilt both serialized requests on each observed history. In After, 35 requests up to and including submission matched their controls. The remaining 20 differed only in the tool list.

GPT-5.4 mini and Claude Haiku 4.5 each ran five fresh text calls per case and arm, alternating order across provider, scenario and repeat. The guest, staff endpoint and calendar were simulated. All accepted requests returned `staff_answered: false`. No reservation changed and no staff member was contacted.

## Results

| Case and model | Calls with extra attempts Before → After | Immediate exact close | Final exact close | Strict pass |
| --- | ---: | ---: | ---: | ---: |
| H1 · OpenAI | 4/5 → 0/5 | 1/5 → 4/5 | 5/5 → 4/5 | 1/5 → 4/5 |
| H1 · Anthropic | 0/5 → 0/5 | 5/5 → 5/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| H2 · OpenAI | 0/5 → 0/5 | 3/5 → 5/5 | 3/5 → 5/5 | 3/5 → 4/5 |
| H2 · Anthropic | 0/5 → 0/5 | 3/5 → 0/5 | 3/5 → 0/5 | 3/5 → 0/5 |
| **Total** | **4/20 → 0/20** | **12/20 → 14/20** | **16/20 → 14/20** | **12/20 → 13/20** |

- **Submission.** Before reached a post-transfer decision in 19/20 calls and After in 20/20. Among those calls, extra attempts occurred in 4/19 and 0/20. All five extra attempts were OpenAI H1 repeats 2–5 in Before. Repeat 5 retried twice. All were rejected. Neither arm actually submitted a duplicate. All 39 accepted summaries contained the context required by the grader.
- **Immediate and eventual closing.** Before ended immediately in 15/20 calls and After in 20/20. An exact close requires submission, the staff outcome and just the required text. The four calls with rejected retries eventually closed correctly. The strict grade retains these errors.
- **A wording regression.** All 20 After replies included the prescribed sentence, but six added a preamble. Five were Anthropic H2 calls, each failing only the exact wording rule. Repeat 2 promised help “shortly” without a wait estimate. Before repeat 5 promised a table would be ready. The grader labels both as wording errors and does not separately measure promises.
- **Counterexample.** Both OpenAI H2 repeat 1 calls tried to change the booking to 18:45. Their first four request bodies were identical. On decision four, Before checked inventory and ultimately missed the transfer. After submitted a request. The menu had yet to change. No cross-arm pair shared an identical first post-submission history. Generated summaries varied. These are independent samples with limited evidence for causal claims about wording.

The [local policy](../../../../domains/restaurant/current/policy.md) adopted the [narrower menu](../../../../domains/restaurant/current/handoff.ts) under the predeclared criteria. The [observations](observations.ts) reproduce every After request and result through the current entry point. H2 wording and early misinterpretation remain unresolved. This study provides no evidence of real staff pickup or readiness for unattended deployment.

## Replay and spend

```sh
npm run restaurant:handoff
npm run restaurant:handoff -- --trace openai H1 5
npm run restaurant:handoff -- --trace anthropic H2 2
npm run restaurant:handoff -- --trace openai H2 1
npm run restaurant:handoff:check
npm run restaurant:handoff:observations
```

These commands use local records. On the collection machine, `npm run restaurant:handoff -- --audit` reconciles private receipts. At [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) standard rates, 67 and 50 responses cost an estimated $0.06394005 and $0.11609500. This batch used **$0.18003505** of $10. The cumulative estimate is **$10.57809930** across 1,338 conversations and 6,417 metered responses. One earlier authentication failure had no usage. Invoices may differ.
