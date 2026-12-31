import { useRef, useEffect, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Download,
  FlaskConical,
  FlaskConicalOff,
  ListChecks,
  MessageSquareText,
  Mic,
  Terminal,
  UserRound,
  X,
} from "lucide-react";
import { businesses, caller, clock, dayName, services } from "../agent/business";
import { type Session, finished, words, tools, suggest } from "../agent/session";
import { audit, record, type Grade } from "../eval/audit";
import { type Case } from "../eval/cases";
import { Mark } from "./Art";
import { stamp, type Studio } from "./studio";

export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
export const phaseLabel: Record<Session["phase"], string> = {
  choose: "Choosing a time",
  verify: "Checking identity",
  confirm: "Waiting for a yes",
  collect: "Collecting details",
  booked: "Booked",
  declined: "Declined",
  staff: "Staff needed",
  ended: "Call ended",
  review: "Needs a calendar check",
  failed: "Booking failed",
};
export const gradeLabel = { pass: "Passed", review: "Review", fail: "Failed", pending: "Pending" };
export function Badge({ grade, children }: { grade: Grade; children?: ReactNode }) {
  return (
    <span className={"badge " + grade}>
      {grade === "pass" ? <CircleCheck /> : grade === "pending" ? <Clock3 /> : <CircleAlert />}
      {children || gradeLabel[grade]}
    </span>
  );
}
export function Dialog({
  close,
  title,
  children,
  wide = false,
}: {
  close: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onCancel={close}
    >
      <div className="dialoginner">
        <div className="dialogtop">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function bookingLabel(s: Session) {
  const row = s.calendar[0];
  if (!row) return "No calendar entry";
  return [
    services[row.service],
    row.guests ? row.guests + " guests" : row.providerName,
    dayName(s.base, row.day, true),
    clock(row.time),
  ].join(" · ");
}
function Trace({ s, studio }: { s: Session; studio?: Studio }) {
  const live = studio && studio.mode !== "idle";
  const msgs = words(s),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, studio?.partial, studio?.note]);
  return (
    <div className="scroll transcript" ref={ref} role="log" aria-label="Call transcript">
      {msgs.map((e, i) => (
        <div key={i} className={"line " + e.kind}>
          <div className="avatar">{e.kind === "agent" ? <Mark small /> : <UserRound size={15} />}</div>
          <div className="word">
            <div className="by">
              {e.kind === "agent" ? "Ava" : "Alex Morgan"}
              <time>{stamp(e.at)}</time>
            </div>
            <div className="quote">{e.text}</div>
          </div>
        </div>
      ))}
      {studio && live && studio.partial && (
        <div className="interim">
          <Mic size={14} />
          {studio.partial}
        </div>
      )}
      {studio?.note && (
        <div className="notice" role="alert">
          <CircleAlert />
          {studio.note}
          <button className="icon" aria-label="Dismiss" onClick={studio.dismiss}>
            <X />
          </button>
        </div>
      )}
      {studio && !live && !finished(s) && (
        <div className={"suggestions " + (msgs.length === 1 ? "first" : "")}>
          {msgs.length === 1 && <div className="tiny">Try saying</div>}
          <div className="chips">
            {suggest(s).map((t) => (
              <button key={t} onClick={() => studio.send(t)}>
                {t}
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
function ToolList({ s }: { s: Session }) {
  const all = tools(s);
  return (
    <div className="scroll list">
      {all.length === 0 && (
        <div className="empty">
          <Terminal />
          <b>Nothing has been looked up yet</b>
          <p>After the call starts, this list shows whether Ava checked or saved a booking.</p>
        </div>
      )}
      {all.map((t, i) => (
        <details key={i} className="detail">
          <summary>
            <ChevronRight />
            <code>{t.name}</code>
            <span className="flex1" />
            <time>{t.ms < 1 ? "<1" : Math.round(t.ms)} ms</time>
            {t.result.ok === false || t.result.verified === false ? (
              <CircleAlert className="amber" />
            ) : (
              <CircleCheck className="good" />
            )}
          </summary>
          <pre>{JSON.stringify({ input: t.args, output: t.result }, null, 2)}</pre>
        </details>
      ))}
      {s.decisions.length > 0 && (
        <>
          <div className="tiny spaced">What Ava decided</div>
          {s.decisions.map((d, i) => (
            <details key={i} className="detail">
              <summary>
                <ChevronRight />
                <span>
                  Turn {i + 1} · {d.turn.intent}
                </span>
                <span className="flex1" />
                <time>{d.ms < 1 ? "<1" : Math.round(d.ms)} ms</time>
              </summary>
              <pre>{JSON.stringify(d, null, 2)}</pre>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
export function Checks({
  s,
  injected,
  onInject,
}: {
  s: Session;
  injected?: boolean;
  onInject?: () => void;
}) {
  const { grade, report, checks } = audit(s);
  if (!s.decisions.length)
    return (
      <div className="scroll list">
        <div className="empty">
          <ListChecks />
          <b>The check starts after the call</b>
          <p>We compare what Ava said with what was saved. A successful sentence is not enough.</p>
        </div>
      </div>
    );
  return (
    <div className="scroll list">
      <div className="checksTop">
        <b>Did the booking hold up?</b>
        <Badge grade={grade} />
      </div>
      {onInject && s.phase === "booked" && (
        <button className={"fault " + (injected ? "lit" : "")} onClick={onInject}>
          {injected ? <FlaskConicalOff /> : <FlaskConical />}
          {injected ? "Put the booking back" : "Pretend the calendar lost this booking"}
          <ChevronRight />
        </button>
      )}
      {injected && (
        <p className="faulttext">
          This is a pretend failure. Ava still said the booking worked, but the calendar is empty.
        </p>
      )}
      {[...checks]
        .sort((a, b) => Number(b.grade === "fail") - Number(a.grade === "fail"))
        .map((k) => (
          <details key={k.key} className="detail" open={k.grade === "fail" || k.grade === "review"}>
            <summary>
              <ChevronRight />
              <span>{k.name}</span>
              <span className="flex1" />
              <Badge grade={k.grade} />
            </summary>
            <p>{k.detail}</p>
          </details>
        ))}
      {report && (
        <details className="detail engine">
          <summary>
            <ChevronRight />
            Call checker
            <span className="flex1" />
            <code>{report.verdict.replaceAll("_", " ")}</code>
          </summary>
          <p>
            {report.headline} This is the first reading of the call, before the calendar check.
          </p>
          <pre>{JSON.stringify(report.results, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}
export type Tab = "Transcript" | "Tools" | "Checks";
export function Inspector({
  s,
  studio,
  tab,
  select,
  injected,
  onInject,
}: {
  s: Session;
  studio?: Studio;
  tab: Tab;
  select: (t: Tab) => void;
  injected?: boolean;
  onInject?: () => void;
}) {
  const [text, type] = useState(""),
    [save, saving] = useState(false);
  const ended = finished(s),
    count = tools(s).length;
  const verdict = audit(s);
  function saveCase() {
    const row = s.calendar[0];
    const item: Case = {
      id: "CUSTOM",
      business: s.business,
      name: businesses[s.business].title + " · " + phaseLabel[s.phase],
      base: s.base,
      script: s.decisions.map((d) => d.input),
      expect: {
        phase: s.phase,
        grade: verdict.grade,
        writes: tools(s).filter((x) => x.name === businesses[s.business].tool).length,
        ...(row
          ? {
              row: {
                service: row.service,
                time: row.time,
                day: row.day,
                providerName: row.providerName,
                guests: row.guests,
                minutes: row.minutes,
              },
            }
          : {}),
      },
    };
    download("frontdesk-case.json", item);
    saving(false);
  }
  const tabs = [
    ["Transcript", MessageSquareText],
    ["Tools", Terminal],
    ["Checks", ListChecks],
  ] as const;
  return (
    <section className="panel inspector">
      <div className="tabs" role="tablist" aria-label="Call evidence">
        {tabs.map(([label, Icon]) => (
          <button role="tab" aria-selected={tab === label} key={label} onClick={() => select(label)}>
            <Icon />
            {label === "Transcript" ? "What was said" : label === "Tools" ? "What the system did" : "Did it book?"}
            {label === "Tools" && count > 0 && <small>{count}</small>}
            {label === "Checks" && ended && <i className={"spot " + verdict.grade} />}
          </button>
        ))}
      </div>
      {tab === "Transcript" ? (
        <Trace s={s} studio={studio} />
      ) : tab === "Tools" ? (
        <ToolList s={s} />
      ) : (
        <Checks s={s} injected={injected} onInject={onInject} />
      )}
      {studio && !ended && (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (!studio.active) {
              studio.send(text);
              type("");
              select("Transcript");
            }
          }}
        >
          <input
            aria-label="Your reply"
            value={text}
            disabled={studio.active}
            placeholder={
              studio.active
                ? studio.mode === "replay"
                  ? "Playing sample call…"
                  : studio.status + "…"
                : "Type a reply instead…"
            }
            onChange={(e) => type(e.target.value)}
            maxLength={500}
          />
          <button aria-label="Send reply" disabled={!text.trim() || studio.active}>
            <ArrowUp />
          </button>
        </form>
      )}
      {studio && ended && (
        <div className="after">
          {tab !== "Checks" ? (
            <button onClick={() => select("Checks")} className="link">
              <ListChecks />
              Check the booking
              <ChevronRight />
            </button>
          ) : (
            <button
              onClick={() =>
                download("frontdesk-trace.json", {
                  source: injected ? "injected copy" : "demo",
                  session: s,
                  record: record(s),
                  ...verdict,
                })
              }
              className="link"
            >
              <Download />
              Download this call
            </button>
          )}
          {!injected && !["ended", "review", "failed"].includes(s.phase) && (
            <button className="subtle" onClick={() => saving(true)}>
              <Download />
              Keep as a test
            </button>
          )}
        </div>
      )}
      {save && (
        <Dialog close={() => saving(false)} title="Keep this call as a test">
          <p>
            Check the expected result before saving. The file contains the caller’s words and that outcome.
            Use fictional information only.
          </p>
          <div className="target">
            <strong>{phaseLabel[s.phase]}</strong>
            <p>{bookingLabel(s)}</p>
            <span>{caller}</span>
          </div>
          <div className="right">
            <button className="primary" onClick={saveCase}>
              <Check />
              Approve &amp; save
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
