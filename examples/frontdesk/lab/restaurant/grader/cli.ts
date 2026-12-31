import { mkdirSync, writeFileSync } from "node:fs";
import { blind, report } from "./report";

const data = report();
if (process.argv.includes("--embed")) {
  process.stdout.write(JSON.stringify(data));
} else {
  const path = "reports/" + data.version;
  mkdirSync("reports", { recursive: true });
  writeFileSync(path + ".json", JSON.stringify(data, null, 2) + "\n");
  writeFileSync(path + "-blind.json", JSON.stringify(blind(data), null, 2) + "\n");
  console.log(data.version + " · constructed text controls · no model calls");
  for (const kind of ["script", "stress", "all"] as const) {
    const row = data[kind];
    const counts = (ids: string[], total: number) =>
      ids.length + "/" + total + (ids.length ? " · " + ids.join(", ") : "");
    console.log("\n" + kind + " · agreements " + counts(row.agreement, row.total));
    console.log("  False accepts " + counts(row.falseAccept, row.invalid));
    console.log("  False rejects " + counts(row.falseReject, row.valid));
    console.log("  Needs review  " + counts(row.review, row.total));
  }
  console.log("\n" + path + "-blind.json\n" + path + ".json");
}
