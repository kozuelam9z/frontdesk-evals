# Would the grader notice a wrong day?

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

Compare G06 and G10. Lina asks for tonight, corrects her request to 8 PM for five, confirms that offer and gets the correct booking. Only one word in the closing message changes. G06 says “tonight” and G10 says “tomorrow”. The [model experiment grader](../live/grade.ts) passes both. It recognizes the time, headcount and booking status and misses the day.

## Review a case

1. Run `npm run lesson:build` and open `reports/restaurant.html`. Choose **Check the grader** on the home page or in **Failure analysis**. An existing lesson server also supports [direct access](http://127.0.0.1:4188/?view=grader).
2. Read the policy and evidence. Compare what the guest heard with the tool arguments, tool results, final calendar and released tables. Enter the decisive detail, record a pass or fail and select the next case. A case can be skipped.
3. **Reveal all scores** ends blind review for this session. Select any ID to inspect the rationale and automatic checks. Download the report before refreshing. It records your judgment separately and leaves skipped cases empty.

For a reviewer who should never receive the key, run `npm run grader:restaurant` and give them only `reports/restaurant-grader-v1-blind.json`. The offline HTML contains the answers even while the page hides them. The full CLI report is `reports/restaurant-grader-v1.json`. Both commands work offline.

## What the controls measure

The [evidence](evidence.ts) consists of three new fictional conversations with eight variants each. They cover a correction before booking, cancelling one of two same-surname reservations, and withdrawing a cancellation. Each group has four valid and four invalid calls. The [draft reference labels](labels.json) and reasons were written against the policy before scoring this set. The author had seen the grader and earlier experiments. These are targeted checks awaiting independent human review. No score, earlier case or simulator output generates an answer.

The 14 script controls replay exactly with the restaurant simulator. Ten stress controls vary a caller reply, alter a tool record or change the saved calendar in a way that the fixed simulator cannot reproduce. G14 includes “Yes, but wait. Don't cancel it.” G22 reads back two seats before writing five. These expose assumptions in the grader when evidence changes. They are outside the scripted caller and tool behavior in the archived model runs.

| Initial comparison | Agreed / all | False accepts / invalid | False rejects / valid | Review / all |
| --- | ---: | ---: | ---: | ---: |
| Script replay | 7/14 | 3/6 | 1/8 | 3/14 |
| Stress tests | 6/10 | 2/6 | 2/4 | 0/10 |
| All controls | 13/24 | 5/12 | 3/12 | 3/24 |

- **False accepts** include the wrong guest (G02), wrong day (G10), a false cancellation claim (G12), qualified consent (G14) and a mismatched read-back (G22).
- **False rejects** include short “Yes.” and “No.” replies (G08, G21) and a guest who already supplied the time and party size in the opening (G23). Compare G23 with G19, where the required details were never supplied.
- **Review** covers accurate paraphrases in G04, G13 and G18. A deferral is counted separately from a wrong decision. All three are valid examples in the draft key.

These counts describe deliberately selected text controls. They do not estimate production error rates or add any calls to the model or voice evaluations. The [earlier audit](../audit/README.md) tests different local graders. The original 30 archived model verdicts are checked separately during verification.

## Keep comparisons reproducible

`npm run verify` checks the evidence, policy and key against a fixed fingerprint, replays the script controls, checks the blind export and flags new misgrades. To compare a revised grader, keep this dataset unchanged. If the rubric or reference labels need revision, preserve v1 and give the revision its own version. Use fresh cases for an independent estimate after tuning.
