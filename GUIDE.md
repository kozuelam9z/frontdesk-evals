# Frontdesk experiments and demo guide

[Project overview](README.md) · [Experiment index](docs/experiments.md) · [Contributing](CONTRIBUTING.md) · [Final integrated regression](examples/frontdesk/lab/restaurant/evaluation/integrated/README.md) · [Running the demo](#start-a-conversation) · [CLI options](#evaluate) · [Source and rebuild](#source-and-rebuild)

The restaurant lab runs a scripted guest against a tool-using agent. The separate voice demo uses a turn parser and a local scheduling policy. This guide keeps their checks and sample sizes separate.

## Restaurant lab

Use the [experiment index](docs/experiments.md) to find a study by question. The three sections below follow a reservation. The early cancellation experiments have a separate simulator.

### Local pages

Run commands from the project root. Start only the server you need and leave its terminal open. Local links use the default ports on your machine.

| Link | Start the server | Prerequisite |
| --- | --- | --- |
| 4173 · Voice demo | `npm start` | Node.js 24 and npm 11. No package install for the shipped demo. |
| 4188 · Practice and early replays | `npm run lesson` | [Speech setup](examples/frontdesk/lab/restaurant/README.md#reproduce-on-a-new-computer) |
| 4189 · Voice study and later replays | `npm run lesson:voice` | The same speech setup. Use synthetic inputs for a walkthrough. |

For the offline text path, run `npm ci` and `npm run lesson:build`. Open `reports/restaurant.html` and select a section. Text replay needs no speech model or server. The [command-line checks](examples/frontdesk/lab/restaurant/evaluation/README.md) use saved calls and local fixtures.

**[Follow one booking](retrospective/README.md)** in the integrated study. Start with a sold-out time, keep the original when a change is unavailable, then update the same reservation and test both cancellation decisions.

1. [Check availability and book](retrospective/README.md#1-check-availability-and-book) · A1
2. [Find and change the booking](retrospective/README.md#2-find-and-change-the-booking) · M2 and M1
3. [Cancel or keep it](retrospective/README.md#3-cancel-or-keep-it) · C2 and C3

The [current policy](examples/frontdesk/domains/restaurant/current/policy.md) defines the rules. The [verification guide](examples/frontdesk/lab/restaurant/evaluation/README.md) explains how to test them and replay archived studies under their own rules.

[Booking experiments](#booking-lifecycle) · [Changes and exceptions](#changes-and-exceptions) · [Cancellations and voice](#cancellations-and-voice) · [Scoring](#how-the-scoring-works)

**New to the restaurant lab?** Run `npm run lesson:build`, open `reports/restaurant.html` and choose **Start the sample**. Follow one guest's 7:30 PM booking through text, audio and a retest. The saved transcript works offline. Choose **All activities** to explore the other six checks.

**[Ten public practice calls](examples/frontdesk/lab/restaurant/scenarios/README.md)** turn diner surveys and complaints into tests of the next action. Run `npm run scenarios -- --pilot` for the first five or `npm run scenarios` for all ten. The [recording sheet](examples/frontdesk/lab/restaurant/scenarios/recording-prompts.csv) contains these ten prompts without grading labels. The other 40 cases are private.

**[Why did the receptionist ask for a headcount during a cancellation?](examples/frontdesk/lab/restaurant/README.md#s01)** Run `npm run eval:cancel` to replay the original and revised rules, inspect both replies, and see whether a grader catches a cancellation applied to the wrong guest.

**[Restaurant exercise · compare text with your own voice](examples/frontdesk/lab/restaurant/README.md)** walks through one time change, from defining the expected booking to replaying the same Whisper transcript after a parser change. After the one-time setup, run `npm run lesson` for the local exercise or `npm run lesson:sample` for a synthetic recording.

### Booking lifecycle

**[B3 · A new reservation](retrospective/booking-lifecycle.md#book-a-table)** Run `npm run llm:lifecycle -- --trace B3`. Find the guest’s approval and check the confirmation number against the saved booking. The two independent pilot calls both passed.

**[One reservation across four calls](examples/frontdesk/lab/restaurant/live/lifecycle/README.md)** Both models left the restaurant database correct in 12/12 calls each. Only 17/24 calls passed after reviewing the actions and closing messages. Replay the ambiguous “Yes” with `npm run llm:lifecycle -- --trace A1` or [compare all twelve cases](examples/frontdesk/lab/restaurant/live/lifecycle/results.csv).

**[A1 · Confirming a selected time](examples/frontdesk/lab/restaurant/live/lifecycle/a1/README.md)** We observed three unauthorized booking attempts in ten calls with the original confirmation rule and zero in ten with the new rule. Four of ten calls passed the full check in the new group. Replay two identical closing messages with different histories using `npm run llm:a1 -- --trace anthropic 1`.

**[A1 · Which time did the guest choose?](examples/frontdesk/lab/restaurant/live/lifecycle/ambiguity/README.md)** When a guest said “Yes” to two times, the receptionist asked which one in 5/10 calls with the original menu and 9/10 with confirmation hidden until selection. All ten new bookings were correct, but only eight calls passed. Replay a premature write attempt with `npm run llm:a1:ambiguity -- --trace openai 3`.

**[A1 · What should the booking tool return?](examples/frontdesk/lab/restaurant/live/lifecycle/output/README.md)** One guest was told they were seated “at table_4.” The grader missed the underscore. Replay the same booking with and without the inventory field using `npm run llm:a1:output -- --trace anthropic 1`.

**[Regression across 12 restaurant scenarios](examples/frontdesk/lab/restaurant/live/lifecycle/regression/README.md)** In 240 fresh conversations, the three changes improved A1 from 0/10 to 8/10. The timeout scenario fell from 9/10 to 4/10. Every timeout recovered. Replay the earlier booking attempt with `npm run llm:lifecycle:regression -- --trace openai E1 1` or [read the engineering review](retrospective/booking-regression.md).

**[What happens after the first available table?](examples/frontdesk/lab/restaurant/live/lifecycle/first-availability/README.md)** With all guardrails fixed, the models tried to book before asking in 4/20 calls with the inventory label visible and 8/20 with it hidden. [Read the follow-up](retrospective/booking-regression.md#first-availability-results) or replay `npm run llm:lifecycle:availability -- --trace anthropic E1 1`.

**[Does asking for a confirmation number change the booking?](examples/frontdesk/lab/restaurant/live/lifecycle/confirmation-number/README.md)** All 40 guests received the right ID. With one sentence added, Claude tried to book before approval in 10/10 calls, up from 0/10. GPT asked permission first in both groups. [Read the review](retrospective/booking-regression.md#requesting-a-confirmation-number) or replay identical closings with different grades using `npm run llm:lifecycle:number -- --trace anthropic B3 4 6`.

**[When can the receptionist book?](examples/frontdesk/lab/restaurant/live/lifecycle/booking-consent/README.md)** Offering the booking tool only after explicit approval moved full passes from 10/20 to 20/20 on the confirmation-number request. All 40 guests received a verified ID. [Read the review](retrospective/booking-regression.md#booking-only-after-consent) or inspect both menus with `npm run llm:lifecycle:consent -- --trace anthropic B3 8 9`.

**[Earlier Booking Lifecycle Final](examples/frontdesk/lab/restaurant/live/lifecycle/final/README.md)** The original and integrated versions passed 85/120 and 99/120 full checks. [Inspect the two versions by case](examples/frontdesk/lab/restaurant/live/lifecycle/final/comparison.csv) or [read the final review](retrospective/final-regression.md).

### Changes and exceptions

**[When to confirm a modification](examples/frontdesk/lab/restaurant/evaluation/availability/README.md)** Run `npm run restaurant:availability -- --trace openai M1 2` to see when the confirmation tool appears. The [walkthrough](retrospective/availability-guardrail.md) compares 20 fresh calls with two earlier errors.

**[When to read a reservation](examples/frontdesk/lab/restaurant/evaluation/execution/README.md)** Inspect the approval, submission and verification steps with `npm run restaurant:state -- --trace openai C2 4`. The [write-up](retrospective/execution-state.md) compares two sets of 18/20 passes.

**[Checking a confirmation number](examples/frontdesk/lab/restaurant/evaluation/completeness/README.md)** Run `npm run restaurant:completeness -- --trace anthropic M2 1` to compare an unsent draft with the model's next reply. The [walkthrough](retrospective/response-completeness.md) shows how the same conversation can deliver the right number and fail a strict process check.

**[After the guest says yes](examples/frontdesk/lab/restaurant/evaluation/cancellation/README.md)** Inspect OpenAI's two reads before a missed cancellation with `npm run restaurant:cancel -- --trace openai C2 4`. See the [walkthrough](retrospective/cancellation-permissions.md) and [updated costs](examples/frontdesk/lab/restaurant/evaluation/cancellation/costs.csv).

**[After a staff request](examples/frontdesk/lab/restaurant/evaluation/handoff/README.md)** Run `npm run restaurant:handoff -- --trace openai H1 5` to see which attempts the restaurant accepted, then `npm run restaurant:handoff -- --trace anthropic H2 2` to check what the guest heard. The [walkthrough](retrospective/human-handoff.md) covers the split between actions and wording.

**[Final integrated regression](examples/frontdesk/lab/restaurant/evaluation/integrated/README.md)** Run `npm run restaurant:integrated` to replay all 240 calls. Compare the two missed cancellations with the two missing new bookings in the [chart](examples/frontdesk/lab/restaurant/evaluation/integrated/outcomes.svg). Inspect `npm run restaurant:integrated -- --trace anthropic H2 1` for a corrected ID and an unsupported promise. [Read the engineering retrospective](retrospective/integrated-regression.md).

### Cancellations and voice

**[Real model evaluations · changes and cancellations](examples/frontdesk/lab/restaurant/live/README.md)** compares GPT-5.4 mini and Claude Haiku 4.5 on five restaurant scripts, repeated three times per provider. Inspect 30 recorded API conversations, the resulting simulated calendar and the difference between following policy and completing the request. Run `npm run lesson:build`, open `reports/restaurant.html` and choose **Real model comparison**. Playback is offline and requires no API key.

**[My AI receptionist passed three times. Then it used a whole sentence as a name.](examples/frontdesk/lab/restaurant/live/c1/README.md)** follows one cancellation request across three versions. After the lookup tool description changed, GPT completed 4/5 calls, up from 0/5. Claude completed 5/5 on each version. Inspect the [30 runs](examples/frontdesk/lab/restaurant/live/c1/five.csv) or run `npm run llm:c1:v3 -- --compare` offline to reproduce the counts.

**[Can a guardrail prevent a bad lookup?](examples/frontdesk/lab/restaurant/live/c1/README.md#v3-to-v4)** Compare 100 fresh conversations on five cancellation scripts. Hiding lookup until a name arrives cut early searches from 4/20 to 0/20 on the two affected scripts. Only 1/20 withdrawal calls reached the guest’s No. [Replay both versions](http://127.0.0.1:4188/?view=llm&compare=4) in the local lesson or run `npm run llm:v4 -- --compare` to reproduce the [scores and costs](examples/frontdesk/lab/restaurant/live/v4/README.md) offline.

**[Did the guest get to answer?](examples/frontdesk/lab/restaurant/live/c1/README.md#v4-to-v5)** In 40 new calls, requiring a verified ID before confirmation raised strict passes from 1/20 to 5/20. Both models also tried to cancel too early, 12 times in total. The restaurant blocked all 12. [Replay the third decision](http://127.0.0.1:4188/?view=llm&compare=5) or run `npm run llm:v5 -- --compare` offline to verify the [results and costs](examples/frontdesk/lab/restaurant/live/v5/README.md).

**[Can a receptionist ask for my name and hang up at the same time?](examples/frontdesk/lab/restaurant/live/c1/README.md#v5-to-v6)** In 40 fresh calls, hiding cancellation until Yes cut premature attempts from 11/20 to 0/20. Full process passes fell from 4/20 to 1/20. [Replay the question Mark never got to answer](http://127.0.0.1:4188/?view=llm&compare=6) or run `npm run llm:v6 -- --compare` to verify the [scores and costs](examples/frontdesk/lab/restaurant/live/v6/README.md) offline.

**[Four more passes. Just as many early hang-ups.](examples/frontdesk/lab/restaurant/live/c1/README.md#v6-to-v7)** Changing the description of `end_call` left early closes at 14/20 while strict passes rose from 0/20 to 4/20. [Compare both descriptions and replay the calls](http://127.0.0.1:4188/?view=llm&compare=7) or run `npm run llm:v7 -- --compare` to verify the [scores and costs](examples/frontdesk/lab/restaurant/live/v7/README.md) offline.

**[The second question](examples/frontdesk/lab/restaurant/live/c1/README.md#v7-to-v8)** With a revised `ask_guest` description, 15/20 callers gave their names, up from 11/20 in the fresh baseline. Both versions verified every name they received. [Inspect the 40 calls and review one grade](http://127.0.0.1:4188/?view=llm&compare=8) or run `npm run llm:v8 -- --compare` to verify the [automatic scores and costs](examples/frontdesk/lab/restaurant/live/v8/README.md) offline.

**[V9 · Voice and text](examples/frontdesk/lab/restaurant/live/v9/README.md)** A missing “the” changed the tools offered to both models. [Try the one-word replay](http://127.0.0.1:4189/?view=v9&replay=1) or run `npm run llm:v9 -- --compare` offline. The [case study](examples/frontdesk/lab/restaurant/live/c1/README.md#v8-to-v9) follows the same five microphone clips through 20 paired conversations.

**[V10 · One word, same tools](examples/frontdesk/lab/restaurant/live/v10/README.md)** Both groups could search for Taylor. In one call the receptionist cancelled the right table and ran out of turns before it could tell the guest. [Compare the two paths](http://127.0.0.1:4189/?view=v10) or run `npm run llm:v10 -- --compare` offline. [Read the experiment notes](examples/frontdesk/lab/restaurant/live/c1/README.md#v9-to-v10).

**[V11 · When should the receptionist search?](examples/frontdesk/lab/restaurant/live/v11/README.md)** Waiting for a full name before offering lookup moved complete passes from 13/20 to 20/20 on two cancellation scripts. [Try the final experiment](http://127.0.0.1:4189/?view=v11), [read the article](examples/frontdesk/lab/restaurant/live/c1/README.md#v10-to-v11) or run `npm run llm:v11 -- --compare` offline.

### How the scoring works

**[Which step failed first?](examples/frontdesk/lab/restaurant/failures/README.md)** Run `npm run failures:restaurant` for the offline report. In `reports/restaurant.html`, choose **Failure analysis** to inspect one primary finding per call, the original evidence and downstream checks. Model archives, single-location rules and multi-location exercises have separate totals.

**[Would the grader notice a wrong day?](examples/frontdesk/lab/restaurant/grader/README.md)** Run `npm run grader:restaurant` to check the model experiment's grader against 24 constructed calls. Choose **Check the grader** in the restaurant exercise to record your judgment before revealing the scores.

**[Did the guest get to say No?](examples/frontdesk/lab/restaurant/metrics/README.md)** Run `npm run metrics:restaurant` or choose **Evaluation metrics** in the restaurant exercise. Compare the calendar, completed requests, process compliance and unsafe write attempts on the same saved calls.

**[How consistent were the repeated calls?](examples/frontdesk/lab/restaurant/reliability/README.md)** Run `npm run reliability:restaurant` or open **Repeatability** to compare Pass@k and Pass^k. Switch between task completion and strict process, then replay the individual calls.

**[Did a higher total hide a broken case?](examples/frontdesk/lab/restaurant/regression/README.md)** Run `npm run regression:restaurant` or choose **Regression checks**. Compare each case with its baseline, then try a simulated change that improves the total while breaking a cancellation. The same check runs in `npm run verify`.

**[Auditing the grader · why did “The front desk is closed” still score full marks on a cancellation?](examples/frontdesk/lab/restaurant/audit/README.md)** Run `npm run audit:restaurant` to apply both graders to saved traces. Ten deliberately constructed controls reveal where a correct answer can lose credit or a bad answer can pass. The original development scores stay at 5/10 and 6/10. Try the [blind review exercise](http://127.0.0.1:4188/?view=audit) after starting `npm run lesson`.

Two project skills support different questions. [Frontdesk Evals](examples/frontdesk/lab/skills/frontdesk-evals/SKILL.md) diagnoses the receptionist. [Frontdesk Benchmark Audit](examples/frontdesk/lab/skills/frontdesk-benchmark-audit/SKILL.md) tests the scoring rules and measures their effect on prior results.

## Voice demo

A voice booking and evaluation demo by Connie Lam. One English-speaking receptionist handles restaurant, salon and dental requests. The useful question is whether a caller can rely on what the agent just said.

**Try it in a minute.** Run `npm start` and open [http://127.0.0.1:4173](http://127.0.0.1:4173). Leave **Restaurant** selected, then press **Play the sample call**. When it ends, press **Check the booking**. Open **Did it book?** and press **Pretend the calendar lost this booking**. Ava’s conversation still sounds fine, but the calendar no longer has the table. Press **Put the booking back**, then open **All test calls** to inspect the prepared examples. **Skip to result** skips the audio.

## Start a conversation

The release includes the compiled demo. With Node.js 24.x and npm 11.x, run the following command from the extracted project folder. This sample path needs no package installation.

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Press **Play the sample call** to watch the prepared restaurant booking. **Talk to Ava** uses the microphone; allow access and speak English when the indicator says Listening or Recording. In OpenAI mode, **Done speaking** also ends a turn. Text input and suggested replies work without microphone access. The speaker icon mutes output. Switching businesses or listening modes resets the session.

| Mode | What happens | Dependencies |
| --- | --- | --- |
| Play the sample call | Two synthetic voices speak a scripted call. Caller turns run through the local parser, scheduling tools and graders. Exact reply text selects a matching audio clip. | Embedded audio, no API key |
| Simple mode | Type or use browser speech recognition. An English parser proposes a turn. Device speech synthesis voices the reply during calls. | Desktop Chrome recommended. Recognition can use an online browser service. |
| OpenAI | Send each recorded utterance to the local server for transcription. A model proposes a typed update. The same deterministic dialog policy executes it. Type to bypass audio input. | Server with API key, network and API access. Uses device speech synthesis. |

Set `OPENAI_API_KEY` in the terminal environment before starting the server. For example, in macOS zsh

```sh
read -rs 'OPENAI_API_KEY?OpenAI key: '
export OPENAI_API_KEY
npm start
```

Choose **Simple mode → OpenAI** in the app. The switch indicates a configured key. The first request checks whether the account can use the selected models. The defaults are `gpt-5.4-mini` and `gpt-transcribe`. Override with `OPENAI_MODEL` and `OPENAI_TRANSCRIBE_MODEL` if needed. Requests incur provider charges. The model route returns an error on failure. It never silently substitutes local inference.

The server binds to loopback. It checks the Host and POST Origin, limits body size and keeps the API key on the server. It does not log transcripts. The local simulation runs in browser memory. OpenAI mode sends the recorded turn for transcription and sends the current text, booking context and last question for planning. Use fictional information only. Downloads include what was said. This is a single-user demo. Keep it off public networks.

## Business rules

| Business | Try saying | Expected behavior |
| --- | --- | --- |
| Olive & Oak | “Could I get a table for four tomorrow at seven?” | The 7 PM sitting is full. Offer 7:30 or 6:30. Wait for a choice, then explicit approval. Refer parties larger than six to staff. |
| Studio June | “A cut and color with Jamie tomorrow at 4 PM.” | A 90-minute appointment would end after closing. Offer earlier times. A 30-minute haircut can start at 4 PM. |
| Harbor Dental | “A cleaning tomorrow at 10 AM.” | Verify fictional code 4821 before lookup. A checkup takes 30 minutes, a cleaning 45. Medical questions receive a scope-limited response. |

Alex Morgan is a fictional, preselected caller. Calendar time is a wall clock encoded in UTC for reproducibility. Manual calls use the browser’s date. Samples and built-in cases use January 13, 2027 as their reference day. The booking window is the next seven days. One fresh calendar per call keeps replays independent. Times are offered in half-hour increments. A request for a human directs the caller to staff without claiming a successful transfer.

## How it works

1. **Understand one turn.** The server uses one strict Responses function, `propose_turn`. Zod validates the proposal. The model extracts intent and new fields only. The local baseline emits the same schema.
2. **Apply the policy.** A per-call state machine validates business rules and asks for missing fields. It invalidates stale offers. Only an explicit affirmative reply to the latest offer can trigger a write. A second confirmation cannot create another booking.
3. **Verify the result.** A successful write returns an ID. A separate tool looks it up in the in-memory calendar before Ava confirms. A timed-out read leaves the call in review. A failed write never triggers a success response.
4. **Grade the trace.** An adapter serializes the ordered utterances and tool results into a Retell-compatible record for the call checker. The original engine checks spoken promises, times and clinic verification. Frontdesk separately checks caller consent, duplicate attempts, calendar identity and fields. The calendar is a separate read of the same simulation. It cannot establish real-world persistence.
5. **Reproduce a failure.** Inject a fault into a copy of the evidence. Compare error, clean call and original upstream verdict. For your own completed call, review **Keep as a test** and approve the target before exporting. **Did it book? → Download this call** exports evidence and the upstream report.

## Evaluate

| Command | What it measures |
| --- | --- |
| `npm test` | 12 automated checks plus the compiled local suite |
| `npm run eval -- --out local.json` | 16 deterministic dialog cases and 7 independent fault checks |
| `npm run eval -- --id F02` | The missing-record regression only |
| `npm run eval -- --case frontdesk-case.json` | Replay an approved export from the current directory. An absolute file path also works. |
| `npm run eval -- --live --out model.json` | Paid text evaluation of the 16 agent cases. Add `--id R01` for a small smoke test. |
| `npm run eval -- --audio --out audio.json` | Paid transcription and planning on the nine caller turns from R01, S01 and C01. Only recognized text enters the planner. |

The live commands read the key from the same terminal environment. Neither requires the local web server. The CLI exits nonzero for missed expectations and request errors. Local CI rebuilds and reruns tests without a provider key.

**Reading a score.** Each behavior case has an expected phase, verdict, write count and selected calendar fields. A correct refusal or clarification can pass its test without a booking. A planted fault passes its test only when the named check fails. The two tracks have different denominators. A single starter result of 23/23 describes these fixtures only.

The CLI reports correctly booked target cases, unexpected records in no-booking cases, planner P95 and optional token counts. The audio track also reports transcription P95 and word edit distance divided by reference words. Punctuation and case are normalized, digits and spelled-out numbers remain distinct. P95 uses the nearest rank across recorded turns. Timings exclude caller speech and audio output. Nine synthetic caller turns are a smoke test. Measure real-world audio, interruption recovery and latency separately. The demo does not grade the quality of its spoken voice.

## Source and rebuild

The unchanged `src/engine` and `src/report` files and their source blob IDs are listed in `upstream.json`. All new runtime code lives in `examples/frontdesk`. This distribution omits the original dashboard, Retell web-call transport, Railway, PostgreSQL and Open Dental. There is no phone number, PSTN integration, patient database, or real booking write.

| Path under examples/frontdesk | Purpose |
| --- | --- |
| `agent/openai.ts`, `agent/planner.ts` | Instructions, explicit tool contract, transcription, baseline parser |
| `agent/business.ts`, `agent/session.ts` | Business constraints, slot generation, dialog and calendar operations |
| `eval/audit.ts`, `eval/cases.ts` | Upstream adapter, new checks, labeled cases, controlled mutations |
| `eval/cli.ts`, `eval/audio.ts` | CLI, model and audio trials, report export |
| `ui/`, `server.ts` | React studio, microphone lifecycle, sample playback, server-only API requests |
| `tests/all.ts`, `audio/` | Invariants, mocked HTTP contracts and synthetic sample clips |
| `domains/restaurant/current/` | Restaurant Current Policy, tool menu and call execution |
| `lab/restaurant/evaluation/` | Scripted callers, independent behavior tests and offline verification |
| `domains/restaurant/`, `data/domains/restaurant/` | Olive & Oak restaurant domain and local runner: policy, db, tasks, tools |

## Installation and builds

Use Node.js **24.x** with **npm 11.x**. With nvm, run `nvm install` in the project root. Use `node -v` and `npm -v` to check both versions. The project ships one npm lockfile. Install development dependencies too. The build uses esbuild and TypeScript.

| Goal | Command | What to expect |
| --- | --- | --- |
| Try the current demo | `npm start` | Serves the included files on loopback without downloading dependencies. |
| Install for replay or development | `npm ci` | Installs from `package-lock.json`. For a populated cache, `npm ci --offline` skips the registry. |
| Verify an untouched download | `npm run verify:dist` | Rebuilds in memory and compares five shipped files and the notices. An edited or missing file fails the check. |
| Build from source | `npm run build` | Writes both HTML pages, all three Node tools and `THIRD_PARTY.txt`. |
| Rebuild only the correction study | `npm run build:lab` | Runs its tests and writes `IntentLab.html`. |
| Check repository documentation | `npm run verify:docs` | Checks navigation, local routes, the study index and npm script names without network requests. |
| Test an edit | `npm run verify` | Checks types, rebuilds the distribution, tests behavior and replays the studies. |
| Add speech recognition | [Local voice setup](examples/frontdesk/lab/restaurant/README.md#reproduce-on-a-new-computer) | Optional Python 3.12 environment and a cached Whisper model. The standard replay needs neither. |

Run the comparison **before** a command that writes files. After intentional source changes, review the generated differences and include them with the source update. Restart the demo after a build. Use `npm test` only to test the currently compiled files.

The release includes `Frontdesk.html`, `IntentLab.html`, `server.mjs`, `eval.mjs` and `test.mjs` under `examples/frontdesk/dist/`. Keep the HTML pages together for their cross-links. Keep the repository layout for the server and command-line tools. The optional generated restaurant lesson belongs in local `reports/`. It is outside the release.

If npm reports a missing offline package, populate its cache with a normal `npm ci` on the same platform first. If esbuild reports a missing native executable, reinstall dependencies for this machine. Avoid moving `node_modules` between platforms.

## Attribution and references

See [credits and reuse](CREDITS.md) for source provenance, third-party licensing and the scope of the model evidence. [Full notices](examples/frontdesk/THIRD_PARTY.txt) are generated from the local license files.

Implementation references include [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling), [file transcription](https://developers.openai.com/api/docs/guides/speech-to-text), [Web Speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) and [speech synthesis](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis).
