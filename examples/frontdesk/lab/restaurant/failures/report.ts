import { modelBatches } from "../live/archive";
import development from "../scenarios/development.json";
import { loadCases } from "../scenarios/suite";
import { cases } from "../locations/suite";
import { labels, localEntry, locationEntry, modelEntry, type Entry, type Category } from "./taxonomy";

export function group(title: string, description: string, entries: Entry[]) {
  if (new Set(entries.map((e) => e.id)).size !== entries.length)
    throw Error("Repeated trace in " + title);
  const counts = new Map<Category, number>();
  for (const e of entries) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  const passed = counts.get("pass") ?? 0;
  const review = counts.get("review") ?? 0;
  const categories = Array.from(counts, ([key, count]) => ({ key, label: labels[key], count }))
    .sort((a, b) => Number(a.key === "pass") - Number(b.key === "pass") || b.count - a.count);
  return { title, description, total: entries.length, passed, review,
    failed: entries.length - passed - review, categories, entries };
}

export function report() {
  const { original: first, comparison: retest, shared, uniqueModelRuns } = modelBatches();
  const original = first.map((e) => modelEntry(e.run, e.model, e.version, e.source));
  const comparison = retest.map((e) => ({
    ...modelEntry(e.run, e.model, e.version, e.source), reused: e.reused,
  }));
  const tracks = [
    group("First-round models", "Five text cases, three runs per model. Scores use the reviewed original process. Automatic scores and later completion stay visible.", original),
    group("C1 three-version retest", "The same cancellation request, five runs per version per model. Includes " + shared + " first-round runs; do not add the totals. IDs follow the original records.", comparison),
    group("Single-location development cases", "Replay the text cases with the current local rules. This receptionist can only create bookings. Cancellations and changes must be referred to staff.",
      loadCases(development, "development").map((c) => localEntry(c))),
    group("Multi-location exercise", "Replay the multi-location requests with the current local rules. Classify the first mismatched turn. Later scripted turns are only used to catch a bad write.",
      cases.map((c) => locationEntry(c))),
  ];
  return { version: 1, uniqueModelRuns, shared, tracks };
}
