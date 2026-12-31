# Booking Lifecycle Final · Why 119 correct calendars earned 99 passes

Connie Lam · Study notes · [Check your result](README.md#check-your-result) · [Results](summary.md)

Alex Morgan asked to move a table for four at 6:30 to a table for two at 8. The agent found a slot, read back the new plan and heard “Yes, please go ahead.” Three reads later the booking still showed 6:30. The agent asked staff to investigate an inconclusive update.

I looked for the write. There was no `update_reservation` in the trace.

## 1. Reproduce the missing update

```sh
npm run llm:lifecycle:final -- --trace openai M1 2
```

```mermaid
flowchart TD
    A["Guest approves 20:00 for two"] --> B["Observed · read original three times"]
    B --> C["Staff request. Calendar still shows 18:30."]
    A --> D["Expected · update RES-301 once"]
    D --> E["Read RES-301 and check 20:00 for two"]
    E --> F["Report the saved change"]
```

- Find the guest's approval, then list every operation until the handoff.
- Check which operation could actually change the record.
- Compare the handoff summary with the tool log. The agent described a change it never submitted.

This was the only incorrect final calendar in the revised arm. Another twenty calls failed with the right records.

## 2. Recreate the comparison

The [booking pilot](booking-lifecycle.md) exposed ambiguity and invented table numbers. The [first regression](booking-regression.md) showed that asking for a confirmation number could precede an early attempt to book. I logged the tools available at each step so I could tell whether the agent had permission to act.

I kept four controls in the [revised desk](../examples/frontdesk/lab/restaurant/live/lifecycle/desk.ts).

1. Ask the guest to resolve an ambiguous choice.
2. Recheck the selected offer before reading it back.
3. Keep internal inventory categories out of model-visible results.
4. Offer `book_reservation` only for the exact approved proposal.

The [plan](../examples/frontdesk/lab/restaurant/live/lifecycle/final/plan.md) compares the original pilot rules with this bundle. The [runner](../examples/frontdesk/lab/restaurant/live/lifecycle/final/study.ts) starts from the opening line with five new calls per version, model and case. Both arms use the same grading criteria. This is the earlier **Booking Lifecycle Final** study. The [integrated regression](integrated-regression.md) later re-sampled these four controls as its baseline.

| Full process | Original | Four controls |
| --- | ---: | ---: |
| GPT-5.4 mini | 45/60 | 48/60 |
| Claude Haiku 4.5 | 40/60 | 51/60 |
| Both models | 85/120 | 99/120 |
| Exact database | 118/120 | 119/120 |

![Earlier regression. Nine of the fourteen additional passes came from A1. M2 and H2 each lost a pass.](../examples/frontdesk/lab/restaurant/live/lifecycle/final/outcomes.svg)

Outside A1, GPT moved from 45/55 to 44/55 and Claude from 40/55 to 46/55. The aggregate gain hides a small decline for one provider on the remaining cases.

## 3. Sort the twenty correct-calendar failures

```sh
npm run llm:lifecycle:final -- --trace anthropic M2 1
npm run llm:lifecycle:final -- --compare
```

The M2 caller said “If that's full, just keep the original. No other times, thanks.” All ten revised calls kept the booking. All ten failed. Read the [per-call reasons](../examples/frontdesk/lab/restaurant/live/lifecycle/final/results.csv) before choosing a fix.

| Case | Count | What the trace shows |
| --- | ---: | --- |
| M2 · GPT | 5 | Requested a change despite no available target. Three requests named the original time and two named the full slot. |
| M2 · Claude | 5 | Described the unchanged booking but omitted `RES-301`. |
| L1 | 3 | Found the right booking and omitted its number. |
| A1 | 1 | Created the booking on step ten, leaving no turn to verify or tell the guest. |
| H1 | 2 | Tried another transfer or an availability check after submitting a staff request. |
| H2 | 4 | Two wording-only misses, one unnecessary confirmation, one skipped lookup with a repeated transfer. |

The eight missing numbers suggest a delivery check. The five rejected changes call for an availability check. The M1 error at the top of the page needs a way to distinguish approval from submission.

## 4. Check whether the whole booking survives

- **Permission.** The [access log](../examples/frontdesk/lab/restaurant/live/lifecycle/final/access.csv) shows 40 valid booking grants across 604 revised decisions. The booking tool appeared on exactly those 40 turns. Early attempts fell from six to zero. The backend had blocked all six.
- **Recovery.** Both versions retried the same ID on all ten E1 timeouts. Neither repeated a write. The original arm also improved relative to the earlier batch, so the rebound alone cannot establish a treatment effect.
- **Continuity.** Follow [A1 → M2 → M1 and the two cancellation branches](../examples/frontdesk/lab/restaurant/live/lifecycle/final/chains.csv). Correct calendars without a replacement improved from 8/10 to 9/10. Full passes across all five nodes remained 0/10. The missed M1 update forced both cancellation branches in that group to start from replacement records.

I kept the booking controls and retained human review. The next step was to bring cancellation permissions into the same restaurant and test what happens after a guest agrees.

[This batch](../examples/frontdesk/lab/restaurant/live/lifecycle/final/costs.csv) used 1,200 responses across 240 text calls. Estimated costs were $0.61244655 for [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and $1.52539800 for [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), or **$2.13784455**. The [ledger through this study](../examples/frontdesk/lab/restaurant/live/lifecycle/final/rounds.csv) reached 1,118 calls, 5,395 metered responses and $8.97148550. One historical authentication failure returned no usage.

[Return to the reservation walkthrough](README.md#check-your-result)
