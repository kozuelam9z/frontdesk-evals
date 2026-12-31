import { menu } from "../v8/change";
import { lines } from "./lines";

// This diagnostic has no model call. It reuses the exact V8 name rule.
export function probe(includeThe: boolean) {
  const caller = includeThe ? lines[0].text : lines[0].text.replace("the Taylor", "Taylor");
  const tools = menu("v8", [{ caller }]).map((t) => t.name);
  return { caller, tools, lookup: tools.includes("lookup_reservations") };
}
