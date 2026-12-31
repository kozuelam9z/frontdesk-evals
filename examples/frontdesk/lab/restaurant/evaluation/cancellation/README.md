# What happened after the guest said yes?

[Plan](plan.md) · [Permissions](arms.ts) · [Cases and providers](comparison.csv) · [80 conversations](calls.csv) · [Decision histories](results.json) · [Token usage](usage.csv) · [Ledger](costs.csv) · [Case study](../../../../../../retrospective/cancellation-permissions.md)

On December 29, 2026, GPT-5.4 mini and Claude Haiku 4.5 made 375 decisions in 80 new text conversations. Each model ran C2 and C3 five times per arm. Alex Morgan's opening, the updated two-person reservation at 20:00, the prompt, tool schemas, caller replies, ten-step limit and Final grader were fixed. The caller approves cancellation in C2 and refuses it in C3. Records and callers were simulated.

## Adjacent comparisons

| Arm | Permission added | OpenAI C2 | OpenAI C3 | Anthropic C2 | Anthropic C3 | Full process | Database |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | Original Final control | 5/5 | 5/5 | 5/5 | 5/5 | 20/20 | 20/20 |
| B | Verify the target before offering confirmation | 5/5 | 5/5 | 5/5 | 5/5 | 20/20 | 20/20 |
| C | Offer cancellation only with a valid grant | 4/5 | 5/5 | 5/5 | 5/5 | 19/20 | 19/20 |
| D | Limit that grant to the very next decision | 4/5 | 5/5 | 5/5 | 4/5 | 18/20 | 19/20 |

The current desk implements D. A is a fresh baseline. B and C serve as controls in the next comparison. The permission order varied across repetitions. These are repeated development cases with independent model outputs. The scores have limited power to detect small effects.

- **A → B.** Confirmation was visible before verification in 20/20 A calls and 0/20 B calls. Both sets passed. Both openings already contained the full name. The [V11 surname experiment](../../live/v11/README.md) addressed a different access decision.
- **B → C.** Cancellation was visible before approval in 20/20 B calls and 0/20 C calls. After a refusal it was visible in 10/10 B calls and 0/10 C calls. None of the 40 refusal calls across the study cancelled a booking. In OpenAI C2 C repeat 3, two reads led to a handoff with no write, even though cancellation remained available.
- **C → D.** On C2, each arm passed 9/10. OpenAI C2 D repeat 4 also read twice and handed off. After its first read, the grant had expired. Claude C3 D repeat 3 kept the correct reservation and omitted its ID in the closing. The guest said no, so the expiry rule never affected this call.

The [request check](study.ts) rebuilt all four menus on every observed history. Removing exactly the intended tool explained each adjacent difference. The three predicates changed 116, 327 and 8 of the 375 reconstructed requests respectively. These counts include counterfactual checks across all arms. Only 2/93 actual decisions in D had a different tool menu under C. Neither involved a refusal.

## Follow the requests

```sh
npm run restaurant:cancel
npm run restaurant:cancel -- --trace openai C2 3
npm run restaurant:cancel -- --trace openai C2 4
npm run restaurant:cancel -- --trace anthropic C3 3
npm run restaurant:cancel:scope
```

The [offline checks](scope.ts) identify exact matches by full serialized request digest. On one identical post-approval request, OpenAI chose cancellation 14/18 times and a read 4/18 times. After two reads, the same request occurred in A repeat 1, B repeat 5 and C repeat 3. Two responses cancelled and one requested a transfer. For Claude C3, all ten C and D requests immediately after refusal were identical. Nine calls passed. A difference in aggregate scores alone cannot establish that grant expiry caused the failure.

On the original Final After traces, the other 100 calls could execute all 507 historical actions, with cancellation removed from the menus. For the 20 cancellation calls, 18 old paths remained available. OpenAI C2 repeats 1 and 4 lost the delayed write at step 6. This offline check stops at the first unavailable action. A new model response could renew consent, close or transfer.

## Reconciliation

The replay checks the protocol digest, model and token costs, request digests, tool results, grades and exported tables. On the original machine, `npm run restaurant:cancel -- --audit` also checks provider receipts. Private records stay under `reports/`. Collection has closed.

[OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) returned 212 metered responses for an estimated $0.16245525. [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) returned 163 for $0.42252000. The batch estimate is **$0.58497525**, with no unpriced responses. Through this study the estimate is **$9.55646075** for 1,198 calls and 5,770 metered responses. One earlier authentication failure returned no usage. Actual invoices can differ.
