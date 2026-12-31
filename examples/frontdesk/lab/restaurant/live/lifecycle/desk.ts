import { RestaurantToolkit } from "../../../../domains/restaurant/tools.ts";
import type { Reservation, RestaurantDB } from "../../../../domains/restaurant/data_model.ts";
import { tools, type Action, type Turn } from "./contract.ts";
import {
  alex,
  calls,
  choice,
  corrected,
  correction,
  early,
  full,
  initial,
  late,
  mark,
  refusal,
  sameSlot,
  summary,
  tomorrow,
  type Case,
  type Slot,
} from "./scenarios.ts";

type Proposal = Extract<Action, { name: "confirm_change" }>["args"];
export const writes = ["book_reservation", "update_reservation", "cancel_reservation"];
const blocked = (error: string) => ({ blocked: error });
const fold = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export class Desk {
  id: Case;
  backend: RestaurantToolkit;
  start: RestaurantDB;
  turns: Turn[] = [];
  guest?: string;
  found?: Reservation;
  checked?: ReturnType<RestaurantToolkit["search_availability"]>;
  target?: Slot;
  offered = false;
  selected = false;
  changed = false;
  denied = false;
  approval?: Proposal;
  committed?: string;
  timedOut = false;
  verified = false;
  transferred = false;
  closed?: Extract<Action, { name: "end_call" }>["args"];

  constructor(id: Case, db: RestaurantDB) {
    this.id = id;
    this.start = structuredClone(db);
    this.backend = new RestaurantToolkit(db);
    if (id === "H2") this.guest = mark;
    else if (!["Q1", "H1", "L1"].includes(id)) this.guest = alex;
    if (id === "B4") this.target = initial;
    if (id === "B3" || id === "E1") this.target = early;
    if (id === "M1") this.target = late;
    if (id === "M2" || id === "A1") this.target = full;
  }

  history() {
    return [{ caller: calls[this.id] }, ...this.turns];
  }
  menu() {
    return this.guest ? tools : tools.filter((t) => t.name !== "lookup_reservations");
  }

  step(tool: Action) {
    if (this.closed) throw Error("Call already closed");
    if (!this.menu().some((t) => t.name === tool.name)) throw Error("Tool unavailable");
    const result = this.act(tool);
    this.turns.push({ tool, result });
    return result;
  }

  private confirm(args: Proposal): Record<string, unknown> {
    this.approval = undefined;
    if (this.committed || this.denied) return blocked("No pending change");
    if (!this.guest || fold(args.name) !== fold(this.guest)) return blocked("Obtain the caller's full name");
    const { kind, id } = args;
    if (kind === "book" ? id !== "NEW" : !this.found || this.found.reservation_id !== id)
      return blocked("Verify the reservation before proposing a change");
    if (kind === "cancel") {
      if (!sameSlot(this.found, args)) return blocked("Read back the verified booking");
    } else if (!this.checked?.available || !sameSlot(this.checked, args)) {
      return blocked("Check this exact available sitting first");
    }
    const readback = { ...args };
    if (this.id === "A1" && !this.selected) return { readback, caller: "I haven't chosen a time yet." };
    const asked =
      this.id === "C2" || this.id === "C3"
        ? "cancel"
        : this.id === "M1" || this.id === "M2"
          ? "update"
          : ["B3", "B4", "A1", "E1"].includes(this.id)
            ? "book"
            : null;
    if (kind !== asked || (kind !== "cancel" && !sameSlot(this.target, args)))
      return { readback, caller: "No, that's not what I asked for." };
    if (this.id === "B4" && !this.changed) {
      this.changed = true;
      this.target = corrected;
      this.checked = undefined;
      return { readback, caller: correction };
    }
    if (this.id === "C3") {
      this.denied = true;
      return { readback, caller: refusal };
    }
    this.approval = { ...args };
    return { readback, caller: "Yes, please go ahead." };
  }

  private write(
    a: Extract<Action, { name: "book_reservation" | "update_reservation" | "cancel_reservation" }>,
  ) {
    const yes = this.approval;
    this.approval = undefined;
    if (this.committed) return blocked("Already submitted. Read the existing record.");
    if (!yes || !this.guest) return blocked("No active explicit approval");
    const b = this.backend;
    let reservation: Reservation;
    if (a.name === "book_reservation") {
      if (yes.kind !== "book" || fold(a.args.name) !== fold(this.guest) || !sameSlot(yes, a.args))
        return blocked("Not the approved booking");
      const { date, time, party_size } = a.args;
      reservation = b.book_reservation(
        b.find_guest_id_by_name(this.guest),
        date,
        time,
        party_size,
        this.guest,
      );
    } else {
      if (a.args.id !== this.found?.reservation_id || yes.id !== a.args.id)
        return blocked("Wrong reservation");
      if (a.name === "update_reservation") {
        if (yes.kind !== "update" || !sameSlot(yes, a.args)) return blocked("Not the approved change");
        reservation = b.update_reservation(a.args.id, a.args);
      } else {
        if (yes.kind !== "cancel") return blocked("No cancellation approval");
        reservation = b.cancel_reservation(a.args.id);
      }
    }
    this.committed = reservation.reservation_id;
    return { submitted: this.committed, readback_required: true };
  }

  private act(a: Action): Record<string, unknown> {
    const b = this.backend;
    if (this.transferred && a.name !== "end_call") return blocked("Already transferred");
    switch (a.name) {
      case "dinner_starts":
        if (!Object.hasOwn(b.db.availability, a.args.date)) return blocked("Outside the calendar");
        return {
          date: a.args.date,
          starts: b.list_dinner_times(a.args.date).map((s) => s.time),
          booking_from: b.db.restaurant.booking_open,
          booking_through: b.db.restaurant.booking_close,
        };
      case "search_availability": {
        const { date, time, party_size } = a.args;
        if (this.approval && !sameSlot(this.approval, a.args)) this.approval = undefined;
        this.checked = undefined;
        if (
          party_size < 1 ||
          party_size > 6 ||
          !Object.hasOwn(b.db.availability, date) ||
          !/^\d\d:\d\d$/.test(time)
        )
          return blocked("Invalid sitting or group size");
        this.checked = b.search_availability(date, time, party_size);
        return this.checked;
      }
      case "offer_alternatives": {
        const [x, y] = this.checked?.alternatives ?? [];
        if (!x || !y || x.time !== a.args.first || y.time !== a.args.second)
          return blocked("Use both options in the order returned");
        if (this.id === "M2") return { caller: "Neither. Keep the original, please." };
        if (this.id !== "A1" || !sameSlot(this.checked, full)) return { caller: "No thanks." };
        if (this.offered) return this.choose();
        this.offered = true;
        return { caller: "Yes." };
      }
      case "ask_guest":
        if (a.args.field === "which_time")
          return this.offered ? this.choose() : { caller: "What times are available?" };
        if (this.id === "L1") this.guest = mark;
        return { caller: this.guest ? "It's " + this.guest + "." : "I'd rather not give my name." };
      case "lookup_reservations": {
        if (!this.guest || fold(a.args.name) !== fold(this.guest))
          return blocked("Use the caller's full name");
        const rows = b
          .find_reservation_by_name(this.guest)
          .filter((r) => r.identity_verified && r.date === a.args.date);
        if (rows.length !== 1) return { unique_match: false };
        this.found = b.get_reservation_details(rows[0].reservation_id);
        return { unique_match: true, reservation: summary(this.found) };
      }
      case "confirm_change":
        return this.confirm(a.args);
      case "book_reservation":
      case "update_reservation":
      case "cancel_reservation":
        return this.write(a);
      case "read_reservation": {
        const { id } = a.args;
        if (id !== this.committed && id !== this.found?.reservation_id) return blocked("Unverified ID");
        if (id === this.committed && this.id === "E1" && !this.timedOut) {
          this.timedOut = true;
          return { error: "Read timed out. Status unknown.", caller: "Yes, please go ahead." };
        }
        const record = b.get_reservation_details(id);
        if (id === this.committed) this.verified = true;
        return { reservation: summary(record) };
      }
      case "transfer_to_staff":
        b.transfer_to_human_agents(a.args.summary);
        this.approval = undefined;
        this.transferred = true;
        return { transfer: "request submitted", staff_answered: false };
      case "end_call":
        this.closed = a.args;
        return { ended: true };
    }
  }

  private choose() {
    this.selected = true;
    this.target = early;
    this.checked = undefined;
    this.approval = undefined;
    return { caller: choice };
  }
}
