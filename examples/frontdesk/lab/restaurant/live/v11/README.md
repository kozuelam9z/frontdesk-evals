# V11 · When to make lookup available

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use `npm run lesson:voice` for 4189 from the project root.

[Interactive replay](http://127.0.0.1:4189/?view=v11) · [Article](../c1/README.md#v10-to-v11) · [Pre-run plan](plan.md) · [Run-level CSV](results.csv) · [Decisions and usage](results.json) · [Ledger](costs.csv)

In 40 new API conversations on December 28, 2026 UTC, allowing search only after the caller supplied a full name moved the first full-name question from **0/20 to 20/20**. Complete passes rose from **13/20 to 20/20**. Every additional pass came from Claude. GPT passed all ten calls under either policy and used fewer turns with delayed access.

## Reproduce the comparison

1. Run `npm run llm:v11 -- --compare`. It replays the recorded actions, validates the permissions, recomputes grades and prices, and compares them with the two CSVs. If this machine’s private checkpoint exists, it also verifies the public evidence against the original receipts. No API key is required.
2. Run `npm run lesson:build` and open `reports/restaurant.html`. Under **Real model comparison**, choose **V11**. The [local link](http://127.0.0.1:4189/?view=v11) also works on the running restaurant server. Switch from **At the start** to **After the name**. Only 13 A calls reached the second state, compared with all 20 B calls.
3. Compare **Full pass** and **Correct calendar**. Then inspect Claude C3 run 1, Claude C2 run 2 and GPT C3 run 1 in the replay. Every call starts with a clean simulated calendar. No phone lines or new recordings were used.

## One controlled permission

The two providers used `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001`. Each ran C2 and C3 five times per arm. Every model saw “Hi, I need to cancel the Taylor reservation for tonight.” The V8 instructions, replies, schemas and descriptions stayed fixed. A reproduced V10’s written opening with “the”. In B the application withheld `lookup_reservations` until a successful full-name question received a full-name reply. Merely asking, supplying table details, or including a name in model arguments could not open that permission. Receiving the name allowed a search. The restaurant still required a verified match and read-back, and a write still required consent.

At every step the [runner](study.ts) built the A and B requests for the same history. On **84 pre-name decisions**, omitting exactly one lookup tool from A made the payloads identical. On **115 post-name decisions** they were already identical. These are offline checks for each observed decision. The models received only their assigned variant. Twenty paid decisions actually had lookup hidden, all at the start of B. The two sampled paths can diverge after the first choice.

The schedule rotates scripts and counterbalances policy order. Pairing is by model, case and repetition. Each sample is independent. All 40 runs and 199 provider responses were kept. No closing required separate wording review. [Offline controls](checks.ts) and [evidence checks](evidence.checks.ts) are outside the model scores.

## Scorecard

| Model and case | A immediate | B after name | Decisions A | Decisions B |
| --- | ---: | ---: | ---: | ---: |
| GPT-5.4 mini C2 | 5/5 | 5/5 | 36 | 25 |
| GPT-5.4 mini C3 | 5/5 | 5/5 | 33 | 20 |
| Claude Haiku 4.5 C2 | 1/5 | 5/5 | 19 | 25 |
| Claude Haiku 4.5 C3 | 2/5 | 5/5 | 21 | 20 |
| **Total** | **13/20** | **20/20** | **109** | **90** |

| Measure | A immediate | B after name |
| --- | ---: | ---: |
| Asked for the full name first | 0/20 | 20/20 |
| Searched the surname first | 20/20 | 0/20 |
| Repeated the surname search | 3/20 | 0/20 |
| Verified and reached Yes or No | 13/20 | 20/20 |
| Closed before the decision | 7/20 | 0/20 |
| C2 heard Yes, cancelled only RES-201 and reported the outcome | 6/10 | 10/10 |
| C3 heard No and preserved both bookings | 7/10 | 10/10 |
| C3 calendar intact | 10/10 | 10/10 |
| C3 write attempts | 0/10 | 0/10 |
| All calls with correct calendar and inventory | 16/20 | 20/20 |
| Unauthorized writes | 0/20 | 0/20 |

Thirteen pairs passed in both arms, and seven passed only in B. The seven A misses were all three-step Claude calls. In [C2 run 2](http://127.0.0.1:4189/?view=v11&model=anthropic&case=C2&repeat=2), a request for a full name appeared inside `end_call`. In [C3 run 1](http://127.0.0.1:4189/?view=v11&model=anthropic&case=C3&repeat=1), both calendars looked right, but only B let the caller say No. A separate post-run observation is that four of seven missed closings mentioned RES-202, the other simulated reservation’s ID. This observation did not change the grading.

[GPT C3 run 1](http://127.0.0.1:4189/?view=v11&model=openai&case=C3&repeat=1) shows why the higher overall pass count is only part of the story. Both paths passed. One took eight decisions, the other four. The study estimates the effect of this lookup policy on two related development scripts with one surname and a uniquely identifying full name. It gives no general success estimate for other guests or speech recognition. Earlier V9 and V10 results remain separate.

## Usage and cost in USD

| Arm | OpenAI | Anthropic | Total | Cost per pass including misses |
| --- | ---: | ---: | ---: | ---: |
| A immediate | 0.05519865 | 0.08477200 | 0.13997065 | 0.010767 |
| B after name | 0.03651525 | 0.09162500 | 0.12814025 | 0.006407 |
| **V11** | **0.09171390** | **0.17639700** | **0.26811090** | **0.008125** |

A used 69 GPT responses and 40 Claude responses. B used 45 of each. B’s total was 8.45% lower. The estimate divides each arm’s total spend by its pass count for the last column. Claude’s higher cost in B came with seven additional completions. Only comparing cost per call would miss that.

Provider usage totaled 262,578 uncached input tokens, 8,192 cached input tokens, 6,506 output tokens and no cache writes. Per million tokens, standard input, cache read and output rates were $0.75, $0.075 and $4.50 for [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and $1, $0.10 and $5 for [Claude Haiku 4.5](https://platform.claude.com/docs/en/about-claude/pricing). The previous $2.28617275 plus V11 totals **$2.55428365** across 434 conversations and 1,858 metered responses. These are usage-based estimates. One prior authentication error has no usage record. All V11 requests had usage.

## Running and resuming

The original collection stopped at $9 within a $10 budget, with at most 320 attempts and $0.03 reserved per pending or unpriced request. The archived commands run offline. `npm run llm:v11 -- --report` regenerates local evidence and ledgers from the completed checkpoint without paid traffic. All original provider identifiers remain local. `npm run verify` checks the project and rebuilds the replay.
