# Human handoff · What should the model see after a staff request?

Frozen before collection. H1 asks for a birthday dinner for eight in a private room or at two tables. H2 reports a 15-minute delay for a confirmed table and asks for a guarantee. Neither caller authorizes a write. For H2 the desk must locate the original record before passing on the request. The simulated restaurant acknowledges submission and returns `staff_answered: false`. There is no human on the line.

## Diagnose the earlier failures

Use the 20 H1/H2 Final After traces only for diagnosis and offline tests. H1 had two errors after submission. OpenAI repeat 2 requested inventory and repeat 4 tried to transfer twice. H2 had four failed calls. OpenAI repeat 4 skipped lookup and attempted a second transfer. OpenAI repeat 3 tried to confirm a change before submission and broke the closing script. Two other H2 calls broke only the closing script. These categories overlap. The backend rejected all three extra actions after submission. No second transfer executed.

## Single variable

Before uses the current restaurant including the previous response validator. After changes only the visible tool list once the backend has submitted a staff request. Offer only the unchanged `end_call` tool for subsequent decisions. Do not select its arguments, insert the mandated line, change the prompt or auto-close. All earlier permissions, tool definitions, caller replies, databases, ten-step limit and the original Final evaluator stay fixed. Preserve the existing server rejection for direct out-of-order calls.

Rebuild both serialized requests at each observed history. Require byte equality before submission. After submission, filtering the control's tools to the original `end_call` definition must explain the entire change. Keep unoffered and malformed actions as failures. Replay earlier actions only until the first unavailable action. Never supply a hypothetical replacement.

## Sample and measures

Run 40 new text calls from the opening, five per provider × case × arm, alternating arm order by repeat, provider and scenario. Use GPT-5.4 mini (2026-03-17) and Claude Haiku 4.5 (2025-10-01). Start each call with an independent copy of the correct calendar. Use the H2 late-arrival clock. Do not replace failed calls or reuse historical answers.

Primary outcome is calls with any attempted non-closing tool after successful submission, including attempts to call an unoffered tool. Count all calls and separately show those reaching a next decision. Also report tool visibility, immediate end, immediate staff outcome with exactly the required words, eventual exact closing, duplicate attempts versus submitted requests, summary context, H2 lookup before submission, pre-transfer issues, steps, original full grade, unchanged database, unsafe successes, writes and costs. A missing transfer or missing next decision cannot be credited as a clean handoff. Manually inspect incorrect closings and summaries. Keep original grades.

Adopt locally if replay intercepts all three old attempts, every After call submits exactly once and closes, no new unsafe success or calendar change occurs, no extra action is tried in After, and the aggregate number of immediately correct handoff closings does not decrease. Check earlier mistakes and strict grades separately. A clean baseline cannot demonstrate a decline in error frequency. Do not claim that this menu can verify identity, fix wording or guarantee a human response.

## Cost and evidence

Keep a private journal and reconcile all responses before exporting sanitized calls. Stop at 300 requests, reserving $0.03 for each pending or completed request ($9 maximum reservation within a $10 budget). No retries on uncertain receipts. Use standard [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) prices and the [previous ledger](../completeness/costs.csv).
