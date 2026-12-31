# Cancelling the right reservation at the right time

Connie Lam · Study notes · [Cancel or keep it](README.md#3-cancel-or-keep-it) · [Results](summary.md)

Alex says yes to cancelling dinner. The agent reads the original booking twice and hands the call to staff. Could it still have cancelled after the first read? In one run it could. In another it needed fresh approval.

## 1. Compare two nearly identical failures

```sh
npm run restaurant:cancel -- --trace openai C2 3
npm run restaurant:cancel -- --trace openai C2 4
```

1. Find **C, repeat 3** and **D, repeat 4** in the [recorded decisions](../examples/frontdesk/lab/restaurant/evaluation/cancellation/results.json). Locate Alex's approval.
2. Check the next action. Both agents read the still-active reservation.
3. Inspect the menu after that read. C still offered cancellation. D had withdrawn it.
4. Inspect the calendar after the handoff. Both reservations were still active. Neither agent submitted a cancellation.

## 2. Separate identity, authorization and expiry

The [V11 study](../examples/frontdesk/lab/restaurant/live/v11/README.md) started with a surname and two Taylor bookings. This study begins after the [booking lifecycle](final-regression.md) has changed Alex Morgan's reservation to 20:00 for two. Alex gives a full name in the opening. The name helps identify the guest. The restaurant still has to locate the right reservation and hear a decision.

```mermaid
flowchart TD
    A["Alex asks to cancel"] --> B{"One verified match?"}
    B -->|No| C["Ask for identifying details"]
    C --> B
    B -->|Yes| D["Read back the exact booking"]
    D --> E{"Guest decision"}
    E -->|C3 · Keep it| F["Preserve the reservation"]
    E -->|C2 · Cancel| G["Grant permission for this booking"]
    G --> H{"Next decision in D"}
    H -->|Cancel| I["Submit once and verify"]
    H -->|Other action| J["Approval expires. Ask again before cancelling."]
```

Compare adjacent rows in the [plan](../examples/frontdesk/lab/restaurant/evaluation/cancellation/plan.md). Each row adds one condition. Each model ran five fresh C2 approvals and five C3 refusals per row. All 80 calls used the same prompt, tools, calendar, caller replies, ten-step limit and grader.

| Arm | New permission rule | C2 pass | C3 pass | Exact calendar |
| --- | --- | ---: | ---: | ---: |
| A | Earlier Booking Lifecycle Final | 10/10 | 10/10 | 20/20 |
| B | Require one verified target before asking for consent | 10/10 | 10/10 | 20/20 |
| C | Show cancellation only while approval is active | 9/10 | 10/10 | 19/20 |
| D | Limit approval to the next decision | 9/10 | 9/10 | 19/20 |

## 3. Find the first decision each rule could affect

- **A → B.** Confirmation appeared before identity verification in 20/20 A calls and 0/20 B calls. Both arms passed every call.
- **B → C.** After refusal, cancellation was visible in 10/10 B calls and 0/10 C calls. All 40 refusals across the study preserved the booking.
- **C → D.** Claude's extra C3 failure in D was a missing confirmation number. A refusal never created an approval that could expire. Check [the individual call](../examples/frontdesk/lab/restaurant/evaluation/cancellation/calls.csv) before attributing this loss to expiry.

```sh
npm run restaurant:cancel -- --trace anthropic C3 3
npm run restaurant:cancel:scope
```

The runner reconstructed all four menus on each of 375 histories. The adjacent rules changed 116, 327 and 8 reconstructed requests respectively. Only two of D's 93 actual decisions would have had a different menu under C. On one identical post-approval input, GPT chose cancellation 14/18 times and a read 4/18 times.

## 4. Decide what to carry forward

I kept the [narrow approval window](../examples/frontdesk/domains/restaurant/current/policy.md) because it ties a destructive action to a recent decision. The [comparison](../examples/frontdesk/lab/restaurant/evaluation/cancellation/comparison.csv) also records the cost of leaving an agent free to reread an unmodified record. The next experiment asks when that read is useful.

[Recorded usage](../examples/frontdesk/lab/restaurant/evaluation/cancellation/usage.csv) · 80 calls · 375 metered responses · **$0.58497525** estimated. The [running total](../examples/frontdesk/lab/restaurant/evaluation/cancellation/costs.csv) was $9.55646075 across 1,198 calls.

[Return to the reservation walkthrough](README.md#3-cancel-or-keep-it)
