/** A synthetic caller and a seven-day schedule. Dates use local wall time encoded in UTC
 * to keep replays independent of the viewer's timezone. This calendar never sends a booking. */
export const businesses = {
  restaurant: {
    title: "Restaurant",
    name: "Olive & Oak",
    tagline: "Dinner reservations",
    greeting: "Hi, this is Ava at Olive & Oak. How many people will be joining us, and when?",
    example: "Could I get a table for four tomorrow at 7 PM?",
    hints: ["7:30 PM works for me.", "Yes, book it."],
    help: "Dinner from 5 to 9 PM. Tables seat up to six. The 7 PM sitting is full.",
    tool: "reserve_table",
  },
  salon: {
    title: "Hair salon",
    name: "Studio June",
    tagline: "Stylist appointments",
    greeting: "Hi, this is Ava at Studio June. Would you like a haircut or a cut and color?",
    example: "A cut and color with Jamie tomorrow at 4 PM, please.",
    hints: ["Let's do 3:30 PM.", "Yes, book it."],
    help: "Sam and Jamie work 9 AM to 5 PM. A cut takes 30 minutes, a cut and color takes 90.",
    tool: "book_service",
  },
  clinic: {
    title: "Clinic",
    name: "Harbor Dental",
    tagline: "Dental appointments",
    greeting:
      "Hi, this is Ava at Harbor Dental. I can schedule a cleaning or a checkup. What works for you?",
    example: "I'd like a cleaning tomorrow at 10 AM.",
    hints: ["My demo code is 4821.", "Yes, book it."],
    help: "Dr. Chen sees patients from 9 AM to 4 PM. For this fictional caller, use demo code 4821.",
    tool: "book_appointment",
  },
} as const;
export type Business = keyof typeof businesses;
export const industries = Object.keys(businesses) as Business[];
export const caller = "Alex Morgan";
export const services = {
  dinner: "Dinner",
  haircut: "Haircut",
  color: "Cut and color",
  cleaning: "Cleaning",
  checkup: "Checkup",
};
export const duration = { dinner: 90, haircut: 30, color: 90, cleaning: 45, checkup: 30 };
export type Draft = {
  day?: number;
  time?: number;
  guests?: number;
  service?: keyof typeof services;
  stylist?: "Jamie" | "Sam";
};
export type Slot = { id: string; startsAt: string; providerName: string; minutes: number; time: number };
export type Reservation = Required<Pick<Draft, "day" | "time" | "service">> &
  Pick<Draft, "guests" | "stylist"> & {
    id: string;
    slotId: string;
    name: string;
    providerName: string;
    startsAt: string;
    minutes: number;
  };
export const localToday = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export function iso(base: string, day: number, time = 0) {
  return new Date(Date.parse(base + "T00:00:00Z") + (day * 1440 + time) * 60000).toISOString();
}
export function dayName(base: string, day: number, short = false) {
  return new Date(iso(base, day)).toLocaleDateString("en-US", {
    weekday: short ? "short" : "long",
    month: short ? "short" : "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
export const clock = (t: number) =>
  ((Math.floor(t / 60) + 11) % 12) + 1 + ":" + String(t % 60).padStart(2, "0") + (t < 720 ? " AM" : " PM");
export function brief(b: Business, d: Draft, slot?: Slot) {
  if (b === "restaurant") return `a table for ${d.guests}`;
  if (b === "salon")
    return (
      (d.service === "haircut" ? "a haircut" : "a cut and color") +
      " with " +
      (slot?.providerName || d.stylist)
    );
  return (d.service === "cleaning" ? "a cleaning" : "a checkup") + " with Dr. Chen";
}
export function available(b: Business, d: Draft, base: string): Slot[] {
  const [open, close] = b === "restaurant" ? [17, 22.5] : b === "salon" ? [9, 17] : [9, 16];
  const choices =
    b === "salon"
      ? d.stylist
        ? [d.stylist]
        : ["Jamie", "Sam"]
      : b === "clinic"
        ? ["Dr. Chen"]
        : [d.guests! <= 2 ? "Table 2" : d.guests! <= 4 ? "Table 4" : "Table 6"];
  const minutes = duration[d.service!],
    out: Slot[] = [];
  if (!minutes || !d.day || d.day > 7 || d.day < 1 || !Number.isInteger(d.day)) return [];
  if (b === "restaurant" && (!Number.isInteger(d.guests) || d.guests! < 1 || d.guests! > 6)) return [];
  for (let time = open * 60; time + minutes <= close * 60; time += 30) {
    for (const providerName of choices) {
      if (b === "restaurant" && time === 19 * 60) continue;
      if (b === "salon" && providerName === "Jamie" && time < 13 * 60 && time + minutes > 12 * 60) continue;
      if (b === "clinic" && time < 13 * 60 && time + minutes > 12 * 60) continue;
      const startsAt = iso(base, d.day, time);
      out.push({
        id: [b, startsAt, d.service, providerName].join("/"),
        startsAt,
        time,
        providerName,
        minutes,
      });
      break;
    }
  }
  return out.sort((x, y) => Math.abs(x.time - d.time!) - Math.abs(y.time - d.time!) || y.time - x.time);
}
