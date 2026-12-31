import { useState, type ComponentType } from "react";
import { ArrowLeft } from "lucide-react";
import { Mark } from "../../../../ui/Art";
import type { Review } from "../review";
import { compareFive, fiveCsv, type NewEvidence } from "./evidence";
import { addedRule, originalLookup, v3Lookup, versionNames } from "./change";
import second from "./after.json";
import saved from "./five.json";

type Run = Review["runs"][number];
type Version = (typeof versionNames)[number];
const changes: Record<Version, string> = {
  v1: "Original prompt, original tool description",
  v2: "Prompt adds one sentence: ask for the full name if none was given",
  v3: "Keep V2, then put the same rule in the lookup tool description",
};

export function FiveStudy({
  before,
  models,
  Panel,
  query,
}: {
  before: Review;
  models: Record<Run["provider"], string>;
  Panel: ComponentType<{ r: Run; label?: string }>;
  query: URLSearchParams;
}) {
  const groups = compareFive(before, second as unknown as Review, saved as unknown as NewEvidence);
  const [version, setVersion] = useState<Version>(versionNames.find((v) => v === query.get("version")) ?? "v3");
  const requestedOrder = Number(query.get("order"));
  const [order, setOrder] = useState([1, 2, 3, 4, 5].includes(requestedOrder) ? requestedOrder : 1);
  const stage = versionNames.indexOf(version);
  const spent = saved.reviews.reduce((sum, r) => sum + r.summary.meter.estimated, 0);
  return (
    <div className="frame lesson llmLesson c1Study">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Prompt experiment · C1</span>
        </div>
        <a href="?view=llm&case=C1&compare=1" className="flat">
          <ArrowLeft size={14} />
          Previous comparison
        </a>
      </header>
      <main>
        <div className="intro">
          <div className="micro">Restaurant / C1 · 2026-12-26</div>
          <h1>Does the same rule help when it is written somewhere else?</h1>
          <p>
            The same guest, two models, five runs of each of three versions. This page replays 30 real API
            records. Bookings and guests are simulated. Browsing costs nothing.
          </p>
          <a className="flat teal" href="?view=llm&compare=4">Next experiment · Test the V4 guardrail on five cancellations →</a>
          <br />
          <a className="flat teal" href="?view=reliability">Compare Pass@k and Pass^k →</a>
        </div>
        <section className="paper promptEdit">
          <div className="micro">01 / Change one place in each version</div>
          <h3>V2 · add one sentence to the system prompt</h3>
          <div className="insertion" lang="en">
            <span>+</span>
            {addedRule}
          </div>
          <h3>V3 · add three more sentences to the lookup tool description</h3>
          <div className="insertion" lang="en">
            <span>+</span>
            {v3Lookup.replace(originalLookup, "").trim()}
          </div>
          <p lang="en">{originalLookup}</p>
        </section>
        <section className="paper">
          <div className="micro">02 / How many of the five</div>
          <table className="llmScores">
            <thead>
              <tr>
                <th>Version</th>
                {groups.map((g) => (
                  <th key={g.provider}>
                    {models[g.provider]}
                    <br />
                    asked for the name · full pass
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {versionNames.map((v, i) => (
                <tr key={v}>
                  <th>
                    {v.toUpperCase()} · {changes[v]}
                  </th>
                  {groups.map(({ provider, stages }) => (
                    <td key={provider}>
                      {stages[i].asked}/{stages[i].runs.length} · {stages[i].passed}/{stages[i].runs.length}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            GPT still failed once on V3. It put the guest's whole opening line in the name field. No run cancelled the wrong booking or wrote before the guest agreed.
          </p>
          <p className="minor">
            There is really only one case, and it was already used to change the prompt. V3 added a precondition, a counterexample, and a next step together, so the effect of each sentence cannot be separated. The first three V1 and V2
            runs were collected earlier. These results cannot stand for the pass rate of other phrasings.
          </p>
        </section>
        <section aria-label="Replay each run">
          <div className="micro">03 / Replay each run</div>
          <div className="bar modelControls">
            <nav aria-label="Version" className="switch">
              {versionNames.map((v) => (
                <button key={v} aria-pressed={version === v} onClick={() => setVersion(v)}>
                  {v.toUpperCase()}
                </button>
              ))}
            </nav>
            <nav aria-label="Runs sorted by start time" className="switch">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} aria-pressed={order === n} onClick={() => setOrder(n)}>
                  Run {n}
                </button>
              ))}
            </nav>
          </div>
          <div className="modelPair" key={version + order}>
            {groups.map((g) => (
              <Panel
                key={g.provider}
                r={g.stages[stage].runs[order - 1]}
                label={models[g.provider] + " · " + version.toUpperCase()}
              />
            ))}
          </div>
          <p className="minor">Runs are ordered by actual start time. The same run number for the two models is not a pair.</p>
        </section>
        <section className="paper">
          <div className="micro">04 / Data</div>
          <p>This round added 18 runs, estimated at {spent.toFixed(6)} dollars. The other 12 runs reuse earlier saved records.</p>
          <a
            className="flat teal"
            download="frontdesk-c1-five.csv"
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(fiveCsv(groups))}
          >
            Download the 30-run CSV
          </a>
        </section>
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>C1 · real models · simulated restaurant</span>
      </footer>
    </div>
  );
}
