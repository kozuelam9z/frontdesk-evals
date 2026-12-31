# A1 · Tool output design

Pre-collection plan · 2026-12-29 UTC

## Question

The restaurant keeps inventory by capacity, with no physical table IDs. Earlier A1 calls sometimes mentioned “table 4” after seeing `"table":"table_4"`. Does hiding that internal field reduce unsupported table numbers while preserving a correct booking and a useful closing?

## One controlled change

Both arms use the final [ambiguity guard](../ambiguity/guard.ts) and [confirmation flow](../a1/confirmation.ts). The model can ask which time, repeat options, or take another permitted action. While waiting for a choice, confirmation stays unavailable. A specific choice allows a read-back with live inventory revalidation on the next decision. An explicit yes must still precede a write. Preserve the ten-decision cap, prompt, descriptions, tool schemas, guest script, inventory, models, prices and [grading](../a1/score.ts).

- Before passes the previous tool results through unchanged.
- After omits the `table` property from tool results sent to the model, including the empty value for a sold-out request, both alternative slots, successful availability checks and any returned reservation. Keep the public party size 4, dates, times, names, IDs and status. Do not replace a string in caller or model text, hide an invented answer, change the database, or feed the model a warning.
- For every observed history build both serialized requests for the same provider. Verify byte equality after independently deleting the allowed fields from the baseline payload. Send only the assigned request. Count actual exposure to capacity codes and keep internal inventory deltas separately. Verify the new Before against the previous ten After histories offline.

## Measures

Primary outcome is a numbered table claim in the final guest message. Report the existing table-number flag on all ten calls per arm and among delivered endings, including a breakdown for verified bookings with endings. Review each message for additional wording such as “table four” and report any disagreement separately. A missing closing cannot pass. Track withheld endings and unsuccessful bookings so silence cannot masquerade as an improvement.

Secondary outcomes are immediate clarification after “Yes”, explicit choice, authorization, premature write attempts, database match, read-back, automatic pass and complete pass including wording. Preserve all original grades. Report any early differences in routing, since alternatives expose the field before the agent handles “Yes”. If neither group invents a table, the sample cannot establish prevention. No claims about root cause or the relative quality of model families from five samples.

## Collection

Collect 20 fresh text conversations with the existing GPT-5.4 mini and Claude Haiku 4.5 snapshots. Each runs Before and After five times, alternating arm order with opposite starting arms. Use independent model samples from the opening with new simulated state. Repeat numbers are for inspection. Do not pool historical data, remove misses, retune or rerun for a better result. Private local checkpoint, public synthetic traces without provider identifiers. Cap 200 decisions at $0.03 reserved each, at most $6.00 within the $10 budget. Use returned usage and roll into the [previous ledger](../ambiguity/costs.csv). No voice, fees or external restaurant bookings.
