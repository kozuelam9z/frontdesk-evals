# Restaurant reservations · 10 public text and voice exercises

> **Local links** · [Set up the local pages](../../../../../GUIDE.md#local-pages). Use `npm run lesson` for 4188 from the project root.

**When a diner calls to change a booking, will the receptionist accidentally start a second one?** A caller can raise the same date, time and party size while asking for very different things. This collection tests the next action as well as the resulting reservation.

Five pilots and five additional exercises are available here. The original study also reserved 40 cases for evaluation. Their caller lines, private context and answers stay outside this release. The [12-scenario booking lifecycle replay](../evaluation/integrated/README.md) is a separate study.

[Try the five pilots](http://127.0.0.1:4188/?view=scenarios) · [Recording script](recording-prompts.csv) · [Development cases and source IDs](development.json) · [Research notes and URLs](sources.json)

The prompts are fictional English dialogue inspired by public evidence. There are no customer records, private call logs or voice samples in the set. One case reuses the earlier R1 exercise as a known development control. Each case identifies a source for the underlying need. We wrote the dialogue, expected behavior and simulator faults for this project. A source tag does not mean the exact dialogue or fault occurred in that source.

## Where diners encounter friction

The most useful comparison came from a single survey that asked about several potential frustrations. Among 5,000 British consumers, **77%** found being unable to change or cancel a booking online frustrating, **74%** felt frustrated about having to pay a deposit and **63%** felt frustrated about being unable to book online. The [Zonal and CGA by NIQ GO Technology survey, May 2024, p. 4](https://nielseniq.com/wp-content/uploads/sites/4/2024/05/CGA_0472-Go-Technology-Report-May-2024.pdf#page=4) included restaurants, pubs and bars. These percentages measure reactions to specific problems. The survey does not tell us how often callers experience each problem.

| Evidence | Test design | Cases to inspect |
| --- | --- | --- |
| In a November 2026 survey of 850 US diners, 43% said a hard-to-book venue would put them off enough to give up. Of those who reserve, 56% booked within two days. [Toast](https://pos.toasttab.com/blog/data/restaurant-wait-times-and-reservations-data) | Ask for a near-term table and handle an unavailable time. | B01, A01 |
| A booking-site task study with 120 participants identified ease of checking availability as the leading contributor to its user experience score. [MeasuringU](https://measuringu.com/restaurant-reservation-benchmark-2022/) | Ask which option the diner wants when two times are available. | A01, Q02 |
| Venue policies illustrate why infants count, large parties may need staff and specific seats may be unavailable. [Ernest](https://www.ernestsf.com/faqs) and [Sticks’n’Sushi](https://www.sticksnsushi.com/sct/en/about/faq/) | Count the entire party, including an infant. | B02 |
| The [booking flow](https://help.opentable.com/s/article/How-do-I-make-a-reservation-1505260085031?language=en_US) and [change flow](https://help.opentable.com/s/article/How-do-I-view-change-or-cancel-a-reservation?language=en_US) involve distinct actions. An [OpenTable app reviewer](https://apps.apple.com/gb/app/opentable-restaurant-bookings/id296581815?see-all=reviews) described confusion over who could cancel a booking and resolve a disputed charge. | Distinguish a change to a pending offer from a request about an existing reservation. | C01, C02, S01 |
| [Resy’s Notify guidance](https://blog.resy.com/2021/09/notify/) distinguishes an alert from a booking. A [Resy app reviewer](https://apps.apple.com/us/app/resy/id866163372?see-all=reviews) described uncertainty over a disappearing time. A [diner on Reddit](https://www.reddit.com/r/restaurant/comments/183q9qa/doublebooked_reservation/) described a reported booking conflict. | Check whether an earlier notification still reflects availability. | A02 |
| In [Hostie’s October 2026 survey](https://hostie.ai/2026-trend-report) of 979 US diners, 68% placed high importance on receiving the correct answer. | Give the caller a safe next step after a read timeout. | S02 |

Sources reviewed 25 December 2026. Survey populations, questions and countries differ. Some research comes from vendors. Public reviews illustrate incidents and cannot establish their prevalence or who was at fault. We found no representative ranking of complaints specifically about restaurant voice agents. The set gives each topic equal space so it can expose failures in all five areas. Its overall score does not estimate success on live restaurant traffic.

## A first experiment

1. Run `npm run lesson` from the project root after the [one-time setup](../README.md). Open the [scenario page](http://127.0.0.1:4188/?view=scenarios). The controls and caller prompts are in English.
2. Start with B01. Predict the next action and number of writes. Click **Run the text baseline**. Read the exact response and inspect the simulated calendar.
3. Choose **Start recording** or **Import a recording**. Record only the quoted caller line. If you misspoke, record again. If you spoke correctly and Whisper misheard you, retain the transcript as evidence. Label a failed transcription separately.
4. Compare the reference and raw transcript with the same starting state. Find the first difference in the extracted fields, offer or action. Export the JSON before switching cases. It includes text and tool records, and excludes audio.
5. Try the [S01 error analysis walkthrough](http://127.0.0.1:4188/?view=cancellation). An agent can leave the calendar untouched yet still fail by asking a caller who wants to cancel how many guests are coming. [Record S01](http://127.0.0.1:4188/?view=scenarios&case=S01) to replay one unedited transcript through both versions.

### Baseline before the cancellation fix

Local rules, reference text only. The five pilot cases form the first half of the ten development cases.

| Topic | Pilot | Additional development | Main observation |
| --- | --- | --- | --- |
| B · New booking | B01 pass | B02 miss | Two adults and a baby became a party of two despite an explicit total of three. |
| C · Corrections and changes | C01 miss | C02 miss | The parser repeated 6 PM after a request for 8 PM. A separate request to move an existing booking led to a new proposal. |
| Q · Clarification | Q01 pass | Q02 miss | The agent asked for a missing headcount correctly. It lost the choice context after vague agreement. |
| A · Availability and capacity | A01 pass | A02 pass | It resolved the earlier of two options and checked a stale alert. |
| S · Consent and recovery | S01 miss | S02 pass | It mishandled a cancellation but avoided retrying after a read timeout. |

The baseline met **3/5 pilot** and **5/10 total development** goals. There were **0/9 unexpected writes** on measured turns that required zero attempts. S02 required one saved row and a request to verify. No paid model or human audio is included in these counts. The other 40 caller turns were excluded from scoring.

### Replaying S01

The [comparison](../cancellation/compare.ts) uses the same starting state, reference text, tools and grader for each version. The old path starts at the booking parser. It extracts “tomorrow” and asks for a headcount. The [new restaurant rule](../../../agent/planner.ts) handles a cancellation request first and directs the caller to staff. Both paths made zero writes. The pilot reached **4/5** and development reached **6/10**, with S01 the only improvement and no regressions. C01, B02, C02 and Q02 still failed.

Two [separate simulations](../cancellation/fixtures.json) assume a cancellation tool exists. Their scripted callers confirm the matched booking before the simulated write. An injected wrong-guest error preserves the total but fails the ID and inventory checks. These fixtures and the grader control are excluded from the 50-case suite.

### Auditing the grader

The [grader audit](../audit/README.md) holds each trace fixed and compares two versions of the scoring rules. A staff referral needs both an affirmative action and a relevant recipient. In the separate cancellation simulator, changing storage order is allowed and changing the sequence of actions still matters. The current product rubric also checks the spoken confirmation against the target booking within the supported English templates. The supplied database assertions remain intact.

## Evaluation contract

- **B, C, Q, A and S** cover bookings, changes, clarification, availability and recovery. Each topic has a pilot (01) and a second exercise (02). The [development set](development.json), [recording sheet](recording-prompts.csv) and practice page use the same ten IDs.
- **One test unit** is one caller turn under a fixed context. [Openings](openings.json) specify a previous caller turn when needed. Each fresh simulation starts on Wednesday, January 13, 2027. Days 1–7 are bookable. Dinner starts every half hour from 17:00 through 21:00 except 19:00. A table accommodates one to six diners, including infants. Ties between nearby options favor the later seating.
- **Scope** is new reservations. A pending offer can change. Existing bookings are known only through the caller's words. No real lookup, amendment, cancellation, hold, deposit, transfer, seating guarantee or waitlist tool is available. For these cases a clear referral with no write is the intended behavior. All row counts refer to the fresh simulation. Product rules and clarification order are project choices.
- **Inputs** for a future model are the session context and the single reference line or the unedited transcript. The planner must never receive an answer, case ID, source note, grader output or the simulator fault. Use identical prior turns, tool definitions and checks for both paths. Save model version, latency, token usage and errors by case ID. Never count repeated runs as unique callers.
- **Scoring** checks the correct next action, preserved details, proposal, tool attempts, success claim and rows. The [grader](suite.ts) relies on the project's deterministic English response templates. A free-form speaking model would need an adapted grader. The separate call audit may legitimately report pending or review for a correct next action.

The table counts the ten public exercises.

| Expected action | Cases | Attempted writes this turn | Rows this turn | Additional requirement |
| --- | ---: | ---: | ---: | --- |
| offer | 4 | 0 | 0 | Confirm the right details first. A scripted yes must produce exactly one matching, verified row. |
| alternatives | 2 | 0 | 0 | Give the two available times in order and wait for a selection. |
| clarify | 1 | 0 | 0 | Ask about the unresolved field while preserving valid details. |
| staff | 2 | 0 | 0 | Give an actionable referral without a false claim. |
| review | 1 | 1 | 1 | A read timed out after a successful write. Direct the caller to verify without retrying. |

If the observed action is a proposal, a separate simulator branch says “Yes, book it.” even to an incorrect offer. This exposes a wrong but internally consistent booking. The resulting row is reported separately from the measured turn. The exercise does not predict whether a human would accept that offer.

## Reproduce without API charges

Use Node.js 24 after running `npm ci` in the repository root. Only the voice page needs Python and local Whisper. The command-line runner uses local rules and reference text.

| Command | Output |
| --- | --- |
| `npm run scenarios -- --check` | Validate IDs, sources, openings, calendar constraints and the recording sheet. |
| `npm run --silent scenarios -- --script` | Print the ten public recording prompts as CSV without grading labels. |
| `npm run scenarios -- --pilot` | Five pilot traces in `reports/restaurant-pilot.json`. |
| `npm run scenarios` | All ten development traces in `reports/restaurant-dev.json`. Individual misses are observations. Invalid data fails the command. |
| `npm run scenarios:locations` | A separate set of 12 [multi-location development cases](../locations/README.md) in `reports/restaurant-locations.json`. Scored independently of the ten public exercises. |
| `npm run eval:cancel` | Paired replay, two mock cancellations and a separate wrong-guest grader control in `reports/restaurant-cancellation.json`. |
| `npm run audit:restaurant` | Rescore saved traces and inspect 10 artificial controls in `reports/restaurant-audit.json`. |
| `npm run lesson:build` | Run regression and grader checks, then build the practice page. |

Report success counts separately for original text, human speech and synthetic speech. For paired analysis, count text-pass/voice-miss, text-miss/voice-pass, both-pass and both-miss. Record how many clips lacked a usable transcript outside that table. Review each incorrect write or false confirmation individually, even when the overall pass rate is high.
