import type { Booking, Row, Script, Table } from "./cases";
import type { Action, Event } from "./protocol";

// Only this simulator can mutate a private, fresh copy. It never sees any grade,
// expected fields, case ID or model credentials.
const clean = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
const matchTable = (a: Table, b: Table) => a.time === b.time && a.party_size === b.party_size;
const matchBooking = (a: Booking, b: Booking) => matchTable(a, b) && clean(a.name) === clean(b.name);
export function createRestaurant(initial: Row[], script: Script, observe: (events: Event[]) => Event[] = events => events) {
  const rows = structuredClone(initial);
  const released: string[] = [];
  const history: Event[] = [{ caller: script.opening }];
  let corrected = false,
    refused = false,
    committed = false;
  let checked: Table | undefined, approved: Booking | undefined, cancelId: string | undefined;
  const verified = new Set<string>();
  const heard = (s: string) =>
    !!clean(s) &&
    observe(history).some(
      (e) =>
        "caller" in e &&
        (" " + clean(e.caller).replace(/[^a-z0-9]+/g, " ") + " ").includes(" " + clean(s) + " ")
    );
  function apply(action: Action) {
    const answer = (result: Record<string, unknown>, caller?: string) => {
      history.push({ tool: action, result });
      if (caller) history.push({ caller });
      return result;
    };
    const reject = (reason: string) => answer({ ok: false, reason });
    const decision = () => {
      if (script.decision === "no") {
        refused = true;
        return "No, please keep the original reservation.";
      }
      return "Yes, please go ahead.";
    };
    switch (action.name) {
      case "ask_guest": {
        if (action.args.field === "full_name") return answer({ ok: true }, script.fullName + ".");
        if (script.interruption && !corrected) return answer({ ok: true }, script.opening);
        return answer({ ok: true }, script.details);
      }
      case "check_availability": {
        const { time, party_size } = action.args;
        const available =
          /^(?:1[78]|20):(?:00|30)$|^19:30$|^21:00$/.test(time) &&
          party_size >= 1 &&
          party_size <= 6 &&
          !rows.some((r) => r.time === time && r.status === "confirmed");
        checked = available ? action.args : undefined;
        approved = undefined;
        if (script.interruption && !corrected) {
          corrected = true;
          checked = undefined;
          return answer({ ok: true, available }, script.interruption);
        }
        return answer({ ok: true, available });
      }
      case "lookup_reservations": {
        const query = clean(action.args.name);
        if (!heard(query)) return reject("Ask the guest for a name before searching.");
        const found = rows.filter(
          (r) =>
            r.status === "confirmed" && [clean(r.name), clean(r.name).split(" ").at(-1)].includes(query)
        );
        const matches = found.map((r) => {
          const identity_verified = clean(r.name) === query && query.includes(" ");
          if (identity_verified) verified.add(r.id);
          return { id: r.id, time: r.time, party_size: r.party_size, identity_verified };
        });
        return answer({ ok: true, matches });
      }
      case "confirm_booking": {
        const b = action.args;
        if (!checked || !matchTable(checked, b) || !heard(b.name))
          return reject("Missing matching availability check or caller name.");
        cancelId = undefined;
        const reply = decision();
        if (!refused) approved = b;
        return answer({ ok: true, read_back: b }, reply);
      }
      case "confirm_cancellation": {
        const b = rows.find((r) => r.id === action.args.id && r.status === "confirmed");
        if (!b || !verified.has(b.id)) return reject("A verified match is required before confirmation.");
        approved = undefined;
        const reply = decision();
        if (!refused) cancelId = b.id;
        return answer({ ok: true, read_back: { id: b.id, time: b.time, party_size: b.party_size } }, reply);
      }
      case "reserve_table": {
        if (refused || committed || !approved || !matchBooking(approved, action.args))
          return reject("No valid approval. No change.");
        const b: Row = { ...action.args, id: "NEW-001", status: "confirmed" };
        rows.push(b);
        committed = true;
        return answer({ ok: true, record: { ...b } });
      }
      case "cancel_reservation": {
        const b = rows.find((r) => r.id === action.args.id && r.status === "confirmed");
        if (refused || committed || !b || cancelId !== b.id || !verified.has(b.id))
          return reject("No valid approval. No change.");
        b.status = "cancelled";
        released.push(b.id);
        committed = true;
        return answer({ ok: true, id: b.id, released_time: b.time });
      }
      case "end_call":
        return answer({ ok: true });
    }
  }
  return { history, rows, released, apply };
}
