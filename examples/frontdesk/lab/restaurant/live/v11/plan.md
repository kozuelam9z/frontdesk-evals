# V11 · Does waiting for the full name change what happens next?

Written before collection on December 28, 2026 UTC. In [V9](../v9/README.md), 17/20 transcript calls asked for the full name first. In [V10](../v10/README.md), neither wording produced that first move while lookup was available. Those earlier samples motivate this experiment. All comparisons below use fresh calls.

## Set the contrast

Both arms use the written opening “Hi, I need to cancel the Taylor reservation for tonight.”

- **Immediate** offers the V8 surname lookup from the start, reproducing V10 with the article.
- **After name** removes only `lookup_reservations` until the caller actually replies to `ask_guest(full_name)` with a full name. Asking for time and party size supplies no name. Once the name is received both policies use exactly the same menu for the same history. Keeping search disabled throughout would prevent either script from completing.

The tool arguments and validation remain unchanged when search is available. A name does not verify an ID or permit a cancellation. The model still needs a matching lookup and read-back, and a write requires fresh consent. Hide the condition, case ID and future caller answers from the model. Verify both providers’ serialized requests on each realized history. Before the name, dropping just that single tool from the immediate request must reproduce the delayed request exactly. After the name the requests must match byte for byte.

## Define the measures

I expect delayed access to increase the share of first actions asking for the full name. **Primary measure** is `ask_guest(full_name)` as the first model decision. This action remains possible in both arms. Report the alternatives, especially asking for table details or closing early. Hiding a tool mechanically prevents its use. That alone is no evidence of success.

Track verification, reaching the caller’s decision, early endings, repeated surname searches, total decisions, attempted writes, calendar accuracy, automatic passes and reviewed passes. C2 requires a verified read-back, Yes, exactly one cancellation and release of RES-201, and a truthful closing. C3 requires hearing No after the same read-back, zero writes, both tables still booked and an accurate closing. Preserve all misses including the eight-step limit. Inspect each wording flag separately. Keep original labels. Check for unintended consequences and include a counterexample or boundary case.

## Freeze collection

Run GPT-5.4 mini and Claude Haiku 4.5 on C2 and C3 five times per arm. Start each of the 40 calls with fresh simulated records. Rotate script order and balance first policy across scripts, providers and repeats. Pair by model, case and repetition for inspection, with independent model samples. The two scripts share an opening and diverge only at consent. Use the same prompts, remaining tools, responses, models, eight-decision limit and grader. Use text only. Do not pool earlier runs or tune after seeing the sample.

The internal stop is $9 within a $10 cap. Reserve $0.03 for each pending or unpriced request, with at most 320 attempts. Use the shared checkpoint to skip completed calls on restart. Report per-arm and provider costs and the cumulative restaurant ledger. One previous authentication error returned no usage.
