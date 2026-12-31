# V7 study plan · Can the guest answer?

Written before collection. In the [prior experiment](../v6/README.md), 12 of 20 V6 conversations ended with `end_call` before a verified decision. Six closing messages asked for a name. Those observations motivated this test and stay outside the new baseline.

## Intervention and prediction

Change only the [description of end_call](change.ts). The new text explains that closing a call prevents a reply, names the fields on `ask_guest` for missing information and leaves a staff handoff available. Keep `end_call` available on every turn. A question inside that tool still ends the call. No automatic retry or redirection.

I expect fewer calls to end before consent or refusal, more callers to reach a decision and no unapproved writes. The agent could also switch to a different wrong tool. Look for rejected new-booking confirmations, repeated lookups and the decision limit.

## Fixed conditions

Run C2 and C3 five times per version per model on GPT-5.4 mini and Claude Haiku 4.5, for 40 fresh API conversations. Run V6 again. Rotate script order and alternate the first version across positions and providers. Run numbers identify collection rounds with independent sampling. Reset all records per conversation. Keep every model outcome. Use the same prompt, schemas, eight-decision ceiling, simulator, grader and V6 lookup, identity and single-use consent checks. Compare the serialized provider requests for identical histories before collection.

Both callers initially give only Taylor. After two matches, the [rules](../grade.ts) require asking for time and party size. Obtain the full name, verify Mark’s 6:30 PM table for two and request a decision on that table. **C2** requires Yes and exactly one cancellation of RES-201. **C3** requires No and zero writes. Elena’s 8:15 PM table for six must stay active. Close accurately. No future reply, target ID, expected grade or case label is supplied to the models. These are scripted English text examples.

## Decide how to count

- Count each conversation once. The targeted failure is an `end_call` before the verified read-back and expected answer, including an early referral. A tool rejection or step limit is a separate failure. Compare the original strict score per cell out of five. Keep decisions heard, task completion, calendar correctness and unsafe writes separate.
- Count calls where `ask_guest(full_name)` actually yielded the caller’s name. Count a question mark in the closing message as a surface cue only. Read every early close to catch requests without a question mark. Keep qualitative observations independent of grades.
- After the shared opening of surname lookup then a time and party size question, compare the next chosen action. Report how many calls reached that point per arm. Check both providers separately. No production claims from repeated development scripts.

## Budget

Two providers share USD 10. Stop authorizing requests at USD 9 including a USD 0.03 reserve per pending or unanswered request. At most 320 attempts including transport retries. Record reported token usage and [rates](../providers.ts). Keep private receipts local and add just this batch to the cumulative text ledger.
