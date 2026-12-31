import { createBatch } from "./batch.ts";
import * as study from "./study.ts";

export const { localArchive } = createBatch("restaurant-a1-confirmation.json", study);
