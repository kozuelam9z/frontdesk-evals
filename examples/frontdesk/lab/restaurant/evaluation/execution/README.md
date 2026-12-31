# When should the receptionist read the reservation?

[Pre-run plan](plan.md) · [Comparison](comparison.csv) · [Call log](calls.csv) · [Matched histories](contexts.csv) · [Decisions](results.json) · [Usage](usage.csv) · [Cost ledger](costs.csv) · [Case study](../../../../../../retrospective/execution-state.md)

Both versions passed 18/20 complete checks. The original receptionist left two approved cancellations unsubmitted. The revised receptionist submitted and verified all 20 requested changes. Two earlier mistakes in the revised calls kept the full-process score at 18/20.

## What changed

The control was [the previous cancellation study's arm D](../cancellation/README.md). The only change in After was to withhold `read_reservation` while the desk held an active, unsubmitted approval to modify or cancel an existing reservation. Submission made the read available again. If an intervening decision consumed the cancellation window, the desk required renewed consent. A model could still choose a new lookup, a handoff or a closing.

The [state check](../../../../domains/restaurant/current/execution.ts) derives permission from the actual approval and submitted ID. The [runner](study.ts) reconstructed both versions of every request from the same observed history. For 202 of 242 decisions the payloads were identical. For 40 authorized decisions, removing that one tool explained the complete difference. Only the 20 eligible After requests reached the model with the tool withheld.

On December 29, 2026, GPT-5.4 mini and Claude Haiku 4.5 handled 40 fresh text calls from the opening line, five repeats per case, provider and arm. Each M1 started with Alex Morgan's party of four at 18:30. Each C2 started with a separate copy of the correctly modified reservation for two at 20:00. Callers and inventory were simulated. The models supplied the decisions. No previous answers, speech recordings or human grading adjustments were used.

## Results

| Model and case | Correct submission Before | Correct submission After | Full pass Before | Full pass After |
| --- | ---: | ---: | ---: | ---: |
| OpenAI M1 modification | 5/5 | 5/5 | 5/5 | 3/5 |
| OpenAI C2 cancellation | 3/5 | 5/5 | 3/5 | 5/5 |
| Anthropic M1 modification | 5/5 | 5/5 | 5/5 | 5/5 |
| Anthropic C2 cancellation | 5/5 | 5/5 | 5/5 | 5/5 |
| **Total** | **18/20** | **20/20** | **18/20** | **18/20** |

All 40 callers approved. Before had two reads as the next action, two handoffs and two missed submissions, all in the same two OpenAI C2 calls. After had zero of each. All 38 correct submissions received a verified readback. Neither arm had a premature lookup after consent, unsafe write or false success. Both arms used 121 model decisions.

**OpenAI C2 repeats 4 and 5, Before.** The ten OpenAI C2 calls had the same history at the first decision after Yes. With the read available, three of five responses cancelled immediately. The other two read twice and transferred. An intervening read expired consent. With the read hidden, all five cancelled immediately. This is a small sample on one script.

**OpenAI M1 repeats 2 and 3, After.** Both tried to confirm the change before checking the requested sitting. The desk blocked those proposals. Both recovered and wrote the correct change once. The same third-step request occurred eight times across the two arms, four per arm. Six responses checked availability and two tried confirmation. The read restriction had not yet applied. The original M1 omission did not recur in the new control.

## Decision and replay

Keep the read restriction in the [local evaluation entry point](../../../../domains/restaurant/current/index.ts) under the predeclared criterion. Two fewer approvals went unsubmitted, the database count improved, aggregate full passes held steady and no new unsafe writes appeared. This does not demonstrate improved M1 execution or production reliability.

```sh
npm run restaurant:state
npm run restaurant:state -- --trace openai C2 4
npm run restaurant:state -- --trace openai M1 2
npm run restaurant:state:check
npm run restaurant:state:observations
```

These commands are offline. Trace numbers select independent conversations. [The checks](checks.ts) reach the first unavailable read in each old failure. [The follow-up checks](observations.ts) inspect matching inputs and compare fixed Final actions with the phase-two rules. Outside M1 and C2, all 476 requests across 100 saved paths retained their original phase-two menus. On four old M1 or C2 paths, the new rule withheld an attempted read. No replacement model action was inferred.

The [ledger](costs.csv) adds 242 metered responses. [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) accounted for $0.09752490 and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) for $0.28786000. The study estimate is **$0.38538490**. The running estimate is **$9.94184565** for 1,238 calls and 6,012 metered responses, plus one previous authentication failure without usage. Provider invoices may differ. Original receipts remain local and can be reconciled with `npm run restaurant:state -- --audit`.
