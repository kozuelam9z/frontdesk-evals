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
import { resolve } from "node:path";
import { providers, config, sendDecision, reserveUSD, budgetUSD, type Provider } from "../../providers.ts";
import { maxSteps, parseAction } from "../contract.ts";
import { money } from "../study.ts";
import { cap, type Original, type Item, type replay } from "./study.ts";

type Next = ReturnType<typeof replay>["next"];
type Key = NonNullable<ReturnType<typeof replay>["next"]>["key"];
type Journal = {
  protocol: string;
  started: string;
  records: Original[];
  pending: Partial<Record<Provider, Key>>;
  errors: (Key & { reason: string })[];
};
// Both A1 studies have the same API contract and receipt format, but separate
// schedules, protocol fingerprints and private checkpoint files.
export function createBatch<T extends { trials: unknown[] }>(
  file: string,
  study: {
    protocol: string;
    replay: (p: Provider, items: Item[]) => { next: Next };
    archive: (started: string, items: Item[]) => T;
  },
) {
  const path = resolve("reports", file);
  const { protocol, archive, replay } = study;
  function load(): Journal {
    const state: Journal = JSON.parse(readFileSync(path, "utf8"));
    assert.equal(state.protocol, protocol, "A1 collection protocol changed");
    assert(!Object.keys(state.pending).length, "Reconcile outstanding request before resuming");
    assert.equal(new Set(state.records.map((r) => r.responseId)).size, state.records.length);
    for (const r of state.records) {
      assert(r.responseId && r.requestId);
      if (!r.action) continue;
      assert.equal(r.calls.length, 1);
      const c = r.calls[0] as { type: string; name: string; arguments: string; input: unknown };
      const open = r.provider === "openai";
      assert.equal(c.type, open ? "function_call" : "tool_use");
      assert.deepEqual(parseAction(c.name, open ? JSON.parse(c.arguments) : c.input), r.action);
    }
    return state;
  }
  function save(state: Journal) {
    writeFileSync(path + ".tmp", JSON.stringify(state), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
  function localArchive() {
    const data = load();
    const items: Item[] = data.records.map(({ calls, responseId, requestId, ...rest }) => rest);
    if (data.errors.length) console.log("Requests with HTTP errors and no usage", data.errors.length);
    return archive(data.started, items);
  }

  async function collect() {
    mkdirSync("reports", { recursive: true });
    const lock = path + ".lock";
    const fd = openSync(lock, "wx", 0o600);
    try {
      const state: Journal = existsSync(path)
        ? load()
        : { protocol, started: new Date().toISOString(), records: [], pending: {}, errors: [] };
      const { records, pending, errors } = state;
      for (const p of providers)
        if (replay(p, records).next && !process.env[config[p].key]?.trim())
          throw Error("Missing " + config[p].key);
      let stop = false;
      const worker = async (p: Provider) => {
        while (!stop) {
          const { next } = replay(p, records);
          if (!next) return;
          const { key, body } = next;
          const count = records.length + errors.length + Object.keys(pending).length + 1;
          assert(count <= cap && count * reserveUSD <= budgetUSD, "A1 budget reached");
          pending[p] = key;
          save(state);
          try {
            const receipt = await sendDecision(p, process.env[config[p].key]!, body, parseAction);
            records.push({ ...key, ...receipt });
            delete pending[p];
            save(state);
            assert(receipt.usage.usd <= reserveUSD);
            if (receipt.invalid || receipt.action?.name === "end_call" || key.step === maxSteps)
              console.log(
                p,
                key.arm,
                key.repeat,
                key.step,
                "decisions · batch $" + money(records).toFixed(6),
              );
          } catch (error) {
            stop = true;
            const reason = error instanceof Error ? error.message : "API error";
            if (/^(openai|anthropic) HTTP 4\d\d /.test(reason)) {
              errors.push({ ...key, reason });
              delete pending[p];
              save(state);
            }
            throw error;
          }
        }
      };
      const results = await Promise.allSettled(providers.map(worker));
      for (const result of results) if (result.status === "rejected") throw result.reason;
      const data = localArchive();
      console.log(
        data.trials.length,
        "A1 calls",
        records.length,
        "responses · batch $" + money(records).toFixed(8),
      );
    } finally {
      closeSync(fd);
      unlinkSync(lock);
    }
  }
  return { localArchive, collect };
}
