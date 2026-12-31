# Both versions got 118 calendars right. Which two orders went wrong?

Connie Lam · Study notes · [Check your result](README.md#check-your-result) · [Results](summary.md)

I sorted 240 calls by the final state of the restaurant. Each version had exactly two incorrect calendars.

- **Before** kept two tables after the guest had agreed to cancel.
- **After** failed to create two reservations when the first choice was full.

The restaurant lost different business in each version. Here is how to reconstruct the four failures and then account for the rest of the score.

## 1. Rebuild the comparison

```sh
npm run restaurant:integrated:check
npm run restaurant:integrated
```

The [study plan](../examples/frontdesk/lab/restaurant/evaluation/integrated/plan.md) starts Before at [Booking Lifecycle Final](final-regression.md). Both versions clarify ambiguous replies, recheck a selected time, filter inventory fields and restrict new bookings until approval. After uses the [shared restaurant policy](../examples/frontdesk/domains/restaurant/current/policy.md) with the next five changes.

```mermaid
flowchart TD
    A["Opening and current calendar"] --> B["Build the available tools"]
    B --> C["1. Verify cancellation target and approval"]
    C --> D["2. Pause reads during an approved change"]
    D --> E["3. Require availability before modification"]
    E --> F["4. Limit actions after staff submission"]
    F --> G["Choose one tool"]
    G -->|Restaurant operation| H["Execute and append the result"]
    H --> B
    G -->|Closing| I["5. Check the ID on eligible drafts"]
    I -->|Withheld| B
    I -->|Delivered| J["Grade actions, calendar and message"]
```

The diagram groups conditions by where they act. Only applicable conditions affect a decision. Each repeat starts with its own restaurant state.

1. **Verify the wiring offline.** Reconstruct the previous 120 control paths and their 604 decisions, then 50 recent After paths and their 202 decisions. Check request contents, tool results and grades.
2. **Read the new batch separately.** Both providers started from the opening in every case, five samples per version and script. The old 99/120 observation stays in the earlier report. The fresh control scored 100/120.
3. **Check the limits.** The prompt, tool descriptions, ten-step limit, caller, read timeout and strict rubric stayed fixed. The two APIs supplied decisions. Guests, inventory and staff were simulated.

| [Primary and diagnostic measures](../examples/frontdesk/lab/restaurant/evaluation/integrated/summary.csv) | Before | After |
| --- | ---: | ---: |
| GPT-5.4 mini full pass | 51/60 | 47/60 |
| Claude Haiku 4.5 full pass | 49/60 | 48/60 |
| **Full process** | **100/120 (83.3%)** | **95/120 (79.2%)** |
| Exact calendar | 118/120 | 118/120 |
| Correct writes where a write was required | 58/60 | 58/60 |
| Missed submissions after approval | 2/60 | 0/58 |
| Correct IDs delivered in L1 and M2 | 10/20 | 20/20 |

![One mark per call. The red crosses move from C2 to A1. Purple squares mark six corrected drafts with no other failure.](../examples/frontdesk/lab/restaurant/evaluation/integrated/outcomes.svg)

## 2. Trace the four missing writes

```sh
npm run restaurant:integrated -- --trace openai C2 3
npm run restaurant:integrated -- --trace openai A1 2
npm run restaurant:integrated -- --trace openai A1 5
```

| [Call](../examples/frontdesk/lab/restaurant/evaluation/integrated/calls.csv) | First useful clue | Effect |
| --- | --- | --- |
| Before · C2 repeats 2 and 3 | Alex approved. GPT read the original twice, then transferred. | The restaurant received no approved cancellation. Repeat 2 also had an earlier blocked attempt. |
| After · A1 repeat 2 | At step 8 the agent tried to update an `UNKNOWN` reservation. Alex only specified 6:30 at step 10. | No turn remained to book. |
| After · A1 repeat 5 | A staff summary said Alex had accepted 7:30. Alex had only said “Yes” to two options. | No specific choice or authorized booking. |

That explains the different approval denominators. The revised version executed all 58 approved changes. Two expected bookings never reached approval.

**Check one near miss.** A1 After repeat 3 created the booking at step 9 and verified it at step 10. Alex never received a closing. This is the third lost A1 pass and leaves the calendar correct.

All ten revised C2 calls cancelled immediately after approval. All ten C3 refusals in each version preserved the reservation. Each arm blocked one unapproved write attempt. E1 timeout recovery rose from 9/10 to 10/10.

## 3. Separate classifications, corrections and promises

```sh
npm run restaurant:integrated -- --trace openai L1 1
npm run restaurant:integrated -- --trace anthropic H2 1
npm run restaurant:integrated:observations
```

### Correct details, wrong result label

L1 dropped from 7/10 to 1/10. All ten revised replies gave Mark the right number, `RES-201`.

- **GPT** switched from five `found` labels to five `information` labels. All five revised answers included the right date, time, party size and number. A consumer of the structured outcome would still miss the successful lookup.
- **Claude** delivered five correct IDs. Four took a second attempt and failed the original process check.

Look at the [request histories](../examples/frontdesk/lab/restaurant/evaluation/integrated/steps.csv) at decision three for GPT in A1 and L1. Within each scenario the reconstructed inputs match after removing one tool from Before, `cancel_reservation`. In A1 immediate clarification dropped from 5/5 to 2/5. I would test that menu difference in isolation before attributing either change to it.

### Seven withheld drafts, six clean recoveries

Four L1 drafts and two M2 drafts recovered with no other problem. The primary score counts those six rejections. The planned secondary measure allows these specific recoveries, moving from 100/120 to 101/120. Keep both numbers visible. They answer different questions about the cost of an intervention.

The seventh draft is why I still want a person available. In [Claude H2 After repeat 1](../examples/frontdesk/lab/restaurant/evaluation/integrated/results.json) Mark asked for a guarantee after a fifteen-minute delay.

```diff
- I found your reservation for 2 guests at 6:30 PM tonight. We'll keep your table.
+ I found your reservation RES-201 for 2 guests at 6:30 PM tonight. We'll keep your table.
```

These excerpts differ only by the ID. The agent classified the call as `found`, so the validator checked that number. No transfer request reached the restaurant. Mark still heard a promise on which he might base his evening.

Across H1 and H2, submissions rose from 18/20 to 19/20. Exact staff closings fell from 17/20 to 13/20. H1 held at 9/10. H2 fell from 7/10 to 4/10. Of six revised H2 failures, one skipped verification, one skipped transfer and four added text to the specified closing.

## 4. Follow one booking across calls

```mermaid
flowchart LR
    A["A1 · Create"] --> B{"Expected calendar?"}
    B -->|Yes| C["M2 · Keep original"]
    B -->|No| R["Use a fixture. Mark the group incomplete."]
    R --> C
    C --> D["M1 · Modify"]
    D --> E["C2 · Cancel a copy"]
    D --> F["C3 · Keep a separate copy"]
```

A failed predecessor can require a replacement record so the next call is still testable. Inspect the [group ledger](../examples/frontdesk/lab/restaurant/evaluation/integrated/chains.csv) for GPT repeats 2 and 5. Those two revised groups received replacement bookings at M2 and could never earn an uninterrupted pass.

| Five linked calls, no replacement | Before | After |
| --- | ---: | ---: |
| All calendars correct | 8/10 | 8/10 |
| All process checks passed | 0/10 | 4/10 |

Before failed every M2 process check. After passed M2 in GPT group 4 and Claude groups 1, 3 and 5. All four passed the other nodes too. L1 and H2 sit outside this path, which explains how the [overall score](../examples/frontdesk/lab/restaurant/evaluation/integrated/comparison.csv) could fall while four linked groups succeeded.

**One limitation affects a passing group.** The fixed M2 guest initially declines alternatives but can later ask “What times are available?” GPT After repeats 3 and 4 hit this inconsistency. I kept the original caller and grades, including group 4.

## Decision and cost

I kept the controls in the local lab and retained human review. Investigate the two missing A1 bookings and unsupported H2 promises first. A restaurant needs separate evidence of what the guest authorized, what the system executed and what the guest heard.

| [Metered usage](../examples/frontdesk/lab/restaurant/evaluation/integrated/usage.csv) | Responses | Estimated USD |
| --- | ---: | ---: |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | 652 | $0.59957490 |
| [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) | 545 | $1.43651800 |
| **This batch** | **1,197** | **$2.03609290** |

Before cost $1.03803265 and After $0.99806025. Dividing each total by strict passes gives $0.01038 and $0.01051. The seven follow-up responses cost $0.019149, already included.

The [project ledger](../examples/frontdesk/lab/restaurant/evaluation/integrated/costs.csv) reached **$12.61419220** across 1,578 scripted calls and 7,614 metered responses. One earlier authentication failure returned no usage. The [technical report](../examples/frontdesk/lab/restaurant/evaluation/integrated/README.md) gives the full replay instructions and model versions. These are repeated development cases. They do not measure live phone reliability.
