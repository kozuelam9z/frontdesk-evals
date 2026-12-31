import { createCollection } from "../collection.ts";
import * as study from "./study.ts";

export const { localArchive, canSend } = createCollection(
  "restaurant-lifecycle-first-availability.jsonl",
  study,
);
