import assert from "node:assert/strict";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { resolve } from "node:path";
import { providers, config, reserveUSD, budgetUSD, sendDecision, type Provider } from "../providers.ts";
import { parseAction } from "./contract.ts";
import type { Item, Original as PrivateItem } from "./a1/study.ts";

type Key = Pick<Item, "provider" | "id" | "arm" | "repeat" | "step" | "digest">;
type Dispatch = { key: Key; body: string };
type Batch<T> = {
  protocol: string;
  cap: number;
  lanes: { provider: Provider; repeat: number }[];
  replayLane: (
    provider: Provider,
    repeat: number,
    items: Item[],
  ) => {
    run: Generator<Dispatch, unknown, Item>;
    result: IteratorResult<Dispatch, unknown>;
  };
  archive: (started: string, items: Item[]) => T;
};

type Entry =
  | { event: "start"; protocol: string; started: string }
  | { event: "sent"; key: Key }
  | { event: "received"; row: PrivateItem }
  | { event: "rejected"; key: Key; status: number };
// Keep budgets, resume checks and receipt handling identical across lifecycle studies.
export function createCollection<T extends { trials: unknown[] }>(file: string, study: Batch<T>) {
  const { protocol, cap, lanes, replayLane, archive } = study;
  const path = resolve("reports", file);
  const append = (entry: Entry) =>
    appendFileSync(path, JSON.stringify(entry) + "\n", { mode: 0o600, flush: true });
  function canSend(charged: number, outstanding: number, requests: number) {
    return requests + outstanding < cap && charged + (outstanding + 1) * reserveUSD <= budgetUSD;
  }
  function load() {
    const rows: PrivateItem[] = [];
    const pending = new Map<string, Key>();
    const identifiers = new Set<string>();
    let started = "",
      rejected = 0;
    for (const line of readFileSync(path, "utf8").trim().split("\n")) {
      const e = JSON.parse(line) as Entry;
      if (e.event === "start") {
        assert(!started && e.protocol === protocol, "Wrong study fingerprint");
        started = e.started;
        continue;
      }
      const key = e.event === "received" ? e.row : e.key;
      const tag = key.provider + "/" + key.repeat;
      if (e.event === "sent") {
        assert(!pending.has(tag));
        pending.set(tag, key);
        continue;
      }
      const expected = pending.get(tag);
      assert(
        expected &&
          expected.digest === key.digest &&
          expected.step === key.step &&
          expected.arm === key.arm &&
          expected.id === key.id,
      );
      pending.delete(tag);
      if (e.event === "rejected") {
        rejected++;
        continue;
      }
      const r = e.row;
      assert(r.responseId && !identifiers.has(r.responseId));
      identifiers.add(r.responseId);
      if (r.action) {
        assert.equal(r.calls.length, 1);
        const raw = r.calls[0] as { type: string; name: string; input: unknown; arguments: string };
        assert.equal(raw.type, r.provider === "openai" ? "function_call" : "tool_use");
        assert.deepEqual(
          parseAction(raw.name, r.provider === "openai" ? JSON.parse(raw.arguments) : raw.input),
          r.action,
        );
      }
      rows.push(r);
    }
    assert(started);
    assert(!pending.size, "Reconcile unresolved requests before resuming.");
    return { started, rows, rejected };
  }
  function localArchive() {
    const { started, rows, rejected } = load();
    if (rejected) console.log("HTTP rejections with no returned usage", rejected);
    return archive(
      started,
      rows.map(({ responseId, requestId, calls, ...r }) => r),
    );
  }

  async function collect() {
    mkdirSync("reports", { recursive: true });
    const lock = path + ".lock",
      fd = openSync(lock, "wx", 0o600);
    try {
      if (!existsSync(path)) append({ event: "start", protocol, started: new Date().toISOString() });
      const { rows } = load();
      let charged = rows.reduce((s, r) => s + r.usage.usd, 0),
        outstanding = 0,
        requests = rows.length,
        stopped = false;
      const waiting = { openai: 0, anthropic: 0 };
      const ready = lanes.map(({ provider, repeat }) => ({
        provider,
        ...replayLane(provider, repeat, rows),
      }));
      for (const { provider: p, result } of ready)
        if (!result.done && !process.env[config[p].key]?.trim()) throw Error("Missing " + config[p].key);

      async function dispatch(p: Provider, { body, key }: Dispatch) {
        for (let i = 0; i < 12; i++) {
          while (!stopped && waiting[p] > Date.now()) await pause(Math.min(1000, waiting[p] - Date.now()));
          if (stopped) return;
          assert(canSend(charged, outstanding, requests), "Spending limit reached before next request");
          outstanding++;
          append({ event: "sent", key });
          let status = 0,
            retry = 0;
          const transport: typeof fetch = async (url, init) => {
            const response = await fetch(url, init);
            status = response.status;
            retry = Number(response.headers.get("retry-after") ?? 0);
            return response;
          };
          try {
            const receipt = await sendDecision(p, process.env[config[p].key]!, body, parseAction, transport);
            const row = { ...key, ...receipt };
            append({ event: "received", row });
            charged += receipt.usage.usd;
            requests++;
            assert(receipt.usage.usd <= reserveUSD);
            if (requests % 50 === 0) console.log(requests, "metered · $" + charged.toFixed(6));
            return row;
          } catch (error) {
            if (status >= 400 && status < 500) append({ event: "rejected", key, status });
            if (status !== 429) throw error;
            const seconds = Number.isFinite(retry) && retry > 0 ? retry + 1 : Math.min(60, 5 * 2 ** i);
            waiting[p] = Math.max(waiting[p], Date.now() + 1000 * seconds);
            console.log(p, "rate limit · pause", seconds, "seconds");
          } finally {
            outstanding--;
          }
        }
        throw Error("Rate limit still active. Checkpoint preserved.");
      }
      const workers = ready.map(async ({ provider, run, result }) => {
        try {
          while (!result.done && !stopped) {
            const row = await dispatch(provider, result.value);
            if (!row) return;
            result = run.next(row);
          }
        } catch (e) {
          stopped = true;
          throw e;
        }
      });
      const done = await Promise.allSettled(workers);
      for (const s of done) if (s.status === "rejected") throw s.reason;
      const checked = localArchive();
      console.log(checked.trials.length, "calls", requests, "metered · $" + charged.toFixed(8));
    } finally {
      closeSync(fd);
      unlinkSync(lock);
    }
  }
  return { collect, localArchive, canSend };
}
