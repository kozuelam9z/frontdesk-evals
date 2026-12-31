# Did a higher total hide a broken case?

Run `npm run lesson:build`, open `reports/restaurant.html` and choose **Regression checks → Try a simulated change**. In this example B02 and C02 improve, but S01 sends a cancellation back to the booking flow. The receptionist asks “How many guests will be joining us?” The total rises from 6/10 to 7/10 and S01 still blocks the change. Select a case to inspect both replies and the target. The simulation stays out of the downloaded report and CI results.

## What the check protects

Run `npm run regression:restaurant` to write `reports/restaurant-regression-v1.json`. The same command runs during `npm run verify`. All comparisons are offline.

| Evidence | Starting point | What runs again |
| --- | --- | --- |
| Single location | 6/10 passed. C01, B02, C02 and Q02 failed. | Replay the ten development cases against the current rules. B02 saved the wrong party size only on a separate copy given a simulated Yes. |
| Multiple locations | 0/12 passed across L01–L12. | Replay each script. In L04, continuing past the first miss produced a wrong row. L12 deliberately injects an incorrect location to test verification. |
| Saved model conversations | C1 task completion was 5/10 in V1, 5/10 in V2 and 9/10 in V3. | Read the archived text runs. Compare each provider separately across adjacent versions. B1, B2, C2 and C3 have no version retest. |

The first two rows use a [fixed snapshot](baseline.json) taken when the check was added. An unchanged failure stays visible and does not block the build. One lost pass or a higher tracked risk count blocks it, even on a case that already failed. Examples include an earlier miss in a fixed script, extra writes and unsupported promises. The report keeps the simulated Yes probe separate from the caller's turn.

The [comparison](compare.ts) joins cases by ID. It blocks missing or added cases, changed inputs or targets, unequal trial counts and unresolved reviews. Invalid data such as duplicate IDs also fails the command. When the comparison completes, inspect `regressed`, `incomplete` and each row's `reasons` before interpreting the totals.

## Reviewing an improvement

After a successful check, `npm run regression:restaurant -- --export-local` writes a review copy to `reports/restaurant-local-candidate.json`. Review it against `examples/frontdesk/lab/restaurant/regression/baseline.json` and confirm the new behavior case by case. To protect an accepted improvement on future runs, update the pinned snapshot in the reviewed change and run `npm run verify` again. No command advances the baseline automatically.

## Comparing two saved model reports

Use two trusted [metrics exports](../metrics/README.md) in the `restaurant-metrics-v1` format.

```sh
npm run regression:restaurant -- --baseline before.json --candidate after.json
```

The command adds comparisons to `reports/restaurant-regression-comparison-v1.json` and leaves the default report intact. It recomputes counts from individual measurements, ignoring saved totals. The first round and each retest version stay separate because some V1 calls appear in both experiments. Within each provider and case the model, opening, initial calendar, target and number of trials must match. A drop in completion or strict process, more unsafe attempts or writes, more state conflicts, or fewer refusals heard on unchanged-calendar cases will fail the check.

The archived C1 runs contain five trials per model per version. OpenAI completed 0/5, 0/5 and 4/5. Anthropic completed 5/5 each time. These small samples are unpaired. A difference flags a case to investigate. The default check makes no new model calls and provides no measurement of voice traffic or the effect of a new prompt on live calls.
