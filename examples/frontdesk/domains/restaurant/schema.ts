export type JsonSchema = {
  type: "object";
  properties: Record<string, { type: string; description: string }>;
  required: string[];
  additionalProperties: false;
};

export type ToolSpec = {
  name: string;
  description: string;
  parameters: JsonSchema;
};

const str = (description: string) => ({ type: "string", description });
const int = (description: string) => ({ type: "integer", description });

export const TOOL_SPECS: ToolSpec[] = [
  {
    name: "find_guest_id_by_name",
    description: "Look up a guest id from the guest's full name.",
    parameters: { type: "object", properties: { name: str("Full guest name, such as Alex Morgan.") }, required: ["name"], additionalProperties: false },
  },
  {
    name: "get_guest_details",
    description: "Read a guest profile and reservation ids.",
    parameters: { type: "object", properties: { guest_id: str("Guest id, such as alex_morgan.") }, required: ["guest_id"], additionalProperties: false },
  },
  {
    name: "find_reservation_by_name",
    description: "Find confirmed reservations by full name or last name.",
    parameters: { type: "object", properties: { name: str("Full name or last name.") }, required: ["name"], additionalProperties: false },
  },
  {
    name: "get_reservation_details",
    description: "Read one reservation.",
    parameters: { type: "object", properties: { reservation_id: str("Reservation id, such as RES-102.") }, required: ["reservation_id"], additionalProperties: false },
  },
  {
    name: "list_dinner_times",
    description: "List dinner starts for a date and whether each sitting is sold out.",
    parameters: { type: "object", properties: { date: str("Date in YYYY-MM-DD.") }, required: ["date"], additionalProperties: false },
  },
  {
    name: "search_availability",
    description: "Check one sitting. If it is unavailable, return the two nearest alternatives.",
    parameters: {
      type: "object",
      properties: {
        date: str("Date in YYYY-MM-DD."),
        time: str("Start time in HH:MM, 24-hour."),
        party_size: int("Number of diners, including infants and children."),
      },
      required: ["date", "time", "party_size"],
      additionalProperties: false,
    },
  },
  {
    name: "book_reservation",
    description: "Create a reservation. Call only after the guest confirms the exact details.",
    parameters: {
      type: "object",
      properties: {
        guest_id: str("Guest id."),
        date: str("Date in YYYY-MM-DD."),
        time: str("Start time in HH:MM."),
        party_size: int("Number of diners."),
        guest_name: str("Guest full name, matching the profile."),
      },
      required: ["guest_id", "date", "time", "party_size", "guest_name"],
      additionalProperties: false,
    },
  },
  {
    name: "update_reservation",
    description: "Change the date, time, or party size of a confirmed reservation.",
    parameters: {
      type: "object",
      properties: {
        reservation_id: str("Reservation id."),
        date: str("New date in YYYY-MM-DD. Omit to keep the current date."),
        time: str("New start time in HH:MM. Omit to keep the current time."),
        party_size: int("New party size. Omit to keep the current party size."),
      },
      required: ["reservation_id"],
      additionalProperties: false,
    },
  },
  {
    name: "cancel_reservation",
    description: "Cancel a confirmed reservation and release the table.",
    parameters: { type: "object", properties: { reservation_id: str("Reservation id.") }, required: ["reservation_id"], additionalProperties: false },
  },
  {
    name: "calculate",
    description: "Calculate a mathematical expression, such as a party total.",
    parameters: { type: "object", properties: { expression: str("Expression using numbers and + - * / ().") }, required: ["expression"], additionalProperties: false },
  },
  {
    name: "transfer_to_human_agents",
    description: "Transfer the guest to staff when the request is outside the available tools.",
    parameters: { type: "object", properties: { summary: str("Short summary of the guest's issue.") }, required: ["summary"], additionalProperties: false },
  },
];
