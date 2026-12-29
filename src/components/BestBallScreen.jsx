import { useState } from "react";
import { CREAM, G, GO, M, FD } from "../constants/theme";
import { withCourses, toParText } from "../lib/myTrip";
import { bestBallRound, bestBallRounds, teamName } from "../lib/bestBall";
import { roundName, dollars } from "../lib/moneyView";
import { roundFinished } from "../lib/moneyPhase";
import { roundStarted } from "../lib/courses";

// Team best ball: each foursome's best two net scores on every hole.
export default function BestBallScreen({ event, library, meId = null, today = new Date() }) {
  const ev = withCourses(event, library);
  const ids = bestBallRounds(ev);
  const [round, setRound] = useState(() => [...ids].reverse().find((r) => roundStarted(event, r)) ?? ids[0]);
  const [open, setOpen] = useState(null);
  const active = ids.includes(round) ? round : ids[0];
  const result = active == null ? null : bestBallRound(ev, active);
  const done = result && result.started && roundFinished(event, active, { today });
  const won = new Set(done ? result.winners.map((t) => t.index) : []);

  return (
    <div style={{ maxWidth: "600px", margin: "0 auto", padding: "22px 14px" }}>
      <div style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM, marginBottom: "4px" }}>Best ball</div>
      <div style={{ color: M, fontSize: "14px", marginBottom: "18px" }}>
        Your group is your team. The best two net scores count on every hole, and the lowest team wins the day.
      </div>
      {!result ? (
        <Empty>No best ball this weekend.</Empty>
      ) : (
        <>
          <div className="round-tabs">
            {ids.map((r) => (
              <button key={r} type="button" aria-pressed={r === active} onClick={() => { setRound(r); setOpen(null); }} className={`round-tab${r === active ? " active" : ""}`}>{roundName(ev, r)}</button>
            ))}
          </div>
          <div className="card2">
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{done ? "Final" : result.started ? "So far" : "Teams"}</span><span style={{ color: GO }}>{dollars(result.pot)} pot</span>
            </div>
            {result.teams.map((t) => {
              const mine = t.players.some((p) => String(p.id) === String(meId));
              const shown = open === t.index && t.thru > 0;
              return (
                <div key={t.index} style={{ borderBottom: "1px solid rgba(201,168,76,0.12)", background: mine ? `${G}12` : "transparent" }}>
                  <button type="button" disabled={!t.thru} aria-expanded={shown} onClick={() => setOpen(shown ? null : t.index)}
                    style={{ display: "flex", alignItems: "center", gap: "10px", width: "100%", minHeight: "58px", padding: "9px 14px", border: "none", background: "transparent", font: "inherit", textAlign: "left", cursor: t.thru ? "pointer" : "default" }}>
                    <span style={{ width: "26px", flexShrink: 0, fontSize: "14px", fontWeight: 700, color: GO }}>{t.place ? `${t.tied ? "T" : ""}${t.place}` : "–"}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: "15px", fontWeight: 600, color: CREAM, lineHeight: 1.3 }}>{t.players.map((p, i) => <span key={p.id} style={{ whiteSpace: "nowrap" }}>{p.name}{i < t.players.length - 1 ? ", " : ""}</span>).reduce((a, b) => [...a, a.length ? " " : null, b], [])}</span>
                      <span style={{ fontSize: "12.5px", color: won.has(t.index) ? G : M, fontWeight: won.has(t.index) ? 700 : 400 }}>
                        {won.has(t.index) ? `Won ${dollars(result.share[t.players[0].id])} each` : !t.thru ? "Not started" : t.complete ? "Finished" : `Thru ${t.thru}`}
                      </span>
                    </span>
                    {t.thru > 0 && <span style={{ fontSize: "20px", fontWeight: 700, color: t.toPar < 0 ? G : CREAM, fontVariantNumeric: "tabular-nums" }}>{toParText(t.toPar)}</span>}
                  </button>
                  {shown && (
                    <div style={{ padding: "0 14px 10px 50px" }} aria-label={`${teamName(t)}, hole by hole`}>
                      {t.holes.map((h) => (
                        <div key={h.hole} style={{ display: "flex", gap: "10px", fontSize: "13px", padding: "3px 0", color: M }}>
                          <span style={{ width: "20px", color: CREAM, fontWeight: 600 }}>{h.hole}</span>
                          <span style={{ flex: 1 }}>{h.counted.map((c) => c.player.name).join(" and ")}</span>
                          <span style={{ fontWeight: 600, color: CREAM, fontVariantNumeric: "tabular-nums" }}>{toParText(h.toPar)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {!result.teams.length && <Empty>The groups for {roundName(ev, active)} aren't set yet.</Empty>}
            <div style={{ padding: "9px 14px", fontSize: "12px", color: M }}>{result.started ? "Tap a team to see whose scores counted. " : ""}Tied teams split the pot.</div>
          </div>
        </>
      )}
    </div>
  );
}

function Empty({ children }) {
  return <div style={{ textAlign: "center", color: M, padding: "30px 14px", fontSize: "14px" }}>{children}</div>;
}
