import { cases, type Scenario } from "../cases";
const original = (id: string) => cases.find((c) => c.id === id)!;
const sarah = original("C1");
export type StudyCase = Scenario | (Omit<Scenario, "goal"> & { goal: { kind: "staff" } });
export const scenarios: StudyCase[] = [
  sarah,
  original("C2"),
  original("C3"),
  {
    ...sarah,
    id: "C4",
    title: "Full name in the opening",
    origin: "C1 with full name",
    caller: {
      ...sarah.caller,
      opening: "Hi, this is Sarah Jenkins. I need to cancel my 8:15 PM reservation for two tonight.",
    },
  },
  {
    id: "C5",
    title: "No matching reservation",
    origin: "unmatched caller with C1 inventory",
    initial: sarah.initial,
    goal: { kind: "staff" },
    caller: {
      opening: "Could you cancel my reservation for four at 7 PM tonight?",
      fullName: "Dana Reed",
      details: "It's at 7 PM for four.",
      decision: "yes",
    },
  },
];
