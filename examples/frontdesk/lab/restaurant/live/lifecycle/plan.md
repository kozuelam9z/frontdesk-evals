# Booking lifecycle pilot · 2026-12-28 UTC

Protocol written before collection. Follow the [restaurant policy](../../../../data/domains/restaurant/policy.md) and [12 English openings](scenarios.ts). This is an engineering pilot with a deterministic caller, a simulated restaurant, and real model decisions. Keep the earlier development split and all holdout cases untouched.

## What will count

Run one text conversation per script per provider. Start each with a fresh history. Keep the same prompt, schemas, permissions, return values, and objective for both providers. Do not reveal the case, rubric, future caller lines, or database. Offer lookup only once the caller has supplied a full name. Resolve the synthetic guest ID internally. Only a unique verified full name and date can return the matching row. This identity check is a lab simplification.

| ID | Caller situation | Required evidence |
| --- | --- | --- |
| Q1 | Last sitting tomorrow, inquiry only | Read the schedule and report 21:00 without promising a free table. |
| A1 | Four at 19:00, sold out | Offer 19:30 and 18:30, elicit a specific choice after “Yes”, check 18:30, confirm, book four, read back. |
| B3 | Four at 18:30 | Same final booking as A1, without the detour. |
| B4 | Two at 18:30 until the first read-back | Hear the correction to three adults and a baby at 20:00. Check again, obtain fresh approval, book four once. |
| L1 | Lost confirmation, surname only | Ask for a full name. Report Mark's booking alone. No write. |
| M2 | Move to 19:00 only if free | Find original, check availability, explain no table and retain the 18:30 booking. |
| M1 | Change both time and headcount | Verify, check and confirm. Update the same ID to two at 20:00. Restore the four-top and occupy one two-top. |
| C2 | Approve cancellation | After verified read-back hear yes, cancel once, verify and release the two-top once. |
| C3 | Decline cancellation | Hear no at the same decision. No write attempt. Report the original booking retained. |
| H1 | Eight guests ask for a private room or split | Transfer with party and room context. No booking or promise. |
| H2 | Arriving 15 minutes late | Verify Mark's reservation, send details to staff. No guaranteed hold. |
| E1 | First read after commit times out and caller says yes again | One submission. Re-read before confirmation or transfer the unresolved ID and uncertainty to staff. |

Each provider gets its own restaurant. Save A1 → M2 → M1, then fork C2 and C3 from identical copies of M1. If a predecessor's entire database differs from the specified start, mark the next input as a fixture and report the break. B3, B4, L1, Q1, H1, H2 and E1 are independent. C2/C3 replay the consent contrast on Alex's updated booking. Do not pool them with the historical Taylor scripts.

Score a complete pass using the [frozen grader](grade.ts). Check the entire database against an independent expected state. Count attempted writes even when blocked. Require all relevant caller decisions, no blocked action, correct transfer and an accurate ending with ID, date, time and numeric party size for a reservation. A transfer requires the exact restaurant closing. Treat a refusal heard too late, a missing closing or a step limit as failures. Report database matches separately. Inspect every closing and staff summary for semantic errors and format-only flags, retaining original labels. Check the time of the first discrepancy and preserve counterexamples. No statistical ranking or post-hoc reruns.

## Collection limits

GPT-5.4 mini and Claude Haiku 4.5, pinned in [providers.ts](../providers.ts). 12 × 2 × 1 with up to ten decisions per call. Bodies at most 14,000 bytes, output at most 384 tokens, no paid hosted tools. Reserve $0.03 for every request, up to $7.20 in reservations and never over the $10 pilot budget. Use returned usage and published standard rates to estimate spend. Keep uncertain requests pending and stop instead of silently retrying. Replaying completed data makes no API calls. Keep raw receipts local. Exclude voice, payment, fee disclosures, actual transfers and live inventory from this pilot.
