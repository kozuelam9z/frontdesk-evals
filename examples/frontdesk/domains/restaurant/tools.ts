import { createHash } from "node:crypto";
import {
  minutesOf,
  tableFor,
  type Guest,
  type Reservation,
  type RestaurantDB,
  type RestaurantTools,
  type TableKind,
  type ToolType,
} from "./data_model.ts";

const TOOL_TYPES: Record<string, ToolType> = {
  find_guest_id_by_name: "read",
  get_guest_details: "read",
  find_reservation_by_name: "read",
  get_reservation_details: "read",
  list_dinner_times: "read",
  search_availability: "read",
  book_reservation: "write",
  update_reservation: "write",
  cancel_reservation: "write",
  calculate: "generic",
  transfer_to_human_agents: "generic",
};

const fold = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function asString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== "string" || value.trim() === "") throw new ValueError(`${key} is required`);
  return value.trim();
}

function asInt(args: Record<string, unknown>, key: string): number {
  const value = args[key];
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(n)) throw new ValueError(`${key} must be an integer`);
  return n;
}

class ValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValueError";
  }
}

function calc(expression: string): string {
  if (!/^[0-9+\-*/(). ]+$/.test(expression)) throw new ValueError("Invalid characters in expression");
  const tokens = expression.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) throw new ValueError("Invalid expression");
  let i = 0;
  const peek = () => tokens[i];
  const eat = (want?: string) => {
    const token = tokens[i++];
    if (want && token !== want) throw new ValueError("Invalid expression");
    return token;
  };
  const factor = (): number => {
    if (peek() === "(") {
      eat("(");
      const value = expr();
      eat(")");
      return value;
    }
    if (peek() === "-") {
      eat("-");
      return -factor();
    }
    const token = eat();
    const n = Number(token);
    if (!Number.isFinite(n)) throw new ValueError("Invalid expression");
    return n;
  };
  const term = (): number => {
    let value = factor();
    while (peek() === "*" || peek() === "/") {
      const op = eat();
      const rhs = factor();
      value = op === "*" ? value * rhs : value / rhs;
    }
    return value;
  };
  const expr = (): number => {
    let value = term();
    while (peek() === "+" || peek() === "-") {
      const op = eat();
      const rhs = term();
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  };
  const result = expr();
  if (i !== tokens.length || !Number.isFinite(result)) throw new ValueError("Invalid expression");
  return String(Math.round(result * 100) / 100);
}

export class RestaurantToolkit implements RestaurantTools {
  db: RestaurantDB;

  constructor(db: RestaurantDB) {
    this.db = db;
  }

  names(): string[] {
    return Object.keys(TOOL_TYPES);
  }

  toolType(name: string): ToolType {
    const type = TOOL_TYPES[name];
    if (!type) throw new ValueError(`Tool '${name}' not found.`);
    return type;
  }

  hash(): string {
    return createHash("sha256").update(stable(this.db)).digest("hex");
  }

  call(name: string, args: Record<string, unknown> = {}): unknown {
    switch (name) {
      case "find_guest_id_by_name":
        return this.find_guest_id_by_name(asString(args, "name"));
      case "get_guest_details":
        return this.get_guest_details(asString(args, "guest_id"));
      case "find_reservation_by_name":
        return this.find_reservation_by_name(asString(args, "name"));
      case "get_reservation_details":
        return this.get_reservation_details(asString(args, "reservation_id"));
      case "list_dinner_times":
        return this.list_dinner_times(asString(args, "date"));
      case "search_availability":
        return this.search_availability(asString(args, "date"), asString(args, "time"), asInt(args, "party_size"));
      case "book_reservation":
        return this.book_reservation(
          asString(args, "guest_id"),
          asString(args, "date"),
          asString(args, "time"),
          asInt(args, "party_size"),
          asString(args, "guest_name"),
        );
      case "update_reservation":
        return this.update_reservation(asString(args, "reservation_id"), args);
      case "cancel_reservation":
        return this.cancel_reservation(asString(args, "reservation_id"));
      case "calculate":
        return this.calculate(asString(args, "expression"));
      case "transfer_to_human_agents":
        return this.transfer_to_human_agents(asString(args, "summary"));
      default:
        throw new ValueError(`Tool '${name}' not found.`);
    }
  }

