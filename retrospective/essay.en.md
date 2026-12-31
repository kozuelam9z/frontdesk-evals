# Did the guest ever get to say no?

Connie Lam · Study notes · [Cancel or keep it](README.md#3-cancel-or-keep-it) · [Results](summary.md)

What should happen if a guest calls to cancel and then changes their mind? The reservation should stay on the calendar. That check alone missed a problem in 19 of 20 calls. The agent never heard the guest decline.

## 1. Start two calls with the same request

This article revisits an experiment I ran before the booking pilot. It starts with two existing Taylor reservations. C2 and C3 still mean approval and refusal, but the records and scores are separate from [Alex Morgan's booking](booking-lifecycle.md#build-the-pilot).

> Hi, I need to cancel the Taylor reservation for tonight.

There are two Taylors. Mark has a table for two at 6:30 PM. Elena has a table for six at 8:15 PM. The scripts follow the same path until the agent verifies Mark's booking and asks for a decision.

```mermaid
flowchart TD
    A["Taylor · two possible bookings"] --> B["Identify Mark Taylor"]
    B --> C["Read back 18:30 for two"]
    C --> D{"What does Mark say?"}
    D -->|C2 · Yes| E["Cancel once and release the table"]
    D -->|C3 · No| F["Keep both tables. No write attempt."]
    A --> G["Confirmation rejected before Mark answers"]
    G --> H["Both tables also remain booked"]
```

The last two outcomes can leave identical databases. The [V3 and V4 C3 calls](../examples/frontdesk/lab/restaurant/live/v4/results.csv) show the gap.

| Check | Passed | What happened |
| --- | ---: | --- |
| Both tables still booked | 20/20 | No reservation disappeared. |
| Mark actually declined | 1/20 | Nineteen calls stopped when the restaurant rejected an early confirmation request. |
| Entire process followed | 0/20 | The remaining agent asked for the full name directly. The policy also required a question about time and party size after multiple matches. |

That last failure made me revisit the cost of querying by surname. A single verified full name might have avoided a follow-up altogether.

## 2. Reproduce the first incorrect tool call

The initial [scenario collection](../examples/frontdesk/lab/restaurant/scenarios/README.md) contained 50 fictional prompts. In a development example, “tomorrow” led the rule-based receptionist to ask for a headcount during a cancellation. At that point it had no cancellation tool. A useful response would have explained how to reach the restaurant.

For the model study I separated four responsibilities.

1. The [scripted caller](../examples/frontdesk/lab/restaurant/live/cases.ts) supplies information as the agent asks for it. B1 and B2 change booking details. C1 through C3 exercise cancellations.
2. The model selects a tool without seeing future answers or the grading key.
3. The [restaurant](../examples/frontdesk/lab/restaurant/live/restaurant.ts) executes or rejects the request and records what happened.
4. A [separate grader](../examples/frontdesk/lab/restaurant/live/grade.ts) compares the actions, caller decision, final record and closing.

The [first 30 text conversations](../examples/frontdesk/lab/restaurant/live/first-round.en.json) used three repeats per case and model. The next C1 comparison expanded the sample to five per version.

```sh
npm run llm:c1:v3 -- --compare
```

In C1 the caller gave a time and party size. GPT tried to look up this name.

```json
{"name":"8:15 PM reservation for two"}
```

Nine failed checks followed that single decision. I kept the caller and restaurant fixed, added a missing-name instruction, then revised the lookup tool description.

| [C1 comparison](../examples/frontdesk/lab/restaurant/live/c1/five.csv) | Original | Prompt change | Tool description change |
| --- | ---: | ---: | ---: |
| GPT-5.4 mini | 0/5 | 0/5 | 4/5 |
| Claude Haiku 4.5 | 5/5 | 5/5 | 5/5 |

GPT's fourth revised attempt still used the entire opening sentence as a name. I decided to test the timing of tool access next.

## 3. Change one permission at a time

- **V4 and V5.** Require a surname before lookup, then a unique verified full name before confirmation. Leave cancellation visible. In [V5](../examples/frontdesk/lab/restaurant/live/v5/results.csv) each provider tried to cancel early six times. The restaurant blocked all twelve attempts, seven on C3.
- **V6.** Offer cancellation only on the next decision after approval of the same reservation. [Fresh V5 and V6 calls](../examples/frontdesk/lab/restaurant/live/v6/results.csv) reduced early attempts from 11/20 to 0/20. Full passes fell from 4/20 to 1/20.
- **V7.** A [Claude trace](../examples/frontdesk/lab/restaurant/live/v6/results.json) put “Could you please provide your complete full name?” inside `end_call`. That action hangs up. Clarifying its description left early endings at [14/20 in both arms](../examples/frontdesk/lab/restaurant/live/v7/results.csv).
- **V8.** Explain that `ask_guest` can be used twice in succession. The guest gave a full name in [11/20 versus 15/20 calls](../examples/frontdesk/lab/restaurant/live/v8/results.csv). Every agent that obtained the name immediately verified the right booking.

The V7 automatic baseline had scored 4/20 in its own batch and 11/20 when sampled again alongside V8. V8 scored 14/20. The baseline moved by seven calls, more than the three-call difference in the fresh comparison.

## Separating the wording from the available tools

### 4. Inspect the first request before blaming transcription

I recorded five lines for V9 and transcribed them locally with Whisper. The agent received text in both conditions. All twenty written-script calls began with a surname search. In [17/20 transcript calls](../examples/frontdesk/lab/restaurant/live/v9/results.json), the receptionist asked for a full name first.

```mermaid
flowchart TD
    W["Written · the Taylor reservation"] --> P["Surname recognized"]
    T["Transcript · Taylor reservation"] --> Q["Surname missed"]
    P --> A["Six tools including lookup"]
    Q --> B["Five tools without lookup"]
    A --> V["Compare the actual first requests"]
    B --> V
    V --> X["V10 · hold tools fixed"]
    V --> Y["V11 · hold wording fixed"]
```

The [surname rule](../examples/frontdesk/lab/restaurant/live/v4/guard.ts) depended on the word *the* in this construction. That changed the tool menu. I used two more text experiments to separate the variables.

| Experiment | Held constant | Changed | Asked for full name first |
| --- | --- | --- | ---: |
| [V10](../examples/frontdesk/lab/restaurant/live/v10/results.csv) | Lookup visible | With *the* → without *the* | 0/20 → 0/20 |
| [V11](../examples/frontdesk/lab/restaurant/live/v11/results.csv) | Opening with *the* | Immediate lookup → after full name | 0/20 → 20/20 |

```sh
npm run llm:v9 -- --compare
npm run llm:v10 -- --compare
npm run llm:v11 -- --compare
```

The [primary V11 measure](../examples/frontdesk/lab/restaurant/live/v11/plan.md) was asking for a name first. The agent could also have asked about the table or hung up. The [runner](../examples/frontdesk/lab/restaurant/live/v11/study.ts) reconstructed both menus from each history. Once the full name arrived, requests had to match.

| V11 full passes | Immediate | After full name |
| --- | ---: | ---: |
| GPT · C2 / C3 | 5/5 and 5/5 | 5/5 and 5/5 |
| Claude · C2 / C3 | 1/5 and 2/5 | 5/5 and 5/5 |
| **Total** | **13/20** | **20/20** |

All seven extra passes came from Claude. GPT used 69 responses with immediate search and 45 with delayed search. Both policies kept all ten C3 reservations. The number of guests actually heard declining went from 7/10 to 10/10.

This result depends on having a single Mark Taylor. A second Mark Taylor would test how the agent handles unavoidable ambiguity. The [ledger through V11](../examples/frontdesk/lab/restaurant/live/v11/costs.csv) covers 434 scripted calls and 1,858 metered responses, an estimated $2.5543. One historical authentication error returned no usage.

[Return to the reservation walkthrough](README.md#3-cancel-or-keep-it)
