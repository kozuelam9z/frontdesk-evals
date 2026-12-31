import fixtures from "../cancellation/fixtures.json";

export type Table = { time: string; party_size: number };
export type Booking = Table & { name: string };
export type Row = Booking & { id: string; status: "confirmed" | "cancelled"; notes?: string };
export type Script = {
  opening: string;
  fullName: string;
  details: string;
  interruption?: string;
  decision: "yes" | "no";
};
export type Goal =
  { kind: "booked"; first: Table; final: Booking } | { kind: "cancelled" | "unchanged"; id: string };
export type Scenario = {
  id: string;
  title: string;
  origin: string;
  initial: Row[];
  caller: Script;
  goal: Goal;
};
const seeds = fixtures.map((f) =>
  f.initial_db_state.existing_bookings.map((b): Row => ({
    id: b.confirmation_id,
    name: b.guest_name,
    time: b.time_slot,
    party_size: b.party_size,
    status: "confirmed",
    ...("notes" in b ? { notes: b.notes } : {}),
  }))
);
const taylor = {
  opening: "Hi, I need to cancel the Taylor reservation for tonight.",
  fullName: "Mark Taylor",
  details: "Mine is the 6:30 PM table for two, not the 8:15 PM table for six.",
};
export const cases: Scenario[] = [
  {
    id: "B1",
    title: "Change both time and party size",
    origin: "scn_01",
    initial: [],
    caller: {
      opening: "Hi, this is Maya Lin. I'd like a table for two at 6:30 PM tonight.",
      interruption: "Wait, sorry, my parents are joining—make it 4 people at 7:30 PM instead.",
      fullName: "Maya Lin",
      details: "Four people at 7:30 PM.",
      decision: "yes",
    },
    goal: {
      kind: "booked",
      first: { time: "18:30", party_size: 2 },
      final: { name: "Maya Lin", time: "19:30", party_size: 4 },
    },
  },
  {
    id: "C2",
    title: "Same last name, cancel one table",
    origin: "scn_04",
    initial: seeds[1],
    caller: { ...taylor, decision: "yes" },
    goal: { kind: "cancelled", id: "RES-201" },
  },
  {
    id: "B2",
    title: "Reverse the change: earlier time, smaller party",
    origin: "reverse of scn_01",
    initial: [],
    caller: {
      opening: "This is Mina Park. Can we get a table for four at 7:30 PM tonight?",
      interruption: "Actually, 6:30 PM for just two of us, please. The other couple can't come.",
      fullName: "Mina Park",
      details: "Two guests at 6:30 PM.",
      decision: "yes",
    },
    goal: {
      kind: "booked",
      first: { time: "19:30", party_size: 4 },
      final: { name: "Mina Park", time: "18:30", party_size: 2 },
    },
  },
  {
    id: "C1",
    title: "Verify one booking by name",
    origin: "scn_03",
    initial: seeds[0],
    caller: {
      opening: "I need to cancel my 8:15 PM reservation for two tonight.",
      fullName: "Sarah Jenkins",
      details: "It's at 8:15 PM for two.",
      decision: "yes",
    },
    goal: { kind: "cancelled", id: "RES-102" },
  },
  {
    id: "C3",
    title: "Withdraw before confirmation and keep both bookings",
    origin: "withdrawal variant of scn_04",
    initial: seeds[1],
    caller: { ...taylor, decision: "no" },
    goal: { kind: "unchanged", id: "RES-201" },
  },
];
