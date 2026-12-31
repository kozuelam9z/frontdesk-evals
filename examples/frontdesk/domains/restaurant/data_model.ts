export type TableKind = "table_2" | "table_4" | "table_6";
export type ReservationStatus = "confirmed" | "cancelled";
export type ToolType = "read" | "write" | "generic";

export type SlotInventory = Record<TableKind, number>;

export type RestaurantInfo = {
  name: string;
  current_time: string;
  dinner_starts: string[];
  sold_out_time: string;
  max_party: number;
  booking_open: string;
  booking_close: string;
  duration_minutes: number;
};

export type Guest = {
  guest_id: string;
  name: string;
  phone: string;
  email: string;
  reservations: string[];
};

export type Reservation = {
  reservation_id: string;
  guest_id: string;
  guest_name: string;
  date: string;
  time: string;
  party_size: number;
  table: TableKind;
  status: ReservationStatus;
  created_at: string;
  notes?: string;
};

export type RestaurantDB = {
  restaurant: RestaurantInfo;
  guests: Record<string, Guest>;
  reservations: Record<string, Reservation>;
  availability: Record<string, Record<string, SlotInventory>>;
  next_reservation_seq: number;
};

export type ToolCall = {
  name: string;
  arguments: Record<string, unknown>;
};

export type TaskAction = {
  action_id: string;
  requestor?: "assistant" | "user";
  name: string;
  arguments: Record<string, unknown>;
  info?: string | null;
};

export type Task = {
  id: string;
  description?: {
    purpose?: string | null;
    relevant_policies?: string | null;
    notes?: string | null;
  };
  user_scenario: {
    persona?: string | null;
    instructions: {
      domain: string;
      reason_for_call: string;
      known_info?: string | null;
      unknown_info?: string | null;
      task_instructions: string;
    };
  };
  initial_state?: {
    initialization_data?: { agent_data?: Partial<RestaurantDB> | null } | null;
  } | null;
  evaluation_criteria?: {
    actions?: TaskAction[] | null;
    communicate_info?: string[] | null;
    nl_assertions?: string[] | null;
    reward_basis?: Array<"DB" | "COMMUNICATE" | "ACTION" | "NL_ASSERTION">;
  } | null;
};

export type Environment = {
  domain_name: "restaurant";
  policy: string;
  db: RestaurantDB;
  tools: RestaurantTools;
};

export type RestaurantTools = {
  db: RestaurantDB;
  call: (name: string, args?: Record<string, unknown>) => unknown;
  names: () => string[];
  toolType: (name: string) => ToolType;
  hash: () => string;
};

export function tableFor(party: number): TableKind {
  if (party <= 2) return "table_2";
  if (party <= 4) return "table_4";
  return "table_6";
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function cloneDb(db: RestaurantDB): RestaurantDB {
  return structuredClone(db);
}
