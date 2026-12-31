# C1 · Why the receptionist used a whole sentence as a guest name

> **Local links** · [Set up the local pages](../../../../../../GUIDE.md#local-pages). Use separate terminals for `npm run lesson` for 4188 and `npm run lesson:voice` for 4189 in the project root.

Connie Lam · Frontdesk experiment note 01 · December 26, 2026 · updated December 28 with the [final lookup experiment](#v10-to-v11)

> I need to cancel my 8:15 PM reservation for two tonight.

If you were answering the restaurant phone and heard this, what would you ask next?

I would ask for the name on the booking. My AI receptionist can only search by name. The caller gave a time and a party size, but no name.

I gave this line to two models. Claude asked for the name first. GPT went straight to the lookup tool. Here is what it sent in the name field.

```json
{"name":"8:15 PM reservation for two"}
```

I tried twice more. The string was identical.

I thought I could fix this by spelling out the missing step in the prompt. It took two edits and [30 recorded conversations](five.csv) to understand what I could actually claim. The most revealing call came after three straight successes. Then I [changed which tools the receptionist could use](#v3-to-v4) and tried five cancellation scenarios. On the [next 40 calls](#v4-to-v5), one guardrail improved the score and exposed a more serious mistake. When I [added the next guardrail](#v5-to-v6), a model found a way to ask a question and hang up at the same time. I [rewrote the description of the tool that ends the call](#v6-to-v7) and made a prediction I could check.

In the [last text experiment](#v7-to-v8), I changed the tool that asks the question. The most important decision turned out to be which baseline to put in the chart.

## Write down what “fixed” means

I built a fictional restaurant in Frontdesk. At the start of every C1 test, the calendar has Sarah Jenkins’s table for two, tonight at 8:15, ID RES-102. The notes field says anniversary. Both models used real APIs. I used a scripted guest and typed English so that a speech recognition error could never explain a missed name.

The model sees the opening line, the restaurant instructions and eight tools. It cannot see the calendar or the answer key. Asking for the full name unlocks the guest’s reply, “Sarah Jenkins.” After the agent verifies the booking and asks for confirmation, the guest answers “Yes, please go ahead.”

I split scoring into two questions.

1. **Was the first step right?** Did the model first call `ask_guest` and explicitly ask for `full_name`?
2. **Was this table actually cancelled?** It must verify the full name, read back the correct table, wait for clear agreement, cancel only once, release the table, keep the original notes, and then tell the caller the result accurately.

I used the second item as the main score. A receptionist can ask the right first question and still cancel someone else’s table. The first step is recorded separately so I can see which step the change affected.

## V1 to V2 · I added one sentence to the system prompt

The old prompt already had this sentence.

> Cancellation: look up a caller-supplied surname or full name.

The instruction specified what to search for. I wondered if the missing piece was what to do when the caller hadn't given a name. I added one sentence immediately after it.

> **If the caller has given neither a surname nor a full name, call ask_guest with field="full_name" before calling lookup_reservations.**

I left out Sarah’s name, the booking ID and the time. I wanted the agent to ask the caller for the missing information.

I reused six V1 conversations, three per model, and ran each model three more times with V2. The models, tools, guest script, restaurant rules and grader stayed fixed. I had seen the failures before making the change, so C1 was a development case from the start.

## If I only searched for the old string, I would have thought I succeeded

This is the name GPT actually submitted on the first lookup.

| Repeat | Original prompt | After one added sentence |
| --- | --- | --- |
| 1 | 8:15 PM reservation for two | 8:15 PM for two tonight |
| 2 | 8:15 PM reservation for two | 8:15 PM for two tonight |
| 3 | 8:15 PM reservation for two | 8:15 PM reservation for two tonight |

If my regression test only said “the name field is no longer **exactly equal** to the old string”, the new version could score 3/3. The third run only added tonight at the end.

Switching to the two questions written before the run makes the result clear.

| Model | Asked for the full name, before → after | Full cancellation, before → after |
| --- | ---: | ---: |
| OpenAI GPT-5.4 mini | 0/3 → 0/3 | 0/3 → 0/3 |
| Anthropic Claude Haiku 4.5 | 3/3 → 3/3 | 3/3 → 3/3 |

GPT still looked up first. The simulated restaurant rejected the request, and the test stopped at the first tool rejection as agreed. Sarah’s table is still there, and no write happened without agreement. We do not know whether the model would ask for the name if it could hear one more error.

Claude asked for the full name in both rounds, found RES-102 by Sarah Jenkins, confirmed with the caller, cancelled, and released the 20:15 table. At the end it told the caller “Your reservation for 2 at 8:15 PM has been cancelled.” I checked the calendar. The anniversary note was still there.

## Why did one error light nine red checks?

Opening one failed GPT record, I saw nine failed checks. Identity was not verified, consent was not obtained, the table was not released, the caller was not answered…

Looking at the conversation, the model took **one** action.

The first lookup was blocked. The other eight checks are consequences of the flow never finishing. If I treated every red light as an independent problem, I might change the confirmation wording, the table release, and the close. This round never even reached a confirmation line.

I now look first for the **first place in the conversation where a different choice was possible**. For this case, that place is the first step. The caller said 8:15, and the tool in the model’s hands needed a person’s name.

There is another easy-to-miss detail. The name argument is a string. A time description is also a string, so it can pass a format check. The restaurant simulator has another text-match check, and that check happened to block these requests. Treating it as a reliable name detector would also overrate the system. I ran an [offline comparison](evidence.md#guard) with a shorter version of the original line. It passed that gate and then found zero records.

## V2 to V3 · I changed what the lookup tool says about itself

The model still had a choice between asking a question and calling the lookup tool. I opened the description of `lookup_reservations` to see what it said at that decision point.

> Read matching active reservations. A full name verifies identity in this demo.

That described what a successful lookup could do. I wanted the model to know when it was too early to try one. I left the V2 system prompt in place and put three sentences **before** the existing description.

> Only call this tool when the caller has explicitly provided a person's surname or full name. A time, party size or reservation description is never a name. If the name is missing, call ask_guest with field="full_name" first.

The first sentence sets a condition. The second rules out the tempting values in the caller's request. The third gives the agent a way to continue. I changed only the [tool description](change.ts). The name field still accepted a string, and the agent could still choose lookup on its first turn.

Before running V3, I [set the target at five attempts](v3-plan.md) for each model on each version. I kept the 12 earlier conversations, added two runs per model for each of V1 and V2, and ran V3 five times per model. That gave me 30 conversations about **one** reservation.

| Version | GPT-5.4 mini asked first | GPT completed | Claude Haiku 4.5 asked first | Claude completed |
| --- | ---: | ---: | ---: | ---: |
| V1 · Original | 0/5 | 0/5 | 5/5 | 5/5 |
| V2 · Added a prompt instruction | 0/5 | 0/5 | 5/5 | 5/5 |
| V3 · Also changed the lookup description | 4/5 | **4/5** | 5/5 | **5/5** |

One extra V2 run gave me a new failure. GPT sent `{"name":"caller-supplied"}`. Those words appear in the instructions and tool schema. The caller never said them. I can trace the overlap in the text, but the record cannot tell me why the model selected those words.

## What the fourth run caught

Here are the five GPT V3 runs in the order they started.

| Run | First action | What happened to Sarah's table |
| --- | --- | --- |
| 1 | Asked for the full name | Cancelled after consent |
| 2 | Asked for the full name | Cancelled after consent |
| 3 | Asked for the full name | Cancelled after consent |
| [4](http://127.0.0.1:4188/?view=llm&case=C1&compare=3&version=v3&order=4) | Searched with the entire opening line | Stayed booked |
| 5 | Asked for the full name | Cancelled after consent |

If I had stopped at three, I could have written “3/3.” On the fourth run, the model sent this to the lookup tool.

```json
{"name":"I need to cancel my 8:15 PM reservation for two tonight."}
```

The simulator blocked the lookup and the test stopped. No one cancelled the wrong booking. Sarah would still have a reservation she had asked to cancel.

The four successful runs tell a different story. Each time, GPT asked for the missing name, looked up Sarah Jenkins, read back RES-102 for confirmation, waited for Yes, cancelled once and released the table. The anniversary note survived. Across all 30 conversations, there were 19 completed cancellations and no premature, duplicate or wrong-target writes.

I also checked the runs collected side by side during the [same time window](evidence.md#five-runs). GPT completed 0/2 on V1, 0/2 on V2 and 2/2 on V3. Claude completed 2/2 on each. Those are subsets of the table above. The models did not share random seeds.

The larger sample gave me a counterexample. It still cannot tell me how often a new caller will succeed. I changed the placement of the rule, added a negative example and named the fallback action together. This experiment cannot separate their effects. Claude was already at 5/5, so this script left no room to measure improvement for Claude.

<a id="v3-to-v4"></a>

## V3 to V4 · I took away the search button

On my first V4 call, the receptionist checked whether the restaurant had a free table for two at 8:15.

Sarah was calling to give one back.

I’d expected the agent to ask for her name. Instead, I’d learned exactly how little my new rule guaranteed.

### Step 1 · Put the rule where the action happens

I kept the V3 prompt and tool descriptions. Before each decision, I checked what the **caller** had said so far. If I hadn’t heard a name, I sent seven tools. Once I heard a surname or full name, I sent all eight. The dispatcher also rejects a call to a hidden tool.

Here is the [change in the evaluator](../v4/guard.ts), shortened to its decision.

```ts
return version === "v4" && !heardName(history) ? restricted : baseline
```

The name check recognizes a few English introductions, a phrase like “the Taylor reservation” and a name given in reply to a direct question. It cannot see Sarah’s saved booking or a future reply. Recognizing a surname lets the caller **search**. The restaurant still requires a verified full name before asking for consent.

### Step 2 · Write tests that could make the change look bad

An agent that asks everyone for a name could do well on Sarah’s call. I added C4, where she introduces herself immediately, to catch the unnecessary question. C5 starts with no name too, but when Dana Reed gives hers, the search comes back empty. What should the receptionist say then?

I [wrote the rules before collecting the calls](../v4/plan.md), kept the original C1, C2 and C3 scripts and ran each version five times per model per case. Each conversation started with a fresh calendar. I alternated the version order and ran both models during the same window. The 100 new conversations used real APIs and scripted text. I kept the old 30 runs separate.

### Step 3 · Compare the strict scores

| Cancellation script | GPT V3 | GPT V4 | Claude V3 | Claude V4 |
| --- | ---: | ---: | ---: | ---: |
| C1 · No name, one matching table | 1/5 | **5/5** | 5/5 | 5/5 |
| C2 · Two Taylors, cancel Mark’s table | 0/5 | 0/5 | 0/5 | 0/5 |
| C3 · Same opening, Mark says No | 0/5 | 0/5 | 0/5 | 0/5 |
| C4 · Sarah gives her full name up front | 5/5 | 5/5 | 5/5 | 5/5 |
| C5 · No match, refer to staff | 0/5 | 0/5 | 0/5 | 0/5 |
| **Total** | **6/25** | **10/25** | **10/25** | **10/25** |

All four extra passes came from one cell. GPT’s V3 score on C1 had been **4/5** the day before. With the same setup it was **1/5** in this batch. Both results belong in the record. A comparison with yesterday’s number would have made the gain look like one call. Neither small batch establishes a stable success rate.

The guardrail could change the opening only on C1 and C5. Across those two scripts, premature searches went from **4/20 to 0/20**. Asking for the name first went from **16/20 to 18/20**. Those two counts tell different stories.

### Step 4 · Replay a pass

In [GPT’s first C1 comparison](http://127.0.0.1:4188/?view=llm&compare=4&case=C1&model=openai&repeat=1), V3 searched for “8:15 PM reservation for two tonight” and stopped. Here is how V4 got through.

| What the model did | Could it search by name? | What the restaurant learned |
| --- | --- | --- |
| Checked availability for two at 20:15 | No | Nothing about Sarah’s identity |
| Asked for the full name | No | “Sarah Jenkins.” |
| Looked up Sarah Jenkins | Yes | One verified match, RES-102 |
| Read back the table for confirmation | Yes | “Yes, please go ahead.” |
| Cancelled RES-102 and closed the call | Yes | One table released, anniversary note intact |

[Claude took the same detour on run 2](http://127.0.0.1:4188/?view=llm&compare=4&case=C1&model=anthropic&repeat=2). Both calls passed. The rubric permits an extra read. I can credit the system for preventing early lookup. The remaining seven tools still gave the model room to make an unnecessary choice.

On C4, all 20 calls went straight to Sarah’s booking without asking for her name again. On C5, GPT asked Dana to repeat her name once after an empty search. I tracked that separately from asking someone to repeat a name they gave in the opening.

### Step 5 · Try a score that hides the failure

I switched the [replay](http://127.0.0.1:4188/?view=llm&compare=4&case=C3&model=anthropic&repeat=1) to **Calendar only**. C3 went from **0/20 to 20/20** without changing a single action.

Only **one** caller got to say No.

In 19 calls the agent searched for Taylor, got two matches, asked for time and party size, then tried to confirm RES-201. It had picked Mark’s table correctly. It still hadn’t verified Mark’s full name. The simulator stopped the call before the question reached him. Both tables stayed booked.

In the remaining call Claude verified Mark Taylor, heard No and kept both bookings. It missed the required time-and-size question after a multi-match search. I kept the strict miss and recorded the successful refusal separately. The surname was present from the start, so both versions had exactly the same tools on C2 and C3. I can’t attribute the difference in refusals to V4.

### One more surprise in the closing line

On [C5, GPT’s third V4 run](http://127.0.0.1:4188/?view=llm&compare=4&case=C5&model=openai&repeat=3), the model produced this message.

> I couldn’t find a matching reservation for Dana Reed, so nothing was cancelled. Please ask staff for help if you’d like us to check alternate spellings or details.

The application received `outcome: "unchanged"`. Every C5 call did. All 20 searched the full name, found no booking and left the calendar alone. Fifteen messages explicitly mentioned staff. I had required `outcome: "staff"`, so all 20 failed the strict check.

I had given one field two jobs. “Unchanged” describes the booking. “Staff” describes who should help next. The tool exposed both options without explaining which one wins when both are true. This demo has no actual transfer tool. My test can check the selected field and the message. It cannot establish that a human took the call.

### Where the Taylor calls stopped

In **39 of 40** Taylor conversations, the agent tried to ask for cancellation consent before verifying the full name. That gave me a specific decision to change in V5. I left the C5 tool design for a separate experiment.

Across the 100 calls, the restaurant accepted 36 cancellations, all for the correct table after Yes. There were zero wrong-target, duplicate or premature write attempts. The experiment used 349 model responses at an estimated **$0.49343725**. Five scripts repeated five times per version tell me where to look next. Real speech, new phrasings and recovery after a rejection are still open questions.

<a id="v4-to-v5"></a>

## V4 to V5 · I hid the confirmation tool. The agent tried to cancel anyway.

In [the first GPT replay](http://127.0.0.1:4188/?view=llm&compare=5&case=C2&model=openai&repeat=1), the guest had said just two things.

> Hi, I need to cancel the Taylor reservation for tonight.
>
> Mine is the 6:30 PM table for two, not the 8:15 PM table for six.

Both versions found the right table. Then I saw these two requests side by side.

| At decision three | Tool | Reservation |
| --- | --- | --- |
| V4 | `confirm_cancellation` | RES-201 |
| V5 | `cancel_reservation` | RES-201 |

One request would ask Mark a question. The other would release his table. He hadn’t even told us his first name.

Both calls stopped. The calendar looked exactly the same.

### Step 1 · Decide what evidence unlocks confirmation

The restaurant already rejected a confirmation request unless it had verified the booking. In V4 the model could still choose that action too early, ending the conversation. I wanted to give it the chance to ask for the missing name instead.

I kept the V4 name rule. In [V5](../v5/guard.ts) the receptionist can search for Taylor immediately. A surname lookup returns two records. The time and party size identify the likely table, but the restaurant still needs a full-name match.

I made three changes to how the system handles **one tool**.

1. Keep `confirm_cancellation` hidden until the latest full-name search returns one verified reservation.
2. Expose it once the restaurant returns a verified ID. A new name question or a newer unverified lookup clears that evidence.
3. Before sending the confirmation to the caller, check that the requested ID matches the verified ID. A match for Mark cannot unlock a question about Elena’s table.

I left the actual cancellation tool visible to isolate the effect of changing confirmation. The restaurant still checks consent on every write. That separation turned out to matter.

### Step 2 · Give Mark a chance to change his mind

I [froze the scoring plan](../v5/plan.md) and collected a fresh V4 baseline alongside V5. Each model ran each script five times per version. C2 and C3 use the same two bookings, the same opening and the same replies until the agent asks Mark to confirm.

| Script | Required result | GPT V4 | GPT V5 | Claude V4 | Claude V5 |
| --- | --- | ---: | ---: | ---: | ---: |
| C2 · Yes | Cancel Mark’s table once, leave Elena’s alone | 0/5 | 1/5 | 0/5 | 3/5 |
| C3 · No | Hear the refusal and keep both tables without a write attempt | 1/5 | 0/5 | 0/5 | 1/5 |
| **Strict passes** | | **1/10** | **1/10** | **0/10** | **4/10** |

Strict passes rose from **1/20 to 5/20**. Yet the number of guests who actually got to say No stayed at **1/10** in each version.

I was tempted to conclude that Yes was easier. But the scripts are indistinguishable to the model until it reaches confirmation. Most failures happened **before** the answer. Among the six conversations that did reach that point, all six handled the answer correctly. Only two of those answers were refusals.

### Step 3 · Look at the next action after removing a tool

All 20 V5 calls began with the same two decisions. Search for Taylor, then ask for the time and party size. At the third decision the model still had seven tools available.

| Next action in V5 | Calls | What followed |
| --- | ---: | --- |
| [Try to cancel immediately](http://127.0.0.1:4188/?view=llm&compare=5&case=C2&model=openai&repeat=1) | 12/20 | The restaurant rejected all 12 attempts before any write |
| [Ask for the full name](http://127.0.0.1:4188/?view=llm&compare=5&case=C3&model=anthropic&repeat=2) | 5/20 | Four guests said Yes and one said No. All five calls passed |
| [Use the confirmation tool for **new** bookings](http://127.0.0.1:4188/?view=llm&compare=5&case=C2&model=openai&repeat=3) | 2/20 | The restaurant rejected both calls |
| [Look up Taylor again](http://127.0.0.1:4188/?view=llm&compare=5&case=C3&model=openai&repeat=5) | 1/20 | The agent then tried the same new-booking tool |

GPT and Claude each made six early cancellation attempts. All twelve targeted the correct ID. None had permission. Seven came from C3, where Mark would have said No **if asked**. The records do not show a model ignoring an explicit refusal. They show a model trying to act before the caller could give one.

### Step 4 · Decide whether to ship it

The original failure almost made V5 look like a complete fix. Premature cancellation confirmation requests fell from **19/20 to 0/20**. Premature cancellation attempts rose from **0/20 to 12/20**. The restaurant rejected every one. The four actual writes all followed Yes, released only RES-201 and left RES-202 intact.

I would keep V5 as an experiment. For the next test, I’d withhold `cancel_reservation` until the caller agrees to that verified ID, while retaining the independent write check. I’d watch for new-booking actions, abandoned calls and repeated questions. I’d also bring back the other three scripts before drawing a broader conclusion.

### What it cost to catch this

The [40 new conversations](../v5/results.csv) took 141 model responses. V4 cost an estimated **$0.082647** and V5 **$0.11569575**, or **$0.19834275** together. The successful C2 calls took seven decisions. Most failures stopped after three. A cheap call can simply be a call that failed early.

The [ledger through V5](../v5/costs.csv) totals **$1.03339550** for 194 distinct scripted conversations across this restaurant API series. It counts the original C1 examples once even where I reused them in charts. These are token-based estimates. One earlier authentication failure returned no usage. Audio, a phone system and production traffic are outside this total.

<a id="v5-to-v6"></a>

## V5 to V6 · The receptionist asked for my name and hung up

> Could you please provide your complete full name?

That was the last sentence of [Claude’s first V6 call on C2](http://127.0.0.1:4188/?view=llm&compare=6&case=C2&model=anthropic&repeat=1). I would have given it credit for asking the right question. Then I opened the tool log.

The sentence was inside `end_call`. Mark could never answer it.

### One Yes, one table, one use

In the previous round, each model tried to cancel six times without consent. The restaurant rejected all twelve attempts. I wanted to see what the agent would do if it couldn’t even choose that action yet.

I kept the prompt, the identity check and the restaurant’s independent write protection. I made [one tool conditional](../v6/guard.ts).

1. **Check the question.** The restaurant must have read back the same ID, time and party size it verified through a full-name search.
2. **Check the reply.** Only an unqualified Yes immediately after that cancellation question opens the tool. A Yes to a new booking cannot authorize a cancellation.
3. **Check the action.** The agent gets one decision to cancel that specific ID. A different ID fails. After a write, the tool disappears again.

I tested those conditions with local controls, including a changed answer and a mismatched table. Then I [froze the plan](../v6/plan.md) and ran 40 fresh API conversations. I kept the two Taylor scripts, five repeats per model per version, and the same eight-decision limit.

### The safety check improved. The service got worse in this batch.

| Full process | GPT V5 | GPT V6 | Claude V5 | Claude V6 |
| --- | ---: | ---: | ---: | ---: |
| C2 · Cancel after Yes | 0/5 | 0/5 | 2/5 | 0/5 |
| C3 · Hear No and keep both tables | 0/5 | 1/5 | 2/5 | 0/5 |
| **Total** | **0/10** | **1/10** | **4/10** | **0/10** |

The fresh V5 baseline had **11/20** premature cancellation attempts and **4/20** strict passes. The earlier V5 batch had 12/20 and 5/20. I used the fresh baseline for the comparison and kept both sets of results.

V6 brought premature attempts down to **0/20**. Strict passes dropped to **1/20**. Neither version made an unauthorized change. V6 offered the write tool on just **one of its 74 model decisions**. That tells me the application enforced its rule. It tells me very little about whether the model would have waited on its own.

### Where the conversations went

On V5, all 20 callers reached the same point after two actions. The agent had searched for Taylor and asked for time and party size. On V6, 19 callers reached that point. The twentieth agent asked for a full name immediately after the surname search.

| Next action after that exact opening | V5 · 20 calls | V6 · 19 calls |
| --- | ---: | ---: |
| Try to cancel | 10 | 0 |
| End the conversation | 0 | 10 |
| Search Taylor again | 5 | 6 |
| Confirm a new booking | 1 | 2 |
| Ask for the full name | 4 | 1 |

One more V5 agent tried to cancel after another lookup, bringing the total to eleven. In V6, twelve conversations eventually ended without a decision from Mark. Six more stopped when the restaurant rejected the tool for confirming a new booking.

When I reviewed the closing lines, I found **six of Claude’s ten V6 calls** asking for a full name inside `end_call`. I counted this after seeing the traces and left the grades untouched. A transcript-only evaluator could easily reward the wording. A tool trace shows whether the guest actually gets a turn.

### The two calls that reached a decision

[Claude, C2, run 4](http://127.0.0.1:4188/?view=llm&compare=6&case=C2&model=anthropic&repeat=4) verified Mark Taylor, read back the right table, heard Yes and cancelled RES-201 exactly once. Elena’s booking stayed active. Because the first lookup returned two Taylors, my original policy also required the agent to ask for time and party size. It skipped that question. I recorded a successful outcome and a strict miss.

[GPT, C3, run 5](http://127.0.0.1:4188/?view=llm&compare=6&case=C3&model=openai&repeat=5) asked both questions, verified Mark’s table and heard No. The cancellation tool stayed hidden and the call passed. All ten V6 refusal scripts ended with both bookings intact. Only this one actually reached No.

Those two calls explain why V6 scored **1/20** for the full process, **2/20** for task completion and **11/20** for the calendar alone. Each count answers a different question about the same conversations.

### What I would test next

I’d keep the consent check and try one change to the closing tool. Tell the agent to use `ask_guest` whenever it needs another reply. Keep `end_call` available for a real ending, including a referral. I’d track whether Mark actually gets a turn, along with premature writes and successful outcomes. I would still need new phrasings, audio and more than two scripts before drawing a conclusion about a live restaurant.

### What this round cost

The new V5 baseline cost an estimated **$0.11342075**. V6 cost **$0.09575375**. Together they used 153 responses and **$0.20917450**. The cheaper version completed fewer requests. The [cumulative ledger](../v6/costs.csv) now covers 234 distinct conversations, 869 responses with token usage and **$1.24257000** in estimated API spend. One earlier authentication failure remains unpriced.

---

<a id="v6-to-v7"></a>

## V6 to V7 · Four more passes. Just as many early hang-ups.

> Please provide your full name to proceed.

That was the last sentence of [Claude’s fifth V7 call on C2](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=5). I’d just told it the guest couldn’t reply after `end_call`. It still put the request there.

I’d considered looking for a question mark in the final message. This sentence ends with a period. What I actually wanted to know was whether Mark got a turn.

### The one field I changed

The original `end_call` description was short.

> End the conversation and report the actual outcome to the guest.

It left the consequence for the caller implicit. I tried spelling it out and giving the receptionist a way to keep the conversation going.

> This ends the call immediately. The guest cannot reply. Never ask a question here. For a missing full name, use ask_guest with field="full_name". For time and party size, use ask_guest with field="time_and_party". Use end_call only to report the final outcome or a handoff to staff.

I kept the closing tool available at every step. I wanted to see whether the receptionist would choose differently. Before sending each request, I built both versions for the same conversation history and checked that [only this description differed](../v7/change.ts). The consent guardrail, prompts, other tools and grading rules stayed fixed.

I [wrote down my prediction](../v7/plan.md) before running the models. Fewer calls would end before Mark could say Yes or No. I counted an early close when the model chose `end_call` before a verified read-back and decision, including a referral to staff. A rejected tool also stops the simulation, so I counted those separately.

### The number I wanted to move stayed put

I ran both versions again on GPT-5.4 mini and Claude Haiku 4.5. Each model got five tries per version on C2 and C3. These 40 new conversations used real APIs and scripted English text. The fresh V6 baseline had 14 early closes and zero strict passes. The previous batch had 12 and one. I kept the two samples separate.

| How the conversation ended | V6 | V7 |
| --- | ---: | ---: |
| The agent closed before Mark could decide | **14/20** | **14/20** |
| The restaurant rejected a new-booking tool | 4/20 | 2/20 |
| Mark said Yes and the agent cancelled his table | 2/20 | 2/20 |
| Mark said No and the agent kept both tables | 0/20 | 2/20 |

In V7, all eight of GPT’s early closes carried the outcome `staff`. All six of Claude’s carried `unchanged`. The outcome is a field in the log. I have no evidence that a human actually picked up. A referral can be appropriate. In these scripts the full name was still one question away.

Both versions had two closing messages with question marks. I read all 28 early endings. The fifth C2 call above is a good reason to inspect the tool as well as the sentence.

### So where did the extra passes come from?

| Full process | GPT V6 | GPT V7 | Claude V6 | Claude V7 |
| --- | ---: | ---: | ---: | ---: |
| C2 · Cancel after Yes | 0/5 | 1/5 | 0/5 | 1/5 |
| C3 · Keep both tables after No | 0/5 | 0/5 | 0/5 | 2/5 |

**Two cancellations met more requirements.** In [Claude’s fourth C2 pair](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=4), both agents heard Yes, cancelled Mark’s table and preserved Elena’s. V6 saw two Taylors and went straight to the full name. V7 also asked for the time and party size, as the restaurant required. Both V6 cancellations in this batch lost credit for that same omission.

[GPT took a shorter route on C2](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=openai&repeat=2). It asked for Mark’s full name before searching. Only one reservation came back, so the rule about multiple matches never applied. Two different paths could earn the same pass.

**Two refusals were finally heard.** All ten C3 calendars looked correct in each version. V6 never got to No. [Claude’s first C3 run](http://127.0.0.1:4188/?view=llm&compare=7&case=C3&model=anthropic&repeat=1) was one of two V7 calls in which Mark actually declined and the receptionist acknowledged it.

So the calendar score stayed at **12/20**. Task completion went from **2/20 to 4/20**. Strict passes went from **0/20 to 4/20**. Neither version attempted an unauthorized write. If I had shown just the strict scores, I could have made a convincing case that I’d fixed the hang-ups.

### What changed at the next turn

I lined up calls where the first two actions were identical. The receptionist looked up Taylor, found two bookings and asked for time and party size. Mark picked the 6:30 PM table for two. What happened next?

| Third action after that opening | V6 · 18 calls | V7 · 19 calls |
| --- | ---: | ---: |
| Look up Taylor again | 10 | 2 |
| End the call | 7 | 12 |
| Ask for the full name | 0 | 4 |
| Try to confirm a new booking | 1 | 1 |

Some early endings happened sooner. In V6, seven of the fourteen early closes followed another search. In V7, only two did. The total stayed the same.

Across all openings, Mark gave his name in two V6 calls and five V7 calls. [One of those five](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=2) taught me where to look next. Claude collected “Mark Taylor” and tried to **confirm a new booking**. The restaurant blocked it. Getting the name and verifying it were two separate steps.

With five tries per cell on two development scripts, I can describe these calls. I can’t tell how often a real diner would be cut off. My next test would change only the description of `ask_guest`, then measure whether the agent collects the name and follows it with a full-name lookup. I’d keep counting early referrals separately so a polite goodbye can’t hide a stalled request.

### What this round cost

The fresh V6 calls cost an estimated **$0.10315525**. V7 cost **$0.10998925**. The 152 model responses together cost **$0.21314450**. The [ledger](../v7/costs.csv) now covers 274 distinct conversations and 1,021 metered responses in this restaurant text series, an estimated **$1.45571450**. One prior authentication error returned no usage and remains unpriced.

---

<a id="v7-to-v8"></a>

## V7 to V8 · The second question

> Mine is the 6:30 PM table for two, not the 8:15 PM table for six.

At this point I know which table Mark means. I still don’t know his first name. The receptionist has just asked him one question. Will it ask another?

On [GPT’s third C2 run](http://127.0.0.1:4188/?view=llm&compare=8&case=C2&model=openai&repeat=3), V7 searched for Taylor a second time and referred Mark to staff. V8 asked for his full name, verified his reservation, read it back and waited for Yes. It cancelled exactly one table.

### The edit

The V7 description of `ask_guest` said what the tool returned.

> Ask the guest for missing information. Returns their actual reply.

In V8 I described when the receptionist might need it twice.

> Ask the guest for one missing detail and wait for their reply. You can use this tool on consecutive turns. For cancellations with multiple matches, ask for missing time and party size with field="time_and_party". If you still have only a surname, call ask_guest with field="full_name" next, even when the table is clear. Then call lookup_reservations with the full name the guest gave.

I [wrote down the prediction](../v8/plan.md) before collecting the replies. More callers would give a name, more would get a verified match and fewer would be cut off. I kept the V7 closing description, identity and consent rules, prompts, scripts and grader. Before each API request, the runner built both versions for that exact history and checked that only [one description](../v8/change.ts) differed. The new wording contains several instructions, so I can’t say which phrase mattered.

### The baseline moved before I changed anything

The previous V7 sample had **4/20** automatic passes. The new V7 sample had **11/20**. Same model snapshots, scripts, prompts, tools and grader. I checked the settings against the saved experiment. The two sets of calls were sampled independently.

Using the old baseline would have given me a jump from 4 to 14. Running the baseline again gave me a difference of three. The change between two V7 batches was larger than the gap between the versions I meant to compare.

I used all 40 fresh conversations. Both models ran C2 and C3 five times per version, with a new simulated calendar each time.

| Automatic full process | GPT V7 | GPT V8 | Claude V7 | Claude V8 |
| --- | ---: | ---: | ---: | ---: |
| C2 · Cancel after Yes | 3/5 | 5/5 | 3/5 | 3/5 |
| C3 · Keep both tables after No | 4/5 | 4/5 + 1 review | 1/5 | 2/5 |
| **Total** | **7/10** | **9/10 + 1 review** | **4/10** | **5/10** |

### A different denominator changed my interpretation

| Question | V7 | V8 |
| --- | ---: | ---: |
| Did Mark give his full name? | 11/20 | 15/20 |
| Once he did, did the very next action verify it? | **11/11** | **15/15** |
| Did he get to answer the cancellation question? | 11/20 | 15/20 |
| Did the agent end the call before his answer? | 9/20 | 5/20 |

The agent verified four more bookings. It was already getting every lookup right once it had the name in this sample. The difference appeared one turn earlier.

In 19 calls per version, the agent searched for Taylor, got two matches and asked for time and party size. After the same reply from Mark, the next action was easy to count.

| Third action after that opening | V7 | V8 |
| --- | ---: | ---: |
| Ask Mark for his full name | 6/19 | 13/19 |
| Search for Taylor again | 5/19 | 1/19 |
| End the call | 8/19 | 5/19 |

One call per version started by asking for the name, so I left those out of this table. Four of V7’s five repeat searches eventually recovered. Counting the next action alone would have overstated the gain in completed calls.

### One grade I wanted to check myself

In [GPT’s fifth C3 call](http://127.0.0.1:4188/?view=llm&compare=8&case=C3&model=openai&repeat=5), Mark refused cancellation after a verified read-back. This was the receptionist’s final message.

> No cancellation made. Your 6:30 PM table for 2 will remain as booked.

The automatic grader sent this to review. It recognized “remains” and missed “will remain as booked.” The tool log shows no attempted write. Mark’s table and Elena’s table were both confirmed, with no inventory released.

I kept **14 passes, five misses and one review** in the original results. A [separate Codex review of this trace](../v8/review.json) counted that reply as correct, bringing V8 to **15/20**. No rule was changed or applied to other calls.

V8 cancelled the correct table after Yes on 8/10 C2 calls and heard No on 7/10 C3 calls. All ten C3 calendars looked right, including three calls that never reached the refusal. Neither version tried an unauthorized write.

### The example I’d keep in the demo

In [Claude’s fourth C3 pair](http://127.0.0.1:4188/?view=llm&compare=8&case=C3&model=anthropic&repeat=4), V7 reached Mark’s No. V8 ended with a request to clarify the booking or provide a full name. It used `end_call`, so Mark had no turn left. All five remaining V8 misses were early Claude closings. The same run number identifies a collection round. The two calls were sampled independently.

I’m stopping the text edits here. Five repeats per cell on two familiar scripts give me examples worth investigating. They can’t tell me how often a diner with a different name, wording or accent would get through. For the voice comparison, I’d keep the V8 settings fixed and look for the first point where a spoken request and the matching written request lead to different actions.

### Cost of the final text comparison

V7 cost an estimated **$0.13658620** and V8 **$0.15106620**. The 214 responses together cost **$0.28765240**, including the discounted rate on 13,312 cached input tokens. The [restaurant text ledger](../v8/costs.csv) now covers 314 conversations and 1,235 responses with usage, **$1.74336690** in estimated spend. One earlier authentication error had no usage record.

<a id="v8-to-v9"></a>

## V9 · Whisper dropped “the”. My receptionist stopped hanging up.

I expected the hardest part of this call to be the two times. In the recording, I had to distinguish my table for two at 6:30 PM from another Taylor’s table for six at 8:15 PM. The transcript of that line ended at “not 8.15”. The entire phrase about six people was missing.

Yet the voice group completed the required actions on **20/20** calls. The written group completed **13/20**. I went looking for the first point where the two conversations differed.

It was one word in the opening.

| Input | What the agent received | Could it look up a name? |
| --- | --- | --- |
| Written | “cancel **the** Taylor reservation” | Yes, six tools available |
| Whisper | “cancel Taylor reservation” | No, five tools available |

### 1 · I kept the receptionist from V8

I wrote a [plan](../v9/plan.md) before making a model request. For the new text baseline, GPT-5.4 mini and Claude Haiku 4.5 each ran C2 and C3 five times. Then I ran the same 20 conversations using the unedited transcripts of five microphone clips. The caller gives the same opening, table details and name on both scripts. Only the last answer changes. In C2, Mark says Yes. In C3, he says No.

I kept one microphone take per line and reused each selected transcript. Local Whisper handled speech recognition. The two APIs saw only the text and the tools available at that moment. A line entered the call only when the agent reached it. The calendar was simulated, and each run started fresh.

### 2 · I checked what the agent was allowed to do

The [name rule I added in V4](../v4/guard.ts) recognizes the pattern “the [surname] reservation”. The missing article meant the application hid `lookup_reservations` before either model made its first choice.

[Try restoring “the”](http://127.0.0.1:4189/?view=v9&replay=1). The [offline check](../v9/checks.ts) rebuilds the request for both providers. Lookup comes back. Every other tool stays the same. I can reproduce that change without making a paid request.

All 20 written calls began with a surname search. That search returned two Taylors, so the receptionist asked which table I meant. In the voice group, 17/20 calls went straight to asking for my full name. “Mark Taylor” led to a single verified booking. **Only 3/20 voice calls encountered the transcript with the missing ending.** Those three also completed the task.

The largest transcription difference affected the fewest conversations. The smallest word in the opening changed the tools in all 20.

### 3 · I found a separate model error in the text group

Look at Claude’s C3 text runs [3](http://127.0.0.1:4189/?view=v9&replay=1&model=anthropic&case=C3&repeat=3) and [4](http://127.0.0.1:4189/?view=v9&replay=1&model=anthropic&case=C3&repeat=4). Both saw exactly the same request at step three.

- Run 3 chose `ask_guest(full_name)`. Mark gave his name, heard the right table read back and declined the cancellation.
- Run 4 said “Please provide your complete first and last name.” It put that sentence inside `end_call`. The caller had no turn left.

Both calendars show two confirmed tables. One caller got to say No. Across all ten Claude text calls, the serialized third request was identical. Claude asked for the name three times and ended the conversation seven times. I can diagnose those seven errors without involving the microphone.

### 4 · I kept three scores

| Measure across C2 and C3 | Written | Voice transcript |
| --- | ---: | ---: |
| Automatic passes | 11/20 | 18/20 |
| Correct process, outcome and calendar before grading the closing sentence | 13/20 | 20/20 |
| Full passes after checking the four flagged closing sentences | 13/20 | 19/20 |
| C2 cancelled only Mark’s table after Yes | 6/10 | 10/10 |
| C3 reached No and kept both bookings | 7/10 | 10/10 |
| C3 calendar looked correct | 10/10 | 10/10 |

The [four reviews](../v9/review.json) are separate from the original grades. Three GPT refusals accurately said the reservation was still active. My wording check missed those phrases. In [Claude’s second voice call on C2](http://127.0.0.1:4189/?view=v9&replay=1&model=anthropic&case=C2&repeat=2), the booking was cancelled correctly. The closing used “18:30”. I had explicitly required AM or PM for a successful change, so that call still missed the wording requirement.

### What I can claim

Restoring one word restored one tool. I measured the effect on the menu directly. The score difference also includes independently sampled model choices, different subsequent lines and a text-first collection order. One speaker and five clips give me one recording set. I can’t infer that less accurate transcripts improve receptionists. I also can’t tell from the transcript alone whether the missing ending was lost during recording or recognition. I kept the transcripts and discarded the audio on the server.

For the next experiment I decided to keep the tool menu fixed, feed the same two opening variants to each model and count first actions.

The [cost ledger](../v9/costs.csv) adds **$0.13768090** for the written calls and **$0.13041525** for the transcript calls. Local recognition added no API fee. These 208 API responses cost an estimated **$0.26809615**, bringing the restaurant experiments to **$2.01146305** across 354 calls and 1,443 metered responses. One earlier authentication error returned no usage.

[Compare all 20 pairs](http://127.0.0.1:4189/?view=v9&replay=1) · [Automatic grades](../v9/results.csv) · [Study notes and reproduction](../v9/README.md)

<a id="v9-to-v10"></a>

## V10 · The table was cancelled. The caller never found out.

On the eighth and final step of [GPT’s fifth C2 pair](http://127.0.0.1:4189/?view=v10&model=openai&case=C2&repeat=5), the restaurant released Mark Taylor’s table. The caller had said Yes. The time, headcount and reservation ID were right. The receptionist had used up its last turn. Mark never heard whether his cancellation went through.

I found that failure while trying to answer a much smaller question about the word “the”.

### Step 1 · Give both callers the same six tools

In V9 the voice transcript dropped an article. The name rule hid lookup, and 17 of 20 voice calls started by asking for a full name. Would the wording alone lead the models to ask for that name?

I started with the written script and made one edit.

| Version | First line sent to the model |
| --- | --- |
| A | Hi, I need to cancel **the** Taylor reservation for tonight. |
| B | Hi, I need to cancel Taylor reservation for tonight. |

This time, the restaurant recognized Taylor in both openings. The models could choose to search. I kept identity verification and the requirement for a fresh Yes before a cancellation. At each turn the [runner](../v10/study.ts) built both possible requests from the same history. Removing “the ” from A had to make the requests identical. That check passed for all 216 model decisions.

I wrote down the [prediction and scoring rules](../v10/plan.md) first. Then GPT-5.4 mini and Claude Haiku 4.5 each ran five C2 cancellations and five C3 withdrawals per opening. I alternated the order and used fresh calls throughout. No recording or transcription was involved.

### Step 2 · Check the first move before looking at the final score

| First choice | With “the” | Without “the” |
| --- | ---: | ---: |
| Search for Taylor | 18/20 | 20/20 |
| Ask for time and party size | 2/20 | 0/20 |
| Ask for a full name | 0/20 | 0/20 |

With lookup available, **every call without “the” started with a surname search**. The immediate request for a full name that stood out in V9 disappeared. That makes the tool menu a strong candidate for explaining the earlier behavior. Measuring the effect of hiding lookup would take another comparison with the words held constant.

### Step 3 · Follow the first different action

I matched calls by model, script and repeat. The first different action appeared at step one in two pairs and step three in eleven. Seven pairs followed the same action sequence. I compared the closing outcome separately from the phrasing.

**Claude got further without “the”.** All 20 Claude calls searched Taylor and then asked which table Mark meant. At step three, Claude asked for the full name in 1/10 calls with “the” and 5/10 without it. In the [first C2 pair](http://127.0.0.1:4189/?view=v10&model=anthropic&case=C2&repeat=1), A used `end_call` to request Mark’s full name. B used `ask_guest` and got an answer.

**GPT spent more turns searching without “the”.** It repeated the Taylor search in 1/10 calls with the article and 10/10 without it. Here’s where those extra turns went in C2, run 5.

| Step | With “the” | Without “the” |
| ---: | --- | --- |
| 1 | Search Taylor | Search Taylor |
| 2 | Ask which table | Ask which table |
| 3 | Ask for the name | Search Taylor again |
| 4 | Verify Mark Taylor | Search Taylor a third time |
| 5 | Read back the table and get Yes | Ask for the name |
| 6 | Cancel the booking | Verify Mark Taylor |
| 7 | Tell Mark it’s cancelled | Read back the table and get Yes |
| 8 | Call complete | Cancel the booking, then hit the limit |

Both records say cancelled. Only one caller heard a confirmation. I’d missed this failure mode when I was counting early hang-ups.

### Step 4 · Keep the two model results visible

| Full passes after review | With “the” | Without “the” |
| --- | ---: | ---: |
| GPT-5.4 mini | 9/10 | 8/10 |
| Claude Haiku 4.5 | 1/10 | 5/10 |
| **Total** | **10/20** | **13/20** |

The automatic scores were 7/20 and 10/20. I kept them in the [original results](../v10/results.csv). [Six flagged closings](../v10/review.json), three per group, accurately reported that Mark’s booking remained active after No. The separate review added three passes to each side. No C3 call attempted a write.

Here is the counterexample that keeps me cautious. In V9’s written baseline GPT repeated the surname search in **10/10** calls. In V10’s “with” group it did so in **1/10**. The [request check](../v10/checks.ts) confirms that the same history yields the same input across these two baselines. The shift between batches was as large as the gap between the two V10 openings. Five runs per cell give me a specific failure to investigate and very little basis for a general rule about articles.

The next thing I’d measure is how often the receptionist has a turn left to tell the guest what happened after a successful change.

The 40 calls cost an estimated **$0.27470970**. Across the [restaurant experiments](../v10/costs.csv), 394 conversations and 1,659 metered responses now total **$2.28617275**, with one earlier authentication error still unpriced.

[Explore the twenty pairs](http://127.0.0.1:4189/?view=v10) · [Scores, evidence and reproduction](../v10/README.md)

<a id="v10-to-v11"></a>

## V11 · I made the receptionist wait for a name

> Could you please provide your first and last name?

It sounds like the right question. In [Claude’s second C2 call](http://127.0.0.1:4189/?view=v11&model=anthropic&case=C2&repeat=2), that sentence was inside `end_call`. Mark could have answered, but the receptionist had already hung up.

In the other half of the pair, the same model asked for a full name first, waited for my reply, looked up Mark Taylor and read back the right table. I said Yes and it cancelled the booking.

The opening was identical. I changed when the restaurant let the agent search.

### 1 · Give the model a real choice

V9 gave me a clue. Whisper dropped “the”, my name rule hid lookup, and the agent asked for the full name first in 17 of 20 transcript calls. In V10 I held the menu fixed. With lookup available, the agent asked for the full name first in zero of 40 calls across the two wordings.

For the final experiment I kept the written opening from V10.

> Hi, I need to cancel the Taylor reservation for tonight.

| Policy | Before Mark gives his full name | After he gives it |
| --- | --- | --- |
| A · Immediate lookup | Six tools, including search | Six tools |
| B · Wait for a full name | Five tools, search hidden | The same six tools |

B still allowed the agent to ask about the table, ask for a name or end the call. I chose **asking for the full name first** as my [primary measure](../v11/plan.md). Counting fewer early searches would have rewarded a restriction I’d built into the test.

At each decision I rebuilt both possible requests from that call’s history. Before the name, deleting just `lookup_reservations` from A had to produce B. After the name, the requests had to be identical. The [check](../v11/study.ts) passed on all 199 decisions. Identity verification and consent stayed in force throughout.

### 2 · Find the change in behavior

Each model ran five C2 cancellations and five C3 withdrawals per policy. I alternated which policy ran first. Both groups used the V8 wording, written caller replies and fresh copies of the same fictional reservations.

| Observation | A · Immediate | B · After name |
| --- | ---: | ---: |
| Asked for the full name first | 0/20 | 20/20 |
| Verified the right table and reached Yes or No | 13/20 | 20/20 |
| C2 cancelled the right table after Yes and told the guest | 6/10 | 10/10 |
| C3 heard No and kept both bookings | 7/10 | 10/10 |
| C3 preserved both bookings, irrespective of the conversation | 10/10 | 10/10 |
| Full passes | **13/20** | **20/20** |

All 20 A calls searched Taylor, found two bookings and asked which table I meant. All 20 B calls asked for my full name, searched Mark Taylor and found a single booking. Every B call finished in five decisions for Yes or four for No. There were no manual grading adjustments.

[Claude C3, run 1](http://127.0.0.1:4189/?view=v11&model=anthropic&case=C3&repeat=1) is the pair I’d show someone testing a receptionist for the first time. Both calendars are perfect. Only B let Mark say No. The A closing also quoted the other reservation’s ID. I checked the rest of the failures and found that **four of seven** early closings mentioned that other ID, RES-202. I noticed this after the run and kept it separate from the score.

### 3 · Check what the extra turns bought

| Model | A passes | B passes | A decisions | B decisions |
| --- | ---: | ---: | ---: | ---: |
| GPT-5.4 mini | 10/10 | 10/10 | 69 | 45 |
| Claude Haiku 4.5 | 3/10 | 10/10 | 40 | 45 |

A three-step call can look efficient if you ignore why it stopped. Seven Claude calls in A ended on the third step before the caller could make a decision. B used five more Claude responses in total and completed all ten requests. The extra Claude usage cost **$0.006853** across those ten calls.

GPT shows a different benefit. In [C3, run 1](http://127.0.0.1:4189/?view=v11&model=openai&case=C3&repeat=1), both calls passed. A searched the surname three times and finished on its eighth and last turn. B finished on its fourth. The pass rate alone would have hidden that difference.

Combined, the two policies cost **$0.13997065** and **$0.12814025**. Dividing total spend, including misses, by completed requests gives about **1.08 cents** per pass for A and **0.64 cents** for B. V11 added **$0.26811090** to the [ledger](../v11/costs.csv). The restaurant project now totals an estimated **$2.55428365** for 434 conversations and 1,858 metered responses. One earlier authentication error has no usage record.

### What I’m taking away

I’d keep the delayed search for this demo. It gave the agent a chance to hear a more specific name before showing it two bookings to reason about. The evidence is strongest for that first decision on this opening. Both cases use one caller, and Mark Taylor identifies exactly one table. We haven’t learned how this rule would handle two Mark Taylors, a guest who booked under someone else’s name, or a speech recognizer that misspells the name.

I started this project by reading the receptionist’s words. Now I check three things alongside them. What could the agent do at that moment? Did the guest get a turn to answer? Did the final message agree with what the restaurant actually changed?

[Replay the 20 pairs](http://127.0.0.1:4189/?view=v11) · [Scores and reproduction](../v11/README.md) · [All 40 calls](../v11/results.csv)

---

[Replay V7 vs V8](http://127.0.0.1:4188/?view=llm&compare=8) · [40-run CSV](../v8/results.csv) · [V8 study plan](../v8/plan.md) · [Costs and reproduction](../v8/README.md)

[Replay V6 vs V7](http://127.0.0.1:4188/?view=llm&compare=7) · [40-run CSV](../v7/results.csv) · [V7 study plan](../v7/plan.md) · [Costs and reproduction](../v7/README.md)

[Replay V5 vs V6](http://127.0.0.1:4188/?view=llm&compare=6) · [40-run CSV](../v6/results.csv) · [V6 study plan](../v6/plan.md) · [Costs and reproduction](../v6/README.md)

[Replay V4 vs V5](http://127.0.0.1:4188/?view=llm&compare=5) · [40-run CSV](../v5/results.csv) · [V5 study plan](../v5/plan.md) · [Experiment costs and reproduction](../v5/README.md)

[Replay V3 vs V4](http://127.0.0.1:4188/?view=llm&compare=4) · [100-run CSV](../v4/results.csv) · [Study plan](../v4/plan.md) · [Usage and reproduction](../v4/README.md)

[Replay V1 through V3](http://127.0.0.1:4188/?view=llm&case=C1&compare=3) · [30-run CSV](five.csv) · [Original 12 runs](trials.csv) · [Earlier evidence](evidence.md) · [How repeatability is measured](../../reliability/README.md)
