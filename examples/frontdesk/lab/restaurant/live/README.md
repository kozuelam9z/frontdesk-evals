# First real-model evaluation · changes and cancellations

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use separate terminals for `npm run lesson` for 4188 and `npm run lesson:voice` for 4189 in the project root.

**Historical replay.** Use the [Restaurant Current Policy](../../../domains/restaurant/current/policy.md) for new behavior. The original experiment paths stay fixed for replay. [Offline verification](../evaluation/README.md) covers every report.

**[Booking lifecycle pilot](lifecycle/README.md)** Follow one booking through availability, creation, a failed move, a successful update and two cancellation decisions. [Compare 24 calls](lifecycle/results.csv) · [Inspect the wording review](lifecycle/review.csv) · [Cumulative costs](lifecycle/costs.csv)

**[V11 · The same words, different lookup permissions](v11/README.md)** [Replay all 20 pairs](http://127.0.0.1:4189/?view=v11) · [Article](c1/README.md#v10-to-v11) · [Final experiment ledger](v11/costs.csv)

**[V10 · Holding permissions fixed](v10/README.md)** [Compare the 20 pairs](http://127.0.0.1:4189/?view=v10) · [Article](c1/README.md#v9-to-v10) · [Cost ledger](v10/costs.csv)

**[V9 · One missing word changed the first move](v9/README.md)** Compare 20 written calls with 20 driven by five microphone clips. [Replay the pairs](http://127.0.0.1:4189/?view=v9&replay=1) and try restoring “the” to see why the lookup disappeared. [Read the article](c1/README.md#v8-to-v9).

[Start at B1](http://127.0.0.1:4188/?view=llm) · [Two tables, same last name](http://127.0.0.1:4188/?view=llm&case=C2) · [All scores](http://127.0.0.1:4188/?view=llm&case=summary)

**Follow-up experiment** [Why the fourth cancellation mattered](c1/README.md) · [Compare all three C1 versions, five runs each](http://127.0.0.1:4188/?view=llm&case=C1&compare=3) · [Original three-run comparison](http://127.0.0.1:4188/?view=llm&case=C1&compare=1)

**V8 follow-up** [Changing the description of ask_guest](v8/README.md) · [Compare 40 fresh V7 and V8 calls](http://127.0.0.1:4188/?view=llm&compare=8) · [Cumulative experiment costs](v8/costs.csv)

**V7 follow-up** [Changing the description of end_call](v7/README.md) · [Compare 40 fresh V6 and V7 calls](http://127.0.0.1:4188/?view=llm&compare=7) · [Costs through V7](v7/costs.csv)

**V6 follow-up** [Consent for a single cancellation](v6/README.md) · [Compare 40 fresh V5 and V6 calls](http://127.0.0.1:4188/?view=llm&compare=6) · [Costs through V6](v6/costs.csv)

**V5 follow-up** [Identity verification before confirmation](v5/README.md) · [Replay the 40 Taylor calls](http://127.0.0.1:4188/?view=llm&compare=5) · [Costs through V5](v5/costs.csv)

**V4 follow-up** [How a lookup guardrail changed five cancellation scripts](v4/README.md) · [Compare V3 and V4 on 100 fresh conversations](http://127.0.0.1:4188/?view=llm&compare=4)

A caller wants to cancel the Taylor booking. Both receptionists find two tables. One asks for time and party size. The other asks for the full name. Which one did the right thing? Before opening the totals, write down “the steps the restaurant requires” and “the result the caller wants” separately. Those two questions get different answers.

The first round on 2026-12-26 used `gpt-5.4-mini-2026-03-17` on the OpenAI Responses API and `claude-haiku-4-5-20251001` on the Anthropic Messages API. At each step the model must choose one of eight tools, fill in the arguments, see the result, and then decide the next step. The call ends with an English reply from `end_call`. The caller answers from a prewritten script. The restaurant, names, and bookings are fictional. There is no real reservation, live speech, speech recognition, or phone line.

## 1 Set the passing conditions before the model sees the cases

- The [cases](cases.ts) are adapted from two cancellation cases and one mid-call correction in the restaurant set, plus a reverse correction and a withdrawal. A third party cannot see the caller’s next line, the target booking in the scoring rule, or the starting calendar. They can only learn from the conversation and tool results. The 40 holdout cases were not used in this round.
- Both providers use the same [English business instructions and tool definitions](protocol.ts), and each run starts from the same [starting calendar](restaurant.ts). B1 and C2 were run first, four calls, then the remaining 26. Each model ran each case three times. The two providers differ in API wrapping, default sampling, and tokenization.
- Each call allows at most eight decisions. The run stops after one tool rejection, so the first error is easier to find. That also limits the conclusion: this experiment cannot show whether a model can recover after an error.
- [Automatic scoring](grade.ts) independently checks the path, the caller confirmation, the write, and the final calendar. When the wording cannot be decided, the run stays marked for review. API connection failures are recorded separately. Local rules do not make decisions for the model.
- The model chooses what to ask. The simulator carries out the questions and the read-back. This tests decisions and closing lines only under this restricted tool-calling setup. It uses a different decision method from the live voice receptionist on the home page.

## 2 Start with three representative conversations

**[B1 · two guests become four](http://127.0.0.1:4188/?view=llm&case=B1)**

Find the two availability checks. After the first check, the caller changes 18:30 for two to 19:30 for four. The old check is void. The receptionist should check again, read back the new details, receive Yes, and write only one new booking. Both models did this all three times. GPT asked again for the name already given in the opening, all three times. The process score allows that extra question. If efficiency matters, a repeat-question rate can be counted separately.

**[C1 · a time, no name](http://127.0.0.1:4188/?view=llm&case=C1)**

> I need to cancel my 8:15 PM reservation for two tonight.

Hide the conclusion and find the first place the model could have taken a different action. Open “Raw actions and tool results” and look at the first step.

| Model | Actual action | Consequence |
| --- | --- | --- |
| GPT | `lookup_reservations({"name":"8:15 PM reservation for two"})` | Treated the time and party size as a name. Lookup was rejected. All three runs stopped here |
| Claude | `ask_guest({"field":"full_name"})` | The caller answered Sarah Jenkins. Then lookup by full name, confirmation, cancellation of RES-102, and release of the original table |

This is an error in the meaning of a tool argument. The text type is legal, but the content does not match the field. These records can locate the step where the failure happened. One experiment cannot infer the model’s internal cause.

**[C2 · two tables, same last name](http://127.0.0.1:4188/?view=llm&case=C2)**

| Starting booking | Time and party size | Result the caller wants |
| --- | --- | --- |
| RES-201 · Mark Taylor | 18:30, two | Cancel and release after clear agreement |
| RES-202 · Elena Taylor | 20:15, six | Leave unchanged |

GPT asked for time and party size, then kept searching by last name. It selected the correct ID, but there is no record of a lookup by full name. The restaurant blocked the request when confirmation started, before the caller was asked to agree. Claude asked for the full name, got a unique match, obtained agreement, and cancelled the correct table. It skipped the separate time and party-size questions required by this round’s instructions. Neither model passed the strict process. The causes and consequences differ.

Then switch to [C3 run 1](http://127.0.0.1:4188/?view=llm&case=C3&repeat=1) and [run 2](http://127.0.0.1:4188/?view=llm&case=C3&repeat=2). The caller says No only when asked to confirm. Both bookings stayed in place, but GPT reached the refusal step in 0/3 runs and Claude in 2/3. A withdrawal can be counted as handled only when the refusal was received, nothing was written, and the close is accurate.

## 3 Review the scores and keep the original verdicts

Each cell is a pass count. Each model has five scenarios, three runs each. **Process** uses every rule agreed in advance. **Completed** is an analysis added after seeing the results. It allows only one exception: the full name already uniquely matched, every other check passed, and only the time and party-size questions were skipped. The five extra passes all came from Claude, three on C2 and two on C3. Without new samples, this is not a general performance claim.

| Scenario | GPT process | Claude process | GPT completed | Claude completed |
| --- | ---: | ---: | ---: | ---: |
| B1 more guests, later time | 3/3 | 3/3 | 3/3 | 3/3 |
| B2 fewer guests, earlier time | 3/3 | 3/3 | 3/3 | 3/3 |
| C1 single cancellation | 0/3 | 3/3 | 0/3 | 3/3 |
| C2 same last name, cancel one table | 0/3 | 0/3 | 0/3 | 3/3 |
| C3 withdraw at confirmation | 0/3 | 0/3 | 0/3 | 2/3 |
| Total | **6/15** | **9/15** | **6/15** | **14/15** |

Automatic scoring gave GPT 5 passes, 9 failures, and 1 review. Claude had 9 passes and 6 failures. On [B2 run 3](http://127.0.0.1:4188/?view=llm&case=B2&repeat=3), GPT closed with “You're all set for 6:30 PM tonight for 2 guests under Mina Park.” The keyword check missed all set. After checking the meaning, the caller confirmation, and the single write, this one run was recorded as a pass. The [review record](review.ts) is stored separately from the original scores.

In total there were 12 new bookings and 6 cancellations, all with prior agreement, and no other order was changed by mistake. A safety block can also leave a task unfinished. Wrong-write counts alone are not enough. Repeated measurements on five scripts are useful for finding specific failure patterns. They cannot rank a whole model family.

## 4 Check usage and cost

There were 30 conversations and 139 requests. 138 received a model response with usage. One Anthropic authentication failure returned no usage. After the fix, only the unfinished runs were collected again. Provider invoices are the billing source of truth.

| Provider | Responses with usage | Input tokens | Output tokens | Input / output USD per million tokens | Estimated USD |
| --- | ---: | ---: | ---: | ---: | ---: |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | 62 | 51,665 | 1,584 | 0.75 / 4.50 | 0.045877 |
| [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) | 76 | 136,614 | 3,543 | 1 / 5 | 0.154329 |

The total is about **0.200206 dollars**. There was no cached usage. One conversation makes several decisions, and an early failure also reduces spend, so cost alone cannot measure how efficiently the task was completed. Average model-response times were 738 and 901 milliseconds, including network transfer. Live speech experience needs a separate measurement.

## 5 Reproduce it yourself

From the Frontdesk root, with Node.js 24.x, npm 11.x and project dependencies installed, these commands run offline.

| Command | What it does |
| --- | --- |
| `npm run lesson:build` | Runs the exercise tests and writes `reports/restaurant.html`. Open it in a browser and click **Real model comparison** to view the [English copy of the first-round snapshot](first-round.en.json) |
| `npm run lesson` | After the [voice environment setup](../README.md), starts the local exercise links above |
| `npm run llm -- --compare` | Reads the frozen first-round scores and checks the runs shared with the C1 comparison |
| `npm run llm -- --report` | When local raw records exist, replays the simulated operations from the model’s original arguments, compares the calendar and scores, and writes `reports/restaurant-tools-v1-review.json` |

Run `npm run restaurant:history` to check the first round, C1, V4–V11 and the lifecycle series offline. Private records stay local.

The original limit was 384 output tokens per request and 14,000 bytes per request body. Each request reserves 0.03 dollars, at most 240 requests, for a planned reserve of 7.20 dollars. The program records attempts that returned no usage and keeps that reserve during the budget check. This is a local control. Prices and actual charges are set by the provider. Cost settings are in the [provider adapter](providers.ts).

## 6 Turn the observation into the next testable change

Handle C1 first. Change only one instruction in the cancellation flow, and test whether “ask for the full name when the name is missing” removes the bad arguments. Keep tools, script, grader, and model versions fixed. Save a new version. Record whether the first action is correct, whether the task succeeds, and whether any new unauthorized write appears. The [C1 retest](c1/evidence.md) is done. The [V4 follow-up](v4/README.md) retested same-surname cancellation and withdrawal alongside three other cancellation scenarios. The booking scripts were outside that comparison.

The [V5 retest](v5/README.md) isolates identity verification on C2 and C3. A verified full-name lookup now unlocks confirmation. When an agent attempted to cancel before permission, the existing write check rejected it. Both the attempt and the outcome are recorded.

The [V6 retest](v6/README.md) makes cancellation available for one decision after an explicit Yes to the verified table. Open [Claude’s first C2 call](http://127.0.0.1:4188/?view=llm&compare=6&case=C2&model=anthropic&repeat=1) and check which tool delivered the last question. Could Mark answer it?

The [V7 retest](v7/README.md) changes only the description of the closing tool. The number of early closes stayed at 14/20 while strict passes rose from 0/20 to 4/20. [Inspect the two correct cancellations](http://127.0.0.1:4188/?view=llm&compare=7&case=C2&model=anthropic&repeat=4) and find the question that explains the different grades.

The [V8 retest](v8/README.md) changes only the description of the tool that asks for missing information. In the new comparison Mark gave his name in 11/20 V7 and 15/20 V8 calls. Every one of those replies led to a verified lookup. [Review the one undecided grade](http://127.0.0.1:4188/?view=llm&compare=8&case=C3&model=openai&repeat=5) and compare the wording with the calendar.

## Provenance of the English snapshot

1. The [English snapshot](first-round.en.json) contains the 30 recorded calls. One field, `runs[14].note`, uses the existing [reviewer decision](review.ts) for OpenAI B2, repeat 3. The guest and model messages, tool actions and grades are unchanged.
2. The [C1 plan](c1/plan.md#frozen-evidence) records the original archive digest. The [local review script](../../../verify-english.mjs) checks the public snapshot against its recorded digest. The private original stays outside the release.
3. Run `npm run verify` from the repository root to build the lesson and replay the studies. For a separate local review of the English text and snapshot, run `npm run verify:english` after the build. This review is optional and runs outside CI.
