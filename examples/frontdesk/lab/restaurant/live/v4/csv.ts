import type { Row } from "./archive";

export function csv(rows: Row[]) {
  const records = rows.map(({ initial, trace, failures, menus, note, cost, ...r }) => ({
    ...r,
    costUSD: cost.toFixed(8),
    failures: failures.join("|"),
    lookupByStep: menus.map((b) => (b ? "on" : "off")).join("|"),
    records: trace.rows.map((b) => b.id + " " + b.status).join("|"),
    released: trace.released.join("|"),
    actions: trace.history.flatMap((e) => ("tool" in e ? [e.tool.name] : [])).join("|"),
  }));
  const quote = (v: unknown) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return (
    [Object.keys(records[0]).join(","), ...records.map((r) => Object.values(r).map(quote).join(","))].join(
      "\n"
    ) + "\n"
  );
}
