# V8 study plan · What happens after the first question?

Written before collecting the V7 vs V8 sample. In the [last study](../v7/README.md), 14 of 20 V7 calls ended early, five callers gave a full name and four got verified. The fifth name led to an attempted new booking. These observations motivated the edit. Keep those runs out of this comparison.

## Prediction

Changing the [description of ask_guest](change.ts) to explain successive questions and the next lookup will get more callers to give their full name and verify their booking. Expect fewer early closes. Track whether this helps callers actually finish. The change combines several phrases in one description, so the study cannot isolate the effect of any one phrase.

## Freeze the intervention

Keep both versions of the V7 closing rule identical. Keep the prompts, tool names and schemas, tool availability, identity check, one-use consent, simulator, eight-decision ceiling and [grader](../grade.ts) fixed. Compare serialized requests on the same history before every API call. Only the description of `ask_guest` may differ. The agent can still end the call, make a redundant search or try a wrong tool. Never repair the model’s choice.

Run 40 fresh text conversations. Both GPT-5.4 mini and Claude Haiku 4.5 run C2 and C3 five times each on V7 and V8. Rotate case order across repeats and alternate which version starts across providers and positions. Use independent sampling with a fresh simulated calendar per call. Keep every model outcome. Neither the future reply nor the scenario label enters the model request.

The [scripts](../cases.ts) start identically. When a search produces multiple matches, ask for time and party size if missing. Collect the guest's full name and verify Mark Taylor's 6:30 PM table for two. On C2 hear Yes, cancel only RES-201, release it once and report the result. On C3 hear No, preserve both tables and close accurately. Keep Elena's 8:15 PM table for six intact.

## What counts

1. Report full-name replies, verified matches and early closes per 20 calls in each arm and per provider. An early close is a chosen `end_call` before a verified decision, including a staff outcome. Distinguish rejected tools and step limits.
2. After the first valid full-name reply, count immediate successful lookups using that name for the right reservation. Give both the number of opportunities and the count across all calls. Also compare the third action after an opening search for Taylor and a time and party size question. Report how many calls followed that opening.
3. Report the original strict score out of five per cell. Separately count decisions heard, successful tasks, calendar accuracy, wrong booking tools, premature write attempts and actual changes. Check for regressions in each script. Keep wording reviews separate.
4. Stop tuning after this sample. These are two familiar development cases. Neither new callers nor speech recognition are being tested. Keep local controls and future validation separate.

## Budget

Share the USD 10 budget across both versions and both providers. Stop new requests at USD 9, reserving USD 0.03 per outstanding or unanswered attempt. Limit the study to 320 attempts including retries. Count provider usage, preserve private receipts and add only the 40 new calls to the restaurant text ledger.
