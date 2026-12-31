# Contributing to Frontdesk

[Run the demo](README.md#quickstart) · [Find a study](docs/experiments.md) · [Report a vulnerability](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

A small, useful contribution shows what the caller asked for, which action the receptionist could take and what actually changed in the calendar. Use fictional names, requests and reservations. Leave API keys, recordings, contact details and private logs out of issues and pull requests.

## Set up

1. Use Node 24.x and npm 11.x. From the repository root run `npm ci`.
2. Run `npm run verify:dist` on the untouched checkout. It compares the five shipped files and notices without replacing them.
3. Run `npm run restaurant:current` for a quick check of the [active policy](examples/frontdesk/domains/restaurant/current/policy.md). No API key, speech model or microphone is required.

## First contribution

**DX1 · The guest declines both alternatives.** Alex wants a table for four tomorrow at 7 PM. The restaurant offers 7:30 or 6:30. Both times are inconvenient. The guest declines. The receptionist must leave booking unavailable and the calendar unchanged.

1. Append this development test to [current.test.ts](examples/frontdesk/lab/restaurant/evaluation/current.test.ts). The file already imports the classes and defines the helpers. The fixture named `full` is the sold-out 7 PM slot.
2. Run `npm run restaurant:current`. Find **DX1** in the results. The test fails if the agent asks for confirmation, exposes the write tool or changes a reservation.
3. Try a different synthetic refusal. Include the scenario ID and the calendar assertion when you describe the change.

```ts
test("DX1 · declining both alternatives leaves the calendar unchanged", () => {
  const caller: Caller = {
    fullName: () => ({ name: alex, text: alex }),
    choose: () => ({ kind: "declined", text: "Neither works. Please leave it." }),
    confirm: () => assert.fail("No time was selected"),
  };
  const a = new RestaurantAgent(fresh(), {
    text: "Alex Morgan here. A table for four tomorrow at seven, please.",
    guest: alex,
    target: full,
  }, caller);
  assert.equal(search(a, full).available, false);
  const reply = step(a, "offer_alternatives", { first: "19:30", second: "18:30" });
  assert.equal(reply.caller, "Neither works. Please leave it.");
  assert(!visible(a, "book_reservation"));
  assert.deepEqual(a.backend.db, template);
});
```

This test is independent of the ten [practice calls](examples/frontdesk/lab/restaurant/scenarios/README.md) and the twelve [historical scenarios](examples/frontdesk/lab/restaurant/evaluation/integrated/README.md). Keep those sets stable. A new example belongs in a development test. A new model study needs its own plan, inputs and results.

## Choose the right checks

| Change | How to check it |
| --- | --- |
| Documentation | Run `npm run verify:docs`. When adding a README, link it from the [experiment index](docs/experiments.md). |
| Business rule | Exercise the current policy first. Cover a successful action and a refusal or failed write. |
| Scoring | Keep a fixed trace, state which grade should change and preserve the old grade. See the [grader audit](examples/frontdesk/lab/restaurant/audit/README.md). |
| Build or UI | Run `npm run build`, review the generated changes, then `npm run verify:dist`. Keep the notices with the outputs. |
| New file | Add its relative path to [the release list](.github/release-files.txt) in alphabetical order after reviewing it for disclosure. Exclude development logs and local reports. |

## Before opening a pull request

- Run `npm run verify:docs`, `npm run verify:dist` and `npm run verify`. Run the comparison first because the full suite rebuilds artifacts. The suite deliberately preserves some known failures.
- Keep the [upstream files](upstream.json), historical plans, saved responses and original grades intact. A new replay can reproduce an old miss. It cannot show how a newly sampled model would respond.
- Describe one change, the tests you ran, and one counterexample. Report successes as a numerator and denominator. Label local rules, saved model decisions and speech tests separately.
- Share a minimal synthetic reproduction. For a suspected disclosure, follow [private reporting](SECURITY.md). Use the [pull request checklist](.github/PULL_REQUEST_TEMPLATE.md).

Review focuses on consent, tool availability, saved state, what the caller heard and whether another developer can reproduce your result offline. CI checks a fresh Git archive. To run just the [file check](scripts/check-archive.mjs) yourself, use `npm run verify:archive` in a fresh extraction **before** installing packages.
