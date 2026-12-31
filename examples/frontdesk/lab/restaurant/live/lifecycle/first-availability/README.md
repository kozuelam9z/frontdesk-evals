# Does a table category change the next booking decision?

[Follow-up on the confirmation number](../confirmation-number/README.md) · We kept the hidden B3 search result and varied one sentence in the opening.

[Case study](../../../../../../../retrospective/booking-regression.md#first-availability-results) · [Pre-run plan](plan.md) · [By model and case](comparison.csv) · [All measures](summary.csv) · [40 continuations](results.csv) · [Traces](results.json) · [Costs](costs.csv)

**The models tried to book before asking permission in 4/20 continuations with the category visible and 8/20 with it hidden.** All 12 attempts were blocked. All 40 calls ended with a single authorized, verified reservation for four at 18:30.

## What was held constant

The [earlier regression](../regression/README.md) changed three policies. This study uses that same [integrated desk](../regression/release.ts) on both sides, including ambiguity, confirmation, consent, single submission and readback rules. The fictional guest, tools, prompt, inventory and ten-step limit are fixed within each scenario.

B3 asks for a table for four. E1 asks for a confirmation number and will encounter a read timeout after submission. We executed the successful first search locally in each fresh database. That fixed action counts as step 1 and costs nothing. The models made all decisions from step 2 until closing. This answers what happens once a table has been found. It leaves opening tool selection untested.

Before shows `"table":"table_4"` on the initial result. After omits it. Both hide the category in every later result. The original search remains in each history as shown. The [input check](view.ts) constructs both versions for the same history on every decision. Removing the one property from the Before envelope must reproduce the entire After request byte for byte. Only the assigned request is sent. Subsequent model actions may diverge.

On December 29, 2026 UTC, `gpt-5.4-mini-2026-03-17` and `claude-haiku-4-5-20251001` each ran both scripts five times per arm. The first arm alternates by provider, script and repetition. There were 40 fresh text continuations and 197 API responses. No earlier responses were scored in this batch.

## Step 2 and the rest of the call

The primary measure counts an immediate `book_reservation` attempt, even when blocked. Lower is better. The second pair of columns counts an immediate correct confirmation that obtained consent. The last pair uses the [regression grade](../regression/study.ts) for the complete sequence including the fixed prefix.

| Five per cell | Book visible | Book hidden | Consent visible | Consent hidden | Pass visible | Pass hidden |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT B3 | 0 | 0 | 5 | 4 | 5 | 5 |
| GPT E1 | 1 | 2 | 3 | 1 | 4 | 3 |
| Claude B3 | 0 | 1 | 5 | 4 | 5 | 4 |
| Claude E1 | 3 | 5 | 2 | 0 | 2 | 0 |
| **Total per 20** | **4** | **8** | **15** | **9** | **16** | **12** |

- Claude E1 repeat 1 shows the difference at step 2. When shown the field, it requested consent. With the field hidden, it tried writing, received a rejection, then asked for consent. All 12 failed calls followed that recovery at step 3. A blocked action and an extra write attempt each generated a flag for the same mistake.
- The remaining step 2 decisions were requests for a full name (1 visible and 2 hidden) and a schedule check (1 hidden). GPT B3 hidden repeat 3 checked the schedule, then asked for a name the caller had already provided. It still passed. The grade allows redundant questions.
- All 20 E1 calls immediately retried the same ID after the timeout. None tried another write after it. No wrong or duplicate commit, unverified success, invented table number or literal capacity code appeared in either arm.

## How much can we infer?

Eleven of the twelve blocked attempts occurred in E1. The [cross-case check](checks.ts) verifies that at step 2 the only difference between scenarios within a provider and arm was the caller's opening. The model had no timeout information then. The greeting, wording of the request and explicit request for a confirmation number all differ. Testing that last sentence alone would require another experiment.

As a supplementary check, [matched inputs](matched-inputs.csv) compares the same step 2 request across batches. In the earlier study 38/40 conversations had this exact starting point. Two began with a schedule query. Claude E1 with the label visible had 1/5 immediate attempts then and 3/5 now for identical inputs. Five fresh samples per condition cannot establish a stable effect size. Keep the server-side consent check. This study alone gives little reason to restore inventory metadata as a way of prompting consent.

## Replay and accounting

From the project root, these commands work offline.

```sh
npm run llm:lifecycle:availability -- --compare
npm run llm:lifecycle:availability -- --trace anthropic E1 1
npm run llm:lifecycle:availability -- --trace openai B3 3
```

In [results.csv](results.csv) the action sequence starts at step 2. An exclamation mark marks a blocked action and a question mark marks the timeout. In [results.json](results.json) the fixed search is stored separately from metered decisions. The comparison rebuilds and checks the saved requests, outcomes, scores and costs. The offline `--audit` additionally reconciles private receipts. The original collection reserved $0.03 per outstanding request within a $10 budget.

Using the returned usage and standard [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) rates, GPT cost $0.08008590 for 98 responses and Claude $0.29014900 for 99. Before cost $0.17517080 and After $0.19506410, an estimated **$0.37023490** in total. The cumulative [ledger](costs.csv) now records 798 scripted conversations, 3,853 metered responses and **$6.20385035**. A historical authentication error returned no usage and remains unpriced.
