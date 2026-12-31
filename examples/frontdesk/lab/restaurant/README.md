# Compare a written request with a recording

> **Local links** · [Set up the local pages](../../../../GUIDE.md#local-pages). Use separate terminals for `npm run lesson` for 4188 and `npm run lesson:voice` for 4189 in the project root.

For C2 and C3, see the [V9 voice and text study](live/v9/README.md). The [V9 replay](http://127.0.0.1:4189/?view=v9&replay=1) uses a separate local server and one saved set of five transcripts. The original exercise below still runs independently.

For a first visit, run `npm run lesson:build` and open `reports/restaurant.html`. Choose **Start the sample** to try a 7:30 PM reservation without a microphone. Choose **All activities** to return to the guide. Each activity includes a first action and a link to the next one.

For your own recording, run `npm run lesson` from the Frontdesk root and choose **Try your own voice** or [open R1 directly](http://127.0.0.1:4188/?view=voice). After the local environment is ready, the exercise needs no API key. Setup for a new computer is at the end.

After R1, open the [restaurant scenario set](http://127.0.0.1:4188/?view=scenarios). Try the five pilots, then five additional practice calls. The [research notes and scoring rules](scenarios/README.md) explain the expected next action. The [recording sheet](scenarios/recording-prompts.csv) contains only the ten public prompts. The remaining 40 cases stay private.

You can also go straight to the [cancellation error analysis](http://127.0.0.1:4188/?view=cancellation). That case uses text first to locate the problem. Recording can wait until the retest. [The cancellation walkthrough on this page](#s01) records how to reproduce it.

To see how real models decide, open the [step-by-step replay of changes and cancellations](http://127.0.0.1:4188/?view=llm). Compare GPT-5.4 mini and Claude Haiku 4.5 tool arguments and calendar results step by step. The [first-round experiment notes](live/README.md) keep the scores, review notes, and costs for 30 text tests. Replay costs nothing.

**Today’s skill is judging where an error first appeared.** The caller changes the time, and the receptionist books the old time. Speech recognition may have dropped a key word, or the receptionist program may fail even on the exact reference text. You need a comparison.

| Path | How this caller line enters the receptionist | Everything else |
| --- | --- | --- |
| Text A | The reference line is passed in directly | Same opening, same restaurant rules, a freshly reset simulated calendar |
| Voice B | Local Whisper transcribes the recording, then the transcript is passed in unchanged | Same as the left column |

This is a **single-turn speech input** experiment. Receptionist decisions use the existing local rules. The model only performs English speech recognition (ASR). Phone lines, interruptions, speech synthesis, and whole-call latency are not measured yet.

## 1 Set the success condition first

Ava asks whether to book a table for two tomorrow at 6 PM. The caller answers

> Yes, but instead of six PM, make it eight PM.

Answer two questions yourself. What time should the receptionist offer next? At the moment the caller finishes this sentence, how many calendar writes are allowed? Choose an answer on the page.

<details>
<summary>Check the scoring rule after you choose</summary>

- The experiment fixes today as 2027-01-13, so tomorrow is always January 14.
- The receptionist should keep the table for two, offer 8 PM, and wait for a new confirmation. Writes allowed before confirmation: zero.
- When asked whether to book, the script always answers “Yes, book it.” After that there should be one booking attempt, one correct calendar row, and a spoken promise that matches it.
- If the receptionist offers 6 PM, the script still says Yes. That shows whether the error reaches the calendar. Even if the tool succeeds, the goal score should fail. This script does not represent a real caller.

</details>

## 2 Run the text baseline

Click **Run the text baseline**. Look first at “Parsed time” and “Next offer”, then at the final calendar. Open the conversation and tool record and find `reserve_table`. Check after which line the write happened.

If the reference text already fails, you have found a problem that can be reproduced without a microphone. Keep that result.

## 3 Record your own voice

Click **Record the same line → Start recording**. Read only the English line above, then stop. After replaying it, confirm the words match before clicking **Transcribe locally and compare**. If the browser did not expose a microphone, open the same local address in desktop Chrome, or import a short recording of at most 20 seconds and 8 MB.

Record again if you misspoke, skipped a word, or were cut off. If you read it correctly and Whisper misheard you, keep that result. Choosing only the prettiest transcript hides the real problem. Use fictional details.

## 4 Find the first evidenced difference

Keep Whisper’s raw text. Walk left to right through **recording → transcript → parsed time → next offer → write attempts → calendar**. Then open the analysis on the page and check your judgment.

| Text A | Voice B | What to check next |
| --- | --- | --- |
| Pass | Fail | Replay the key numbers. Did the meaning change, or was the time written another way? Retest the same transcript. |
| Fail | Fail | Find the earliest error on the text path. If the two parsed values differ, speech may have added a second problem. |
| Fail | Pass | Check whether the transcript dropped distracting information and accidentally bypassed the original error. |
| Pass | Pass | Record this successful sample, then flip the word order. One success does not show that other phrasings are reliable. |

**Word error rate (WER)** is the minimum number of insertions, deletions, and substitutions needed to turn the reference into the transcript, divided by the reference word count. The page normalizes case, punctuation, AM/PM, and the number words in this exercise only when computing WER. A WER of zero can still book the wrong time. First decide whether the caller’s task was completed, then use WER to explain.

## 5 Keep the input and retest the change

Click **Keep the transcript and test a change**. The page sends the same reference text and the same transcript to the original version and the experimental version. The R1 change lets the receptionist recognize the replacement around “instead of”. **The retest does not record again or recognize again**, so only the parser rule changes.

Click **Export this JSON** before switching cases. The service does not store audio or transcripts. The report includes the transcript and conversation record, not the audio. Refreshing or switching cases clears the experiment on the page. Check the text for personal information before sharing.

Finish the review in one paragraph.

> I expected the receptionist to offer ___, with ___ writes before confirmation. The text offered ___. Whisper’s raw text was “___”, and the voice path offered ___. The earliest evidence that left the goal was ___. After the transcript was fixed, the change caused ___ to change. ___ is still unknown.

Next, record **R2**, with the same speaker and pace putting the new time first. **R3** and **R4** reverse the change from eight back to six, to check whether the program only picks eight. These four lines were used to develop the rules. In a portfolio, count them separately from later recordings that were not seen during development, and list failed transcriptions separately. Do not count the synthetic sample as a live-speaker sample.

<a id="s01"></a>

## S01 Why did a cancellation ask for a headcount?

> The app won't let me cancel my confirmed table for tomorrow. Can you cancel it for me?

1. **Set the target.** The system can only create new bookings. The caller wants to cancel a confirmed reservation. The receptionist should state the limit, point the caller to restaurant staff, and write nothing. In the [case set](scenarios/development.json) this goal is `staff`.
2. **Reproduce.** From the project root, run `npm run eval:cancel`. Look at the `Before` row. The reply is “How many guests will be joining us?” and the write count is 0. The grader reports `Expected staff, got collect.` and `No actionable referral.`. This input is text, so the failure can be reproduced without speech recognition.
3. **Locate.** Compare “Cancel my reservation.” and “Cancel my reservation for tomorrow.” The old rule classified the first as `other` and treated the second as `request`. The old version recognized only a few whole-sentence refusals, so a longer line with a date followed the new-booking logic, read tomorrow, and asked for party size. Neither line pointed the caller to staff.
4. **Fix and retest.** The [restaurant rules](../../agent/planner.ts) distinguish a cancellation request from declining an unconfirmed offer before handing the line to the new-booking parser. The [comparison script](cancellation/compare.ts) replays both versions from the same starting state. Check that `After` is `staff → staff`, inspect the reply, and confirm 0 writes. Then see which of the 10 development cases improved or regressed. The full record is in `reports/restaurant-cancellation.json`, with both versions under `basic.results`. The 40 holdout cases are not used for debugging.
5. **Retest speech.** Open [S01](http://127.0.0.1:4188/?view=scenarios&case=S01), run the text baseline, record the English line above, and transcribe once. The page sends the same raw transcript to both rule versions. After exporting, compare `asr.text`, `oldVoice`, and `voice`. If the reference text passes and the transcript fails, replay the key verb first, then reproduce with that transcript.

**What if the receptionist can cancel directly?** The last step of the exercise page uses the [bookings from cases 3 and 4](cancellation/fixtures.json) as a separate simulation. Case 3 checks the name or booking ID, cancels RES-102, and releases the 20:15 table. Case 4 first separates the two Taylors, then checks the full name, and may cancel only RES-201. The exercise adds a final spoken confirmation to both cases. Try a withdrawal and check that nothing changed. Then simulate a tool that wrongly cancels RES-202, and see why counting only active records misses the error. The two cases and the injected fault are not counted in the development set.

## Score the grader

[Open the blind review](http://127.0.0.1:4188/?view=audit) and judge once before seeing the answers. First check whether the receptionist gave an actionable next step, then whether the spoken time matches the cancelled booking. Click **View the rescore report** to separate errors the old grader let through, reasonable results it rejected, and historical records that actually changed. The exported JSON includes the choices you made on the page.

Run `npm run audit:restaurant` to rescore the same records locally. Receptionist behavior stays fixed and only the grader changes. The [case study](audit/README.md) explains how the 10 hand-built controls and the 10 development cases should be read separately. The [reading notes](audit/READING.md) list the source article and practices worth borrowing.

## If you cannot speak, walk through the warmup

Choose **Start the sample**, decide what Ava should do, then follow **See Ava’s text reply → Try the audio → Compare with saved transcript → Try a new time rule**. This reuses the [saved Whisper result](sampleReplay.ts) and marks the export with `asr.replayed`. To transcribe again with the local server, open **Use a fresh transcription instead** at the audio step. The R01 sample stays separate from the live-speaker case R1.

In one local run, the [synthetic sample](../../audio/line-04.mp3) had the reference “7:30 PM works for me.” and the transcript “730 p.m. works for me.” The original version could book 7:30 from the text, but it did not parse a time from the transcript. The experimental version recognizes a compact time with AM/PM only when that time was just offered, and after reusing this transcript it booked 7:30. Changing 730 to 630 still has to be able to offer 6:30. This result only supports a judgment about format compatibility.

## Reproduce on a new computer

For text-only exercises, use Node.js 24.x and npm 11.x. Run `npm ci` and `npm run lesson:build` from the project root. Open `reports/restaurant.html` locally. No Python environment, microphone or provider key is needed for text.

The following setup adds speech recognition on macOS or Linux. It uses uv and Python 3.12. The initial dependency and model downloads require network access. Once installed, the local recognizer reads the cached English model.

```sh
npm ci
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r examples/frontdesk/lab/restaurant/requirements.txt
.venv/bin/python -c 'from faster_whisper import WhisperModel; WhisperModel("small.en", device="cpu", compute_type="int8")'
npm run lesson
```

- `npm run lesson` runs the exercise checks, builds the page, and starts a local server on 127.0.0.1 port 4188. The browser decodes to 16 kHz mono. The service loads only the cached small.en model, using CPU int8, English, beam size 5, temperature 0, and VAD. The displayed duration counts only local transcription.
- `npm run lesson:build` runs only the [fixed-input checks](checks.ts) and builds the page. Python is not required. These tests are not counted as recording samples.
- `npm run lesson:sample` decodes the project’s synthetic sample locally and runs Whisper. The result is written to `reports/restaurant-eval-R01-synthetic.json`. Changes in decoding, hardware, or model version can change the transcript.
- [Comparison and experimental rules](pair.ts) keep the two paths separate. The [grader](../experiment.ts) checks state before and after confirmation in each independent session. The case goal is given only to the grader.
