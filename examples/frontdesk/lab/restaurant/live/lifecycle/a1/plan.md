# A1 · Confirmation after a specific choice

Written before collection on 2026-12-28 UTC. The pilot's [two traces](../results.json) motivate this experiment and contribute zero observations to either arm.

## Error analysis and hypothesis

With four guests at 19:00 the desk offers 19:30 and 18:30. “Yes” alone selects neither. GPT tried to confirm 19:30 at step 3, before it clarified the choice. Claude obtained the specific choice at step 3. Its step 4 confirmation was rejected because the desk discarded availability on selection. A subsequent booking attempt at step 6 had no approval and was blocked. Both databases ended correctly. GPT had no closing and Claude added an unassigned table number.

Hypothesis: after a specific choice, accepting a still-valid offered slot for confirmation may prevent a rejected read-back and a subsequent premature booking. It cannot resolve an earlier guess or a fabricated table number.

## Only one change

- **Before** uses the unmodified [pilot desk](../desk.ts). The model must issue a separate successful availability search for the chosen slot before requesting confirmation.
- **After** accepts the previous availability evidence for the exact chosen offer on the very next decision only. The slot must have been offered to this caller, be explicitly selected, still available and unchanged in date, headcount and time. The server revalidates inventory internally. A new search supersedes the offer. If the caller only says “Yes”, both arms behave identically. The new path may ask for consent. It cannot grant consent or commit a booking.
- Keep the same full opening, responses, fresh simulated inventory, action schemas, tools, prompt, ten-decision cap, model snapshots, prices and scorer. The model sees no variant names or extra hints. The separate explicit approval, one-write protection, inventory check at commit and post-write read-back stay intact. Keep the pilot's table labels to isolate the change.

Run five fresh complete text conversations for each provider and arm, 20 total. Alternate before/after order by repeat, starting opposite arms on the two providers. Pair indexes reflect order only. The calls are sampled independently. Do not discard missed choices, early endings or timeouts. Do not count the original two examples. Keep every metered response. No tuning or retries for model failures.

## Measures and checks

Primary outcome is clean completion from the first explicit choice to the end, with all ten calls per arm in the denominator. No choice counts as a failure. Require a fresh accepted read-back, one approved write to the chosen slot, verification, a correct database and a correct closing in the original turn budget, with no rejected or incorrect action after selection. A pre-choice error alone can fail the full call while leaving the subsequent sequence clean.

Also report the original automatic grade, full-call pass including the pilot's unsupported table-number check, first failure, pre-choice mistakes, immediate post-choice action, blocks, attempts without approval, commits, read-backs, endings, decisions and usage. Inspect all closing text and preserve automated labels. Record whether the alternate policy would actually have produced a different tool response on each observed history. Replay the same actions offline in both environments up to the first divergence only. Require byte-identical provider requests up to that point. A difference must be a blocked versus accepted read-back immediately after explicit selection. Stop there, without attributing later model actions to the alternate arm.

Both arms can pass when the model independently searches first. Report exposure separately. Do not infer a causal change in pre-choice behavior, claim statistical superiority or pool pilot scores. A blocked write and an executed one are different events. No new voice, payment, booking service or confirmation of staff contact.

Use the existing API adapters and usage rates. Maximum 20 × 10 decisions × $0.03 reserved per decision = $6.00, below the $10 limit. Preserve pending requests and private receipts locally. Publish only synthetic traces without provider identifiers and roll actual metered usage into the [previous ledger](../costs.csv).
