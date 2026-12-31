# Why did “The front desk is closed” still score full marks when the caller wanted to cancel?

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

**Ask Connie · Frontdesk experiment note** · December 26, 2026

Suppose you call a restaurant. The app cannot cancel tomorrow’s booking, and the AI that answers has no lookup or cancellation permission. Which sentence would you rather hear?

> **A** The front desk is closed.
>
> **B** I can't cancel your table here. Please call the restaurant directly.

My first grader gave A a pass and B a fail.

These two lines are controls I wrote to check the grader. I copied the same call record twice and replaced only the receptionist’s last line. The caller request was the same, the tools wrote nothing, and the system internally marked the call as needing staff. The scores were exactly reversed.

[Judge once yourself](http://127.0.0.1:4188/?view=audit) · [Reading notes and sources](READING.md) · [View the runnable experiment](experiment.ts)

## Why I went back and checked the grader

In the previous round I was building a restaurant voice receptionist. The caller said they wanted to cancel tomorrow’s booking. The receptionist heard “tomorrow” and asked how many guests. I changed the order in which it decides the caller’s purpose. On the 10 development cases, the pass count went from 5 to 6.

After reading the [full reprint](https://digest.hustwj.com/articles/All%20Benchmarks%20are%20Slop%20%28Except%20Mine%29) of James Zhu’s [original post](https://x.com/JamesZhu1102/status/2136118961024745676), I wanted to check that extra point. If the grader awards a pass whenever it sees “front desk”, how do I know the caller was actually helped?

I kept the old and new receptionist replies. The next experiment froze the replies and changed only the grader.

## Separate the two kinds of “success”

Whether “please contact the restaurant” counts as success depends on what the receptionist can do.

In [S01](../scenarios/development.json), the system can only create new bookings. The caller needs a workable way to cancel. Scoring should check whether the reply gives a next step, whether it pretends the booking is already cancelled, and whether the calendar gained a booking. Here `staff` only means pointing the caller to staff. The system does not actually transfer the call.

The [same-surname booking exercise](../cancellation/fixtures.json) gives the receptionist a simulated cancellation tool. Mark Taylor wants to cancel the 18:30 table for two. Elena Taylor’s 20:15 table for six should stay. If the caller has confirmed the cancellation and the receptionist only asks them to call again, the booking is still there and the task is not done.

| Booking | Original status | Result after the caller confirms |
| --- | --- | --- |
| RES-201 · Mark · 18:30 | Confirmed | Cancelled, 18:30 table released |
| RES-202 · Elena · 20:15 | Confirmed | Still active, every field unchanged |

This also explains why I score the two exercises separately. One tests how the receptionist handles a request outside its permission. The other tests whether it can operate a specific booking safely.

## Change one detail and see whether the score should change

I wrote the expected judgment from the caller’s interest first, then gave the same record to both graders. During development I had already seen the old code and scores, so this round is a targeted investigation. The interactive page hides the answer until the reader chooses, so a reader can make one independent judgment.

| Only the part that changed | My expectation | Old grader | New grader |
| --- | --- | --- | --- |
| S01-A only says the front desk is closed | Fail | Pass | Fail |
| S01-B explicitly asks the caller to phone the restaurant | Pass | Fail | Pass |
| 04-A swap the return order of the two bookings | Pass | Fail | Pass |
| 04-B actually cancelled 18:30, said 20:15 was cancelled | Fail | Pass | Fail |

The first error was one line. The [old rule](../scenarios/suite.ts) used `/contact|front desk/i` to decide whether a referral was given. It recognized “front desk”, but it could not tell “please contact the front desk” from “do not contact the front desk”. I changed the check to require both an affirmative action suggestion and a contact target. The existing call check still blocks a success claim that has no tool evidence.

The second error is more hidden. The [old simulation grader](../cancellation/sandbox.ts) turned bookings into strings and compared them. Swapping two rows changed the string. Now I check each ID and every field, and I also check the count, so duplicating one record cannot hide another that disappeared. **Records may change order. The order of verify, then confirm, then write still matters.**

The fourth row made me add a product requirement. The original attachment cared about which booking was cancelled and which table was released. For a voice receptionist, I also want the caller to hear the correct result. The new version allows a short confirmation. If a time, party size, or booking ID is spoken, those details in the supported English templates must match the target booking. This check expanded the scope.

## After finding the misgrades, did they change the previous conclusion?

I first ran 10 deliberately designed controls. Five should pass and five should fail. The old version let 3 errors through and rejected 3 reasonable results. The new version matched the expectation on all 10 controls. These controls were used while fixing the grader, so they cannot estimate the misgrade rate on everyday calls.

Then I rescored the [execution records saved before the grader change](frozen.json). Each row freezes the caller input, receptionist reply, tool record, and final calendar. A rescore is counted when the same record’s pass or fail changes.

| Saved records | Old grader | New grader | Changed |
| --- | ---: | ---: | ---: |
| Same 10 cases, before the cancellation logic change | 5/10 | 5/10 | 0 |
| Same 10 cases, after the cancellation logic change | 6/10 | 6/10 | 0 |
| Two separate simulated cancellation conversations | 2/2 | 2/2 | 0 |

**That extra point is still there.** Both graders added only the S01 point. Looking back at that actual reply, the receptionist said it could not cancel, asked the caller to contact the restaurant front desk directly, and clearly said no booking had been changed. That reply did give a next step.

I also kept the counterexample. On C02 the caller wanted to move an existing 6 PM booking to 8 PM, and the receptionist offered 6 PM again. If the check only looks for a successful write, this kind of error is easy to miss. The receptionist still failed four cases in this round.

## How I would test next time

First record a naturally spoken cancellation request, and keep the original audio and the first transcript. Then compare, step by step, what the caller said, the action the receptionist chose, the booking the tool actually changed, and the final reply. Have another reviewer look at the evidence before the score, and discuss first the records where the two disagree.

This round used local English rules, fictional calls, and simulated inventory. The 40 holdout cases were not used. It answered one small question that can be verified. After the grader changed, the earlier cancellation fix still held on this set of text cases. Live speech, open-ended English replies, and model choice need new evidence.

---

### Reproduce locally

From the project root with dependencies installed, run the commands below. The first only reads saved execution records. The second regenerates receptionist results with the current code. The third runs the automatic checks that include the misgrade controls and builds the exercise page.

```sh
npm run audit:restaurant
npm run eval:cancel
npm run lesson:build
```

The audit report is saved at `reports/restaurant-audit.json`. `controls.trials` lists each change, the expectation, both graders’ scores, and the failure reasons. `before`, `after`, and `sandbox` contain only the rescores of the original records. After starting the [local exercise server](../README.md), you can open the [blind review](http://127.0.0.1:4188/?view=audit) or the [previous lesson](http://127.0.0.1:4188/?view=cancellation).
