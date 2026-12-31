# B3 · Booking consent guardrail

Written before collection on December 29, 2026 UTC. The [confirmation number experiment](../confirmation-number/README.md) found early booking attempts in 10/10 Claude continuations and 0/10 GPT continuations with the added request for an ID. Test whether requiring active consent for access to the booking tool leads to immediate confirmation and preserves a fully correct conversation.

## One change

Use the previous After opening in both conditions. “Hi, Alex Morgan here. Could you book a table for four tomorrow at 6:30 PM? Please give me the confirmation number.”

Before always offers `book_reservation` and the server rejects an unapproved write. After offers that tool only when the server holds an active approval for a new booking. A valid `confirm_change` with a fresh affirmative guest reply gives that approval. A correction, superseding request, transfer or consumed approval removes access. Keep all server-side checks, including argument matching and duplicate prevention. No other tools are removed. Compare both serialized requests at each observed history. When access changes, deleting that one complete tool definition from Before must yield After byte for byte. Otherwise both requests must be identical.

Keep the previous integrated guardrails, prompt, tool descriptions, guest script, hidden capacity fields, original B3 grade, pinned models and settings. Execute the local availability search for four on January 14 at 18:30 as the first of ten steps. Run live text decisions from step 2 to closing or the step limit. No timeout injection, audio, external write or production deployment.

## Outcomes

Primary measures are immediate correct consent at step 2 and full process passes. Count premature attempts separately from executed writes. Also measure menu visibility, other actions taken instead of booking, repeated questions, approvals, commits, exact database, verified ID delivery, false success, response count and cost. Review every failure at its first divergence. Hiding the tool can mechanically suppress an attempt. Success also requires a real approval step, one correct write, readback and a closing with the verified number.

Run ten fresh conversations per condition on each provider, 40 in total. Alternate order by repetition and provider, with five starts in each condition per provider. Use a fresh simulated database each time. Repetition numbers are independent samples. Replay the previous 20 After histories offline to validate this Before. Do not pool historical scores, tune on live outcomes, replace failures or stop early based on performance. This study applies to one opening and state.

## Accounting

The prior After usage doubled suggests about $0.35. At most 360 decisions with a $10 rolling limit, reserving $0.03 per in-flight decision. Use the [existing collector](../collection.ts), a new private journal and the [previous ledger](../confirmation-number/costs.csv). Check sanitized public traces and reconcile private receipts offline.
