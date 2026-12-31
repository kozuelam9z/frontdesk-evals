// Shared transport for paired restaurant trials. The study generator owns
// requests, state transitions and grading. Only the private journal holds receipts.
import assert from "node:assert/strict";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { parseAction, type Action } from "../../../domains/restaurant/current/contract.ts";
import {
  config,
  outputLimit,
  providers,
  reserveUSD,
  sendDecision,
  type Provider,
  type Receipt,
} from "./providers.ts";

export type Slot = { provider: Provider; id: string; arm: string; repeat: number };
type ReceiptRow = Receipt<Action> & { digest: string };
export type Decision = Omit<ReceiptRow, "calls" | "responseId" | "requestId">;
export type Packet = { body: string; digest: string; step: number };
export const key = (s: Slot) => [s.provider, s.id, s.repeat, s.arm].join("/");
export function decision(r: Decision): Decision {
  const { digest, model, action, invalid, ms, usage } = r;
  return { digest, model, usage, ms, ...(action ? { action } : { invalid }) };
}
export function validate(p: Provider, r: Decision, digest: string) {
  const c = config[p];
  assert.equal(r.digest, digest);
  assert.equal(r.model, c.model);
  const { input, output, cached, written, usd } = r.usage;
  assert([input, output, cached, written].every((v) => Number.isSafeInteger(v) && v >= 0));
  assert.equal(usd, (input * c.input + output * c.output + cached * c.read + written * c.write) / 1e6);
  assert(usd <= reserveUSD && output <= outputLimit);
  assert(Boolean(r.action) !== Boolean(r.invalid));
  if (r.action) assert.deepEqual(parseAction(r.action.name, r.action.args), r.action);
}
type Ledger = {
  started: string;
  protocol: string;
  runs: Record<string, ReceiptRow[]>;
  pending: Record<string, string>;
};
export function pairedRun<S extends Slot, T extends { grade: { pass: boolean } }>(spec: {
  slots: S[];
  protocol: string;
  file: string;
  root: URL;
  cap: number;
  call: (s: S) => Generator<Packet, T, Decision>;
}) {
  const { slots, protocol, file, root, cap, call } = spec;
  assert(cap * reserveUSD <= 10);
  assert.equal(new Set(slots.map(key)).size, slots.length);
  function restore(slot: S, rows: Decision[]) {
    const it = call(slot);
    let next = it.next();
    for (const row of rows) {
      assert(!next.done, "Extra decision");
      next = it.next(decision(row));
    }
    return { it, next };
  }
  function replay(slot: S, rows: Decision[]) {
    const { next } = restore(slot, rows);
    assert(next.done, "Incomplete trial");
    return next.value;
  }
  function meter(s: Ledger) {
    const rows = Object.values(s.runs).flat();
    const requests = rows.length + Object.keys(s.pending).length;
    const spent = rows.reduce((sum, r) => sum + r.usage.usd, 0);
    return { spent, requests };
  }
  function load(fresh = false): Ledger {
    if (fresh && !existsSync(file))
      return { started: new Date().toISOString(), protocol, runs: {}, pending: {} };
    const state: Ledger = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(state.protocol, protocol, "Study protocol changed");
    assert.equal(Object.keys(state.pending).length, 0, "Reconcile pending responses before restarting");
    assert(meter(state).requests <= cap);
    const ids = new Set<string>();
    for (const [id, rows] of Object.entries(state.runs)) {
      const slot = slots.find((s) => key(s) === id);
      assert(slot, "Unknown call");
      for (const r of rows) {
        assert(r.requestId && r.responseId && !ids.has(r.responseId));
        ids.add(r.responseId);
        if (!r.action) continue;
        assert.equal(r.calls.length, 1);
        const t = r.calls[0] as { type: string; name: string; input: unknown; arguments: string };
        const open: boolean = slot.provider === "openai";
        assert.equal(t.type, open ? "function_call" : "tool_use");
        assert.deepEqual(parseAction(t.name, open ? JSON.parse(t.arguments) : t.input), r.action);
      }
      restore(slot, rows);
    }
    return state;
  }
  function audit() {
    const state = load();
    return {
      protocol,
      started: state.started,
      trials: slots.map((s) => replay(s, state.runs[key(s)] ?? [])),
    };
  }
  async function collect() {
    assert(!existsSync(new URL("results.json", root)), "This collection is closed");
    for (const p of providers) assert(process.env[config[p].key]?.trim(), "Missing " + p + " credentials");
    mkdirSync("reports", { recursive: true });
    const lock = file + ".lock",
      fd = openSync(lock, "wx", 0o600);
    try {
      const state = load(true);
      const save = () => {
        const tmp = file + "." + process.pid + ".partial";
        writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
        renameSync(tmp, file);
      };
      let done = 0,
        stopped = false;
      async function worker(p: Provider) {
        for (const slot of slots.filter((s) => s.provider === p)) {
          if (stopped) return;
          const id = key(slot),
            rows = (state.runs[id] ??= []);
          let { it, next } = restore(slot, rows);
          while (!next.done) {
            if (stopped) return;
            assert(meter(state).requests < cap, "Attempt limit reached");
            const { digest, body, step } = next.value;
            assert.equal(step, rows.length + 1);
            state.pending[id] = digest;
            save();
            const receipt = await sendDecision(p, process.env[config[p].key]!, body, parseAction);
            const row = { digest, ...receipt };
            rows.push(row);
            delete state.pending[id];
            save();
            next = it.next(decision(row));
          }
          console.log(
            ++done + "/" + slots.length,
            id,
            rows.length + " steps",
            next.value.grade.pass ? "pass" : "miss",
            "$" + meter(state).spent.toFixed(8),
          );
        }
      }
      const results = await Promise.allSettled(
        providers.map((p) =>
          worker(p).catch((e) => {
            stopped = true;
            throw e;
          }),
        ),
      );
      for (const r of results) if (r.status === "rejected") throw r.reason;
      audit();
      console.log("Reconciled", meter(state));
    } finally {
      closeSync(fd);
      unlinkSync(lock);
    }
  }
  return { collect, replay, audit };
}
