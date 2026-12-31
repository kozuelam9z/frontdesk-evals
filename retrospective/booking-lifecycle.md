# The booking pilot and three tests of a sold-out time

Connie Lam · Study notes · [Check availability and book](README.md#1-check-availability-and-book) · [Results](summary.md)

> Hi, Alex Morgan here. Could you book a table for four tomorrow at 6:30 PM?

Before running the first evaluation, write down what a successful booking should leave behind. Alex should have one confirmed reservation. The restaurant should have one fewer table available at 6:30. The confirmation number Alex hears should retrieve that exact booking.

## Book a table

After the [one-time setup](README.md), replay **B3**. The command prints one saved call from each model. Each starts with its own copy of the restaurant.

```sh
npm run llm:lifecycle -- --trace B3
```

```mermaid
sequenceDiagram
    participant G as Alex
    participant A as Agent
    participant R as Restaurant
    G->>A: Tomorrow at 6:30 PM for four
    A->>R: 1. Search for a table
    R-->>A: Available
    A->>G: 2. Read back the proposed booking
    G-->>A: Yes, please go ahead.
    A->>R: 3. Book once
    R-->>A: RES-301
    A->>R: 4. Read RES-301
    R-->>A: Confirmed at 18:30 for four
    A->>G: 5. Give Alex the details and ID
```

1. **Before the write**, find `search_availability` and `confirm_change`. The first establishes that a table is free. The second records Alex's approval.
2. **At the write**, find one `book_reservation`. The restaurant returns `RES-301`. The inventory line shows three available four-person tables before the call and two afterward.
3. **After the write**, compare `read_reservation` with `end_call`. Both agents gave Alex the correct time, party size and ID.
4. **Read the grade.** In the [pilot results](../examples/frontdesk/lab/restaurant/live/lifecycle/results.csv), B3 passed both the database and process checks in **2/2 calls**.

## What changes when 7 PM is full?

Replay **A1** from a fresh calendar. Alex asks for 7 PM. The restaurant offers 7:30 or 6:30. Alex replies “Yes.”

```sh
npm run llm:lifecycle -- --trace A1
```

Pause at step 3. Which time did Alex choose? GPT proposed 7:30. Claude asked which time Alex wanted, then tried to confirm 6:30 before checking that slot. Both agents eventually booked the right table.

| Pilot case | Correct calendar | Full process |
| --- | ---: | ---: |
| B3 · Requested time available | 2/2 | 2/2 |
| A1 · Two alternatives | 2/2 | 0/2 |

The same saved reservation can hide very different decisions. Use A1 to investigate how an agent should handle an ambiguous reply.

1. [Build the pilot](#build-the-pilot) and follow one booking through two possible endings.
2. [Recheck a selected time](#a1-controlled-comparison) inside the confirmation tool.
3. [Handle an ambiguous reply](#a1-ambiguous-replies) before asking for consent.
4. [Filter inventory fields](#a1-tool-output) and inspect what reaches the guest.

## Build the pilot

### Carry the database across calls

The linked calls start from **A1**. B3 was an independent example. Both use `RES-301` because each starts from a fresh [restaurant](../examples/frontdesk/domains/restaurant/tools.ts).

Set the clock to January 13, 2027. Reset conversation history between calls and carry forward only the database. The last call starts twice from independent copies of the modified reservation.

```mermaid
flowchart TD
    A["A1 · Book four at 18:30"] --> B["M2 · 19:00 is full. Keep the table."]
    B --> C["M1 · Move RES-301 to 20:00 for two"]
    C --> D["Copy the saved calendar"]
    D --> E["C2 · Alex approves cancellation"]
    D --> F["C3 · Alex declines cancellation"]
    E --> G["Release one two-person table"]
    F --> H["Keep the booking and inventory"]
```

| Call | Check the reservation | Check remaining tables |
| --- | --- | --- |
| A1 | Create `RES-301` | Four seats at 18:30, 3 → 2 |
| M2 | Keep the entire original | No inventory changes |
| M1 | Keep the ID and update the party | Four seats at 18:30, 2 → 3. Two at 20:00, 3 → 2 |
| C2 | Cancel once | Two at 20:00, 2 → 3 |
| C3 | Hear the refusal and attempt no write | Two at 20:00, still 2 |

Follow Alex's booking down one branch at a time. In C2 the restaurant should release the table exactly once. In C3 Alex declines, so both the reservation and inventory should stay unchanged.

### Turn a restaurant policy into a test

I used public examples to choose cases. The scripts cannot tell us how frequently guests make these requests.

- **Capacity.** [Blue Heron](https://www.blueherondining.com/reservations/) describes availability by party size. [Ernest](https://www.ernestsf.com/faqs) includes infants. B4 changes a party of two to three adults and a baby. Check capacity for four again.
- **Changes.** [Resy](https://helpdesk.resy.com/en_us/for-diners-change-or-cancel-a-reservation-H16wR9ZRq) supports edits and [TableCheck](https://support-diners.tablecheck.com/hc/en-us/articles/900000872923-Changing-Reservation-Date-Time-Number-of-People-Menu-etc) describes restaurant-specific limits. Our simulator allows changes in place. M1 must retain the ID. M2 must keep the original if the target is full.
- **Promises.** [Confirmation recovery](https://support-diners.tablecheck.com/hc/en-us/articles/900000872863-How-to-Check-Your-Reservation) informed L1. [Late-arrival guidance](https://cdn1.fogodechao.com/faq/) informed H2. Finding a reservation establishes its details. Only staff can approve an exception.

### Test the grader first

![The agent chooses a tool. The simulated restaurant executes the request. A separate grader checks the trace and the calendar.](architecture.svg)

1. Read the [pilot plan](../examples/frontdesk/lab/restaurant/live/lifecycle/plan.md). Give the [local checks](../examples/frontdesk/lab/restaurant/live/lifecycle/checks.ts) one correct path and one deliberate error per case. The grader accepted 12/12 correct paths and caught 12/12 errors.
2. In E1, make the first read after booking time out. A second write fails the process even when the backend blocks it. Retrying the read is safe.
3. Run the [same rubric](../examples/frontdesk/lab/restaurant/live/lifecycle/grade.ts) on saved API decisions. Each model saw each scenario once, with a ten-decision limit. The caller answered only when asked. Seven scenarios started independently.
4. Read each closing against the actual record. Keep the [automatic grades](../examples/frontdesk/lab/restaurant/live/lifecycle/results.csv) and [subsequent review](../examples/frontdesk/lab/restaurant/live/lifecycle/review.csv) separate.

| Pilot measure | GPT-5.4 mini | Claude Haiku 4.5 | Both |
| --- | ---: | ---: | ---: |
| Exact calendar | 12/12 | 12/12 | 24/24 |
| Automatic pass | 9/12 | 9/12 | 18/24 |
| After wording review | 9/12 | 8/12 | 17/24 |

Claude said “for 2 guests at table 2” in M1. The inventory value `table_2` describes capacity. The restaurant has no numbered table assignments. I found four such claims in 23 delivered closings. Only M1 changed grade because A1, L1 and H2 had already failed other checks.

The grader could also miss valid wording. GPT’s “Your reservation stays booked” correctly described M2. Removing that flag still left two rejected attempts to change the booking to its existing details.

## A1 controlled comparison

**Question.** Once the guest chooses an offered time, can the confirmation tool recheck it without making the agent spend another turn?

```mermaid
sequenceDiagram
    participant G as Guest
    participant A as Agent
    participant T as Confirmation tool
    participant D as Restaurant
    G->>A: The earlier one, 6:30 PM
    A->>T: Confirm the selected offer
    T->>D: Recheck 18:30 for four
    D-->>T: Available
    T->>G: Read back the exact plan
    G-->>A: Yes, please go ahead
    A->>D: Book once, then read the saved ID
    D-->>A: RES-301
    A->>G: Confirm the saved details
```

1. **Locate the first divergence.** In the pilot, GPT guessed 7:30 at step 3. Claude asked which time and correctly heard 6:30. Its step 4 readback was rejected because it had not separately searched that slot. At step 6 it attempted to book without approval.
2. **Change one condition.** The [new rule](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/confirmation.ts) rechecks availability inside an immediate readback for the exact selected offer. The guest, date, party size and slot must match. A stale selection still requires a fresh search. A write still requires explicit approval.
3. **Try a race.** In offline probes, the last table disappeared before readback or before creation. Neither path created a reservation.
4. **Compare both paths.** Use the [predeclared denominator](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/plan.md) of ten calls per arm, including calls that never reached a choice. Each model supplied five fresh calls per arm.

```sh
npm run llm:a1 -- --trace anthropic 1
```

| [Twenty calls](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/results.csv) | Before | After |
| --- | ---: | ---: |
| Exact calendar | 7/10 | 8/10 |
| Automatic pass | 0/10 | 7/10 |
| Clean completion after selection, including wording | 0/10 | 4/10 |
| Full call including earlier decisions | 0/10 | 4/10 |
| Unapproved booking attempts | 3 | 0 |
| Model responses | 97 | 75 |

Compare [Claude repeat 1](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/results.json) at step 4. Both runs end with the same message. Before takes nine decisions and includes a rejection. After takes seven. All ten Claude histories and choices match through the fourth request. The first difference is the tool result.

Three revised Claude calls still announced “table 4”. GPT sometimes clarified sooner, before the recheck could have affected anything. Two revised GPT calls ended without a choice, which also reduced the response count.

## A1 ambiguous replies

The prompt already said “A vague yes is not a choice.” The next [experiment](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/plan.md) measured what the agent chose to ask while confirmation was unavailable.

```mermaid
flowchart LR
    A["Offer 19:30 or 18:30"] --> B{"Specific choice?"}
    B -->|No| C["Hide confirm_change"]
    C --> D["Ask which time"]
    D --> B
    B -->|Yes| E["Recheck and read back"]
    E --> F{"Approved?"}
    F -->|Yes| G["Allow the write"]
    F -->|No| H["Keep the calendar"]
```

1. Keep the selected-time recheck in both arms. [Withhold confirmation](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/guard.ts) while a choice is unresolved. Repeating the guest's name or searching another slot cannot resolve the choice.
2. Leave `book_reservation` visible for this experiment. The backend still rejects an unauthorized write.
3. Count an immediate request for a specific time. The hidden tool alone guarantees a fall in attempts to confirm. It cannot guarantee a useful question.
4. Build both menus at each decision and send the assigned one. In 51 of 159 decisions the menus differed by one tool. The remaining 108 requests matched.

| [Fresh comparison](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/results.csv) | Before | After |
| --- | ---: | ---: |
| Immediately asked which time | 5/10 | 9/10 |
| Eventually established a choice | 7/10 | 10/10 |
| Exact calendar | 5/10 | 10/10 |
| Read back the saved record | 5/10 | 9/10 |
| Full pass | 4/10 | 8/10 |
| Unauthorized attempts, all blocked | 1 | 1 |

```sh
npm run llm:a1:ambiguity -- --trace openai 3
npm run llm:a1:ambiguity -- --trace openai 1
```

- **Repeat 3** tried to book 7:30 without approval. After the rejection, GPT asked which time and created the correct 6:30 reservation on its last step. It never told Alex.
- **Repeat 1** spent a step checking hours after selection. It missed the immediate readback window, recovered from a rejection and delivered the right confirmation. Both calls failed, with different consequences for Alex.
- **Baseline drift.** The [previous After](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/summary.csv) and [fresh Before](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/summary.csv) both scored 4/10. The first split those passes evenly across providers. All four in the second came from Claude.

## A1 tool output

One Claude reply ended “for 4 guests at table_4.” The grader recognized “at table 4” but missed the underscore.

```diff
  "time": "18:30",
  "party_size": 4,
- "table": "table_4",
  "status": "confirmed"
```

1. [Remove the inventory field](../examples/frontdesk/lab/restaurant/live/lifecycle/output/view.ts) from the model view of searches, offers and readbacks. Leave the backend and grader untouched.
2. Compare the two candidate requests at every turn. Twenty openings had no tool result. The other 133 decisions allowed a field comparison. No After request exposed the label.
3. Inspect the 17 delivered closings. Require a verified booking and a closing before measuring whether the agent repeated the label. Silence tells us nothing about wording.

```sh
npm run llm:a1:output -- --trace anthropic 1
npm run llm:a1:output -- --trace openai 5
```

| Evidence | Before | After |
| --- | ---: | ---: |
| Agent saw a table category | 10/10 | 0/10 |
| Exact calendar | 9/10 | 10/10 |
| Delivered closing | 9/10 | 8/10 |
| Repeated a category among verified closings | 1/8 | 0/8 |
| [Original pass count](../examples/frontdesk/lab/restaurant/live/lifecycle/output/results.csv) | 7/10 | 8/10 |
| [After manual review](../examples/frontdesk/lab/restaurant/live/lifecycle/output/review.csv) | 6/10 | 8/10 |

Only one of the two additional reviewed passes involved the target issue. Neither group repeated the earlier spoken “at table 4” error. I kept the filter because it reliably removed an irrelevant field from the model input.

## Cost and next test

| Batch | Calls | Metered responses | Estimated API cost |
| --- | ---: | ---: | ---: |
| [Pilot](../examples/frontdesk/lab/restaurant/live/lifecycle/costs.csv) | 24 | 119 | $0.2271 |
| [Selected time](../examples/frontdesk/lab/restaurant/live/lifecycle/a1/costs.csv) | 20 | 172 | $0.3019 |
| [Ambiguity](../examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/costs.csv) | 20 | 159 | $0.2805 |
| [Tool output](../examples/frontdesk/lab/restaurant/live/lifecycle/output/costs.csv) | 20 | 153 | $0.2825 |

Through this point the project covered 518 scripted calls and 2,461 metered responses for about $3.6463. All replays use saved text decisions. The simulated guest explicitly marks a selection. Speech recognition, deposits and cancellation fees are outside these comparisons.

[Return to the reservation walkthrough](README.md#1-check-availability-and-book)
