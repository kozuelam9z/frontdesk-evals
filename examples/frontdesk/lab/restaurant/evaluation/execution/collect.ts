import assert from "node:assert/strict";
import { mkdirSync, openSync, closeSync, unlinkSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { parseAction } from "../../../../domains/restaurant/current/contract.ts";
import { config, providers, sendDecision } from "../providers.ts";
import { preflight, cases, call, key, slots, publicDecision, root, type Slot } from "./study.ts";
import { load, file, archive, meter, canStart } from "./journal.ts";

async function collect() {
  const state = load(true);
  const save = () => {
    const temporary = file + "." + process.pid + ".partial";
    writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
    renameSync(temporary, file);
  };
  let stopped = false,
    done = 0;
  async function worker(queue: Slot[]) {
    for (const slot of queue) {
      if (stopped) return;
      const p = slot.provider,
        id = key(slot);
      const rows = (state.records[id] ??= []);
      const gen = call(slot);
      let cursor = gen.next();
      for (const receipt of rows) {
        assert(!cursor.done);
        cursor = gen.next(publicDecision(receipt));
      }
      while (!cursor.done) {
        if (stopped) return;
        const { spent, unpriced, requests } = meter(state);
        assert(canStart(spent, unpriced, requests), "Shared cost or attempt limit reached");
        const { body, digest, step } = cursor.value;
        assert.equal(step, rows.length + 1);
        state.pending[id] = digest;
        save();
        try {
          const r = await sendDecision(p, process.env[config[p].key]!, body, parseAction);
          rows.push({ ...r, digest });
          delete state.pending[id];
          save();
          cursor = gen.next(publicDecision(rows.at(-1)!));
        } catch (e) {
          stopped = true;
          if (e instanceof Error && / HTTP (4\d\d|5\d\d) /.test(e.message)) {
            delete state.pending[id];
            state.errors.push(id + " " + step + " " + e.message);
            save();
          }
          throw e;
        }
      }
      done++;
      const m = meter(state);
      console.log(
        done + "/" + slots.length,
        id,
        rows.length + " decisions",
        cursor.value.grade.pass ? "pass" : "miss",
        "$" + m.spent.toFixed(6),
      );
    }
  }
  const status = await Promise.allSettled(
    providers.flatMap((p) =>
      cases.map((c) =>
        worker(slots.filter((s) => s.provider === p && s.id === c)).catch((e) => {
          stopped = true;
          throw e;
        }),
      ),
    ),
  );
  for (const s of status) if (s.status === "rejected") throw s.reason;
  archive(load());
  console.log("All calls reconciled.", meter(state));
}

try {
  preflight();
  assert(!canStart(8.98, 0, 200) && !canStart(8.94, 2, 100) && !canStart(0, 0, 400) && canStart(1, 3, 250));
  if (process.argv.length === 3 && process.argv[2] === "--collect") {
    assert(!existsSync(new URL("results.json", root)), "Archive already closed.");
    for (const p of providers) assert(process.env[config[p].key]?.trim(), "Missing " + p + " credentials");
    mkdirSync("reports", { recursive: true });
    const lock = file + ".lock",
      fd = openSync(lock, "wx", 0o600);
    try {
      await collect();
    } finally {
      closeSync(fd);
      unlinkSync(lock);
    }
  } else {
    assert(process.argv.length === 2);
    console.log("Offline preflight passed · 40 calls · 2 arms · two providers · $9 authorization stop.");
  }
} catch (e) {
  console.error(e instanceof Error ? e.message.slice(0, 180) : "Collection stopped");
  process.exitCode = 1;
}
