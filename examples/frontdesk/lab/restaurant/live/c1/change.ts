export const c1Edition = "restaurant-c1-v2";
export const series = ["restaurant-c1-v1-extra", "restaurant-c1-v2-extra", "restaurant-c1-v3"] as const;
export type SeriesEdition = (typeof series)[number];
export const versionNames = ["v1", "v2", "v3"] as const;
export function isSeries(id: string): id is SeriesEdition {
  return series.some(s=>s===id);
}
export function repetitions(id: string) {
  if (!isSeries(id)) return [1,2,3];
  return id === series[2] ? [1,2,3,4,5] : [4,5];
}

export const originalLookup = "Read matching active reservations. A full name verifies identity in this demo.";
export const v3Lookup =
  'Only call this tool when the caller has explicitly provided a person\'s surname or full name. A time, party size or reservation description is never a name. If the name is missing, call ask_guest with field="full_name" first. ' + originalLookup;

export function describeLookup<T extends { name: string; description: string }>(original: T[]): T[] {
  const matches=original.filter(t=>t.name==="lookup_reservations");
  if (matches.length!==1 || matches[0].description!==originalLookup) throw Error("Unexpected original lookup tool.");
  return original.map(t=>t.name==="lookup_reservations"?{...t,description:v3Lookup}:t);
}
export const anchor = "Cancellation: look up a caller-supplied surname or full name.";
export const addedRule =
  'If the caller has given neither a surname nor a full name, call ask_guest with field="full_name" before calling lookup_reservations.';

export function addNameRule(original: string) {
  if (original.split(anchor).length !== 2 || original.includes(addedRule)) {
    throw Error("C1 requires the original cancellation prompt.");
  }
  return original.replace(anchor, anchor + " " + addedRule);
}
