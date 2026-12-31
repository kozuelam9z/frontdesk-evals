# Frontdesk experiment index

[Home](../README.md) · [Setup and commands](../GUIDE.md) · [First contribution](../CONTRIBUTING.md)

**Which question are you trying to answer?**

| Reader | Start here | What you can check |
| --- | --- | --- |
| First-time reader | [Follow one reservation](../retrospective/README.md) | Follow A1 through M2 and M1, then compare cancellation with refusal. |
| Application engineer | [Restaurant domain](../examples/frontdesk/domains/restaurant/README.md) | Find the current policy, tools, calendar and write rules. |
| Evaluation engineer | [Offline checks](../examples/frontdesk/lab/restaurant/evaluation/README.md) | Separate a policy test from a replay of saved decisions. |
| Reviewer | [Integrated regression](../examples/frontdesk/lab/restaurant/evaluation/integrated/README.md) | Inspect all 12 situations, both models and the H2 counterexample. |
| Voice developer | [Text and speech lab](../examples/frontdesk/lab/restaurant/README.md) | Compare the same request before and after transcription. |
| Instructor | [Correction demo](../examples/frontdesk/lab/README.md) | Show why a successful tool call can still book the wrong time. |

## Choose the evidence

```mermaid
flowchart TD
    Q["What changed?"] -->|A business rule| C["Exercise the current policy"]
    Q -->|A past decision| R["Replay saved model calls"]
    Q -->|The transcript| V["Compare text and speech"]
    C --> A["Check allowed tools and calendar writes"]
    R --> A
    V --> A
    A --> G["Compare the final state and the promise to the guest"]
```

- **Start small.** [Ten public exercises](../examples/frontdesk/lab/restaurant/scenarios/README.md) use local rules. [Twelve location exercises](../examples/frontdesk/lab/restaurant/locations/README.md) have a separate setup and denominator.
- **Trace the booking.** The [original lifecycle study](../examples/frontdesk/lab/restaurant/live/lifecycle/README.md) follows a new reservation across calls. Use the integrated regression above for the final comparison.
- **Interpret the result.** The archive records what the models already chose. A fresh model comparison requires new calls. A local replay cannot measure a new model’s behavior.

## 1. Check availability and book

| Question | Study |
| --- | --- |
| Does choosing a time authorize a booking? | [A1 confirmation](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/README.md) |
| What if the guest answers “yes” to two times? | [A1 ambiguity](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/README.md) |
| Should the agent see a table category? | [A1 tool output](../examples/frontdesk/lab/restaurant/live/lifecycle/output/README.md) · [First availability result](../examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/README.md) |
| Does asking for a confirmation number count as consent? | [B3 wording](../examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/README.md) · [B3 booking permission](../examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/README.md) |
| Did a fix affect another flow? | [A1 regression](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/README.md) · [Earlier lifecycle baseline](../examples/frontdesk/lab/restaurant/live/lifecycle/final/README.md) |

## 2. Find and change a booking

| Question | Study |
| --- | --- |
| When should the agent check the new time? | [M1 availability](../examples/frontdesk/lab/restaurant/evaluation/availability/README.md) |
| Can an extra read interfere with an approved change? | [M1 and C2 execution](../examples/frontdesk/lab/restaurant/evaluation/execution/README.md) |
| Can the caller recover the reservation number? | [M2 and L1 closing message](../examples/frontdesk/lab/restaurant/evaluation/completeness/README.md) |
| Did staff receive the promised request? | [H1 and H2 handoff](../examples/frontdesk/lab/restaurant/evaluation/handoff/README.md) |

## 3. Cancel or keep a booking

Start with [cancellation in the current policy](../examples/frontdesk/lab/restaurant/evaluation/cancellation/README.md). The earlier [model pilot](../examples/frontdesk/lab/restaurant/live/README.md) uses its own tools and fixtures. Compare versions within the same study.

| Historical question | Study |
| --- | --- |
| What changed after the prompt and tool descriptions? | [C1, V1 through V3](../examples/frontdesk/lab/restaurant/live/c1/README.md) |
| Who can look up and cancel a booking? | [V4 lookup](../examples/frontdesk/lab/restaurant/live/v4/README.md) · [V5 identity](../examples/frontdesk/lab/restaurant/live/v5/README.md) · [V6 consent](../examples/frontdesk/lab/restaurant/live/v6/README.md) |
| Why did the agent end the call early? | [V7 closing](../examples/frontdesk/lab/restaurant/live/v7/README.md) · [V8 asking for a name](../examples/frontdesk/lab/restaurant/live/v8/README.md) |
| Did speech recognition change the decision? | [V9 paired voice study](../examples/frontdesk/lab/restaurant/live/v9/README.md) · [V10 one-word change](../examples/frontdesk/lab/restaurant/live/v10/README.md) · [V11 lookup permissions](../examples/frontdesk/lab/restaurant/live/v11/README.md) |

## Review the scoring

- [Failure analysis](../examples/frontdesk/lab/restaurant/failures/README.md) finds the first wrong step. [Metrics](../examples/frontdesk/lab/restaurant/metrics/README.md) separate process from outcome.
- [Grader controls](../examples/frontdesk/lab/restaurant/grader/README.md) introduce known mistakes. [Grader audit](../examples/frontdesk/lab/restaurant/audit/README.md) rescores fixed traces.
- [Repeatability](../examples/frontdesk/lab/restaurant/reliability/README.md) checks whether one success held up across trials. [Regression checks](../examples/frontdesk/lab/restaurant/regression/README.md) locate losses hidden by a total.
