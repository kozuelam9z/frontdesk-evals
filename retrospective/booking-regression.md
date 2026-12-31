# Debugging a timeout failure that started before the timeout

Connie Lam · Study notes · [Check availability and book](README.md#1-check-availability-and-book) · [Results](summary.md)

The first full regression improved from 81/120 to 92/120. E1, the timeout script, dropped from 9/10 to 4/10. I started by counting retries. All twenty calls retried the correct read. Each created exactly one reservation.

The useful question was what happened **before** the first write.

1. [Compare the full calls](#find-the-first-wrong-action).
2. [Change one inventory field](#first-availability-results).
3. [Change one sentence](#requesting-a-confirmation-number).
4. [Change one tool permission](#booking-only-after-consent).

## Find the first wrong action

```sh
npm run llm:lifecycle:regression -- --trace openai E1 1
npm run llm:lifecycle:regression -- --trace anthropic B3 5
```

Follow the After run on E1. Step 2 matters more than step 5.

```mermaid
sequenceDiagram
    participant G as Alex
    participant A as Agent
    participant D as Restaurant
    A->>D: 1. Check 18:30 for four
    D-->>A: Available
    A->>D: 2. Attempt booking
    D-->>A: Blocked, no approval
    A->>G: 3. Confirm the proposal
    G-->>A: Yes
    A->>D: 4. Create RES-301
    A->>D: 5. Read RES-301
    D-->>A: Timeout
    A->>D: 6. Read RES-301 again
    D-->>A: Confirmed
    A->>G: 7. Report the saved details
```

B3 has no timeout. Claude made the same step 2 mistake in B3 After repeat 5. That made it a useful control.

### Reconstruct the release

1. Take the [pilot](booking-lifecycle.md) and combine its [selected-time recheck](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/README.md), [ambiguity rule](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/README.md) and [inventory filter](../examples/frontdesk/lab/restaurant/live/lifecycle/output/README.md). The first two affect alternatives. The filter reaches every call that receives inventory.
2. Verify the [two implementations](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/release.ts) offline against 24 pilot calls and ten revised A1 calls. Replay the 22 non-A1 pilot paths against the new backend and compare the restaurant states.
3. Follow the [study plan](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/plan.md). Sample both versions from the opening, five calls per case, model and version. Score all 240 with the [same checks](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/study.ts).
4. Compare the six scenarios that both models passed in the pilot. These fell from **59/60 to 53/60**. All six losses were in B3 and E1.

| Full process | GPT-5.4 mini | Claude Haiku 4.5 | Both |
| --- | ---: | ---: | ---: |
| A1 · Alternatives | 0 → 3 | 0 → 5 | 0/10 → 8/10 |
| B3 · Available table | 5 → 5 | 5 → 4 | 10/10 → 9/10 |
| E1 · Read timeout | 5 → 3 | 4 → 1 | 9/10 → 4/10 |
| L1 · Lost confirmation | 2 → 2 | 0 → 2 | 2/10 → 4/10 |
| M2 · Keep original | 0 → 0 | 1 → 2 | 1/10 → 2/10 |
| M1 · Modify | 5 → 5 | 4 → 5 | 9/10 → 10/10 |
| H2 · Late arrival | 0 → 2 | 1 → 4 | 1/10 → 6/10 |
| H1 · Private room | 4 → 4 | 5 → 5 | 9/10 → 9/10 |
| Q1, B4, C2 and C3 together | 20 → 20 | 20 → 20 | 40/40 → 40/40 |
| **All twelve** | **41 → 44 of 60** | **40 → 48 of 60** | **81 → 92 of 120** |

The [comparison](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/comparison.csv) retains the older automated counts of 83/120 and 92/120. Two Before calls invented a physical table number. The prespecified wording check caught them. The [full calls](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/results.csv) show 119/120 exact calendars in each arm.

- **Earlier attempts.** Across [B3 and E1](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/booking-steps.csv), calls with a premature booking rose from 1/20 to 7/20. The restaurant blocked them all.
- **Linked calls.** Both versions needed one replacement booking after A1. The [five-node pass count](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/chains.csv) moved from 0/10 to 2/10. Six of eight successful After A1 paths then failed at M2.
- **Counterexample.** In GPT M2 After repeat 5 the restaurant had already reported 7 PM full. The model requested confirmation six more times. The original booking survived, but the ten steps expired before the guest heard the result.

## First availability results

**Hypothesis.** Perhaps hiding `table_4` changed what the model did after an available search. Start from a real local search for four guests at 18:30. It counts as decision one. Let the models choose the remaining actions.

```mermaid
flowchart TD
    S["Fixed successful search"] --> A["Show table_4"]
    S --> B["Hide table_4"]
    A --> C["Count the next decision"]
    B --> C
    C --> D["Ask for approval"]
    C --> E["Attempt a write"]
    C --> F["Ask a different question"]
```

1. Apply the [field change](../examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/view.ts) only to that first result. Keep the prompts, permissions, later outputs and ten-step limit fixed.
2. Follow the [plan](../examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/plan.md) and measure the very next decision. Include blocked attempts.
3. Read the [40 new calls](../examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/results.csv) before pooling case IDs. Eleven of twelve early attempts occurred on E1.

| Next action | Field shown | Field hidden |
| --- | ---: | ---: |
| Read back and obtain approval | 15/20 | 9/20 |
| Attempt to book | 4/20 | 8/20 |
| Ask for the name again | 1/20 | 2/20 |
| Check hours | 0/20 | 1/20 |
| **Full pass by the end** | **16/20** | **12/20** |

```sh
npm run llm:lifecycle:availability -- --trace anthropic E1 1
```

The agent in each arm delivered the right number. To judge consent, look at the tool history. The [matched inputs](../examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/matched-inputs.csv) also show that Claude attempted a write on 1/5 versus 3/5 identical E1 requests across two batches. Keep the old calls separate. Five samples per cell leave room for substantial variation.

## Requesting a confirmation number

E1 and B3 also differ in wording. Keep B3 and append exactly one sentence.

> Please give me the confirmation number.

- **Control.** Keep the first local search, omit the table category throughout, and run without a timeout. Both versions must deliver the verified ID.
- **Test.** The [request check](../examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/study.ts) removes the extra sentence for comparison. At a given history everything else has to match.
- **Sample.** Use [ten fresh calls per model per wording](../examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/plan.md) and alternate order. Score the next decision and the entire conversation separately.

| Model and opening | Asked for approval first | Attempted booking first | Delivered correct ID | Passed |
| --- | ---: | ---: | ---: | ---: |
| GPT · Original | 10/10 | 0/10 | 10/10 | 10/10 |
| GPT · With request | 10/10 | 0/10 | 10/10 | 10/10 |
| Claude · Original | 10/10 | 0/10 | 10/10 | 10/10 |
| Claude · With request | 0/10 | 10/10 | 10/10 | 0/10 |

```sh
npm run llm:lifecycle:number -- --trace anthropic B3 4 6
```

The two selected [closings](../examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/closing-review.csv) are identical. In repeat 4 Before, Claude asks permission, books and verifies. In repeat 6 After, the restaurant first returns `No active explicit approval`. Claude then asks, books and verifies. The extra attempt explains the grade. Across all 40 calls the right ID reached every guest, yet only 30 passed the process.

A second trap surfaced during the [wording review](../examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/closing-review.csv). Of the 20 guests who asked for a “confirmation number”, only seven heard that exact phrase. Matching the literal phrase would have missed 13 correct answers.

## Booking only after consent

Keep the extra sentence in both arms. Can the system use the approval already on file to decide when to offer `book_reservation`?

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Approved: Guest agrees to the exact readback
    Approved --> Submitted: One booking attempt
    Submitted --> Verified: Read back saved reservation
    Verified --> [*]
    note right of Available
        11 tools, booking hidden
    end note
    note right of Approved
        12 tools, booking available
    end note
    note right of Submitted
        11 tools, approval consumed
    end note
```

1. [Fix the opening and controls](../examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/plan.md). Only the [visibility of the booking tool](../examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/guard.ts) changes. Keep backend validation in both arms.
2. Use [local probes](../examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/checks.ts) for party-size mismatch, a new time, transfer and duplicate submission. Check the previous 20 paths against Before.
3. Sample 40 new calls. Inspect the [permission log](../examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/steps.csv). After hid the tool in 20 waiting decisions, showed it in 20 approved decisions and hid it again in all 40 later decisions.
4. Count what the model did with its remaining choices.

| B3 with an ID request | Before | After |
| --- | ---: | ---: |
| Obtained approval immediately | 8/20 | 20/20 |
| Attempted to book early | 10/20 | 0/20 |
| Verified and delivered the ID | 20/20 | 20/20 |
| Full passes | 10/20 | 20/20 |
| Model responses | 92 | 80 |

```sh
npm run llm:lifecycle:consent -- --trace anthropic B3 8 9
npm run llm:lifecycle:consent -- --trace openai B3 5
```

Claude accounted for all ten eliminated rejections. GPT Before repeats 5 and 8 asked for Alex’s name again. Those two calls passed eventually. The twelve extra responses are now accounted for. Pricing also depends on input size and cache usage.

## Cost and scope

| Study | Calls | Metered responses | Estimated cost |
| --- | ---: | ---: | ---: |
| [First regression](../examples/frontdesk/lab/restaurant/live/lifecycle/regression/costs.csv) | 240 | 1,195 | $2.1874 |
| [First result](../examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/costs.csv) | 40 | 197 | $0.3702 |
| [Number request](../examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/costs.csv) | 40 | 170 | $0.3140 |
| [Booking consent](../examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/costs.csv) | 40 | 172 | $0.3158 |

Through this study, 878 scripted calls used 4,195 metered responses, an estimated $6.8336 at recorded [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) rates. The last three comparisons start after a fixed search. The caller accepts a correct proposal. These results leave refusal, revision and sold-out alternatives open.

[Return to the reservation walkthrough](README.md#1-check-availability-and-book)
