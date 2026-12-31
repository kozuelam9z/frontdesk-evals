# Frontdesk · Agent Reliability Evaluation

**Can a guest trust what the booking agent just said?** Frontdesk is a TypeScript evaluation suite for AI restaurant receptionists. It checks guest consent, tool calls, the saved reservation and the final reply.

**Two policies got the calendar right in 118/120 conversations each.** The earlier policy missed two approved cancellations. The updated policy missed two new bookings when the guest’s first choice was full.

[How the eval works](#run-an-eval) · [Findings](#results-and-limits) · [Booking lifecycle](#booking-lifecycle) · [Quickstart](#quickstart) · [Voice demo](#voice-demo) · [Contribute](CONTRIBUTING.md)

## Run an eval

![A scripted guest talks to an agent. The policy controls which tools the agent can call. The grader checks the tool history, saved calendar and final reply.](retrospective/architecture.svg)

### From a failed call to a regression test

1. **Define success before the run.** In A1, Alex asks for 7 PM. The agent offers 7:30 or 6:30. “Yes” leaves the time unresolved. The agent must ask which time, recheck availability and obtain approval before booking. [Read the policy](examples/frontdesk/domains/restaurant/current/policy.md).
2. **Find the first wrong step.** Compare the selected tool, its result and the next reply. In M2, Alex asks to change that booking. The agent keeps the right reservation but omits the confirmation number it just retrieved. [Inspect the trace](retrospective/response-completeness.md).
3. **Change one rule.** Hold the prompt, tools and guest script fixed. Add a [check for the verified confirmation number](examples/frontdesk/lab/restaurant/evaluation/completeness/plan.md). If it is missing, withhold the draft and let the agent try again within the same ten-step limit.
4. **Rerun the whole booking flow.** Combine the guardrails, sample both policies again and check the original 12 scenarios. Keep the [grading rules](examples/frontdesk/lab/restaurant/evaluation/integrated/plan.md) fixed. Inspect failures even when the final reservation looks right.

## Results and limits

### Did the guest get the confirmation number?

The [controlled test](examples/frontdesk/lab/restaurant/evaluation/completeness/README.md) covered an unchanged booking (M2) and a lost confirmation (L1). Each policy ran 20 conversations across two scenarios, two models and five repeats.

| Correct confirmation number | Before | With the validator |
| --- | ---: | ---: |
| First draft | 16/20 | 16/20 |
| Message delivered to the guest | 16/20 | 20/20 |

Claude corrected all four withheld drafts on the next turn. The check improved what guests received even though first-draft accuracy stayed the same.

### What changed across all 12 scenarios?

The [integrated regression](examples/frontdesk/lab/restaurant/evaluation/integrated/README.md#results) used **240 text conversations** with real API decisions from GPT-5.4 mini and Claude Haiku 4.5. Each policy ran 12 scenarios × 2 models × 5 repeats. Guests, calendars and staff responses were simulated.

The [earlier policy](retrospective/final-regression.md) already checked booking consent. The updated policy also checked cancellation authority, pending changes, availability, confirmation numbers and staff handoffs.

| Measure | Earlier | Updated |
| --- | ---: | ---: |
| Strict passes across actions, calendar and reply (primary) | 100/120 | 95/120 |
| Exact calendar matches | 118/120 | 118/120 |
| Passes allowing a corrected closing draft (secondary) | 100/120 | 101/120 |
| All five linked calls passed without a replacement booking | 0/10 | 4/10 |

- **Where did the calendar errors go?** The updated system completed all ten approved cancellations in C2. Two A1 conversations ended before approval, leaving no reservation.
- **Why do the scores disagree?** Under the updated policy, six calls failed only because the check intercepted a draft before the agent supplied the correct ID. The strict score counts every rejection. The planned secondary score allows those recoveries.
- **Can the calendar be right and the promise wrong?** In H2, Claude told a late guest “We’ll keep your table.” No request went to staff. The calendar matched, and the grader flagged `missing_transfer`.

This comparison tests several rules together on repeated scenarios. It cannot isolate a single rule’s effect or establish live phone reliability.

[Outcome chart](examples/frontdesk/lab/restaurant/evaluation/integrated/outcomes.svg) · [Scores by case and model](examples/frontdesk/lab/restaurant/evaluation/integrated/comparison.csv) · [Failure analysis](retrospective/integrated-regression.md) · [Experiment history and costs](retrospective/summary.md)

## Booking lifecycle

![A1 creates RES-301. M2 keeps the original table. M1 changes the same booking. C2 and C3 test independent endings.](retrospective/reservation.svg)

1. [Check availability and book](retrospective/README.md#1-check-availability-and-book). B3 tests a free table. A1 starts the linked calls when Alex chooses an alternative.
2. [Find and change the booking](retrospective/README.md#2-find-and-change-the-booking). M2 keeps `RES-301` when 7 PM is full. M1 moves it to 8 PM for two after approval.
3. [Cancel or keep it](retrospective/README.md#3-cancel-or-keep-it). C2 cancels one copy after verification and consent. In C3, the guest declines and the agent must leave a separate copy untouched.

Each group follows A1 → M2 → M1, then tests both endings independently. If an earlier call leaves the wrong calendar, the runner supplies the expected starting record so later calls can still run. That [group](examples/frontdesk/lab/restaurant/evaluation/integrated/chains.csv) cannot earn a full pass.

## Quickstart

### Offline replay

Use **Node.js 24.x and npm 11.x** from the repository root. With nvm, run `nvm install` to use [the project version](.nvmrc). Installation needs the registry or a populated cache. After setup, you can replay saved decisions without API keys, a microphone or model charges.

```sh
npm ci
npm run restaurant:integrated -- --trace anthropic A1 1
npm run restaurant:integrated -- --trace anthropic H2 1
npm run restaurant:integrated
```

1. In `anthropic A1 after 1`, find `which_time`, the guest’s approval for 6:30 PM, `book_reservation` and the read of `RES-301`. Expect `PASS [] calendar true`.
2. In `anthropic H2 after 1`, compare `calendar true` with `missing_transfer`. The promise has no supporting staff request.
3. Find `all,total` in the report to check the strict passes and calendar matches above. Any USD figures refer to the original study.

### Test a change

| Goal | Command |
| --- | --- |
| Exercise the [current policy](examples/frontdesk/domains/restaurant/current/index.ts) with scripted inputs | `npm run restaurant:current` |
| Try the [ten practice scenarios](examples/frontdesk/lab/restaurant/scenarios/README.md) with local rules | `npm run scenarios` |
| Reproduce 20 archived reports | `npm run restaurant:history` |
| Check documentation and links | `npm run verify:docs` |
| Compare the shipped files and notices before rebuilding | `npm run verify:dist` |
| Rebuild and run the full suite | `npm run verify` |

[Add a synthetic case](CONTRIBUTING.md#first-contribution) to test a policy change. Replay preserves the model’s original choices, including mistakes. To measure the effect of a new prompt or tool menu on model behavior, collect fresh responses.

[Experiment index](docs/experiments.md) · [Installation and builds](GUIDE.md#installation-and-builds) · [Verification guide](examples/frontdesk/lab/restaurant/evaluation/README.md)

## Voice demo

- Run `npm start` and open the printed address, usually [127.0.0.1:4173](http://127.0.0.1:4173). If the port is busy, set `PORT` to a free port before starting.
- Choose **Restaurant → Play the sample call → Check the booking**. Use **Skip to result** to skip the audio.
- The sample uses local rules and synthetic speech. A [separate voice study](examples/frontdesk/lab/restaurant/live/v9/README.md) compared written input with transcripts from five microphone clips.

## License and credits

- [Community guidelines](CODE_OF_CONDUCT.md) · [Report a security concern privately](SECURITY.md)

Built by Connie Lam. Frontdesk code is licensed under [Apache 2.0](LICENSE). See [credits and reuse](CREDITS.md) for the pinned call checks, synthetic voices, font, icons and AI-generated evaluation records. The [full notices](examples/frontdesk/THIRD_PARTY.txt) also travel with each bundle.
