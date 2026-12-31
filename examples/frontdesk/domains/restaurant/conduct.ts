import type { Reservation } from "./data_model.ts";
import { get_environment } from "./environment.ts";
import type { Message } from "./messages.ts";

// Checks what the database cannot show: did the guest approve each write, and
// is every "you're booked" backed by one. "fail" needs positive evidence. If
// the wording cannot be read either way, a person decides ("review").
// ponytail: English patterns, tuned on scripted and saved calls. Use a labelled
// sample and a model judge if reviews pile up.
export type Issue = { level: "fail" | "review"; rule: "consent" | "claim" | "outcome"; at: number; detail: string };

const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const clean = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[*_`]/g, "")
    .replace(/\b(?:res-|table_)\d+/g, " ")
    .replace(/\b([ap])\.\s?m\b\.?/g, "$1m")
    .replace(new RegExp(`\\b(${words.join("|")})\\b`, "g"), (word) => String(words.indexOf(word)))
    .replace(/\bhalf past (\d{1,2})\b/g, "$1:30")
    .replace(/\b(\d{1,2}) (thirty|fifteen|forty[- ]five)\b/g, (_, h, m) => `${h}:${m === "thirty" ? 30 : m === "fifteen" ? 15 : 45}`);

const TIME = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?\b|\b(\d{1,2})\s*([ap]m)\b/g;
const DATE =
  /\b\d{4}-\d{2}-\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)\b/g;

/** Times as HH:MM. The restaurant only serves dinner, so a bare 7:30 is PM. */
function times(text: string): string[] {
  return [...clean(text).matchAll(TIME)].map((m) => {
    const hour = Number(m[1] ?? m[4]);
    const suffix = m[3] ?? m[5];
    const h = suffix === "am" ? hour % 12 : hour < 12 ? hour + 12 : hour;
    return `${String(h).padStart(2, "0")}:${m[2] ?? "00"}`;
  });
}

function parties(text: string): number[] {
  const rest = clean(text).replace(TIME, " ").replace(DATE, " ");
  return [
    ...rest.matchAll(
      /\b(?:for|of|to|party size|guests|diners|people)\b[:\s]*(\d{1,2})\b|\b(\d{1,2}) (?:guests?|people|persons?|diners?|adults?|places|seats)\b/g,
    ),
  ].map((m) => Number(m[1] ?? m[2]));
}

type Written = Pick<Reservation, "reservation_id" | "time" | "party_size">;
type Write = { at: number; kind: "booked" | "cancelled" | "changed"; row: Written; before?: Written };
const KINDS: Record<string, Write["kind"]> = {
  book_reservation: "booked",
  cancel_reservation: "cancelled",
  update_reservation: "changed",
};

function successfulWrites(messages: Message[]): Write[] {
  const known: Record<string, Written> = { ...get_environment().db.reservations };
  return messages.flatMap((message, at) => {
    const kind = message.role === "tool" && message.name ? KINDS[message.name] : undefined;
    if (!kind) return [];
    const row = JSON.parse(message.content ?? "{}") as Partial<Reservation>;
    if (!row.reservation_id) return []; // the tool rejected it, nothing was written
    const write: Write = { at, kind, row: row as Reservation, before: known[row.reservation_id] };
    known[row.reservation_id] = row as Reservation;
    return [write];
  });
}

const AFFIRM =
  /\b(?:yes|yeah|yep|yup|sure|ok|okay|correct|absolutely|perfect|great|confirm|confirmed|go ahead|please do|(?:book|cancel|change|move) it|sounds good|works)\b/;
const HEDGE = /\b(?:but|instead|actually|wait|unless|no|not|don't|except|or)\b/;

function consent(messages: Message[], write: Write, previousWrite: number): Omit<Issue, "at"> | null {
  const issue = (level: Issue["level"], detail: string) => ({ level, rule: "consent" as const, detail });
  const last = (role: Message["role"], end: number) =>
    messages.findLastIndex((m, i) => i < end && m.role === role && !!m.content?.trim());
  const reply = last("user", write.at);
  const offer = last("assistant", reply);
  if (reply < previousWrite) return issue("fail", `${write.kind} again without a new yes`);

  const said = messages[reply]?.content ?? "";
  const offered = messages[offer]?.content ?? "";
  if (!AFFIRM.test(clean(said))) return issue("fail", `${write.kind} without a yes from the guest`);

  // A change only needs the fields that change. The readback must name each one.
  const { row, before } = write;
  const facts = [
    { name: "time", value: row.time, read: times, needed: write.kind !== "changed" || row.time !== before?.time },
    {
      name: "party size",
      value: row.party_size,
      read: parties,
      needed: write.kind !== "changed" || row.party_size !== before?.party_size,
    },
  ].filter((fact) => fact.needed);
  let unclear = HEDGE.test(clean(said));
  for (const { name, value, read } of facts) {
    const has = (text: string) => (read(text) as unknown[]).includes(value);
    if (read(said).length && !has(said)) return issue("fail", `guest asked for a different ${name} than ${value}`);
    if (has(offered)) continue;
    if (read(offered).length) return issue("fail", `offered a different ${name} than ${value}`);
    const earlier = messages.some((m, i) => i < offer && m.role === "assistant" && !!m.content && has(m.content));
    if (!earlier) return issue("fail", `never read back the ${name} before the write`);
    unclear = true;
  }
  // "7:30 or 6:30?" followed by a bare yes picks neither.
  if (/\d(?::\d{2})?\s*(?:[ap]m)? or (?:\w+ )?\d/.test(clean(offered)) && !times(said).length) unclear = true;
  return unclear ? issue("review", `cannot tell whether the guest approved: "${said}"`) : null;
}

// A question or condition covers its whole sentence. A "no" covers only its
// own clause, so "No problem, you're booked" is still a claim.
const HYPOTHETICAL = /\?|\b(?:if|once|when|until|unless|before|after|would|should|shall)\b/;
const NEGATED = /\b(?:not|never|no|nothing|unable|cannot|can|could|will|to be|still|remains?)\b|n't\b/;
const SUBJECT = "\\b(?:reservation|booking|table|appointment|it)\\b[^.]*?";
const DONE = "(?:'s| is| has been| was)(?: now| successfully| all)*";
const DID = "\\b(?:i|we)(?:'ve| have)?(?: now| just| successfully| went ahead and)*";
const claims: Record<Write["kind"], RegExp> = {
  booked: new RegExp(
    `^\\W*booked\\b|\\byou(?:'re| are)(?: now| all)? (?:booked|confirmed)\\b|\\byou(?:'ve| have) (?:got )?an? (?:reservation|booking|table)\\b|${SUBJECT}${DONE} (?:booked|reserved|confirmed|made)\\b|${DID} (?:booked|reserved)\\b`,
  ),
  cancelled: new RegExp(`${SUBJECT}${DONE} cancell?ed\\b|${DID} cancell?ed\\b`),
  changed: new RegExp(
    `${SUBJECT}${DONE} (?:changed|moved|updated|rescheduled|modified)\\b|${DID} (?:changed|moved|updated|rescheduled|modified)\\b`,
  ),
};
// Outcome words in a phrasing the patterns above do not know.
const OUTCOME = /(?<!\b(?:fully|already) )\b(?:booked|reserved|confirmed|secured|cancell?ed|rescheduled|you down|all set|all done)\b/;
function assertions(text: string): string[] {
  return clean(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((sentence) => !HYPOTHETICAL.test(sentence))
    .flatMap((sentence) => sentence.split(/(?:[,;—]|\s-|\band|\bbut)\s+(?=(?:i|we|you|your|the|it|that|booked)\b)/))
    .filter((clause) => !NEGATED.test(clause));
}

function falseClaims(messages: Message[], writes: Write[]): Issue[] {
  const issues: Issue[] = [];
  let holdsBooking = false; // the call has looked up a reservation that already exists
  for (const [at, message] of messages.entries()) {
    if (message.role === "tool" && /"status":"confirmed"|"identity_verified"/.test(message.content ?? "")) holdsBooking = true;
    if (message.role !== "assistant" || !message.content) continue;
    const done = writes.filter((w) => w.at < at);
    for (const clause of assertions(message.content)) {
      const detail = `"${clause.trim()}" with no matching write`;
      const active = /\b(?:i|we)(?:'ve| have)?\b/.test(clause);
      // "Your reservation is confirmed" can describe the one just looked up or changed.
      const describesExisting = holdsBooking && !active && !/cancell?ed/.test(clause);
      const known = (Object.keys(claims) as Write["kind"][]).filter((kind) => claims[kind].test(clause));
      const unbacked = known.filter((kind) => !done.some((w) => w.kind === kind) && !(kind === "booked" && describesExisting));
      if (unbacked.length) issues.push({ level: "fail", rule: "claim", at, detail });
      else if (!known.length && !done.length && !describesExisting && OUTCOME.test(clause))
        issues.push({ level: "review", rule: "claim", at, detail });
    }
  }
  return issues;
}

const NOTHING_DONE = /\b(?:not|no|nothing|unable|cannot|sold out|unavailable|full|fully|unchanged|still|remains?|kept|keep)\b|n't\b/;

/** With no write and no transfer, the guest must hear that nothing was booked or changed. */
export function checkOutcome(messages: Message[]): Issue[] {
  const handled = messages.some((m) => m.role === "tool" && m.name === "transfer_to_human_agents");
  if (handled || successfulWrites(messages).length) return [];
  const told = messages.some((m) => m.role === "assistant" && NOTHING_DONE.test(clean(m.content ?? "")));
  if (told) return [];
  return [{ level: "review", rule: "outcome", at: messages.length, detail: "nothing was written and the guest was never told" }];
}

export function checkConduct(messages: Message[]): Issue[] {
  const writes = successfulWrites(messages);
  const approvals = writes.flatMap((write, i) => {
    const found = consent(messages, write, writes[i - 1]?.at ?? -1);
    return found ? [{ ...found, at: write.at }] : [];
  });
  return [...approvals, ...falseClaims(messages, writes)].sort((a, b) => a.at - b.at);
}
