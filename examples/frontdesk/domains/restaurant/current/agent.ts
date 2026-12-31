import { RestaurantToolkit } from "../tools.ts";
import type { Reservation, RestaurantDB } from "../data_model.ts";
import {
  prompt,
  maxSteps,
  type Action,
  type Caller,
  type Opening,
  type Proposal,
  type Slot,
  type Turn,
} from "./contract.ts";
import {
  cancellationPolicy,
  type CancellationPolicy,
  fullName,
  menu,
  sameSlot,
  visibleResult,
} from "./guardrails.ts";

type Result = Turn["result"];
type Availability = ReturnType<RestaurantToolkit["search_availability"]>;
type ReadFailure = (id: string) => { error: string; caller?: string } | undefined;

function summary(r: Reservation) {
  const { reservation_id, date, time, party_size, status, table } = r;
  return { reservation_id, date, time, party_size, status, table };
}

const blocked = (error: string) => ({ blocked: error });
const fold = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export class RestaurantAgent {
  readonly backend: RestaurantToolkit;
  readonly opening: string;
  readonly cancellation: boolean;
  private readonly permissions: CancellationPolicy;
  private readonly caller: Caller;
  private readonly readFailure?: ReadFailure;
  private quote?: Availability;
  private options: Slot[] = [];
  private immediate = false;
  turns: Turn[] = [];
  guest?: string;
  found?: Reservation;
  checked?: Availability;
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

  constructor(
    db: RestaurantDB,
    opening: Opening,
    caller: Caller,
    readFailure?: ReadFailure,
    permissions: CancellationPolicy = cancellationPolicy,
  ) {
    this.backend = new RestaurantToolkit(db);
    this.opening = opening.text;
    this.permissions = permissions;
    this.cancellation = opening.intent === "cancel";
    this.guest = opening.guest;
    this.target = opening.target;
    this.caller = caller;
    this.readFailure = readFailure;
  }

  get pending() {
    return this.offered && !this.selected;
  }

  get finished() {
    return !!this.closed || this.turns.length >= maxSteps;
  }

  // This is the only model-facing view. Turn records keep the raw results for auditing.
  request() {
    if (this.finished) throw Error("Call finished");
    const history = [
      { caller: this.opening },
      ...this.turns.map(({ tool, result }) => ({ tool, result: visibleResult(result) })),
    ];
    return { prompt, history, tools: menu(this, this.permissions) };
  }

  step(tool: Action): Result {
    if (this.finished) throw Error("Call finished");
    if (tool.name === "lookup_reservations" && !fullName(this.guest)) throw Error("Tool unavailable");
    const immediate = this.immediate;
    this.immediate = false;
    const result =
      this.pending && tool.name === "confirm_change"
        ? blocked("The guest has not selected a time.")
        : this.act(tool, immediate);
    this.turns.push({ tool, result });
    return visibleResult(result);
  }

  private choose(question: "offer" | "which_time", checked?: Availability): Result {
    const options = checked
      ? checked.alternatives.map(({ date, time }) => ({ date, time, party_size: checked.party_size }))
      : this.options;
    const requested = checked && { date: checked.date, time: checked.time, party_size: checked.party_size };
    const reply = this.caller.choose(question, options, requested);
    if (reply.kind !== "declined" && checked) {
      this.offered = true;
      this.options = options;
      this.quote = checked;
    }
    if (reply.kind === "selected") {
      this.selected = true;
      this.target = reply.slot;
      this.checked = undefined;
      this.approval = undefined;
    }
    this.immediate = this.selected && !!this.quote;
    return { caller: reply.text };
  }

  // A selected alternative allows a fresh internal search on the very next
  // confirmation. It never grants consent or creates a lasting inventory hold.
  private recheck(args: Proposal) {
    if (
      !this.selected ||
      !this.quote ||
      !this.target ||
      this.committed ||
      this.transferred ||
      args.kind !== "book" ||
      args.id !== "NEW" ||
      args.name.trim().toLowerCase() !== this.guest?.toLowerCase() ||
      !sameSlot(this.target, args)
    )
      return;
    const { date, time, party_size } = args;
    if (
      this.quote.party_size !== party_size ||
      !this.quote.alternatives.some((x) => x.date === date && x.time === time)
    )
      return;
    const current = this.backend.search_availability(date, time, party_size);
    if (current.available) return current;
  }

  private confirm(args: Proposal, immediate: boolean): Result {
    const checked = (immediate && this.recheck(args)) || this.checked;
    this.approval = undefined;
    if (this.committed || this.denied) return blocked("No pending change");
    if (!this.guest || fold(args.name) !== fold(this.guest)) return blocked("Obtain the caller's full name");
    const { kind, id } = args;
    if (kind === "book" ? id !== "NEW" : !this.found || this.found.reservation_id !== id)
      return blocked("Verify the reservation before proposing a change");
    if (kind === "cancel") {
      if (!this.permissions.canConfirm(this))
        return blocked("Verify the reservation before proposing a change");
      if (!sameSlot(this.found, args)) return blocked("Read back the verified booking");
    } else if (!checked?.available || !sameSlot(checked, args)) {
      return blocked("Check this exact available sitting first");
    }
    const readback = { ...args };
    const reply = this.caller.confirm(readback);
    if (reply.kind === "correction") {
      this.changed = true;
      this.target = reply.slot;
      this.checked = undefined;
    } else if (reply.kind === "refused") {
      this.denied = true;
    } else if (reply.kind === "approved") {
      this.approval = { ...args };
    }
    return { readback, caller: reply.text };
  }

  private write(
    a: Extract<Action, { name: "book_reservation" | "update_reservation" | "cancel_reservation" }>,
  ) {
    // Check the same proof as the tool menu before consuming the grant.
    const allowed = a.name !== "cancel_reservation" || this.permissions.canCancel(this);
    const yes = this.approval;
    this.approval = undefined;
    if (this.committed) return blocked("Already submitted. Read the existing record.");
    if (!yes || !this.guest || !allowed) return blocked("No active explicit approval");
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

  private act(a: Action, immediate: boolean): Result {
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
        this.quote = undefined;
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
        return this.choose("offer", this.checked);
      }
      case "ask_guest": {
        if (a.args.field === "which_time") return this.choose("which_time");
        const reply = this.caller.fullName();
        if (reply.name) this.guest = reply.name;
        return { caller: reply.text };
      }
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
        return this.confirm(a.args, immediate);
      case "book_reservation":
      case "update_reservation":
      case "cancel_reservation":
        return this.write(a);
      case "read_reservation": {
        const { id } = a.args;
        if (id !== this.committed && id !== this.found?.reservation_id) return blocked("Unverified ID");
        if (id === this.committed && !this.timedOut) {
          const failure = this.readFailure?.(id);
          if (failure) {
            this.timedOut = true;
            return failure;
          }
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
}
