# Checking the restaurant policy offline

The [Restaurant Current Policy](../../../domains/restaurant/current/policy.md) owns today's call behavior. The [archive](../live/README.md) keeps the original experiment paths so that published links, protocol fingerprints and evidence stay valid. This directory owns test callers and the comparison between those two implementations.

[Study index](../../../../../docs/experiments.md) · [Add a development case](../../../../../CONTRIBUTING.md#first-contribution)

## 1. Exercise the current rules

Run `npm run restaurant:current`. The [tests](current.test.ts) use [scripted replies](callers.ts) and a fresh copy of the restaurant database. They can run without the archive. A dependency check rejects imports from the lab into the running desk. They include an unscripted opening and rejected actions as well as successful bookings. For example, a cancellation must match the updated reservation. A refusal must preserve that record, the guest index and every inventory count.

The adapter supplies what the caller said and which details the caller actually selected or approved. The agent never receives a future answer, a case ID or an expected grade. Understanding speech remains outside these checks.

## 2. Check the phase-one control against Final After

Run `npm run restaurant:parity`. [The comparison](final-parity.ts) selects control A, the phase-one permissions. The next study used D to restrict cancellation permissions. The current entry point adds the read, modification, closing and handoff rules below. This parity check uses the [recorded decisions](../live/lifecycle/final/results.json) for 12 cases × 2 providers × 5 repeats. No new responses are sampled.

1. Recreate each starting database. Follow A1 → M2 → M1, then fork the updated reservation into C2 and C3. A failed prerequisite uses the original study's recorded fallback rule. Both cancellations after OpenAI M1 repeat 2 start from the expected update. Count those two inputs explicitly.
2. Before every decision, compare the prompt, ordered tool definitions, visible history and allowed tools. Serialize with the original provider encoder and check the exact request body and its saved digest.
3. Apply the saved action independently to each desk. Compare the filtered result, internal state, reservation, guest index and inventory after each step.
4. Feed the current observations to the frozen grader and compare the entire grade, including failure reasons. Preserve all 604 decisions and all 120 grades. The reference is 99/120 full passes and 119/120 database matches.

A successful migration preserves failures. Inspect `npm run llm:lifecycle:final -- --trace openai M1 2`. The guest agrees to an update. The agent reads the record three times and requests a handoff without updating it. M2 also keeps the original booking in 10/10 final calls and passes 0/10 full checks.

## 3. Check the cancellation changes

Run `npm run restaurant:cancel` to regrade the [four-arm study](cancellation/README.md). It replays the 80 recorded calls with their assigned permissions and checks the request digest, action, result, score and price. On the collection machine, `npm run restaurant:cancel -- --audit` also reconciles private receipts.

Run `npm run restaurant:cancel:scope` to test which Final actions are still available under the new default. This stops at the first missing tool per call. A model sampling a new response could take another path.

## 4. Inspect the execution state

Run `npm run restaurant:state` for the [M1 and C2 study](execution/README.md). Before uses D. After applies the active read permission in [the current entry point](../../../domains/restaurant/current/index.ts). Use `npm run restaurant:state -- --trace openai C2 4` to see submission and readback. For the two early confirmation errors, use `npm run restaurant:state -- --trace openai M1 2`.

The [offline controls](execution/checks.ts) stop at the first unavailable action in the two old failures. The [observations](execution/observations.ts) check matched requests, adoption criteria and compatibility with the earlier Final paths. Only the original collection machine uses `npm run restaurant:state -- --audit` to reconcile private receipts.

## 5. Inspect availability before confirming a change

Run `npm run restaurant:availability` for the [20 new M1 calls](availability/README.md). Compare the third decision in `npm run restaurant:state -- --trace openai M1 2` with `npm run restaurant:availability -- --trace openai M1 2`. These are independent calls. Check the availability flag and the confirmation tool separately from the model's action.

Run `npm run restaurant:availability:check` for stale searches, corrections and historical errors. Run `npm run restaurant:availability:observations` for the matching requests, replay through the current entry point and a sold-out M2 counterexample. Both run offline. The private receipt check `npm run restaurant:availability -- --audit` needs the collection machine.

## 6. Inspect an undelivered draft and its correction

Use `npm run restaurant:completeness` for [M2 and L1](completeness/README.md). In `npm run restaurant:completeness -- --trace anthropic M2 1`, inspect the two After drafts and the strict grade. The first attempt remains a blocked tool call, even if the next reply succeeds. Repeat 5 illustrates a separate grading limitation.

Run `npm run restaurant:completeness:check` to test the earlier eight omissions and boundary cases. Run `npm run restaurant:completeness:observations` for matched requests, retry usage, model outcomes and replay through the active entry point. The earlier M2 availability replay keeps its original closing behavior. On the collection machine, `npm run restaurant:completeness -- --audit` reconciles local receipts.

## 7. Check the decision after a staff request

Run `npm run restaurant:handoff` for the [H1 and H2 study](handoff/README.md). Compare three transfer attempts with one accepted request in `npm run restaurant:handoff -- --trace openai H1 5`. Use `npm run restaurant:handoff -- --trace anthropic H2 2` to inspect an unsupported timing assurance. Read the tool result before interpreting the message.

Run `npm run restaurant:handoff:check` for the archived mistakes and menu boundaries. Run `npm run restaurant:handoff:observations` for the active entry point, matched inputs and exact wording. Private receipts can be checked locally with `npm run restaurant:handoff -- --audit`.

## 8. Compare the complete systems

Run `npm run restaurant:integrated:check` to reproduce the phase-one baseline and the five most recent scenario samples. Then run `npm run restaurant:integrated` for the [240 fresh conversations](integrated/README.md). It verifies each saved decision and recalculates the grades, [per-case differences](integrated/comparison.csv), [linked reservations](integrated/chains.csv) and [cost ledger](integrated/costs.csv) offline.

Compare `npm run restaurant:integrated -- --trace openai C2 3` with `npm run restaurant:integrated -- --trace openai A1 2` to locate the missing writes. Inspect `npm run restaurant:integrated -- --trace anthropic H2 1` for the unsupported promise. The [additional checks](integrated/observations.ts) run with `npm run restaurant:integrated:observations` and preserve the original grades.

## 9. Replay the earlier reports

Run `npm run restaurant:history` for the [20 offline report commands](history.mjs). Use `npm run verify` for these checks, the rest of the repository tests and the lesson build. From a clean checkout, install the dependencies first.

- The first-round and C1 summaries share six conversations. Report counts do not represent distinct batches. The lesson checks exercise early saved traces. V9 can verify the portable results and CSV without audio. Where original receipts are available, the corresponding report or audit can check them locally.
- `npm run llm:v11 -- --compare` replays the separate surname-first cancellation study. It tested when to offer lookup for Mark Taylor. Its 13/20 and 20/20 scores belong to those calls.
- `npm run llm:lifecycle:final -- --compare` replays both arms of the Final study, including Alex Morgan's cancellations after modification. It checks the recorded grades of 85/120 and 99/120. C2 and C3 each passed 10/10 in each arm.

The historical commands only replay, inspect or audit saved evidence. The archive retains original source files used in protocol fingerprints. Keep the archived grades, evidence and prompts fixed. Future intentional policy changes need a separate comparison with explicit expected differences.
