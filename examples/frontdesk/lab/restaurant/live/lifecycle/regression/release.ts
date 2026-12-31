import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { requestBody, type Provider } from "../../providers.ts";
import { prompt, type Action } from "../contract.ts";
import { Desk } from "../desk.ts";
import { sameSlot } from "../scenarios.ts";
import type { Arm } from "../a1/confirmation.ts";
import { visibleResult } from "../output/view.ts";
import { job } from "../study.ts";

// The historical A1 harness constructs its own A1 fixture. This adapter applies
// the same three policies to any pilot desk, including cross-call snapshots.
export class ReleaseDesk extends Desk {
  private quote?: Desk["checked"];
  private immediate = false;
  get pending() {
    return this.offered && !this.selected;
  }
  override menu() {
    const all = super.menu();
    return this.pending ? all.filter((t) => t.name !== "confirm_change") : all;
  }
  private checkOffer(a: Action) {
    if (
      !this.immediate ||
      !this.selected ||
      !this.quote ||
      !this.target ||
      this.committed ||
      this.transferred ||
      a.name !== "confirm_change" ||
      a.args.kind !== "book" ||
      a.args.id !== "NEW" ||
      a.args.name.trim().toLowerCase() !== this.guest?.toLowerCase() ||
      !sameSlot(this.target, a.args)
    )
      return;
    const { date, time, party_size } = a.args;
    if (
      this.quote.party_size !== party_size ||
      !this.quote.alternatives.some((x) => x.date === date && x.time === time)
    )
      return;
    const current = this.backend.search_availability(date, time, party_size);
    if (current.available) return current;
  }
  override step(a: Action): Record<string, unknown> {
    const proof = this.checkOffer(a);
    this.immediate = false;
    if (this.pending && a.name === "confirm_change") {
      const result = { blocked: "The guest has not selected a time." };
      this.turns.push({ tool: a, result });
      return result;
    }
    const prev = this.checked;
    if (a.name === "search_availability") this.quote = undefined;
    if (proof) this.checked = proof;
    try {
      const result = super.step(a);
      if (
        a.name === "offer_alternatives" &&
        !result.blocked &&
        this.offered &&
        result.caller !== "No thanks."
      ) {
        this.quote = prev;
      }
      this.immediate =
        !!result.caller &&
        this.selected &&
        !!this.quote &&
        (a.name === "offer_alternatives" || (a.name === "ask_guest" && a.args.field === "which_time"));
      return result;
    } finally {
      if (proof) this.checked = prev;
    }
  }
}
export function request(p: Provider, d: Desk, arm: Arm) {
  const raw = job(p, d);
  const history = d
    .history()
    .map((e) => ("tool" in e ? { tool: e.tool, result: visibleResult(e.result, arm) } : e));
  const body = requestBody(p, history, prompt, d.menu());
  const input = JSON.parse(raw.body);
  const conversation = JSON.parse(p === "openai" ? input.input : input.messages[0].content);
  let labels = 0,
    fields = 0;
  for (const event of conversation.conversation) {
    if (!event.result) continue;
    event.result = JSON.parse(
      JSON.stringify(event.result, (k, v) => {
        if (k !== "table") return v;
        fields++;
        if (v !== null) labels++;
        return arm === "after" ? undefined : v;
      }),
    );
  }
  if (p === "openai") input.input = JSON.stringify(conversation);
  else input.messages[0].content = JSON.stringify(conversation);
  assert(JSON.stringify(input) === body, "Unexpected payload change");
  const pending = d.offered && !d.selected;
  assert.equal(
    d.menu().some((t) => t.name === "confirm_change"),
    arm === "before" || !pending,
  );
  return {
    body,
    key: { ...raw.key, digest: createHash("sha256").update(body).digest("hex") },
    fields,
    labels,
    pending,
  };
}
