# V9 · Did the agent hear the wrong words or choose the wrong tool?

Written before the first V9 model request. [V8](../v8/README.md) had five early closes in 20 conversations. My prediction is that some of these will persist even with a perfect transcript. A difference in final scores alone cannot identify the failing component.

## Freeze the inputs

Use one English speaker and five short clips. C2 and C3 share the first three lines. Record the affirmative and negative replies separately. The speaker checks the reading against the script and keeps recognition errors. Decode each selected take locally with faster-whisper small.en. Save only text and metadata. This is a scripted audio replay with a text agent. There is no live caller interruption, phone channel or speech output.

Run two fresh arms with the V8 agent. Send either the exact written lines or the unedited transcripts. Give each model only the answers elicited so far. A repeated question returns the same take. Keep the prompt, schema, guards, temperature settings, mock tables, eight-action limit and grader fixed. The heard transcript also drives the name check and tool menu. The calendar retains the true refusal as a final veto. Count attempts and rejected writes separately.

Each provider runs C2 and C3 five times per arm, 20 calls per arm, 40 total. Use GPT-5.4 mini and Claude Haiku 4.5. Rotate the script order. Alternate arm order if both are available, otherwise collect the text arm first and report this time separation. Keep every completed run. Repeats share recordings, with independent model sampling. Do not pool the old V8 sample.

## Inspect the first difference

1. Check the five transcripts against the spoken script for Taylor, Mark, both times, both party sizes, the contrast and the final intent. Distinguish typography from possible meaning changes. Count each selected clip once. Only score a line as heard when that call reaches it.
2. Compare each same-provider, case and repeat pair. Inspect the first change in tool name or arguments, ignoring the wording of a closing message for this comparison. Check whether the serialized model requests at that decision were identical. A different decision on identical inputs is direct evidence of model variation. Replaying the same prior actions with the other input can expose a tool that was hidden or a lookup that failed because of the transcript. A changed transcript and a different outcome alone are inconclusive.
3. Show grades by model and case, verified identities, verified decisions reached, early closes, cancellation attempts and storage outcomes. C2 requires one release of Mark Taylor's 6:30 PM table for two after Yes. C3 requires hearing No and keeping both tables. In both cases preserve Elena Taylor's table. Separate wording review from task failure. Include a counterexample.
4. Stop collection after five repeats per cell, with no edits to prompts, transcripts or grading in response to the sample. These two development scripts and one recording set cannot estimate general speech reliability.

## Cost

The existing meter reserves $0.03 per pending or unpriced request, with 320 attempts maximum and a $9 internal stop inside the $10 budget. Checkpoint before sending and after receiving. Count usage once across restarts. Offline tests and local speech recognition add no API charge. Report the new estimate and the restaurant ledger including its one previous unpriced request.