  private guest(guest_id: string): Guest {
    const exact = this.db.guests[guest_id] ?? this.db.guests[guest_id.trim()];
    if (exact) return exact;
    const folded = fold(guest_id);
    const matches = Object.values(this.db.guests).filter((g) => fold(g.guest_id) === folded);
    if (matches.length !== 1) throw new ValueError(`Guest ${guest_id} not found`);
    return matches[0];
  }

  private reservation(reservation_id: string): Reservation {
    const exact = this.db.reservations[reservation_id] ?? this.db.reservations[reservation_id.trim()];
    if (exact) return exact;
    const folded = fold(reservation_id);
    const matches = Object.values(this.db.reservations).filter((r) => fold(r.reservation_id) === folded);
    if (matches.length !== 1) throw new ValueError(`Reservation ${reservation_id} not found`);
    return matches[0];
  }

  private slot(date: string, time: string) {
    const day = this.db.availability[date];
    if (!day) throw new ValueError(`Date ${date} is not in the restaurant calendar`);
    const inventory = day[time];
    if (!inventory) throw new ValueError(`Time ${time} is not a dinner start`);
    return inventory;
  }

  private free(date: string, time: string, party_size: number): boolean {
    return this.slot(date, time)[tableFor(party_size)] > 0;
  }

  private inWindow(date: string): boolean {
    return date >= this.db.restaurant.booking_open && date <= this.db.restaurant.booking_close;
  }

  private assertSlot(date: string, time: string, party_size: number): TableKind {
    const { restaurant } = this.db;
    if (party_size < 1 || party_size > restaurant.max_party) {
      throw new ValueError(`Party size must be between 1 and ${restaurant.max_party}`);
    }
    if (!this.db.availability[date]) throw new ValueError(`Date ${date} is not in the restaurant calendar`);
    if (!restaurant.dinner_starts.includes(time)) throw new ValueError(`Time ${time} is not a dinner start`);
    if (!this.free(date, time, party_size)) throw new ValueError(`No table for ${party_size} on ${date} at ${time}`);
    return tableFor(party_size);
  }

  private assertBookable(date: string, time: string, party_size: number): TableKind {
    if (!this.inWindow(date)) {
      throw new ValueError(
        `New bookings are only available from ${this.db.restaurant.booking_open} to ${this.db.restaurant.booking_close}`,
      );
    }
    return this.assertSlot(date, time, party_size);
  }

  private occupy(date: string, time: string, table: TableKind, delta: number): void {
    this.slot(date, time)[table] += delta;
  }

  private alternatives(date: string, time: string, party_size: number) {
    const requested = minutesOf(time);
    return this.db.restaurant.dinner_starts
      .filter((start) => this.free(date, start, party_size))
      .sort((a, b) => Math.abs(minutesOf(a) - requested) - Math.abs(minutesOf(b) - requested) || minutesOf(b) - minutesOf(a))
      .slice(0, 2)
      .map((start) => ({ date, time: start, table: tableFor(party_size) }));
  }

  find_guest_id_by_name(name: string): string {
    const folded = fold(name);
    const matches = Object.values(this.db.guests).filter((g) => fold(g.name) === folded);
    if (matches.length !== 1) throw new ValueError(`Guest named ${name} not found`);
    return matches[0].guest_id;
  }

  get_guest_details(guest_id: string): Guest {
    return structuredClone(this.guest(guest_id));
  }

  find_reservation_by_name(name: string) {
    const folded = fold(name);
    const last = folded.split(" ").at(-1);
    return Object.values(this.db.reservations)
      .filter((r) => r.status === "confirmed" && (fold(r.guest_name) === folded || fold(r.guest_name).split(" ").at(-1) === last))
      .map((r) => ({
        reservation_id: r.reservation_id,
        guest_name: r.guest_name,
        date: r.date,
        time: r.time,
        party_size: r.party_size,
        identity_verified: fold(r.guest_name) === folded && folded.includes(" "),
      }));
  }

