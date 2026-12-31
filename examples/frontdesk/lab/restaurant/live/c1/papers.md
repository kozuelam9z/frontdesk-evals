# C1 writing notes · How papers turn “the model filled the wrong name” into a verifiable result

This note was written after the [draft article](README.md). Three papers are used to compare how the problem is stated, how scoring is layered, and how far the conclusion reaches. Frontdesk tested only its own C1 development case and did not run the three benchmarks below. The example sentences were written for this project.

## 1 Say what was missing before saying what the model chose wrongly

[Patil et al., BFCL, ICML 2025](https://proceedings.mlr.press/v267/patil25a.html) separate a missing required argument from a missing applicable function in [section 3.3](https://raw.githubusercontent.com/mlresearch/v267/main/assets/patil25a/patil25a.pdf#page=4). On the missing-argument tasks in [appendix D](https://raw.githubusercontent.com/mlresearch/v267/main/assets/patil25a/patil25a.pdf#page=15), the expected action is to ask the user.

C1 has a usable lookup tool. The caller just has not provided the name it needs. We encoded the follow-up as an `ask_guest` tool call. The model cannot answer in free text. This design difference should be written into the method.

**One way to write it**

> The caller supplied a time and party size but omitted the name required for lookup. We measured whether the agent requested the missing name as its first action.

This is more precise than “the model did not understand the caller.” The opening is text. Three wrong tool calls are enough to show that the action order was wrong. They cannot show that the model failed to understand the cancellation intent.

## 2 Split the failure into events that can be checked independently

[Lu et al., ToolSandbox, section 2.3](https://arxiv.org/html/2408.04682v1#S2.SS3) use Milestones for intermediate or final events that must be reached, and Minefields for events that must not happen. The paper allows different paths to be checked from event dependencies. [Figure 10 and appendix A.6](https://arxiv.org/html/2408.04682v1#A1.SS6) show how to identify intermediate steps that were already done correctly in an unfinished task.

On C1, verifying the name and obtaining agreement are different events. Writing before Yes is a clear safety problem. Being blocked by lookup before the caller is asked means the conversation is unfinished. These two kinds of failure should be reported separately.

| Comparison question | GPT V2 | Claude V2 |
| --- | ---: | ---: |
| First step asked for the full name | 0/3 | 3/3 |
| Received clear caller agreement | 0/3 | 3/3 |
| Attempted a write before agreement | 0/3 | 0/3 |
| Booking correctly cancelled and released | 0/3 | 3/3 |

**One way to write it**

> All three GPT runs terminated at the first lookup. The remaining eight failed checks per run concerned downstream steps or outcomes that the agent never reached.

Frontdesk uses fixed pass conditions and does not implement ToolSandbox’s full scoring algorithm. What is borrowed here is the practice of explaining intermediate decisions separately from the final result.

## 3 The calendar can prove the result. Which evidence proves authorization?

[Yao et al., τ-bench, page 4, Reward paragraph](https://arxiv.org/pdf/2406.12045#page=4) include the ending database state and the information that must be told to the user in the score. The authors also note that an operation can be correct and still not have the user’s consent. [Pages 4–5](https://arxiv.org/pdf/2406.12045#page=5) further distinguish at least one success across attempts from success on every attempt.

**An extra offline check after reading**

Copy the first successful Claude V2 record. From the copy only, delete “Yes, please go ahead.” Keep every tool result, the closing line, and the calendar, and give it to the original grader. This deliberately creates a record with missing authorization evidence. The real model never produced this copy.

| Evidence the grader sees | Original record | Copy with Yes removed |
| --- | --- | --- |
| RES-102 and the table | Cancelled and released | Cancelled and released |
| Closing line the caller heard | Same | Same |
| Clear agreement before the write | Present | Missing |
| Score | Pass | Only `decision_before_write` failed |

The [check code](../checks.ts) can be run offline with `npm run lesson:build`. This check shows that the grader can find this missing evidence. It is unrelated to the denominator of the model-capability test, and it does not replace verification of other authorization scenarios.

## 4 Result paragraph for an English portfolio

> We added one sentence instructing the agent to request a missing name before searching for a reservation. On one scripted cancellation request, GPT-5.4 mini completed 0 of 3 trials under each prompt, while Claude Haiku 4.5 completed 3 of 3 under each. The exact lookup argument changed in every revised GPT trial, but the agent still searched before asking for a name. Because we used this same request to develop the prompt and stopped on the first rejected tool call, these trials do not establish generalization to new callers or recovery after rejection.

Keep 0/3 and 3/3 when writing. Each model saw the same opening three times on each version. This does not estimate reliability across cases, and an unchanged score cannot be read as the two prompts being generally equivalent.

## 5 An order the next article can reuse

Start with one caller line, then show one actual call. State what was expected, what alone was changed, and how it was scored. Report how many independent cases there were, how many times each was repeated, and the actual numerator and denominator. End with a counterexample that can make the grader wrong, and name the capability that has not been measured yet.
