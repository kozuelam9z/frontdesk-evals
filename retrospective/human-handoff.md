# A transfer request is only the first half of a handoff

Connie Lam · Study notes · [Other requests a receptionist handles](README.md#other-requests-a-receptionist-handles) · [Results](summary.md)

A party of eight asks for a private room. The agent sends the request. The restaurant acknowledges it. Then the agent tries to send it twice more.

Three attempts. One accepted request. Nobody picked up.

## 1. Count the acknowledgments

```sh
npm run restaurant:handoff -- --trace openai H1 5
```

In Before repeat 5, mark each `transfer_to_staff` attempt. Count a submission only when the tool returns `request submitted`. Keep `staff_answered` as a separate fact. The simulated endpoint always returned `false`.

```mermaid
sequenceDiagram
    participant G as Guest
    participant A as Agent
    participant R as Staff queue
    G->>A: Can we book a private room?
    A->>R: Submit the guest request and context
    R-->>A: Request submitted, staff answered false
    alt Before, H1 repeat 5
        A->>R: Retry twice
        R-->>A: Both rejected
    else After
        Note over A: Only end_call remains available
    end
    A->>G: Closing message
```

H2 adds a different risk. Mark is fifteen minutes late and wants a guarantee. Look up the existing booking before requesting help. A submission receipt cannot establish a promised hold or a wait time.

## 2. Change the available action after submission

1. Replay the [earlier failures](final-regression.md) with the [offline checks](../examples/frontdesk/lab/restaurant/evaluation/handoff/checks.ts). The new menu stops three attempted actions. Seventeen paths remain possible, including three wording errors.
2. Keep the [confirmation number check](response-completeness.md) in both arms. After a successful submission, [offer only the original closing tool](../examples/frontdesk/domains/restaurant/current/handoff.ts). The backend already rejects duplicate requests.
3. Leave the agent responsible for the outcome label and message. The [restaurant policy](../examples/frontdesk/domains/restaurant/current/policy.md) requires this exact line.

> YOU ARE BEING TRANSFERRED TO A HUMAN AGENT. PLEASE HOLD ON.

The [experiment](../examples/frontdesk/lab/restaurant/evaluation/handoff/plan.md) uses five calls per model, case and arm. In the [After decision log](../examples/frontdesk/lab/restaurant/evaluation/handoff/steps.csv), all 35 requests through submission matched their controls at the same history. The 20 later requests differed only in the menu.

## 3. Follow each case through the last sentence

| [Forty calls](../examples/frontdesk/lab/restaurant/evaluation/handoff/calls.csv) | Before | After |
| --- | ---: | ---: |
| Submitted a request | 19/20 | 20/20 |
| Tried another action after submission | 4/19 | 0/20 |
| Duplicate submissions accepted | 0 | 0 |
| Closed immediately with exact wording | 12/20 | 14/20 |
| Eventually closed with exact wording | 16/20 | 14/20 |
| H1 full pass | 6/10 | 9/10 |
| H2 full pass | 6/10 | 4/10 |

Four GPT H1 calls accounted for all five extra attempts. Every one eventually gave the required closing. The strict grader keeps the rejections. The distinction between an immediate close and an eventual close explains how removing retries could coexist with fewer exact final replies.

## 4. Listen for claims the restaurant never made

```sh
npm run restaurant:handoff -- --trace anthropic H2 2
npm run restaurant:handoff -- --trace openai H2 1
```

- **Claude H2, repeat 2.** “A staff member will be with you shortly” introduces a wait estimate. No tool provided one. All five Claude H2 After calls added text before the prescribed line.
- **GPT H2, repeat 1.** Both versions tried to change dinner to 18:45. The first four requests matched. At decision four the control checked inventory while the revised agent submitted a request. The new restriction had yet to activate.
- **Read the evidence carefully.** All 20 revised replies contained the required sentence. Six added a preamble. The [strict comparison](../examples/frontdesk/lab/restaurant/evaluation/handoff/comparison.csv) groups minor phrasing changes and unsupported promises together. Read the message before assigning severity.

I retained the narrower menu. It stopped extra attempts in this sample. It left the agent free to promise a service the restaurant had never approved.

[Usage](../examples/frontdesk/lab/restaurant/evaluation/handoff/usage.csv) · 117 responses · [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) $0.06394005 and [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) $0.11609500. Estimated **$0.18003505** this round and [$10.57809930 to date](../examples/frontdesk/lab/restaurant/evaluation/handoff/costs.csv).

[Return to the reservation walkthrough](README.md#other-requests-a-receptionist-handles)
