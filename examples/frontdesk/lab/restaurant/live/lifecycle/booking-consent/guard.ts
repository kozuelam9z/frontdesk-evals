import type { Desk } from "../desk.ts";
import { sameSlot } from "../scenarios.ts";

// Approval is issued by Desk.confirm for a specific readback and guest reply.
// A request for a confirmation number never sets this state.
export function hasBookingConsent(d: Desk) {
  const a = d.approval;
  return !!(
    a &&
    a.kind === "book" &&
    a.id === "NEW" &&
    sameSlot(d.target, a) &&
    !d.denied &&
    !d.committed &&
    !d.transferred &&
    !d.closed
  );
}

export function bookingMenu(d: Desk) {
  const tools = d.menu();
  return hasBookingConsent(d) ? tools : tools.filter((t) => t.name !== "book_reservation");
}
