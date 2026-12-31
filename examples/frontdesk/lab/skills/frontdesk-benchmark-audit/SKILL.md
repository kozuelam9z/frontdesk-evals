---
name: frontdesk-benchmark-audit
description: Audit a Frontdesk booking evaluation when the question is whether its grader or comparison is trustworthy. Check false accepts and rejects, replay frozen traces, and quantify changes in score gaps. Use for grader audits, misgrade analysis, or benchmark validity.
---

# Frontdesk benchmark audit

Keep this reviewer workflow separate from the evaluated receptionist. The receptionist receives the public task, business policy and available tools. Keep answer keys, audits and scores on the evaluation side.

## Define what counts as success

Read the caller request, starting state, business rules and tool capabilities before inspecting the verdict. Write down the evidence for an acceptable next action, any permitted side effects and any claim the caller may rely on. Allow valid alternatives. If the rubric silently assumes an unavailable tool, an extra confirmation or one wording, flag the mismatch. Describe a new product requirement as an extension of the rubric.

## Audit the evidence

1. Save unedited traces and original grades. For a fresh review, hide those grades until the reviewer has labeled the outcome and pointed to the decisive event. Document any prior access. Follow the first difference from request to reply, tool attempts, persisted state and inventory. Include apparently successful traces.
2. On separate copies of a known trace, preserve the outcome while varying representation, then change one consequential fact while preserving surface plausibility. Label the expected direction independently of the grader. Keep a clean positive and a known bad control. Shared simulator and grader helpers can hide the same error on both sides.
3. Rescore the identical traces with both grading versions. Reproduce archived verdicts first. Investigate discrepancies before attributing a score change to a fix. Count false accepts among invalid controls and false rejects among valid ones. Keep artificial controls outside agent success rates.
4. For each system, report passes, denominators and changed IDs in both directions. Compare the gap and ranking under each grader. If the task, permissions or starting state changed, document a new experiment. Separate original text, transcripts and actual speech. Keep previously unseen cases out of tuning.

## Reproduce in this repository

From the project root, run `npm run audit:restaurant` to rescore the archived batch without contacting a provider. Read `reports/restaurant-audit.json` and the [case study](../../restaurant/audit/README.md). The audit uses the observations in `examples/frontdesk/lab/restaurant/audit/frozen.json`. Preserve that baseline when auditing future runs. Place new evidence in a separately versioned sample and verify the input and labels match across versions.

Run `npm run lesson:build` after changing the audit or grading logic. If the product behavior needs a separate replay, `npm run eval:cancel` uses today's source. Keep those new outputs outside the archived comparison.

Report one reproducible counterexample, the earliest mismatch, the change in historical conclusions and a limit on generalization. State whether evidence is scripted, observed in a saved simulation, or collected from callers.
