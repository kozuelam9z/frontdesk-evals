# Regression study · 12 restaurant calls

Written before collection on 2026-12-29 UTC. Hypothesis: the combined release improves A1. It must also preserve the other eleven workflows. Review every negative change independently of the aggregate.

## Release under test

Before uses the original [pilot desk](../desk.ts). After enables three behaviors on every call. Hide confirmation while a choice of two offers is pending. For the exact offer just selected, allow an immediate confirmation request with a backend availability recheck. Omit internal table categories from model-visible tool results. Keep the actual records, approval, single-write and read-back rules. No case ID selects a feature. Hold prompt, menu descriptions, guest scripts, inventory, model snapshots and ten-step limit constant. Validate the baseline against the 24 pilot histories and the integration against the latest ten A1 After histories offline. Historical calls do not enter the comparison.

Run each [original case](../scenarios.ts) five times per arm on each provider, from the opening. That is 240 fresh text calls. Alternate which arm goes first by case, provider and repetition. Each model, repetition and arm owns its own database snapshots. Carry A1 into M2, M2 into M1, then branch C2 and C3 from M1. If a predecessor state is incorrect, flag the original pilot's fixture fallback. Count failed predecessors and report uninterrupted chains separately. Match subsequent start states so upstream failures do not automatically fail unrelated capabilities.

## Measures

Primary: full-call passes for A1 (10 per arm) and for the other cases (110 per arm), with a case-by-provider breakdown and every drop listed. Preserve the [pilot automatic grade](../grade.ts). For both arms also reject unsupported numbered tables, literal capacity codes, and confirmations solicited in an A1 closing without a specific choice. These wording checks are fixed before collection. Inspect negative changes at the first divergence and compare actual tool exposure. Record discrepancies between automated wording flags and observed meaning separately. Report original labels even when imperfect. A loss in a group of five is a review signal, not proof of causality.

Also check exact database matches, approvals, attempted vs executed writes, duplicate bookings, false success without verification, transfer attempts and acceptance, hold promises, incorrect guests and table disclosures. Highlight any harmful executed write, unverified success or unsupported commitment regardless of totals. Show cases where the two policies were effectively identical on observed histories, and grade same-action offline replays separately from model outcomes. Provider calls are independent samples. Repetition numbers do not imply identical model randomness. No tuning, dropping incomplete calls, or rerunning model failures.

## Collection and cost

Keep private request/response identifiers local. Use the existing OpenAI and Anthropic snapshots, standard prices and returned usage. The previous pilot scaled to ten batches suggests about $2.27. Before dispatch, reserve $0.03 for each outstanding decision, including simultaneous requests. Replace each reservation with its measured charge on receipt. Stop before measured charges plus reservations would exceed $10. Up to 2,400 metered decisions. Rate-limit rejections can be retried after waiting, without retrying a metered decision. Preserve unresolved requests for reconciliation. Use the [previous ledger](../output/costs.csv) for cumulative cost. No recorded audio, external bookings, payments or held-out tasks.
