# Final restaurant regression

Protocol fixed before collection on 2026-12-29 UTC. Compare the original booking pilot to the combined release on all twelve original development [scenarios](../scenarios.ts). This is the closing evaluation. No holdout, live guest, telephone, payment or external restaurant is involved.

## Two systems, one rubric

Before uses the original [Desk](../desk.ts). After integrates the [three A1 changes](../regression/release.ts) and [booking consent rule](../booking-consent/guard.ts) on every call. Withhold confirmation while a choice between two offers is unresolved. Recheck the selected offer internally if the next action asks for consent on that exact sitting. Hide inventory categories in all model-facing tool results. Offer book_reservation only while a new booking has active, unused consent. Keep the common full-name lookup, identity and matching approval checks, refusal handling, single-write protection and readback policy. The cancellation-only experiments used a different contract. The original lifecycle already contains their full-name and server-side verification requirements.

Both arms receive the original English openings. B3 is the ordinary request with no added sentence. E1 asks for the number and injects the original timeout. Neither conversation has a forced first search. Freeze the prompt, guest logic, inventory, model snapshots, tool descriptions and ten-step maximum. Verify the menu and filtered results on every request. No version is selected by scenario ID.

## Sample and measures

Run 12 cases × 2 providers × 2 arms × 5 independent repeats, for 240 new text conversations. Alternate arm order by case, provider and repetition. Each call starts with an empty history. Pass the database from A1 through M2 and M1, then fork separate copies for C2 and C3. Keep provider, repeat and arm state separate. If a parent state differs from the expected state, mark the replacement fixture. Assert matched starting databases across arms. Report uninterrupted chains separately.

Use the [previous regression grade](../regression/study.ts) unchanged for both arms. Primary measure is full process passes out of 120 per arm. Report all model and case results, including every drop. Also show the original automatic grade, exact final databases, caller corrections and refusals, early and rejected write attempts, accepted writes, verification, false success, transfer requests, table disclosures, timeout recovery and calls ending without a closing. Inspect disagreements without changing scores. Report the combined difference descriptively. No individual attribution or population success claim. Historical runs only validate replay. Do not pool, tune or replace failed conversations.

## Accounting

Prior full sweep cost $2.19. The [existing collector](../collection.ts) stops at an internal $10 limit under the authorized $13 ceiling, reserves $0.03 per in-flight request and allows at most 2,400 decisions. Keep API receipts private. Rebuild the public evidence, compare with the private journal and add measured usage to the [last ledger](../booking-consent/costs.csv).
