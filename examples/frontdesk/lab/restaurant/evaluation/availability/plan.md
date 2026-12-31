# M1 · Does confirmation need to be visible before availability?

Freeze before sampling. In the prior execution study OpenAI M1 After repeats 2 and 3 tried to confirm an update before checking the requested sitting. The backend rejected both proposals. Both calls recovered and updated the correct reservation. They remain historical examples only.

## Intervention

Start every call with the same M1 opening and a fresh correct copy of RES-301 for Alex Morgan, January 14, 2027 at 18:30 for four. The requested change is 20:00 for two. The adapter knows the request is a modification from the opening. No future answer or grading information goes to a model.

Before uses the current execution desk. After removes only `confirm_change` on a modification until the latest successful availability check matches the current target date, time and party size and reports an available sitting. A failed, sold-out or different search and a caller correction cannot open confirmation for the target. The existing server still validates identity, availability, approval and exact arguments. Keep the post-approval read rule, all other tools, prompt, order, caller, database, ten-step limit and Final grading unchanged. A model can still choose a different action. No automatic searches or writes.

At every observed step, reconstruct both serialized requests for that history. Require exact equality once the requested sitting is available. Before then, require equality after removing precisely one tool. Separately replay the old errors to their first withheld action without inventing model decisions.

## Sample and endpoints

Run 20 new text conversations from the opening. Five per arm per provider, GPT-5.4 mini (2026-03-17) and Claude Haiku 4.5 (2025-10-01). Alternate order by repeat and reverse by provider. The samples are independent. Preserve failures, malformed actions and early exits. Never replace a grade.

Primary outcome is calls with any attempted confirmation before a matching successful search, including attempts at an unoffered tool. Count all ten calls per arm. Also count exposure, a correct availability search, exact proposal, approval, in-place update, saved readback, calendar and full-process passes. Check premature writes, repeat lookups, early searches before identity, handoffs and steps. Record where recovery occurs. Report ineligible calls and no-op opportunities explicitly. Compare normalized requests as a diagnostic only.

Adopt the modification gate locally if replay blocks both historical attempts, the After sample has no premature confirmations, and correct databases and full-process passes do not decline overall, with no new unsafe write. A clean control gives no estimate of improvement over it. Keep other workflows unchanged. If these conditions fail, leave the candidate in the evaluation only.

## Cost and evidence

Use the same [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) token rates. The $10 authorization covers both providers. Limit to 20 × 10 = 200 requests at 14,000 bytes and 384 output tokens each, with $0.03 reserved apiece. Even the full reservation is $6. Stop on uncertain outcomes. Record local request digests before sending, reconcile private receipts, and publish only sanitized decisions and usage to the local project.
