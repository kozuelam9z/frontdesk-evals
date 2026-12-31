# Restaurant domain

The [Restaurant Current Policy](current/policy.md) covers the complete Olive & Oak booking lifecycle. Start with [the active entry point](current/index.ts) and [offline checks](../../lab/restaurant/evaluation/README.md). Cancellation shares this agent with bookings and modifications.

The existing task benchmark below uses the same database and toolkit. Its original policy file remains pinned for historical replay.

## Layout

| File | Role |
| --- | --- |
| `data/domains/restaurant/policy.md` | Frozen task benchmark instructions |
| `data/domains/restaurant/db.json` | Guests, reservations, inventory |
| `data/domains/restaurant/tasks.json` | Tasks and evaluation criteria |
| `data/domains/restaurant/split_tasks.json` | train / test / base |
| `domains/restaurant/tools.ts` | Read and write tools |
| `domains/restaurant/environment.ts` | Load the domain and replay actions |

Paths above are under `examples/frontdesk`. `evaluation_criteria.actions` is one reference trajectory used to derive the target database end state. The agent is scored on that end state, not on copying the listed calls.

A matching end state is not enough. [`conduct.ts`](conduct.ts) also reads the conversation:

- **Consent.** Before each write the agent names the time and party size, and the guest says yes to those details. Otherwise the call fails.
- **Claims.** "You're booked" with no matching write fails.
- **Review.** Wording the patterns cannot settle, or a call that ends without telling the guest nothing was booked, waits for a person. Review does not count as a pass.

It does not check that the final message repeats the right date or time, or promises outside booking such as a waitlist or a held table.

## Task benchmark settings

- Clock: Wednesday 2027-01-13 15:00.
- Dinner starts 17:00–21:00 on the half hour. 19:00 is sold out.
- Tables seat 1–6. Infants count.
- New bookings: 2027-01-14 through 2027-01-20.
- Writes need an explicit yes. Existing reservations can be looked up, moved, or cancelled.
- Patio guarantees, waitlists, late holds, fees, parties over six, and a request for a person go to staff.

## Run it here

This domain does not need tau2-bench. The runner, tools, user loop, and scorer all live in this project.

```sh
npm run restaurant:domain
npm run restaurant:run
npm run restaurant:run -- --id 0 --out reports/restaurant-domain-0.json
```

`restaurant:domain` checks the tools and gold hashes. `restaurant:run` plays each task through a local conversation loop and scores the final database, the guest's approval, any success claims and the required spoken lines. The default agent follows the reference trajectory, so the suite can run with no API key.

A live model run is optional:

```sh
npm run restaurant:run -- --live --id 0
```

`--live` reads `OPENAI_API_KEY` from the environment or `.env`. It uses one model as the agent and another copy as the guest.
