# How often did the receptionist get it right every time?

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

The C1 caller supplied a time and party size but omitted the name. GPT-5.4 mini completed four of the five V3 cancellations. In the fourth call by start time, record `v3/openai/C1/2`, it used the entire opening sentence as the name. The restaurant blocked the lookup.

There are ten ways to select three of those five calls. All ten include a success. Only four leave out the failed call.

| C1 · GPT V3 | At least one success (Pass@k) | All succeeded (Pass^k) |
| --- | ---: | ---: |
| k = 1 | 4/5 | 4/5 |
| k = 2 | 10/10 | 6/10 |
| k = 3 | 10/10 | 4/10 |
| k = 4 | 5/5 | 1/5 |
| k = 5 | 1/1 | 0/1 |

These combinations reuse the same five observations. At k = 5 there is only one possible set. Its failure establishes that one of the five calls failed. It cannot determine the probability that the next five calls will all succeed.

## Inspect a result

1. Run `npm run lesson:build` and open `reports/restaurant.html`. Choose **Repeatability**. The [local exercise link](http://127.0.0.1:4188/?view=reliability) also works with the lesson server running.
2. Change k, then choose a model and version in the comparison table. Select a run to inspect the original record ID and open its replay. Run buttons follow start time. The C1 replay displays both models at the same ordinal position, with no shared random seed.
3. Switch to **First round → C3** and compare **Task completion** with **Strict process**. Claude reached the guest's refusal in two of three trials and handled both. It missed a required question in each. At k = 3 the task scores are 1/1 and 0/1, while both strict scores are 0/1.
4. Run `npm run reliability:restaurant` to print each k and write `reports/restaurant-reliability-v1.json`. The page exports the same data. No new inference or write retries occur.

## Calculation and limits

The [calculation](report.ts) follows [HumanEval, equation 1](https://arxiv.org/pdf/2107.03374) and [τ-bench, section 3](https://arxiv.org/html/2406.12045v1). For one case, model, version and experiment let n be the number of recorded runs and c the number of passes. Choose k distinct runs without replacement.

- **Pass@k** equals `1 − C(n−c, k) / C(n, k)`. The numerator being subtracted counts selections containing only failures.
- **Pass^k** equals `C(c, k) / C(n, k)`. The numerator counts selections containing only successes.
- The JSON stores the common denominator in `subsets` and the success counts in `any` and `all`. Each model and version gets an equal-weight mean across its cases. The report rejects incomplete or mixed groups and never computes k beyond the available runs.

The first round has five scripts (B1, B2, C1, C2, C3) with three runs each per model. On task completion, Claude passed at least once in 5/5 cases and all three times in 4/5. GPT passed at least once in 2/5 and all three times in 2/5. The separate retest uses only C1, five runs per model and version. Six V1 records appear in both experiments, giving 54 distinct runs.

Both views reuse the [metrics report](../metrics/README.md). Task completion checks the structured operation. Free-form closing text still needs separate attention. Strict process includes recorded adjudication, including the reviewed B2 OpenAI run 3. An unresolved review withholds the affected process estimate and its group average.

The evidence comes from recorded model responses with a simulated guest and a fresh simulated calendar per run. Repeated scripts, small groups and collection at different times limit the comparison. These samples do not establish reliability across new phrasing, voice callers or production traffic.
