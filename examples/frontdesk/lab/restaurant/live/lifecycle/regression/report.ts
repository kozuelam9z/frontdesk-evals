import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arms } from "../a1/confirmation.ts";
import { Desk } from "../desk.ts";
import { startCase } from "../scenarios.ts";
import { archive, root, type Trial, type Archive } from "./study.ts";
import { localArchive } from "./collect.ts";
import { csv, dollars, ledger, table } from "./metrics.ts";
import { ReleaseDesk, request } from "./release.ts";
import { diagnostics } from "./diagnostics.ts";

// Replay observed actions on both backends. Only compare server results for
// the supplied actions. Diverging model choices cannot be inferred offline.
export function shadow(t: Trial) {
  const b = new Desk(t.id, startCase(t.id, {}).db);
  const a = new ReleaseDesk(t.id, startCase(t.id, {}).db);
  let payload = 0,
    server = 0;
  for (const r of t.decisions) {
    const old = request(t.provider, b, "before"),
      next = request(t.provider, a, "after");
    assert.equal((t.arm === "after" ? next : old).key.digest, r.digest);
    const differs = old.body !== next.body;
    assert.equal(differs, old.fields > 0 || old.pending);
    if (differs && !payload) payload = r.step;
    if (!r.action) break;
    const x = b.step(r.action),
      y = a.step(r.action);
    if (JSON.stringify(x) !== JSON.stringify(y)) {
      server = r.step;
      assert.equal(r.action.name, "confirm_change");
      break;
    }
    assert.deepEqual(a.backend.db, b.backend.db);
  }
  return { payload, server };
}
function files(data: Archive) {
  const shadowRows = data.trials.map((t) => {
    const { payload, server } = shadow(t);
    return [t.provider, t.id, t.arm, t.repeat, payload || "", server || ""];
  });
  return {
    "results.json": JSON.stringify(data, null, 2) + "\n",
    ...table(data.trials),
    ...diagnostics(data.trials),
    "exposure.csv": csv([
      ["provider", "case", "arm", "repeat", "firstDifferentInput", "firstDifferentBackendReply"],
      ...shadowRows,
    ]),
    "costs.csv": ledger(data.trials),
  };
}
function trace(data: Archive, p: string, id: string, repeat: number) {
  for (const arm of arms) {
    const t = data.trials.find(
      (t) => t.provider === p && t.id === id.toUpperCase() && t.arm === arm && t.repeat === repeat,
    );
    assert(t, "Unknown scenario");
    console.log("\n", t.provider, t.id, arm, t.repeat, t.source, "· $" + dollars([t]));
    console.log("Caller >", t.caller);
    const { payload, server } = shadow(t);
    for (const [i, r] of t.decisions.entries()) {
      console.log(
        r.step,
        r.action?.name ?? r.invalid,
        JSON.stringify(r.action?.args),
        r.step === payload ? "[first input difference]" : "",
        r.step === server ? "[first server difference]" : "",
      );
      if (t.results[i]) console.log(" ↳", JSON.stringify(t.results[i]));
    }
    console.log(
      "DB",
      t.grade.calendar,
      "· full pass",
      t.grade.pass,
      "· issues",
      JSON.stringify(t.grade.issues),
    );
  }
}
export function report(arg: string) {
  const show = arg.match(/^--trace (openai|anthropic) ([a-zA-Z]\d) ([1-5])$/);
  if (!show && !["", "--compare", "--audit"].includes(arg))
    throw Error("Use --compare or --trace openai A1 1");
  let data: Archive;
  if (arg === "--audit") data = localArchive();
  else {
    const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
    data = archive(
      saved.started,
      saved.trials.flatMap((t) => t.decisions),
    );
  }
  const computed = files(data);
  assert(!/responseId|requestId|api_key|call_id|@example|guest_id/i.test(computed["results.json"]));
  for (const [file, text] of Object.entries(computed)) {
    const path = new URL(file, root);
    assert(readFileSync(path, "utf8") === text, "Evidence mismatch · " + file);
  }
  if (show) trace(data, show[1], show[2], Number(show[3]));
  else console.log(computed["comparison.csv"] + "\n" + computed["costs.csv"]);
}