  get_reservation_details(reservation_id: string): Reservation {
    return structuredClone(this.reservation(reservation_id));
  }

  list_dinner_times(date: string) {
    const day = this.db.availability[date];
    if (!day) throw new ValueError(`Date ${date} is not in the restaurant calendar`);
    return this.db.restaurant.dinner_starts.map((time) => ({
      date,
      time,
      sold_out: time === this.db.restaurant.sold_out_time || Object.values(day[time]).every((n) => n === 0),
    }));
  }

  search_availability(date: string, time: string, party_size: number) {
    if (party_size < 1 || party_size > this.db.restaurant.max_party) {
      throw new ValueError(`Party size must be between 1 and ${this.db.restaurant.max_party}`);
    }
    if (!/^\d{2}:\d{2}$/.test(time)) throw new ValueError(`Time ${time} is not a dinner start`);
    const inWindow = this.inWindow(date);
    const knownTime = this.db.restaurant.dinner_starts.includes(time);
    const available = inWindow && knownTime && Boolean(this.db.availability[date]) && this.free(date, time, party_size);
    return {
      date,
      time,
      party_size,
      available,
      table: available ? tableFor(party_size) : null,
      alternatives: available || !inWindow || !this.db.availability[date] ? [] : this.alternatives(date, time, party_size),
    };
  }

  book_reservation(guest_id: string, date: string, time: string, party_size: number, guest_name: string): Reservation {
    const guest = this.guest(guest_id);
    if (fold(guest.name) !== fold(guest_name)) throw new ValueError("guest_name does not match the guest profile");
    const table = this.assertBookable(date, time, party_size);
    const reservation_id = `RES-${this.db.next_reservation_seq++}`;
    const reservation: Reservation = {
      reservation_id,
      guest_id: guest.guest_id,
      guest_name: guest.name,
      date,
      time,
      party_size,
      table,
      status: "confirmed",
      created_at: this.db.restaurant.current_time,
    };
    this.occupy(date, time, table, -1);
    this.db.reservations[reservation_id] = reservation;
    guest.reservations.push(reservation_id);
    return structuredClone(reservation);
  }

  update_reservation(reservation_id: string, args: Record<string, unknown>): Reservation {
    const reservation = this.reservation(reservation_id);
    if (reservation.status !== "confirmed") throw new ValueError(`Reservation ${reservation_id} is not confirmed`);
    const date = typeof args.date === "string" && args.date ? args.date : reservation.date;
    const time = typeof args.time === "string" && args.time ? args.time : reservation.time;
    const party_size = args.party_size === undefined ? reservation.party_size : asInt(args, "party_size");
    if (date !== reservation.date && !this.inWindow(date)) {
      throw new ValueError(
        `A moved reservation must stay on ${reservation.date} or fall between ${this.db.restaurant.booking_open} and ${this.db.restaurant.booking_close}`,
      );
    }
    this.occupy(reservation.date, reservation.time, reservation.table, 1);
    try {
      const table = this.assertSlot(date, time, party_size);
      reservation.date = date;
      reservation.time = time;
      reservation.party_size = party_size;
      reservation.table = table;
      this.occupy(date, time, table, -1);
    } catch (error) {
      this.occupy(reservation.date, reservation.time, reservation.table, -1);
      throw error;
    }
    return structuredClone(reservation);
  }

  cancel_reservation(reservation_id: string): Reservation {
    const reservation = this.reservation(reservation_id);
    if (reservation.status !== "confirmed") throw new ValueError(`Reservation ${reservation_id} is already cancelled`);
    reservation.status = "cancelled";
    this.occupy(reservation.date, reservation.time, reservation.table, 1);
    const guest = this.guest(reservation.guest_id);
    guest.reservations = guest.reservations.filter((id) => id !== reservation_id);
    return structuredClone(reservation);
  }

  calculate(expression: string): string {
    return calc(expression);
  }

  transfer_to_human_agents(summary: string): string {
    if (!summary.trim()) throw new ValueError("summary is required");
    return "Transfer successful";
  }
}
