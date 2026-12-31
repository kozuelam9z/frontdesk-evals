# Reading notes · How do you know the evaluation cases were scored correctly?

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

James Zhu published [All Benchmarks are Slop (Except Mine)](https://x.com/JamesZhu1102/status/2136118961024745676) on December 24, 2026. This note was read from the [full text collected by Digest](https://digest.hustwj.com/articles/All%20Benchmarks%20are%20Slop%20%28Except%20Mine%29). The reprint points to the same X post. The [Benchmarks’ Last Exam](https://benchmarks-last-exam.com/) pages and the team’s [SkillsBench analysis](https://benchmarks-last-exam.com/blog/skillsbench-skill-gains/) mentioned in the article were also checked. Recorded 2026-12-26.

## Three questions worth keeping

- If the score were hidden and I only had the user request, available tools, and execution record, would I call it a success?
- If the business facts stay and only the wording changes, should the score change? If the surface format stays and only one important fact is wrong, does the score change?
- After finding examples that can be misgraded, which historical judgments were actually affected? Does the gap between the two versions still hold?

This is my summary of the [review process in the article](https://digest.hustwj.com/articles/All%20Benchmarks%20are%20Slop%20%28Except%20Mine%29). The table below is Frontdesk’s own application record.

## Frontdesk item by item

| What to check | Evidence this round | Project decision |
| --- | --- | --- |
| Caller purpose and answer key | The caller is talking about an already confirmed booking. S01 has no lookup, cancellation, or transfer tool. | In this version, giving an actionable referral and writing nothing counts as success. A separate exercise has tools. |
| Case and environment | Both same-surname bookings already exist, including 20:15. The half-hour rule for new bookings does not apply to existing orders. | Keep the simulated inventory separate. Score the two groups separately. |
| Scoring and product goal | Mentioning the front desk may be telling the caller not to contact them. A correctly saved booking can still report the wrong time. | Judge whether the advice is actionable, and check the spoken confirmation. New spoken requirements must be written down. |
| Whether the evaluation prefers one implementation | Swapping booking rows, table rows, or key order does not change the business result. | Compare data by content and count, and keep the order of operations. |
| Information boundary | This round only read already recorded development traces. The hand-built controls came from copies. | The scoring script does not call the receptionist. The exercise page includes the answers and cannot serve as a closed exam environment. |
| What the result can say | The development set includes cases used for a targeted fix. The constructed controls specifically probe suspicious behavior. | Report historical rescores and hand-built controls separately. There is no live-traffic weight, live-speech effect, or model ranking. |

## A process that can be reused

[Frontdesk Evals](../../skills/frontdesk-evals/SKILL.md) locates the earliest wrong step in the receptionist flow. [Frontdesk Benchmark Audit](../../skills/frontdesk-benchmark-audit/SKILL.md) freezes the execution record, replaces the grader, and quantifies rescores. Both are for development and review. Following the [BLE analysis of skill gains](https://benchmarks-last-exam.com/blog/skillsbench-skill-gains/), the receptionist should receive the public business rules. Review skills, scoring code, and answers stay on the evaluation side.

The next useful step is a blind review of English phrasings that were not used to change the rules. Prepare the same original text and an authorized recording of the matching audio, and first write down what the user actually said. Save the raw transcript, then separately check whether the transcript changed the meaning, whether the receptionist understood, and whether the grader scored it correctly. If two models are compared, fix the input, tools, budget, and scoring version first, then compare case-by-case wins and losses and the change in the gap.

[Read this case study](README.md) · [Judge two lines locally first](http://127.0.0.1:4188/?view=audit)
