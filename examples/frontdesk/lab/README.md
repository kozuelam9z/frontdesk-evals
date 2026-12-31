# Did the booking match the caller’s request?

A caller asks to move dinner from six to eight. The receptionist offers six again. A scripted caller says yes. The reservation tool, the receptionist and the calendar now agree on the wrong time.

To compare these text inputs with your own recordings, try the separate [restaurant voice exercise](restaurant/README.md).

[Open the interactive study](../dist/IntentLab.html) in a browser. If you’re reading the source on GitHub, download the project and open that file locally. Choose **8:00 PM**, inspect the original run and select **Test one change**. Flip the word order, change businesses, or write a different sentence for the same goal. The optional **Open the full demo** link opens the original voice demo.

## What changed

I labeled the new request before running each call. I checked the pending offer, how many times the agent wrote to the calendar, and the final record after a mechanical confirmation. This separates a correct booking from a conversation that agrees with its own tool results. The scripted yes makes a mistake easy to observe. It does not predict what a human caller would do.

| Scripted inputs | Original call checks passed | Original met the goal | New rule met the goal |
| --- | ---: | ---: | ---: |
| Restaurant · change the time | 4/4 | 2/4 | 4/4 |
| Salon · change the stylist | 4/4 | 2/4 | 4/4 |
| Dental clinic · change the service | 4/4 | 2/4 | 4/4 |
| Three additional sentences without “instead of” | 3/3 | 0/3 | 0/3 |

For each business I swapped the old and new values and tested both word orders. The original parser takes the first clock time, favors Jamie when both stylists are named and favors checkups when both dental services are named. The [experimental adapter](candidate.ts) parses the two sides of an explicit “instead of” correction. When the replaced value matches the outstanding offer and the new value changes the same field, the adapter proposes the replacement. It has no access to the expected answer. The booking policy, tools and grader stay fixed.

I developed the rule on the 12 paired inputs. The three extra sentences deliberately show failures. These examples measure behavior on a small constructed set. Browser narration reads English text aloud. No speech recognition, hosted model, patient record or production scheduling system enters the experiment.

## Reproduce locally

Use Node.js 24.x and npm 11.x from the repository root. The HTML already includes its dependencies. To rebuild from source, run the following commands.

```sh
npm ci
npm run typecheck
npm run build:lab
```

The last command runs [five checks](checks.ts) and builds the page. Use `npm run build:lab -- --test` to run the checks alone. The checks reproduce the original misses, verify the changed behavior and replay the original 16 behavior cases and 7 grader cases with the adapter. A passing reproduction check can describe an unsuccessful booking. The experiment is separate from the main `npm test` suite.

[The scenarios and evaluator](experiment.ts) use the existing session, policy and call-checking adapter. **Inspect the call trace** reveals the ordered evidence. **View all 15 cases** offers a JSON download. Custom sentences stay outside the fixed suite.

For static hosting, put `dist/IntentLab.html` and `dist/Frontdesk.html` beside each other. The former can be renamed to `index.html`. Keep the original server on loopback. Retain the [pin](../../../upstream.json), [license](../../../LICENSE) and [third-party notices](../THIRD_PARTY.txt).
