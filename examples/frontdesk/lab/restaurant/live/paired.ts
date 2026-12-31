import { isDeepStrictEqual as equal } from "node:util";
import { config, decide, readCall, reserveUSD, type Provider } from "./providers";
import { meter, type Trial, type Batch } from "./runner";
import type { Event } from "./protocol";
import { prompt, type simulator } from "./v4/study";
import type { menu } from "./v8/change";

export type Slot<A extends string = string> = {
  provider: Provider;
  caseId: string;
  repeat: number;
  arm: A;
};
export type Run<A extends string = string> = Trial & Slot<A> & { offered: string[][] };
export const idFor = ({ provider, caseId, repeat, arm }: Slot) => [provider, caseId, repeat, arm].join("-");
export type Session = {
  sim: ReturnType<typeof simulator>;
  next: () => { history: Event[]; definitions: ReturnType<typeof menu>; offered: string[]; body: string };
};
type Collection<A extends string> = Omit<Batch, "trials"> & { trials: Run<A>[] };

// The two studies share receipt verification, checkpointing and budget accounting.
// Each provides its own rendering of caller turns and its own tool policy.
export function paired<A extends string>(slots: Slot<A>[], session: (slot: Slot<A>) => Session) {
  function restore(run: Run<A>) {
    const { sim, next } = session(run);
    for (const [i, receipt] of run.receipts.entries()) {
      if (!equal(next().offered, run.offered[i])) throw Error("Changed tool menu during replay");
      if (
        receipt.action &&
        (!equal(receipt.action, readCall(run.provider, receipt.calls)) || receipt.invalid)
      )
        throw Error("Action differs from provider return");
      if (!receipt.action && !receipt.invalid) throw Error("Missing action");
      sim.apply(receipt, run.offered[i]);
    }
    if (
      run.offered.length !== run.receipts.length ||
      !equal(sim.trace, run.trace) ||
      sim.done !== (run.state === "done")
    )
      throw Error("Replay mismatch " + idFor(run));
    return { sim, next };
  }

  function validateTrials(trials: Run<A>[]) {
    const unique = new Set(slots.map(idFor)),
      responses = new Set<string>();
    for (const run of trials) {
      if (
        !unique.delete(idFor(run)) ||
        !Number.isSafeInteger(run.attempts) ||
        run.attempts < run.receipts.length ||
        run.model !== config[run.provider].model ||
        !["done", "running"].includes(run.state)
      )
        throw Error("Unexpected trial or request count.");
      for (const r of run.receipts) {
        if (!r.responseId || responses.has(r.responseId) || r.model !== run.model)
          throw Error("Invalid API record");
        responses.add(r.responseId);
        const { input, cached, written, output, usd } = r.usage;
        const p = config[run.provider];
        if (
          ![input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0) ||
          usd !== (input * p.input + cached * p.read + written * p.write + output * p.output) / 1e6
        )
          throw Error("Usage mismatch");
      }
      restore(run);
    }
  }
  async function collect(
    batch: Collection<A>,
    slot: Slot<A>,
    key: string,
    save: () => void,
    stopped: () => boolean,
    transport = fetch
  ) {
    if (!slots.some((s) => idFor(s) === idFor(slot))) throw Error("Unknown slot");
    const old = batch.trials.find((t) => idFor(t) === idFor(slot));
    if (old?.state === "done") return;
    const { sim, next } = old ? restore(old) : session(slot);
    const run: Run<A> = old ?? {
      ...slot,
      model: config[slot.provider].model,
      started: new Date().toISOString(),
      state: "running",
      attempts: 0,
      offered: [],
      trace: sim.trace,
      receipts: [],
    };
    run.trace = sim.trace;
    while (!sim.done) {
      if (stopped()) return;
      const { history, definitions, offered } = next();
      if (!meter(batch).allowed) throw Error("Study budget or attempt ceiling reached.");
      // Both workers share this synchronous durable reservation, including on restart.
      if (!old && !run.attempts) batch.trials.push(run);
      run.attempts++;
      save();
      const r = await decide(slot.provider, key, history, transport, prompt, definitions);
      run.receipts.push(r);
      run.offered.push(offered);
      sim.apply(r, offered);
      if (sim.done) run.state = "done";
      save();
      if (r.usage.usd > reserveUSD) throw Error("Decision cost exceeded reservation");
    }
  }

  return { restore, validateTrials, collect };
}

type Metered = Pick<Run, "provider" | "arm" | "attempts" | "state"> & {
  receipts: Pick<Run["receipts"][number], "usage">[];
};
export const funds = (runs: Metered[], provider: Provider) =>
  runs
    .filter((t) => t.provider === provider)
    .flatMap((t) => t.receipts)
    .reduce((s, r) => s + r.usage.usd, 0);
export function pairedLedger(prior: string, trials: Metered[], arms: readonly string[], label: string) {
  const old = prior.trim().split("\n");
  const [name, n, m, u, p, q] = old.pop()!.split(",");
  if (name !== "Total" || ![n, m, u, p, q].every((x) => Number.isFinite(Number(x))))
    throw Error("Bad prior ledger");
  const entries = (arm?: string) => trials.filter((t) => !arm || t.arm === arm);
  function line(label: string, runs: Metered[], total = false) {
    const count = runs.filter((t) => t.state === "done").length;
    const responses = runs.reduce((s, r) => s + r.receipts.length, 0);
    const unknown = runs.reduce((s, r) => s + r.attempts - r.receipts.length, 0);
    const a = funds(runs, "openai") + (total ? +p : 0),
      b = funds(runs, "anthropic") + (total ? +q : 0);
    return [
      label,
      count + (total ? +n : 0),
      responses + (total ? +m : 0),
      unknown + (total ? +u : 0),
      a.toFixed(8),
      b.toFixed(8),
      (a + b).toFixed(8),
    ].join(",");
  }
  for (const arm of arms) if (entries(arm).length) old.push(line(label + " " + arm, entries(arm)));
  old.push(line("Total", entries(), true));
  return old.join("\n") + "\n";
}
