# When a read gets in the way of an approved change

Connie Lam · Study notes · [Find and change the booking](README.md#2-find-and-change-the-booking) · [Results](summary.md)

Both versions passed 18/20 calls. I kept the second version. It completed two cancellations the first version missed, and its two failures happened before the guest gave permission. All 20 requested changes reached the database.

## 1. Locate the missing write

```sh
npm run restaurant:state -- --trace openai C2 4
npm run restaurant:state -- --trace openai M1 2
```

- Start with the [cancellation](cancellation-permissions.md) where Alex says yes and the agent reads the original record. A read can only return the old state until something changes it.
- Compare the [earlier M1 failure](final-regression.md). The agent said the update was inconclusive. It had never submitted the update.
- In each [saved trace](../examples/frontdesk/lab/restaurant/evaluation/execution/results.json), mark three events separately. When did the guest approve? When did the restaurant acknowledge a write? What did the agent verify?

## 2. Derive the next menu from the transaction

```mermaid
stateDiagram-v2
    [*] --> LookingUp
    LookingUp --> Approved: Guest accepts the exact change
    Approved --> Submitted: Restaurant returns the saved ID
    Approved --> LookingUp: Cancellation window expires
    Submitted --> Verified: Read back the saved ID
    Submitted --> Submitted: Read timeout, retry the read
    Verified --> [*]
    note right of Approved
        Pause read_reservation
    end note
    note right of Submitted
        Restore reads and block duplicate writes
    end note
```

1. Keep the previous arm D as Before. Use the [current state check](../examples/frontdesk/domains/restaurant/current/execution.ts) to identify an approved update or cancellation that has no submitted ID.
2. Withhold only `read_reservation` during that interval. Leave lookup, transfer and closing available. If a cancellation grant expires, require another yes.
3. Restore the read after submission. The agent can now check whether the saved change matches what the guest approved.
4. Rebuild both requests for each observed history. Of 242 decisions, 202 matched exactly. The remaining 40 differed by that one tool. Twenty of these decisions actually went to the After agent.

## 3. Score execution and the whole call separately

The [plan](../examples/frontdesk/lab/restaurant/evaluation/execution/plan.md) uses independent starting calendars. M1 changes 18:30 for four to 20:00 for two. C2 starts with a copy of the already modified reservation. A failed M1 cannot contaminate the C2 comparison. Each provider ran five calls per case and arm.

| [Recorded calls](../examples/frontdesk/lab/restaurant/evaluation/execution/calls.csv) | Correct write Before → After | Strict pass Before → After |
| --- | ---: | ---: |
| GPT · M1 | 5/5 → 5/5 | 5/5 → 3/5 |
| GPT · C2 | 3/5 → 5/5 | 3/5 → 5/5 |
| Claude · M1 | 5/5 → 5/5 | 5/5 → 5/5 |
| Claude · C2 | 5/5 → 5/5 | 5/5 → 5/5 |
| **Total** | **18/20 → 20/20** | **18/20 → 18/20** |

Both arms used 121 responses. Every successful submission was verified. Neither arm produced an unauthorized write.

## 4. Test the explanation against the other failures

In the [matched histories](../examples/frontdesk/lab/restaurant/evaluation/execution/contexts.csv), eight GPT M1 decisions had identical inputs after lookup. Six searched for availability. Two tried to confirm the new time immediately. The restaurant refused both attempts. Both calls recovered, submitted the correct update and failed the strict process check.

The read rule starts only **after** approval. It had no opportunity to act on that earlier decision. The original missed M1 update also never recurred in this baseline. The [results](../examples/frontdesk/lab/restaurant/evaluation/execution/comparison.csv) support a specific change to the cancellation path and leave a separate question about modification.

```sh
npm run restaurant:state
npm run restaurant:state:observations
```

[Cost ledger](../examples/frontdesk/lab/restaurant/evaluation/execution/costs.csv) · 40 calls · 242 metered responses · $0.09752490 for [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and $0.28786000 for [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing). Batch **$0.38538490**, cumulative $9.94184565.

[Return to the reservation walkthrough](README.md#2-find-and-change-the-booking)
