# Catching a missing confirmation number before the guest hears it

Connie Lam · Study notes · [Find and change the booking](README.md#2-find-and-change-the-booking) · [Results](summary.md)

> Your reservation is confirmed for tonight, Wednesday January 13 at 18:30 for 2 guests under Mark Taylor. We'll see you then!

Mark had lost his confirmation text. This answer gives him the correct time, date, party size and name. The item he could use to look the booking up again, `RES-201`, is missing.

## 1. Compare the draft with the delivered message

```sh
npm run restaurant:completeness -- --trace anthropic M2 1
npm run restaurant:completeness -- --trace anthropic M2 5
```

1. Locate the booking returned by the last successful lookup. M2 keeps Alex's `RES-301` when 19:00 is full. L1 recovers Mark's `RES-201`.
2. Copy the first `end_call` message into one column and the delivered message into another. Check both against the verified reservation.
3. In [repeat 5](../examples/frontdesk/lab/restaurant/evaluation/completeness/results.json), inspect the grader after the number is restored. It also flagged “stays as booked”. The [original matcher](../examples/frontdesk/lab/restaurant/live/lifecycle/grade.ts) didn't recognize that phrase.

## 2. Add one check at delivery

```mermaid
flowchart TD
    A["Draft end_call"] --> B{"Eligible lookup or unchanged result?"}
    B -->|No| C["Continue with existing checks"]
    B -->|Yes| D{"Exact verified ID present?"}
    D -->|Yes| E["Deliver the reply"]
    D -->|No| F["Withhold draft and record rejection"]
    F --> G["Return feedback without revealing the ID"]
    G -->|Another step available| A
    G -->|Limit reached| H["No closing delivered"]
```

The [validator](../examples/frontdesk/domains/restaurant/current/completeness.ts) covers `found` and `unchanged` before submission or transfer, outside cancellations. It leaves the first request alone. Each correction uses a turn from the same ten-step budget.

- [Replay old errors](../examples/frontdesk/lab/restaurant/evaluation/completeness/checks.ts) first. The rule stops five M2 drafts and three L1 drafts. These probes cannot tell us what the model would say next.
- Follow the [plan](../examples/frontdesk/lab/restaurant/evaluation/completeness/plan.md) with five fresh text calls per provider, case and arm. Before uses the [availability rule](availability-guardrail.md). After adds the delivery check.
- Read the [step log](../examples/frontdesk/lab/restaurant/evaluation/completeness/steps.csv). Confirm that the prompts and menus match at the same history before feedback.

## 3. Score the draft, delivery and process separately

| [Measure](../examples/frontdesk/lab/restaurant/evaluation/completeness/comparison.csv) | Before | After | What it measures |
| --- | ---: | ---: | --- |
| Correct ID in first draft | 16/20 | 16/20 | Initial model behavior |
| Correct ID delivered | 16/20 | 20/20 | What reached the guest |
| All checks except intercepted drafts | 8/20 | 14/20 | Service after allowed recovery |
| Original strict process | 8/20 | 11/20 | Every rejection counts |

Claude corrected all four withheld drafts on the next turn. Inspect M2 repeats 1, 4 and 5 and L1 repeat 1 in the [call table](../examples/frontdesk/lab/restaurant/evaluation/completeness/calls.csv). Three passed every other check. The fourth is the “stays as booked” disagreement. All 40 calendars remained unchanged.

## 4. Explain the three extra strict passes

The extra strict passes all came from GPT on L1. Its ten first-closing inputs were identical. Four Before calls and one After call chose `information` when the grader expected `found`. The new check never fired on those calls. Crediting the validator with that increase would give the wrong explanation.

Two limits matter when reading the [diagnostics](../examples/frontdesk/lab/restaurant/evaluation/completeness/observations.ts).

- In each arm, four of five GPT M2 calls gave the right ID and omitted the fact that 19:00 was full.
- The scripted guest sometimes asked for alternatives after initially declining them. That happened in three M2 After calls. The saved answers and scores remain intact.

I kept the [delivery check](../examples/frontdesk/domains/restaurant/current/policy.md) because four observed interventions restored the right ID. The [four follow-up responses](../examples/frontdesk/lab/restaurant/evaluation/completeness/usage.csv) cost $0.01069, included in the [batch estimate](../examples/frontdesk/lab/restaurant/evaluation/completeness/costs.csv) of **$0.25115630** for 160 responses. The total through this study was $10.39806425.

[Return to the reservation walkthrough](README.md#2-find-and-change-the-booking)
