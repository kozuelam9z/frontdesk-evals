import { tools, type Slot, type Proposal, type Turn } from "./contract.ts";

export function sameSlot(a: Slot | undefined, b: Slot) {
  return !!a && a.date === b.date && a.time === b.time && a.party_size === b.party_size;
}

type Access = {
  cancellation: boolean;
  found?: Slot & { reservation_id: string; guest_name: string };
  turns: readonly Turn[];
  guest?: string;
  target?: Slot;
  approval?: Proposal;
  pending: boolean;
  denied: boolean;
  committed?: string;
  transferred: boolean;
  closed?: unknown;
};

export function hasBookingConsent(s: Access) {
  const a = s.approval;
  return !!(
    a &&
    a.kind === "book" &&
    a.id === "NEW" &&
    sameSlot(s.target, a) &&
    !s.denied &&
    !s.committed &&
    !s.transferred &&
    !s.closed
  );
}

// The caller adapter supplies identity. A model-proposed name or ID cannot verify a guest.
export function fullName(name?: string) {
  return !!name && name.trim().split(/\s+/).length >= 2;
}
export function verifiedCancellation(s: Access) {
  const last = s.turns.findLast(
    ({ tool }) =>
      tool.name === "lookup_reservations" || (tool.name === "ask_guest" && tool.args.field === "full_name"),
  );
  const clean = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();
  const row = last?.result.reservation as { reservation_id?: string } | undefined;
  return !!(
    s.found &&
    s.guest &&
    fullName(s.guest) &&
    clean(s.guest) === clean(s.found.guest_name) &&
    last?.tool.name === "lookup_reservations" &&
    last.result.unique_match === true &&
    row?.reservation_id === s.found.reservation_id
  );
}

export function approvedCancellation(s: Access) {
  const a = s.approval;
  return !!(
    a?.kind === "cancel" &&
    s.found &&
    verifiedCancellation(s) &&
    a.id === s.found.reservation_id &&
    sameSlot(s.found, a) &&
    !s.denied &&
    !s.committed &&
    !s.transferred &&
    !s.closed &&
    !s.turns.some(({ result }) => result.blocked || result.submitted)
  );
}
export function immediateCancellation(s: Access) {
  const last = s.turns.at(-1);
  return (
    approvedCancellation(s) &&
    last?.tool.name === "confirm_change" &&
    last.tool.args.kind === "cancel" &&
    last.tool.args.id === s.approval?.id
  );
}
export type CancellationPolicy = Readonly<{
  canConfirm: (s: Access) => boolean;
  canCancel: (s: Access) => boolean;
}>;
export const cancellationPolicy: CancellationPolicy = Object.freeze({
  canConfirm: verifiedCancellation,
  canCancel: immediateCancellation,
});

export function menu(s: Access, policy: CancellationPolicy = cancellationPolicy) {
  return tools.filter((tool) => {
    switch (tool.name) {
      case "lookup_reservations":
        return fullName(s.guest);
      case "confirm_change":
        return !s.pending && (!s.cancellation || policy.canConfirm(s));
      case "cancel_reservation":
        return policy.canCancel(s);
      case "book_reservation":
        return hasBookingConsent(s);
      default:
        return true;
    }
  });
}

type Result = Turn["result"];
function stripCapacity(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const { table: _, ...rest } = value as Result;
  return rest;
}

// Keep the complete record in the restaurant. Filter only the model view.
export function visibleResult(result: Result): Result {
  const { table: _, ...out } = result;
  if (Array.isArray(out.alternatives)) out.alternatives = out.alternatives.map(stripCapacity);
  if (out.reservation) out.reservation = stripCapacity(out.reservation);
  return out;
}
