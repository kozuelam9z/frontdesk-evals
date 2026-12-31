import { useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { ActivityHeader, ActivityNav } from "../Guide";
import { report } from "./report";
import { labels, type Entry } from "./taxonomy";

type Track = ReturnType<typeof report>["tracks"][number];

function RecordView({ entry }: { entry: Entry }) {
  return (
    <div className="finding">
      <div className="micro">{entry.model ?? "Local rules"} · {entry.id}</div>
      <blockquote lang="en">“{entry.caller}”</blockquote>
      <h3>What happened</h3>
      <p>{entry.observed}</p>
      <h3>What the rules required</h3>
      <p>{entry.expected}</p>
      {entry.notes.map((note) => <p className="explain" key={note}>{note}</p>)}
      <details>
        <summary>Conversation and tool record <ChevronDown size={16} /></summary>
        <ol>{entry.evidence.map((line, i) => <li key={i}>{line}</li>)}</ol>
        <small>{entry.source}{entry.started && " · " + entry.started}</small>
      </details>
      {entry.checks.length > 0 && (
        <details>
          <summary>Failed checks · {entry.checks.length} <ChevronDown size={16} /></summary>
          <ul>{entry.checks.map((check, i) => <li key={i}>{check}</li>)}</ul>
          <small>One interruption can fail several later checks. This still counts as one call.</small>
        </details>
      )}
    </div>
  );
}

function Breakdown({ track }: { track: Track }) {
  const [category, select] = useState(track.categories[0].key);
  const [index, choose] = useState(0);
  const rows = track.entries.filter((e) => e.category === category);
  return (
    <>
      <p className="trackNote">{track.description}</p>
      <div className="breakdown">
        <aside>
          <div className="micro">Failed {track.failed} / {track.total} · Review {track.review}</div>
          <h2>First divergence</h2>
          {track.categories.map(({ key, label, count }) => (
            <button key={key} aria-pressed={category === key} onClick={() => { select(key); choose(0); }}>
              <span>{label}</span><strong>{count}</strong>
              <i aria-hidden="true" style={{ width: (count / track.total * 100) + "%" }} />
            </button>
          ))}
          <p>Bar length is the share of this group. Choose a category, then inspect each original record.</p>
        </aside>
        <section className="paper" aria-label="Category details">
          <div className="bar">
            <strong aria-live="polite">{labels[category]}</strong>
            <select aria-label="Choose a run" value={index} onChange={(e) => choose(Number(e.target.value))}>
              {rows.map((r, i) => (
                <option key={r.id} value={i}>{i + 1}/{rows.length} · {r.id}{r.reused ? " · reused from first round" : ""}</option>
              ))}
            </select>
          </div>
          <RecordView key={rows[index].id} entry={rows[index]} />
        </section>
      </div>
    </>
  );
}

export function FailureLesson() {
  const [data] = useState(report);
  const [tab, choose] = useState(0);
  return (
    <div className="frame lesson failures">
      <ActivityHeader current="failures" />
      <main>
        <div className="intro">
          <div className="micro">Restaurant / Failure analysis</div>
          <h1>Where did the booking go wrong?</h1>
          <p>Choose a mistake under <b>First divergence</b>. Compare <b>What happened</b> with <b>What the rules required</b>, then open the conversation to see the evidence.</p>
        </div>
        <nav className="switch" aria-label="Record source">
          {data.tracks.map((t, i) => (
            <button key={t.title} aria-pressed={tab === i} onClick={() => choose(i)}>{t.title}</button>
          ))}
        </nav>
        <Breakdown key={tab} track={data.tracks[tab]} />
        <div className="bottom">
          <a href="?view=scenarios" className="flat">Restaurant scenario set</a>
          <a href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2) + "\n")}
            className="flat" download="restaurant-failures.json"><Download size={15} />Download the four JSON groups</a>
        </div>
        <ActivityNav current="failures" />
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>{data.uniqueModelRuns} unique model runs · Holdout cases and live phone calls were not used</span>
      </footer>
    </div>
  );
}
