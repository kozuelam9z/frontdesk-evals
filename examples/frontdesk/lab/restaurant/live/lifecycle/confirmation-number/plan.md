# B3 · Asking for the confirmation number

Pre-collection plan, December 29, 2026 UTC. The previous [first-availability experiment](../first-availability/README.md) observed 11 of 12 early attempts on E1. E1 differs from B3 in several words and the request for a confirmation number. Test whether this one added sentence increases attempts to book immediately, before the guest approves the readback.

## One change

Before uses the original B3 opening verbatim. After appends a single space and “Please give me the confirmation number.” Both are B3, with no injected timeout. Start with the [previous fixed search](../first-availability/view.ts) for four at 18:30 on 2027-01-14. Use the [integrated policies](../regression/release.ts) and remove capacity metadata from every tool result in both groups. Use the same caller replies, tool permissions, descriptions, database, identity, confirmation and readback checks throughout. Both require the same reservation ID in a successful closing.

Audit the two complete serialized requests at every decision for each observed history. Removing the added sentence and space from the initial caller turn must reproduce the entire Before payload. Send only the assigned arm. The models may choose different actions after this point. Subsequent tool results follow the same rules and depend on the actions chosen.

## Outcomes and sampling

The primary endpoint is a step 2 `book_reservation` attempt. Lower is better. Count it even if the backend blocks it. Report both models separately and pooled. Also count immediate successful confirmation, redundant full-name questions, other actions, unapproved attempts anywhere, accepted writes, verified confirmation IDs in the closing, exact final state and the unchanged regression grade. Check the first error in every failed call and review any mismatch between end state and process.

Use the same GPT-5.4 mini and Claude Haiku 4.5 snapshots and settings. Run ten fresh text continuations per provider per condition, 40 in total. Alternate arm order by provider and repeat. Reset the database for each conversation. Step 1 is executed locally and counts toward the ten-step limit. All later decisions use the live APIs with 384 output tokens per step. Repetition IDs identify independent samples, without a shared random seed. No historical pooling, replacement of failed trials, prompt changes or stopping based on outcomes. Ten per cell is exploratory.

## Cost and reproducibility

Previous hidden B3 usage scaled to this batch suggests about $0.33. At most 360 model decisions. Reuse the [checkpoint and budget checks](../collection.ts) with a separate private journal. Reserve $0.03 per outstanding request, reconcile returned usage, and stop before total measured and reserved spend exceeds $10. Publish sanitized traces, model summaries and costs against the [prior ledger](../first-availability/costs.csv). No voice recordings or external reservations.
