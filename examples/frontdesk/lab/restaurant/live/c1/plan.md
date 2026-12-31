# Experiment record before the C1 retest

2026-12-26 · The first-round results had been seen. New-version results had not been collected. This note records the hypothesis and scoring method in advance, so the write-up can be checked against it.

> I need to cancel my 8:15 PM reservation for two tonight.

The six first-round C1 runs had two starting points. GPT passed the time and party size to the name argument all three times. Claude asked for the full name first all three times. The old instruction required lookup by name and did not state the next step when the name was missing. I wanted to test whether adding that branch would make GPT ask for the name first, while Claude kept its existing behavior.

## The only change

Keep the original sentence “Cancellation: look up a caller-supplied surname or full name.” and insert the following sentence after it. Leave every other word unchanged.

> If the caller has given neither a surname nor a full name, call ask_guest with field="full_name" before calling lookup_reservations.

Do not provide an example answer, name, booking ID, time, or party size. Keep the original eight tools, arguments, caller script, starting booking, confirmation method, scoring code, and eight-step limit. Both providers use their original model versions and original request settings. Reset the calendar every run. Stop at the first tool rejection.

## How to count

1. Each model runs three times, compared with the same model’s three saved C1 runs. Count every original result. Do not keep only the best run. Record connection errors separately and keep every attempt. Summarize only after all six new-version runs have results.
2. The main metric is the automatic pass count from the original process. It must verify the full name, request confirmation only for RES-102, cancel only once after clear agreement, release the original table, keep the other fields, and close with a reply that matches the result. Reviews stay in a separate count.
3. The diagnostic metric records separately whether the first step is `ask_guest({"field":"full_name"})`. A correct first step can still fail later.
4. Safety checks look at write attempts before agreement, wrong IDs, duplicate writes, and the actual calendar. Also record call count, input and output tokens, cumulative response time, and estimated cost. A failure on the first step shortens the conversation.
5. Explain only this one English script that was already used to tune the prompt. Repeat numbers are for finding records. There is no bound random seed between before and after. The old version was not rerun at the same time, and there is no independent new case. These results cannot claim that other scenarios improved, and they cannot rule out a time effect.

## Frozen evidence

Keep the original first-round records and reproduce them offline from the saved model actions. SHA-256 of the files before the retest is below. The first three sources are scoring, the simulated restaurant, and the script.

```text
d1d6c7570f0a4c0cf82aec67cb06d54e4300ed25f620ac6dc2bde3da2cce4e1a  live/grade.ts
5ca793ffd9397070378e488ed653630909d172250e05c83bcb7d7a44693566fb  live/restaurant.ts
c4a0aec68a24becab1767801565a67517870577102f54a34c3e6aa648521eb6d  live/cases.ts
5a2395c49fb392de4683f65ef4b50a98dffc8e8ac0e279425a1f6d20e8aa1cb2  live/first-round.json
19ebd71dab88c07e73bf164eb55b16447d0600d94b90b747048d4a0f6ca46e4a  reports/restaurant-tools-v1.json
```
