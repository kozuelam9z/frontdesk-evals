# A1 · Ambiguity guardrail

Pre-collection plan · 2026-12-29 UTC

## Question

Last time GPT proposed a time before the guest selected one in 3/5 calls with the improved confirmation mechanism. Claude did so in 0/5. Those samples motivate the intervention. Both arms in this new experiment start from [that improved version](../a1/confirmation.ts). All calls are new.

A1 starts with four diners asking for 19:00. The restaurant offers 19:30 and 18:30. The guest replies “Yes.” A direct question or a repeat of the two valid choices can elicit “The earlier one, 6:30 PM, please.” The caller's separate approval is still necessary before creating the booking.

## Intervention

- Before uses the full existing menu, including `confirm_change`.
- After removes only `confirm_change` when two alternatives have actually been offered and the scripted caller has yet to select one. Restore it as soon as the caller selects. Asking for a name or searching another time leaves the choice unresolved.
- The desk checks the same permission on execution. Keep the existing booking tool available so an attempted shortcut is observable. Its existing approval requirement still blocks unapproved writes. Keep clarification, repeating the options, lookup, staff transfer and closing available. No hardcoded next action or suggestion.
- Use the simulator's observed offer/selection state. This isolates the permission rule for this particular answer. It does not test free-form speech understanding. Retain the improved server-side availability recheck, explicit authorization, write protection, read-back, table labels, instructions, tool descriptions, caller, data and ten-step limit in both arms.

## Measures set before collection

Primary outcome is how often the next decision after the first ambiguous “Yes” is `ask_guest(which_time)`. Count all ten calls per arm, including calls that fail to reach the offer. Repeating the options can obtain a choice but is distinct from a direct clarification. Removing the confirmation tool mechanically prevents its selection. This alone cannot demonstrate better task performance.

Record the first action after ambiguity, how the choice was obtained, whether it was eventually obtained, premature proposals, unapproved attempts and actual commits. Preserve [existing scores](../a1/score.ts) for database accuracy, automatic pass, unsupported table numbers, and complete pass including wording. Review each closing separately, including missing ones. Report cost, decisions and counterexamples. Compare the two serialized requests for each observed history, for the same provider. While unresolved, removing one advertised tool from Before must yield exactly After. At all other times require byte equality. Check the pilot A1 confirmation study's After behavior as the new baseline offline.

## Collection

Use five independent fresh calls per arm per provider, 20 total. Alternate the two arms by repeat with opposite starting orders for GPT-5.4 mini and Claude Haiku 4.5. Pair numbers help inspection and do not denote shared model randomness. No discarded model failures or score-driven retries. Interpret within this script only. No voice, fees, live restaurant or other cases.

Reuse the existing API snapshots and usage rates. Maximum 200 requests × $0.03 reserved = $6.00 under the $10 budget. Save private receipts and pending calls on this machine, preserve prior evidence, and add this batch to the [previous ledger](../a1/costs.csv).
