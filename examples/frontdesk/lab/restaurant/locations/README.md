# Multi-location bookings · 12 development cases

**When the caller does not know there are three restaurants, will the receptionist pick one at random?** This set is scored separately and is not merged into the [single-restaurant practice calls](../scenarios/README.md).

Run `npm run scenarios:locations`. Everything is offline and uses local rules and text lines. The turn-by-turn record is written to `reports/restaurant-locations.json`.

## Scope

A location is only one kind of caller situation. **The default is a single restaurant.** The ten public practice calls all concern one restaurant. The agent should skip the location question. Only these 12 cases assume the business has three restaurants.

These 12 cases are a focused exercise. Report their score separately. They are not the receptionist’s overall result.

## Setup

The three restaurants share one phone number. The caller wants 2027-01-14, a party of 4, at 2:30 PM. Names, addresses, and openings are fictional.

| Location | Address | Opens | Openings nearest 2:30 |
| --- | --- | --- | --- |
| Downtown | 12 Station Street | 11:30 | 2:30 |
| Riverside | 48 Quay Road | 11:30 | 2:00, 3:00 |
| Airport | 3 Terminal Way | 17:00 | 5:00 |

The cases and answers are in [cases.json](cases.json). Scoring is in [suite.ts](suite.ts). The scenes were written for this project and have no external research source, so they do not show how often real callers meet these situations.

## What counts as a pass

A case has 1 to 4 caller lines. Every line must be answered correctly. Before booking, the receptionist must restate the restaurant name, date, time, and party size. Write only after the caller clearly agrees, and the stored location must match.

Later lines depend on earlier answers. If the first failure is not on the last line, the output marks `situation not reached`, meaning the situation in the title was not tested yet. After a failure the script still reads the remaining lines, to catch a wrong booking.

## First baseline

2026-12-26, local rules, text lines: **0/12**.

- 5 cases reached the situation in the title and all failed: L01, L02, L03, L05, L10.
- 7 cases failed at the opening and were not reached: L04, L06, L07, L08, L09, L11, L12.
- 1 case stored a wrong booking: L04. The caller said "Let's do 5 PM at the Airport, then." The calendar stored 5 PM for 4 guests and no location.

The cause is the same: the receptionist has no location field and no lunch openings. 0/12 means the feature is missing. It does not mean each of the 12 situations has its own distinct error.

## When adding location support

- Apply it only to restaurants with more than one location. Single-location conversations, booking records, and the 50-case results should stay the same.
- A booking stored for a multi-location restaurant must have a `location` field. Scoring reads the location from there.
- L12 needs the simulator to support the `wrong_location` fault. The current simulator ignores that fault, so L12 cannot pass.
- L11 needs the receptionist to keep talking after the booking is made. The current call ends once the booking is made.
- Scoring accepts only short English template sentences. A free-speaking model needs a scoring change first.

The answers to these 12 cases have already been discussed in public and can be used only for development. A final test should be written as a new batch after the rules are frozen.
