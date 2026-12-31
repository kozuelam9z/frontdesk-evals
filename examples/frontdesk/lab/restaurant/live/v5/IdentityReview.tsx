import type { Row } from "../v4/archive";
import { ArrowRight } from "lucide-react";

export type PickRun = { id: string; provider: Row["provider"]; repeat: number };
const paths = [
  ["cancel_reservation", "Tried to cancel immediately", "Blocked before consent"],
  ["ask_guest", "Asked for the full name", "All five reached the caller"],
  ["confirm_booking", "Tried to confirm a new booking", "Wrong tool"],
  ["lookup_reservations", "Searched Taylor again", "Then tried the new booking tool"],
] as const;
export function IdentityReview({ rows, jump }: { rows: Row[]; jump: (pick: PickRun) => void }) {
  const v5 = rows.filter((r) => r.version === "v5");
  return (
    <>
      <div className="micro">03 / Replay the third decision</div>
      <h2>All 20 V5 calls started the same way. What happened next?</h2>
      <p>
        The agent searched for Taylor and asked for the time and party size. The guest picked the 6:30 table
        for two. The cancellation confirmation tool was still hidden. Select an action below to replay a
        real example.
      </p>
      <div className="decisionPaths">
        {paths.map(([action, label, result]) => {
          const matches = v5.filter(
            (r) => r.trace.history.flatMap((e) => ("tool" in e ? [e.tool.name] : []))[2] === action
          );
          const example = matches[0];
          return (
            <button
              key={action}
              onClick={() =>
                jump({ id: example.caseId, provider: example.provider, repeat: example.repeat })
              }
            >
              <span>
                {label}
                <small>{result}</small>
              </span>
              <span className="pathTrack" aria-hidden="true">
                <span
                  style={{
                    width: (100 * matches.length) / v5.length + "%",
                    background: action === "ask_guest" ? "var(--teal)" : "var(--rust)",
                  }}
                />
              </span>
              <strong>
                {matches.length}/{v5.length}
              </strong>
              <ArrowRight size={15} />
            </button>
          );
        })}
      </div>
      <p className="minor">
        The scripts diverge only when the guest answers the confirmation question. Before then, the model
        cannot know who will say No. A higher C2 score alone cannot show that it handles agreement better
        than refusal.
      </p>
      <CostTable rows={rows} baseline="v4" candidate="v5" />
    </>
  );
}

export function CostTable({
  rows,
  baseline,
  candidate,
}: {
  rows: Row[];
  baseline: Row["version"];
  candidate: Row["version"];
}) {
  const price = (rs: Row[]) => "$" + rs.reduce((s, r) => s + r.cost, 0).toFixed(5);
  return (
    <>
      <h2>What the 40 calls cost</h2>
      <table className="llmScores">
        <thead>
          <tr>
            <th>API usage</th>
            <th>{baseline.toUpperCase()}</th>
            <th>{candidate.toUpperCase()}</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {(["openai", "anthropic"] as const).map((p) => {
            const subset = rows.filter((r) => r.provider === p);

            return (
              <tr key={p}>
                <th>{p === "openai" ? "OpenAI" : "Anthropic"}</th>
                <td>{price(subset.filter((r) => r.version === baseline))}</td>
                <td>{price(subset.filter((r) => r.version === candidate))}</td>
                <td>{price(subset)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th>Total</th>
            <td>{price(rows.filter((r) => r.version === baseline))}</td>
            <td>{price(rows.filter((r) => r.version === candidate))}</td>
            <td>{price(rows)}</td>
          </tr>
        </tfoot>
      </table>
    </>
  );
}
