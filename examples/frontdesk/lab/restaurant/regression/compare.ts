export type Result = {
  id: string;
  contract: object;
  n: number;
  passed: number;
  process: number | null;
  pending: number;
  risks: Record<string, number>;
  evidence: string[];
};

// Formatting and object key order can differ. Caller turns and alternatives are ordered.
export function sameContract(a: object, b: object) {
  const stable = (value: object) => JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0))
      : v);
  return stable(a) === stable(b);
}

function index(rows: Result[]) {
  const map = new Map<string, Result>();
  for (const row of rows) {
    if (map.has(row.id)) throw Error("Duplicate case " + row.id);
    if (!row.id || !Number.isSafeInteger(row.n) || row.n < 1 ||
      [row.passed, row.pending, row.process ?? 0].some((v) => !Number.isInteger(v) || v < 0 || v > row.n) ||
      Object.values(row.risks).some((v) => !Number.isInteger(v) || v < 0))
      throw Error("Invalid counts for " + row.id);
    map.set(row.id, row);
  }
  return map;
}

function difference(id: string, before?: Result, after?: Result) {
  const row = { id, before: before ?? null, after: after ?? null };
  if (!before || !after || before.n !== after.n || !sameContract(before.contract, after.contract) ||
    (before.process === null) !== (after.process === null) || before.pending || after.pending) {
    const why = !before ? "No baseline" : !after ? "Missing candidate" :
      before.n !== after.n ? "Different repeat counts" :
      before.pending || after.pending ? "Review pending" : "Different input, model, target or scoring mode";
    return { ...row, status: "incomplete", reasons: [why] } as const;
  }
  const losses: string[] = [], gains: string[] = [];
  function check(label: string, old: number, current: number, lowerIsBetter = false) {
    if (old === current) return;
    const worse = lowerIsBetter ? current > old : current < old;
    (worse ? losses : gains).push(label + " " + old + " → " + current);
  }
  check("Passed", before.passed, after.passed);
  if (before.process !== null && after.process !== null) check("Process", before.process, after.process);
  for (const key of new Set([...Object.keys(before.risks), ...Object.keys(after.risks)]))
    check(key, before.risks[key] ?? 0, after.risks[key] ?? 0, true);
  const status = losses.length ? "regressed" : gains.length ? "improved" :
    after.passed === after.n && (after.process ?? after.n) === after.n &&
      !Object.values(after.risks).some(Boolean) ? "passing" : "existing";
  return { ...row, status, reasons: [...losses, ...gains] } as const;
}

export function compare(title: string, baseline: Result[], candidate: Result[]) {
  const old = index(baseline), current = index(candidate);
  const ids = new Set([...old.keys(), ...current.keys()]);
  if (!ids.size) throw Error("Empty comparison " + title);
  const rows = [...ids].map((id) => difference(id, old.get(id), current.get(id)));
  const list = (status: typeof rows[number]["status"]) => rows.filter((r) => r.status === status).map((r) => r.id);
  const regressed = list("regressed"), incomplete = list("incomplete");
  const totals = (set: Result[]) => ({
    passed: set.reduce((n, r) => n + r.passed, 0),
    n: set.reduce((n, r) => n + r.n, 0),
  });
  return {
    title, before: totals(baseline), after: totals(candidate), rows,
    regressed, incomplete, improved: list("improved"), existing: list("existing"),
    ok: !regressed.length && !incomplete.length,
  };
}
export type Comparison = ReturnType<typeof compare>;
