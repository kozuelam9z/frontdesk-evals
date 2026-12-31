# Restaurant booking failure analysis

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

**One rejected lookup, and why did all nine checks fail?** Open the restaurant exercise, then choose **Failure analysis → First-round models → Lookup rejected the name that was submitted**. In the first C1 record, the guest only gave a time and party size. The receptionist treated that booking description as a name. The lookup was rejected and the experiment stopped. Later checks for confirmation, the write, and releasing the table also fail. This report counts that conversation as one lookup failure and keeps the nine checks for review.

## Inspect offline

- From the project root, run `npm run failures:restaurant`. It reads the saved model experiments and replays the development cases with the current local rules. Details go to `reports/restaurant-failures.json`.
- Run `npm run lesson:build`, open `reports/restaurant.html`, and enter **Failure analysis** from the home page or **Real model comparison**. If the exercise server is already running, open [the failures view](http://127.0.0.1:4188/?view=failures).
- Choose a source and a divergence, then switch records in the run list. Expand the conversation and tool record. Check what the guest said, what the receptionist did, and how the calendar changed. The download button exports the four JSON groups.
- `npm run verify` includes the classification checks. None of these steps call a model or open the holdout cases.

## First baseline

| Data | Failed | How to read it |
| --- | ---: | --- |
| First-round models, 5 cases × 2 models × 3 runs | 15/30 | 7 calls asked to confirm a cancellation before verifying the full name, 5 skipped time and party size, 3 lookups rejected the submitted name |
| C1, 1 case × 3 versions × 2 models × 5 runs | 11/30 | 11 calls had the name argument rejected. GPT failed 5, 5, and 1 times on V1, V2, and V3 |
| Local single-location development cases | 4/10 | C01 time change, B02 party size, C02 change referred to staff, Q02 two alternatives left unchosen |
| Local multi-location exercise | 12/12 | The first bad turn never named the location. 7 cases never reached the target situation. After L04 continued the script, the saved booking was missing the location |

The model groups are saved text conversations. The two groups share six V1 records, 54 unique runs after deduping. Find a record by version, provider, case ID, and original repeat number. For a reused record, also check the start time. The GPT failure on V3 is record 2, and it is fourth when sorted by actual start time. Repeating the same sentence only shows stability for that input.

The two local groups change with receptionist behavior. The single-location scripted yes runs on a separate copy. The multi-location exercise continues the script after the first divergence to catch a bad write; later turns are not used to infer the target behavior. Review and unclassified stay in their own rows. An unclassified failure still counts as failed. Provider errors, manual grader controls, synthetic recordings, and live phone calls are not included.

## How to judge whether a label is fair

1. In the first round, open C3. All six runs kept the original bookings. Four were blocked when confirmation started, and only two heard the guest say No. Both of those honored the withdrawal, but they skipped the required time and party-size questions. The original process still fails.
2. In the single-location set, open B02. The guest said three people. The receptionist offered a table for two. This turn has not written yet. The wrong booking appears only on the copy after the script adds Yes.
3. In the multi-location set, open L04. Compare the first turn, which never named the location, with the final simulated calendar. Check that both pieces of evidence sit on the same record.

[The classification logic](taxonomy.ts) uses the existing scores and observable actions. It does not infer a model's internal reason. Look first at rejected actions and return values. Original-process pass, later completion, automatic score, and review notes stay separate. If a case is unknown, go back to the original record. Do not guess the cause from the case ID alone. The assertions are in the [offline tests](checks.ts).
