import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleCheck,
  Download,
  FlaskConical,
  Play,
  Search,
  TriangleAlert,
} from "lucide-react";
import { cases, runCase, type Evaluation } from "../eval/cases";
import { businesses, industries } from "../agent/business";
import { Badge, bookingLabel, Dialog, download, Inspector, phaseLabel, type Tab } from "./Inspector";

function Evidence({ entry, close }: { entry: Evaluation; close: () => void }) {
  const [tab, select] = useState<Tab>("Checks");
  const [clean, restore] = useState(false);
  const { c, errors, ok } = entry,
    flawed = !!c.mutation;
  const original = clean && flawed ? runCase({ ...c, mutation: undefined }).s : entry.s;
  const check = entry.result.checks.find((x) => x.grade === "fail");
  return (
    <Dialog wide title={c.id + " · " + c.name} close={close}>
      <div className="dialoggrid">
        <div className="sideev">
          <div className="tiny">What this example should prove</div>
          <h3>{flawed ? "Catch a booking that looks fine but is missing" : phaseLabel[c.expect.phase]}</h3>
          <p>{flawed ? check?.detail || "The expected problem was missed." : c.script.join("  /  ")}</p>
          <Badge grade={ok ? "pass" : "fail"}>{ok ? "Judged correctly" : "Unexpected result"}</Badge>
          {errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
          <div className="tiny spaced">Calendar</div>
          <p>{bookingLabel(original)}</p>
          {flawed && (
            <button className="secondary fit" onClick={() => restore(!clean)}>
              {clean ? <FlaskConical /> : <ArrowRight />}
              {clean ? "Show the broken copy" : "See the original call"}
            </button>
          )}
        </div>
        <Inspector key={String(clean)} s={original} tab={tab} select={select} />
      </div>
    </Dialog>
  );
}
export function Evaluations() {
  const [rows, setRows] = useState(() => cases.map(runCase)),
    [working, busy] = useState(false),
    [round, change] = useState(1);
  const [filter, pick] = useState("All"),
    [current, inspect] = useState<Evaluation | null>(null),
    [query, type] = useState("");
  const calls = rows.filter((r) => !r.c.mutation),
    planted = rows.filter((r) => r.c.mutation);
  const passed = (r: Evaluation[]) => r.filter((x) => x.ok).length;
  const visible = rows.filter(
    (r) =>
      (filter === "All" || (filter === "Faults" && r.c.mutation) || filter === r.c.business) &&
      (r.c.name + " " + r.c.id + " " + r.c.business).toLowerCase().includes(query.toLowerCase())
  );
  function run() {
    busy(true);
    setTimeout(() => {
      setRows(cases.map(runCase));
      busy(false);
      change((n) => n + 1);
    }, 350);
  }
  return (
    <main>
      <div className="title">
        <h1>All test calls</h1>
        <div className="inline">
          <button
            className="secondary"
            onClick={() => download("frontdesk-evals.json", { planner: "local-rules", rows })}
          >
            <Download />
            Export
          </button>
          <button className="primary" disabled={working} onClick={run}>
            <Play />
            {working ? "Running…" : "Replay all calls"}
          </button>
        </div>
      </div>
      <div className="panel evalsummary">
        <div>
          <span className="tiny">Prepared examples · run #{round}</span>
          <h2>
            {passed(rows)} of {rows.length} calls judged correctly
          </h2>
          <p>
            These are practice calls. If a booking is secretly broken, the test passes only when the check
            catches it.
          </p>
        </div>
        <div>
          <span>Normal calls</span>
          <b>
            {passed(calls)} <em>/ {calls.length}</em>
          </b>
        </div>
        <div>
          <span>Broken bookings caught</span>
          <b>
            {passed(planted)} <em>/ {planted.length}</em>
          </b>
        </div>
      </div>
      <div className="panel table">
        <div className="filters">
          <div>
            {["All", ...industries, "Faults"].map((k) => (
              <button key={k} className={filter === k ? "on" : ""} onClick={() => pick(k)}>
                {k === "All"
                  ? "All"
                  : k === "Faults"
                    ? "Broken on purpose"
                    : businesses[k as keyof typeof businesses].title}
              </button>
            ))}
          </div>
          <label>
            <Search />
            <input
              aria-label="Search test calls"
              value={query}
              onChange={(e) => type(e.target.value)}
              placeholder="Search test calls"
            />
          </label>
        </div>
        <div className="trow thead">
          <span>Example</span>
          <span>Business</span>
          <span>Booking check</span>
          <span>Was the check right?</span>
          <span />
        </div>
        {visible.map((entry) => (
          <button className="trow" key={entry.c.id} onClick={() => inspect(entry)}>
            <span>
              <code>{entry.c.id}</code>
              {entry.c.name}
              {entry.c.mutation && <FlaskConical className="violet" />}
            </span>
            <span>{businesses[entry.c.business].title}</span>
            <span>
              <Badge grade={entry.result.grade} />
            </span>
            <span className={entry.ok ? "good" : "bad"}>
              {entry.ok ? <CircleCheck /> : <TriangleAlert />}
              {entry.ok ? "Pass" : "Fail"}
            </span>
            <ChevronRight />
          </button>
        ))}
        {!visible.length && (
          <div className="empty">
            <Search />
            <b>No matching test calls</b>
            <button
              className="subtle"
              onClick={() => {
                type("");
                pick("All");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      <p className="caption">
        <Check />
        These examples use prepared text. They do not measure live speech or OpenAI.
      </p>
      {current && <Evidence entry={current} close={() => inspect(null)} />}
    </main>
  );
}
