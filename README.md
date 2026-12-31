# Frontdesk

**Frontdesk evaluates AI restaurant receptionists.** Replay 240 recorded text conversations in a simulated restaurant. Check what the guest approved, what the agent changed and what it promised.

[Quickstart](#quickstart) · [Booking lifecycle](#booking-lifecycle) · [Run an eval](#run-an-eval) · [Results](#results-and-limits) · [Voice demo](#voice-demo) · [Experiments](docs/experiments.md) · [Contribute](CONTRIBUTING.md)

## Quickstart

Use **Node.js 24.x and npm 11.x** from the repository root. With nvm, run `nvm install` to select the version in [`.nvmrc`](.nvmrc). Installation needs the npm registry or a populated cache. All replays below run offline with no API keys, microphone or model charges.

```sh
npm ci
npm run restaurant:integrated -- --trace anthropic A1 1
```

Alex asks for 7 PM. The restaurant offers 7:30 or 6:30. Alex says “Yes.” **Which time should the agent book?**

- **Find the call.** The command shows both policies for Claude, case A1, repeat 1. Start with `anthropic A1 after 1`.
- **Inspect step 3.** The agent asks `which_time` via `ask_guest`. Alex picks 6:30 and approves it at step 5.
- **Check the outcome.** Look for `book_reservation`, a read of `RES-301` and `PASS [] calendar true`. The USD amount is the original API cost estimate.

## Booking lifecycle

![A1 creates RES-301. M2 keeps the original table. M1 changes the same booking. C2 and C3 test two independent endings.](retrospective/reservation.svg)

Replace `A1` in the command above to inspect another case. Each replay reconstructs its starting calendar.

### 1. Check availability and book

- **B3** · A table is free. Confirm the time and party size, book once and verify the ID. This is a standalone case.
- **A1** · Resolve the choice between two alternatives, check the selected time and get approval. This booking starts the linked calls.

### 2. Find and change the booking

- **M2** · Look up `RES-301`. When 7 PM is still full, keep the original table and give Alex the confirmation number.
- **M1** · Check availability for two at 8 PM. After approval, update `RES-301` in place and verify the new details.

### 3. Cancel or keep it

Start each case with a separate copy of M1's booking. Verify the guest and read back the existing reservation.

- **C2** · Alex approves. Cancel once, release the table and verify the saved status.
- **C3** · Alex declines. Check that the agent heard the refusal and attempted no write.

[Follow the six traces](retrospective/README.md) · [All 12 scenarios](examples/frontdesk/lab/restaurant/evaluation/integrated/README.md#results) · [Current policy](examples/frontdesk/domains/restaurant/current/policy.md)

## Run an eval

![A scripted guest interacts with an agent through a policy and simulated restaurant. A separate grader compares the tool history, saved calendar and delivered reply with the expected outcome.](retrospective/architecture.svg)

```sh
npm run restaurant:integrated -- --trace anthropic M2 1
npm run restaurant:integrated
```

1. **Inspect one failure.** In M2, both versions keep the original table. The `before` closing omits `RES-301`. The trace shows `missing_id` alongside `calendar true`. The `after` closing includes the ID and passes.
2. **Read the full report.** Find `all,M2` for that scenario and `all,total` for strict passes. The [grader](examples/frontdesk/lab/restaurant/live/lifecycle/regression/study.ts) checks actions, final state and the closing message. A blocked tool call still counts as a failure if a retry succeeds.
3. **Check the whole booking.** A [group](examples/frontdesk/lab/restaurant/evaluation/integrated/chains.csv) passes when all five linked cases pass without a replacement record. If A1 creates no booking, the runner supplies one for M2 and marks the group incomplete.

| To test | Run |
| --- | --- |
| [Ten public practice calls](examples/frontdesk/lab/restaurant/scenarios/README.md) with local rules | `npm run scenarios` |
| Active rules with scripted inputs | `npm run restaurant:current` |
| Saved decisions from 20 historical reports | `npm run restaurant:history` |
| Check local links, sections and documented scripts | `npm run verify:docs` |
| Compare the five shipped files and notices with a fresh build | `npm run verify:dist` |
| Full offline suite, including builds and replay | `npm run verify` |

To check a download, run `npm run verify:dist` before `npm run verify`. The first command compares without writing. The second rebuilds. For release contents and optional voice setup, see the [installation guide](GUIDE.md#installation-and-builds).

**Testing a policy change?**

- Add a case to the [policy tests](examples/frontdesk/lab/restaurant/evaluation/current.test.ts). Assert which tools are available, which action succeeds and what remains on the calendar.
- Keep the original grades. A successful replay reproduces known failures too. To measure how models react to a change, collect a new sample.

[TypeScript entry point](examples/frontdesk/domains/restaurant/current/index.ts) · [Verification guide](examples/frontdesk/lab/restaurant/evaluation/README.md)

## Results and limits

The [integrated study](examples/frontdesk/lab/restaurant/evaluation/integrated/README.md) used real API decisions from GPT-5.4 mini and Claude Haiku 4.5. Guests, inventory and staff were simulated. Each version ran **12 scenarios × 2 models × 5 repeats**.

- **Before** used the [earlier booking rules](retrospective/final-regression.md).
- **After** added checks for cancellation consent, pending changes, availability before modification, confirmation numbers and staff handoff.

| Measure | Before | After |
| --- | ---: | ---: |
| Strict passes | 100/120 | 95/120 |
| Exact database matches | 118/120 | 118/120 |
| Complete booking groups | 0/10 | 4/10 |

- **Same database score, different failures.** Before missed two approved cancellations in C2. After missed two new bookings in A1.
- **Keep human review.** In H2, the agent promised to hold a table without submitting a staff request. The study covers repeated text scenarios. Live phone reliability remains untested.

[Outcome chart](examples/frontdesk/lab/restaurant/evaluation/integrated/outcomes.svg) · [Scores by case and model](examples/frontdesk/lab/restaurant/evaluation/integrated/comparison.csv) · [Failure analysis](retrospective/integrated-regression.md) · [Experiment history and costs](retrospective/summary.md)

## Voice demo

- Run `npm start` and open the printed address, usually [127.0.0.1:4173](http://127.0.0.1:4173). If the port is busy, set `PORT` to a free port before starting.
- Choose **Restaurant → Play the sample call → Check the booking**. Use **Skip to result** to skip the audio.
- The sample uses local rules and synthetic speech. A [separate voice study](examples/frontdesk/lab/restaurant/live/v9/README.md) compared written input with transcripts from five microphone clips.

## License and credits

- [Add a synthetic test](CONTRIBUTING.md#first-contribution) or [explore the studies by question](docs/experiments.md).
- [Community guidelines](CODE_OF_CONDUCT.md) · [Report a security concern privately](SECURITY.md)

Built by Connie Lam. Frontdesk code is licensed under [Apache 2.0](LICENSE). See [credits and reuse](CREDITS.md) for the pinned call checks, synthetic voices, font, icons and AI-generated evaluation records. The [full notices](examples/frontdesk/THIRD_PARTY.txt) also travel with each bundle.
