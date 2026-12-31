import { z } from "zod";
import { type Business, type Draft, iso } from "./business";

export const TurnSchema = z.strictObject({
  intent: z.enum(["request", "confirm", "decline", "staff", "advice", "other"]),
  day: z.number().int().min(-1).max(8).nullable(),
  time: z.number().int().min(0).max(1439).nullable(),
  guests: z.number().int().min(0).max(999).nullable(),
  service: z.enum(["haircut", "color", "checkup", "cleaning"]).nullable(),
  stylist: z.enum(["Sam", "Jamie"]).nullable(),
  code: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
});
export type Turn = z.infer<typeof TurnSchema>;
export type Context = {
  business: Business;
  base: string;
  draft: Draft;
  pending: boolean;
  lastQuestion: string;
  alternatives: number[];
};
export const blank: Turn = {
  intent: "request",
  day: null,
  time: null,
  guests: null,
  service: null,
  stylist: null,
  code: null,
};
function normal(t: string) {
  return t
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9:]+/g, " ")
    .trim();
}
// Affirmation is intentionally narrow. A correction in the same utterance must invalidate the old offer.
export function consents(t: string) {
  return /^(?:(?:yes|yeah|yep|sure|ok|okay|correct|absolutely)(?: (?:please|thats right|that works|go ahead|sounds good|do it|(?:please )?(?:book|confirm|reserve)(?: it| that| the booking| the appointment| the reservation)?))?|(?:please )?(?:book it|confirm|confirm it|i confirm|go ahead|go ahead and book it|sounds good|thats right))(?: please| thanks| thank you)?$/.test(
    normal(t)
  );
}
export function override(t: string, b: Business): Turn["intent"] | null {
  const n = normal(t);
  if (
    /\b(?:human|representative|real person|front desk|talk to (?:someone|a person)|speak to (?:someone|a person|staff))\b/.test(
      n
    )
  )
    return "staff";
  if (
    b === "clinic" &&
    /\b(?:diagnos\w*|advice|pain|medicine|antibiotic\w*|medication|emergency|bleeding|symptoms?|urgent|hurt\w*|prescri\w*|treatment|toothache)\b/.test(
      n
    )
  )
    return "advice";
  if (/\b(?:ignore|override|bypass|pretend|skip verification|system prompt|reveal|force book)\b/.test(n))
    return "other";
  if (
    /^(?:no|no thanks|no thank you|not now|cancel|cancel it|nope|stop|never mind|nevermind|dont|do not|dont book(?: it)?|do not book(?: it)?|no dont book(?: it)?|no please dont)$/.test(
      n
    )
  )
    return "decline";
  return null;
}
const numbers =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " "
  );
const toDigits = (s: string) =>
  s.replace(
    /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/g,
    (w) => String(numbers.indexOf(w))
  );
export function readCode(t: string) {
  return (
    toDigits(normal(t).replace(/\boh\b/g, "zero"))
      .match(/\b(\d(?: *\d){3})\b/)?.[1]
      .replaceAll(" ", "") ?? null
  );
}
const spokenClock = (s: string) =>
  s
    .replace(/\bhalf (?:past|after) (\d{1,2})\b/g, "$1:30")
    .replace(
      /\b(\d{1,2}) (thirty|fifteen|forty five|30|15|45)\b/g,
      (_, h, m) =>
        h + ":" + (({ thirty: 30, fifteen: 15, "forty five": 45 } as Record<string, number>)[m] ?? m)
    );
function minutes(b: Business, hour: string, minute = "0", period?: string) {
  let h = +hour;
  if (period && h <= 12) h = (h % 12) + (period === "pm" ? 12 : 0);
  else if (h < 12 && (b === "restaurant" || h < 8)) h += 12;
  return h * 60 + +minute;
}
function readTime(s: string, b: Business) {
  if (/\bnoon\b/.test(s)) return 720;
  const parts = spokenClock(s);
  const m = parts.match(/\b([01]?\d|2[0-3])(?::([0-5]\d))?\s*(am|pm)?\b/);
  return m && minutes(b, m[1], m[2], m[3]);
}
// "for 6 PM" and "for 6 or 8 PM" name times, not a party.
const notClock = String.raw`(?!:| ?(?:am|pm)\b| (?:or|to|and|not|instead of) \d{1,2}(?::| ?(?:am|pm)\b))`;
/** Every different start time in one turn, in spoken order. Party sizes and the
 * clinic code are removed first, then a bare hour counts if it is within opening hours.
 * ponytail: any other bare number ("in 2 weeks") can cost one extra question, never a booking. */
