# Checking availability before confirming a change

Connie Lam · Study notes · [Find and change the booking](README.md#2-find-and-change-the-booking) · [Results](summary.md)

The receptionist found Alex's table for four at 6:30. Alex wanted two seats at 8. The lookup established what the restaurant had already booked. We still needed evidence that the kitchen could take two more guests at 8.

## 1. Reproduce the old mistake

```sh
npm run restaurant:state -- --trace openai M1 2
npm run restaurant:availability:check
```

1. Stop at the third decision in the [earlier study](execution-state.md). The model has found `RES-301` and wants to read back the proposed change.
2. Check the tool history for a successful search for **January 14, 20:00, two guests**. It is missing.
3. Replay the saved action against the [new check](../examples/frontdesk/lab/restaurant/evaluation/availability/checks.ts). It stops both earlier premature attempts at step three. The eight other M1 paths remain possible.

The replay establishes where the old action becomes unavailable. Only fresh model samples can tell us what the agent will choose instead.

## 2. Make the precise requirement visible

```mermaid
flowchart TD
    A["Lookup RES-301"] --> B["Existing booking · 18:30 for four"]
    B --> C["Search January 14 at 20:00 for two"]
    C --> D{"Latest result matches all three fields and has space?"}
    D -->|Yes| E["Offer confirm_change"]
    D -->|No| F["Keep confirmation hidden"]
    F -->|Corrected request| C
    E --> G["Ask for approval before updating"]
```

- Keep the [post-approval read rule](../examples/frontdesk/domains/restaurant/current/policy.md) in both versions.
- For an explicit update, withhold `confirm_change` until the last availability result matches the target date, time and party size. Reject a direct attempt that bypasses the menu.
- Invalidate stale evidence when the request changes or a new search replaces the previous result. A positive search for the old party size is insufficient.

## 3. Measure exposure, attempted use and outcome

```sh
npm run restaurant:availability -- --trace openai M1 2
npm run restaurant:availability
```

Each model supplied five new calls per arm. The [plan](../examples/frontdesk/lab/restaurant/evaluation/availability/plan.md) fixes the prompt, the guest and the ten-step limit. In the [After requests](../examples/frontdesk/lab/restaurant/evaluation/availability/steps.csv), 24 of 64 menus omitted one tool. The other 40 matched Before on the same histories.

| [M1 results](../examples/frontdesk/lab/restaurant/evaluation/availability/comparison.csv) | Before | After |
| --- | ---: | ---: |
| Could request confirmation early | 10/10 | 0/10 |
| Tried to request confirmation early | 0/10 | 0/10 |
| Updated once and verified | 10/10 | 10/10 |
| Strict pass | 10/10 | 10/10 |

Why did the fresh control pass? The old failing request had appeared eight times. Two responses tried to confirm. Four new controls received the same request and all four searched. The data establish that access changed. This sample cannot measure a reduction in the error rate.

## 4. Use M2 as a boundary check

In M2 the new time is full and Alex wants to keep the original. Of ten [earlier M2 traces](../examples/frontdesk/lab/restaurant/live/lifecycle/final/results.csv), five attempted confirmation after a sold-out search. The restriction stops those five actions. The other five replies omit the confirmation number. Availability cannot fill that gap.

These are fixed-action probes. The [twenty new calls](../examples/frontdesk/lab/restaurant/evaluation/availability/calls.csv) covered M1 only. I kept the availability rule and left the M2 grades intact.

[Usage](../examples/frontdesk/lab/restaurant/evaluation/availability/usage.csv) · 128 responses · [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) $0.04658730 and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) $0.15847500. [Batch and cumulative estimates](../examples/frontdesk/lab/restaurant/evaluation/availability/costs.csv) were **$0.20506230** and $10.14690795.

[Return to the reservation walkthrough](README.md#2-find-and-change-the-booking)
