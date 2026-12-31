# Frontdesk · Experiment results and costs

Connie Lam · [Project](../README.md) · [Booking walkthrough](README.md) · [Technical report](../examples/frontdesk/lab/restaurant/evaluation/integrated/README.md) · [Study ledger](../examples/frontdesk/lab/restaurant/evaluation/integrated/costs.csv)

**Release decision.** Keep human review. The integrated policy completed more five-call groups, but the total number of strict passes fell. In one H2 call the agent supplied a valid confirmation number and promised a table that staff had never agreed to hold.

## 1. Read the latest result

The [integrated study](integrated-regression.md) sampled 12 development scenarios from the opening. GPT-5.4 mini and Claude Haiku 4.5 each handled five fresh conversations per scenario and version. Guests, records, timeouts and staff were simulated.

| Measure | Earlier booking rules, sampled again | Current restaurant policy |
| --- | ---: | ---: |
| GPT full passes | 51/60 | 47/60 |
| Claude full passes | 49/60 | 48/60 |
| **Combined strict passes** | **100/120** | **95/120** |
| Exact calendar | 118/120 | 118/120 |
| L1 and M2 final IDs correct | 10/20 | 20/20 |
| Five linked cases passed without replacement | 0/10 | 4/10 |

![Each mark represents a call. The incorrect calendars moved from cancellations in C2 to missing new bookings in A1.](../examples/frontdesk/lab/restaurant/evaluation/integrated/outcomes.svg)

- **Read the four incorrect records.** Before missed two approved cancellations. After missed two new bookings when the requested time was full.
- **Inspect the apparent tie.** A1, M2, M1 and the two cancellation branches form the linked path. L1 and H2 sit outside it and both regressed. See [the breakdown by case](../examples/frontdesk/lab/restaurant/evaluation/integrated/comparison.csv).
- **Retain the original grade.** Six calls failed only because a missing number required a rewrite. The supplementary recovery measure scored 100/120 versus 101/120.

## 2. Keep the studies separate

The [walkthrough](README.md) follows one guest. This timeline records when each experiment ran. In particular, the later availability experiment checked a proposed **modification** in M1. The booking pilot already checked availability for new reservations.

```mermaid
flowchart TD
    A["Taylor cancellation study · V1 through V11"] --> B["Alex booking pilot · 12 scripts"]
    B --> C["A1 experiments and first regression"]
    C --> D["Booking consent and earlier Final"]
    D --> E["Verify the migrated control offline"]
    E --> F["Five focused policy experiments"]
    F --> G["Resample both systems on all 12 scripts"]
```

1. [Audit the grader](../examples/frontdesk/lab/restaurant/audit/README.md) with deliberately wrong calls before using its scores to compare models.
2. In the [Taylor experiments](essay.en.md#separating-the-wording-from-the-available-tools), five recorded utterances supplied local transcripts for V9. V10 and V11 used text to isolate wording and search access. Delaying lookup until a full name moved V11 from 13/20 to 20/20.
3. In the [booking pilot](booking-lifecycle.md#build-the-pilot) with the [Alex scenarios](../examples/frontdesk/lab/restaurant/live/lifecycle/scenarios.ts), carry one reservation from creation to modification. Fork the saved calendar to test cancellation and refusal independently.
4. Compare each pair of systems **within the same batch**. The same four booking controls scored 99/120 in the earlier Final and 100/120 in the fresh integrated baseline.

| Full regression | Changed condition | Strict passes | Exact calendars |
| --- | --- | ---: | ---: |
| [First](booking-regression.md) | Combine three A1 changes | 81 → 92 of 120 | 119 → 119 of 120 |
| [Booking Lifecycle Final](final-regression.md) | Test four controls against the original | 85 → 99 of 120 | 118 → 119 of 120 |
| [Integrated](integrated-regression.md) | Test five further changes together | 100 → 95 of 120 | 118 → 118 of 120 |

The earlier Final retains its [plan](../examples/frontdesk/lab/restaurant/live/lifecycle/final/plan.md), [case comparison](../examples/frontdesk/lab/restaurant/live/lifecycle/final/comparison.csv), [calls](../examples/frontdesk/lab/restaurant/live/lifecycle/final/results.csv), [permission log](../examples/frontdesk/lab/restaurant/live/lifecycle/final/access.csv) and [linked groups](../examples/frontdesk/lab/restaurant/live/lifecycle/final/chains.csv). These remain the reference for the migration check.

## 3. Trace each policy decision to its cost

| Study | Main observation | New calls | Estimated USD |
| --- | --- | ---: | ---: |
| [Through Booking Lifecycle Final](../examples/frontdesk/lab/restaurant/live/lifecycle/final/rounds.csv) | Earlier rounds combined, including the pilot and first regression | 1,118 | $8.97148550 |
| [Cancellation permissions](cancellation-permissions.md) | 40/40 refusals respected, two approvals never submitted | 80 | [$0.58497525](../examples/frontdesk/lab/restaurant/evaluation/cancellation/costs.csv) |
| [Execution state](execution-state.md) | Missed approvals 2/20 → 0/20 | 40 | [$0.38538490](../examples/frontdesk/lab/restaurant/evaluation/execution/costs.csv) |
| [Modification availability](availability-guardrail.md) | Premature visibility 10/10 → 0/10 | 20 | [$0.20506230](../examples/frontdesk/lab/restaurant/evaluation/availability/costs.csv) |
| [Response completeness](response-completeness.md) | Correct IDs delivered 16/20 → 20/20 | 40 | [$0.25115630](../examples/frontdesk/lab/restaurant/evaluation/completeness/costs.csv) |
| [Handoff](human-handoff.md) | Calls with extra attempts 4/20 → 0/20 | 40 | [$0.18003505](../examples/frontdesk/lab/restaurant/evaluation/handoff/costs.csv) |
| [Integrated regression](integrated-regression.md) | Two incorrect calendars per arm, different causes | 240 | [$2.03609290](../examples/frontdesk/lab/restaurant/evaluation/integrated/costs.csv) |
| **Cumulative** | **7,614 metered responses** | **1,578** | **$12.61419220** |

The ledger counts distinct conversations and uses the recorded rates for each batch. The earlier C1 comparisons reused six calls. One historical authentication failure returned no usage. These estimates may differ from invoices.

## 4. Reproduce the numbers

After installing dependencies from the project root, run the checks in increasing order of scope.

```sh
npm run restaurant:integrated -- --trace anthropic H2 1
npm run restaurant:integrated
npm run restaurant:history
npm run verify
```

The first command shows a failed guest interaction. The last checks whether the software faithfully reproduces saved evidence, including known failures. None of these commands resamples a model.
