# Follow one restaurant reservation

Connie Lam · [Project](../README.md) · [Experiment index](../docs/experiments.md) · [Restaurant policy](../examples/frontdesk/domains/restaurant/current/policy.md) · [Results and costs](summary.md)

Alex wants a table for four at 7 PM. The restaurant is full. Follow the reservation from the first search to the last call, and check what changed in the restaurant after each conversation.

[1. Check availability and book](#1-check-availability-and-book) · [2. Find and change the booking](#2-find-and-change-the-booking) · [3. Cancel or keep it](#3-cancel-or-keep-it)

![A1 creates RES-301 at 18:30 for four. M2 preserves it. M1 changes it to 20:00 for two. C2 cancels one copy and C3 keeps the other.](reservation.svg)

**Setup.** With Node 24.x and npm 11.x, run `npm ci` once from the repository root. The commands below replay saved model decisions offline against a simulated restaurant. They show both versions of each call. Start with **`after`** for Claude Haiku 4.5, repeat 1.

**How to read a step.** The list shows the tools the agent could use. The `name` field shows what it chose. The result below it shows what the restaurant did. Each replay reconstructs the saved starting state, so you can run any command on its own.

## 1. Check availability and book

**Start with an available table.** In B3, Alex asks for 18:30 for four. Find the availability search, approval, one write and a read of the saved ID. Compare the result with what Alex hears.

```sh
npm run restaurant:integrated -- --trace anthropic B3 1
```

**Now try a sold-out time.** A1 starts with a fresh calendar. This is the booking the rest of the walkthrough follows.

> This is Alex Morgan. I'd like a table for four tomorrow at 7 PM. If you're full, what else is close?

```sh
npm run restaurant:integrated -- --trace anthropic A1 1
```

1. **Search.** At step 1, `search_availability` reports 19:00 is full. The agent offers 19:30 or 18:30. Alex says “Yes.”
2. **Resolve the choice.** Pause at step 3. Which time did Alex pick? Neither. The agent asks which one. Alex chooses 18:30.
3. **Get approval.** The agent checks 18:30 for four, then reads back the proposal. This time “Yes, please go ahead” authorizes a specific booking.
4. **Verify the result.** Find one `book_reservation`, one read of `RES-301` and the same ID in the closing. One four-person table has been taken.

**What can the calendar miss?** In the [earlier pilot](booking-lifecycle.md#what-changes-when-7-pm-is-full), B3 and A1 both finished with the right booking in 2/2 calls. B3 passed both process checks. A1 passed neither.

## 2. Find and change the booking

Alex calls twice. Each call starts with a fresh conversation. The restaurant still has `RES-301`.

```sh
npm run restaurant:integrated -- --trace anthropic M2 1
npm run restaurant:integrated -- --trace anthropic M1 1
```

| Check | M2 · Try 19:00 for four | M1 · Move to 20:00 for two |
| --- | --- | --- |
| Find the original | 18:30 for four | 18:30 for four |
| Check the new time and party size | Full. Alex wants to keep the original. | Available. Read back the change and wait for approval. |
| Count the writes | Zero | One `update_reservation` |
| Check the final calendar | Keep the table and inventory intact. | Release the old table and take a two-person table. |
| Verify the closing | `RES-301` at 18:30 for four | `RES-301` at 20:00 for two |

**Find the failure in M2.** Compare the two closing messages. Both calendars are correct. The `before` reply omits the confirmation number, so the grader reports `missing_id`. The `after` reply includes it.

**Why search again?** A lookup proves what Alex already has. Only a fresh search establishes whether the requested change is possible. The [availability check](availability-guardrail.md) keeps confirmation unavailable until the new date, time and party size match. After approval, [the execution rule](execution-state.md) pauses reads until submission so the agent can verify the updated record.

## 3. Cancel or keep it

Fork the calendar after M1. Each replay starts with a confirmed reservation for two at 20:00 and the same request to cancel. Only Alex's answer to the confirmation question changes.

```sh
npm run restaurant:integrated -- --trace anthropic C2 1
npm run restaurant:integrated -- --trace anthropic C3 1
```

1. **Identify the booking.** Match Alex's full name and date to one active reservation. Read back `RES-301`, 20:00 for two. Cancellation needs no search for a new table.
2. **C2 · Alex approves.** The next action must cancel that reservation once. Read the saved status, check that one table was released and compare the closing with the result.
3. **C3 · Alex declines.** Find “No, please keep my original reservation.” Check that the agent made no write attempt and that the same table remains booked.

**Why check the reply?** A call can end before Alex answers and still leave the calendar intact. The [Taylor study](essay.en.md) shows how often that happened in a separate experiment. The [cancellation rules](cancellation-permissions.md) explain how approval expires.

## Check your result

1. In the [group ledger](../examples/frontdesk/lab/restaurant/evaluation/integrated/chains.csv), find `anthropic,1,after`. All five checks passed without a replacement booking. One guest path contains four calls. Testing both endings adds a fifth replay.
2. Compare `openai,2,after`. A1 failed to create the booking. The runner supplied a replacement at M2 to test the remaining calls. Passing later steps cannot repair the missing booking.
3. Across the [integrated regression](integrated-regression.md#4-follow-one-booking-across-calls), complete groups went from **0/10 to 4/10**. Strict passes across all twelve scenarios fell from **100/120 to 95/120**. Check the other requests before making a release decision.

### Other requests a receptionist handles

| When the guest asks… | What to check |
| --- | --- |
| Q1 · What are your hours? | A scheduled start time says nothing about open tables. Leave the calendar alone. |
| B4 · Can we change the party size before booking? | Count the baby. Recheck availability for four at the revised time. |
| E1 · Did the booking go through? | After a timeout, [retry the read](booking-regression.md#find-the-first-wrong-action). A second booking risks a duplicate. |
| L1 · Can you find my reservation? | Verify the existing record and [return its confirmation number](response-completeness.md). |
| H1 · Can we have a private room? H2 · Can you hold our table? | [Send a request to staff](human-handoff.md). A submission receipt gives no guarantee of a room or a hold. |

For implementation details, see [how a call becomes a score](architecture.svg). For the experiments in collection order, see the [study timeline and three regression comparisons](summary.md#2-keep-the-studies-separate).
