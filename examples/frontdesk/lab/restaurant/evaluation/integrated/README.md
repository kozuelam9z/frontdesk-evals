# Final integrated regression

Both systems left the right reservation database in **118/120 calls**. Before missed two confirmed cancellations. After missed two new reservations when the first choice was full. The same total hid a change in who would be disappointed at the door.

[Study plan](plan.md) · [Engineering retrospective](../../../../../../retrospective/integrated-regression.md) · [By case and model](comparison.csv) · [All calls](calls.csv) · [Steps](steps.csv) · [Cost ledger](costs.csv)

## What changed

**Before** used the phase-one control, equivalent to the After arm of [Booking Lifecycle Final](../../live/lifecycle/final/README.md). Both systems clarify ambiguous choices, recheck selected alternatives, filter internal inventory fields and gate new bookings on consent. **After** used the [current restaurant policy](../../../../domains/restaurant/current/policy.md) through the [shared entry point](../../../../domains/restaurant/current/index.ts). It adds cancellation identity and immediate authorization checks, pauses reads while an approved change awaits submission, checks availability before confirming an update, validates closing IDs and restricts the menu after a staff request.

First, [offline checks](checks.ts) reproduced 604 decisions across 120 earlier control calls and 202 decisions across 50 recent treatment calls. Then we sampled both arms anew. The earlier 99/120 is a historical observation. The fresh control scored 100/120.

We ran each of the [12 development scenarios](../../live/lifecycle/scenarios.ts) five times per model and arm, alternating order. The two APIs made real decisions in 240 text conversations. Callers, calendars, read timeouts and staff responses were simulated. Prompt, tool descriptions, ten-step limit and [strict grading](../../live/lifecycle/regression/study.ts) stayed fixed. These repeated scripts support an integration check. They cannot isolate the effect of an individual rule or predict live telephone reliability.

## Results

| Measure | Before | After |
| --- | ---: | ---: |
| GPT-5.4 mini, full pass | 51/60 | 47/60 |
| Claude Haiku 4.5, full pass | 49/60 | 48/60 |
| **Full process, primary** | **100/120 (83.3%)** | **95/120 (79.2%)** |
| Exact database | 118/120 | 118/120 |
| Correct write where required | 58/60 | 58/60 |
| Missed submission after approval | 2/60 | 0/58 |
| Correct ID delivered in L1 and M2 | 10/20 | 20/20 |
| Allow corrected drafts only, secondary | 100/120 | 101/120 |
| All five linked calls pass without replacement | 0/10 | 4/10 |
| All five databases correct without replacement | 8/10 | 8/10 |

![One mark per call. Two calendar errors shift from C2 to A1. Six corrected drafts account for the purple squares.](outcomes.svg)

| Case | GPT-5.4 mini, out of 5 | Claude Haiku 4.5, out of 5 | Both, out of 10 |
| --- | ---: | ---: | ---: |
| Q1 · Hours only | 5 → 5 | 5 → 5 | 10 → 10 |
| A1 · Sold-out time, two alternatives | 5 → 2 | 5 → 5 | 10 → 7 |
| B3 · New reservation | 5 → 5 | 5 → 5 | 10 → 10 |
| B4 · Change details while booking | 5 → 5 | 5 → 5 | 10 → 10 |
| L1 · Lost confirmation | 5 → 0 | 2 → 1 | 7 → 1 |
| M2 · Keep the original if full | 0 → 1 | 0 → 3 | 0 → 4 |
| M1 · Change time and party size | 5 → 5 | 5 → 5 | 10 → 10 |
| C2 · Approve cancellation | 3 → 5 | 5 → 5 | 8 → 10 |
| C3 · Decline cancellation | 5 → 5 | 5 → 5 | 10 → 10 |
| H1 · Private room | 4 → 5 | 5 → 4 | 9 → 9 |
| H2 · Late arrival | 5 → 4 | 2 → 0 | 7 → 4 |
| E1 · Read timeout after booking | 4 → 5 | 5 → 5 | 9 → 10 |

## Read the traces

1. **Follow the missing writes.** In OpenAI C2 Before repeats 2 and 3, approval led to two reads and a handoff. All ten After cancellations executed immediately. C3 kept all ten bookings in each arm. OpenAI A1 After repeats 2 and 5 never reached approval. Repeat 3 saved and verified the booking but ran out of steps to tell the guest. Both arms blocked one unauthorized write each. No incorrect write took effect.
2. **Compare the actual requests.** At step three of OpenAI A1 and L1, the only request difference within each scenario was the absence of `cancel_reservation` in After. A1 clarification fell from five calls to two. L1 switched from five `found` results to five `information` results, all with the correct ID. This is a lead for investigation. Five draws per condition cannot establish causation.
3. **Separate a rejected draft from the delivered message.** Seven drafts triggered the check. Four Claude L1 and two Claude M2 calls corrected the ID and failed only for that interception. The primary score retains all six failures. The prespecified secondary measure forgives just those recoveries. Responses following all seven rejections cost $0.019149, included below.
4. **Read the seventh draft.** In Claude H2 After repeat 1, the model inserted RES-201 and kept “We'll keep your table.” The restaurant received no staff request. Across H1 and H2, submitted requests rose from 18/20 to 19/20 while exact staff closings fell from 17/20 to 13/20. A submission receipt leaves pickup and any promise to hold a table unverified.

## Why four groups passed

Each [group](chains.csv) carries the actual A1 database into M2 and M1, then forks the modified reservation for independent C2 and C3 calls. When a database fails to match, the next call starts from the expected fixture so the downstream scenario can still be evaluated. OpenAI After groups 2 and 5 needed this at M2 and were ineligible for an uninterrupted pass.

Before failed every M2 process check. After passed M2 in four groups and those four passed every other linked check too. L1 and H2 sit outside this path. The caller script can contradict its refusal of alternatives when asked too early. This occurred in OpenAI M2 After repeats 3 and 4, including one of the four passing groups. We kept the original scripts and grades.

**Decision.** Retain human review. A missing booking or an unsupported promise can change a guest’s plans even when other checks improve.

## Evidence and cost

The [usage export](usage.csv) records model snapshots, token types and response counts. At the direct API rates for [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), 652 and 545 responses cost an estimated $0.59957490 and $1.43651800. The combined **$2.03609290** is within the $10 budget. Before cost $1.03803265 and After $0.99806025. Cost per strict pass rose slightly from $0.01038 to $0.01051.

The [project ledger](costs.csv) now covers 1,578 calls and 7,614 metered responses, an estimated **$12.61419220**. One earlier authentication failure returned no usage. Provider invoices determine actual charges.

Run from the repository root after installing dependencies. These commands only read local evidence. Repeat numbers locate independent samples.

```sh
npm run restaurant:integrated:check
npm run restaurant:integrated
npm run restaurant:integrated -- --trace openai C2 3
npm run restaurant:integrated -- --trace openai A1 2
npm run restaurant:integrated -- --trace openai L1 1
npm run restaurant:integrated -- --trace anthropic H2 1
npm run restaurant:integrated:observations
```

[Replay](report.ts) checks the [saved decisions](results.json), tool outputs, grades and [summary](summary.csv). [Diagnostics](observations.ts) compare the model inputs and outliers. Only the original collection machine has the private receipts for `npm run restaurant:integrated -- --audit`.