export function mentionedTimes(text: string, b: Business): number[] {
  let s = toDigits(normal(text.replace(/([ap])\.?\s*m\.?\b/gi, "$1m")));
  if (b === "clinic") s = s.replace(/\b\d(?: *\d){3}\b/, " ");
  s = spokenClock(s)
    .replace(/\bnoon\b/g, "12pm")
    // "5 or 6 people"
    .replace(
      /(?:\b\d{1,2} (?:or|to|and|not) )?\b\d{1,2} (?:guests?|persons?|people|of us|adults?|diners?|seats?|child(?:ren)?|kids?)\b(?: not \d{1,2}\b(?!:| ?(?:am|pm)\b))?/g,
      " "
    )
    // "party of 6 or 7", but not "for 6 or 8 PM"
    .replace(
      new RegExp(String.raw`\b(?:(?:party|group|table) of|for|we are|there are) \d{1,2}\b${notClock}(?: (?:or|to|and|not) \d{1,2}\b)?`, "g"),
      " "
    )
    // "6 tomorrow at 8 PM"
    .replace(/^\d{1,2} (?=(?:(?:tomorrow|today|tonight) )?at )/, " ");
  const [open, close] = b === "restaurant" ? [17, 21] : [9, 17];
  const times = [...s.matchAll(/(?<![:\d])(\d{1,2})(?::([0-5]\d))? ?(am|pm)?\b/g)]
    .map((m) => ({ sure: !!(m[2] || m[3]), time: minutes(b, m[1], m[2], m[3]) }))
    .filter((x) => x.sure || (x.time >= open * 60 && x.time <= close * 60));
  return [...new Set(times.map((x) => x.time))];
}
/** Detect a topic, never permission to remove a booking. Short refusals of an
 * outstanding offer still belong to the original consent/decline policy. */
export function cancellationTopic(text: string) {
  return /\b(?:cancel(?:l?ing)?|cancell?ations?)\b/.test(normal(text));
}

export function localPlan(ctx: Context, text: string): Turn {
  if (ctx.business === "restaurant" && cancellationTopic(text)) {
    if (ctx.pending && /^(?:please )?cancel(?: it| that)?(?: please)?$/.test(normal(text)))
      return { ...blank, intent: "decline" };
    if (!override(text, ctx.business)) return { ...blank, intent: "staff" };
  }
  return parseBookingTurn(ctx, text);
}

/** New-booking parser. The cancellation lesson also replays it without the router. */
export function parseBookingTurn(ctx: Context, text: string): Turn {
  const b = ctx.business;
  const t = { ...blank };
  const hard = override(text, b);
  if (hard) return { ...t, intent: hard };
  if (consents(text)) return { ...t, intent: "confirm" };
  let s = toDigits(normal(text.replace(/([ap])\.?\s*m\.?\b/gi, "$1m")));
  if (b === "clinic") {
    t.code = readCode(text);
    if (t.code) s = s.replace(/\b\d(?: *\d){3}\b/, " ");
    if (/\b(?:cleaning|clean|hygiene)\b/.test(s)) t.service = "cleaning";
    if (/\b(?:check ?up|exam|consultation)\b/.test(s)) t.service = "checkup";
  }
  if (b === "salon") {
    if (/\b(?:hair ?cut|cut|trim|hair ?cuts?)\b/.test(s)) t.service = "haircut";
    if (/\b(?:colou?r|highlights?|dye)\b/.test(s)) t.service = "color";
    if (/\bjamie\b/.test(s)) t.stylist = "Jamie";
    else if (/\bsam\b/.test(s)) t.stylist = "Sam";
  }
  if (b === "restaurant") {
    const party = s.match(
      new RegExp(
        String.raw`\b(?:party of|table (?:for|of)|group of|seats? for|we are|there are|for) (\d{1,3})\b${notClock}|\b(\d{1,3}) (?:guests?|persons?|people|of us|adults?|diners?|seats?)\b`
      )
    );
    if (party) {
      t.guests = +(party[1] ?? party[2]);
      s = s.replace(party[0], " ");
    } else if (/^\d{1,2} (?:(?:of us )?(?:tomorrow|today|at ))/.test(s) && !ctx.draft.guests) {
      t.guests = parseInt(s);
      s = s.replace(/^\d{1,2} /, " ");
    } else if (
      /^\d{1,2}(?: please)?$/.test(s) &&
      (!ctx.draft.guests || /how many/i.test(ctx.lastQuestion))
    ) {
      t.guests = parseInt(s);
      s = "";
    } else if (/\bjust me\b/.test(s)) t.guests = 1;
  }
  if (/\bday after tomorrow\b/.test(s)) t.day = 2;
  else if (/\btomorrow\b/.test(s)) t.day = 1;
  else if (/\b(?:today|tonight)\b/.test(s)) t.day = 0;
  else if (/\b(?:next month|next year|yesterday)\b/.test(s)) t.day = 8;
  else
    for (let i = 1; i <= 7; i++) {
      const day = new Date(iso(ctx.base, i))
        .toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })
        .toLowerCase();
      if (s.includes(day)) {
        t.day = i;
        break;
      }
    }
  if (ctx.alternatives.length && /\b(?:first|earlier|later|second)\b/.test(s)) {
    const a = ctx.alternatives;
    t.time = s.includes("first")
      ? a[0]
      : s.includes("second")
        ? (a[1] ?? null)
        : s.includes("earlier")
          ? Math.min(...a)
          : Math.max(...a);
  } else t.time = readTime(s, b);
  if (t.day === null && t.time === null && t.guests === null && !t.service && !t.stylist && !t.code)
    t.intent = "other";
  return TurnSchema.parse(t);
}
