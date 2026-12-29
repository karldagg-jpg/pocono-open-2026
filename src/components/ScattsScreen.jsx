import { useState } from "react";
import { CREAM, G, GO, GOLD, M, FD } from "../constants/theme";
import { roundIds } from "../lib/rounds";
import { coursesFor, roundStarted } from "../lib/courses";
import { withCourses } from "../lib/myTrip";
import { roundScats, count, holeRanges } from "../lib/moneyView";
import { roundFinished } from "../lib/moneyPhase";

export default function ScattsScreen({ event, library, today = new Date() }) {
  const players = event.players || [];
  const ev = withCourses(event, library);
  const ids = roundIds(event);
  // Opens on the round being played, or the last one that was.
  const [activeRound, setActiveRound] = useState(() => [...ids].reverse().find((r) => roundStarted(event, r)) ?? ids[0]);

  const course = coursesFor(event, library)[event.rounds?.[activeRound]?.courseId];
  // Same field, handicaps and pot as the settlement, so the two always agree.
  const result = roundScats(ev, activeRound);
  const done = roundFinished(event, activeRound, { today });

  const inGames = new Set(players.map((p) => p.id));
  const cards = Object.entries(event.rounds?.[activeRound]?.scores || {}).filter(([id]) => inGames.has(Number(id))).map(([, c]) => c || []);
  const played = (h) => cards.some((c) => Number(c[h]) > 0);
  const rows = result ? result.holeResults : [];
  // A row for each hole someone won or tied. The rest fold into a line each.
  const shown = rows.filter((r) => r.winner || r.tied);
  const blank = rows.filter((r) => !r.winner && !r.tied && played(r.hole - 1)).map((r) => r.hole);
  const toCome = rows.filter((r) => !played(r.hole - 1)).map((r) => r.hole);
  const holesWord = (list) => (list.length === 1 ? "Hole" : "Holes");

  return (
    <div style={{ maxWidth: "600px", margin: "0 auto", padding: "22px 14px" }}>
      <div style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM, marginBottom: "4px" }}>
        Scats
      </div>
      <div style={{ color: M, fontSize: "14px", marginBottom: "18px" }}>
        Best score wins the hole. A real birdie or better beats any net birdie. If the best is tied, nobody wins it, even if someone else had a net birdie.
      </div>

      {/* Round tabs */}
      <div className="round-tabs">
        {ids.map((r) => (
          <button key={r} onClick={() => setActiveRound(r)}
            className={`round-tab${activeRound === r ? " active" : ""}`}>
            Round {r}
          </button>
        ))}
      </div>

      {result ? (
        <>
          {/* Summary */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px", marginBottom: "18px" }}>
            <div className="stat-box">
              <div className="val" style={{ color: GO }}>${Math.round(result.totalPot).toLocaleString()}</div>
              <div className="lbl">Pot</div>
            </div>
            <div className="stat-box">
              <div className="val" style={{ color: G }}>{result.totalScatts}</div>
              <div className="lbl">Scats Won</div>
            </div>
            <div className="stat-box">
              <div className="val" style={{ color: GOLD }}>{result.totalScatts ? `$${result.scattValue.toFixed(0)}` : "—"}</div>
              <div className="lbl">Per Scat</div>
            </div>
          </div>

          {/* Player payouts */}
          {Object.keys(result.holeWinners).length > 0 && (
            <div className="card2" style={{ marginBottom: "16px" }}>
              <div className="card-header">{done ? "Payouts" : "If the round ended now"}</div>
              {Object.entries(result.holeWinners)
                .sort((a, b) => b[1] - a[1])
                .map(([pid, scatts]) => {
                  const p = players.find((pl) => pl.id === Number(pid));
                  return (
                    <div key={pid} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px", borderBottom: `1px solid rgba(201,168,76,0.08)` }}>
                      <div style={{ flex: 1, fontSize: "14px", color: CREAM }}>{p?.name || "?"}</div>
                      <div style={{ fontSize: "13px", color: G }}>{count(scatts, "scat")}</div>
                      <div style={{ fontSize: "16px", fontWeight: 700, color: GO }}>${result.paid[pid]}</div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Hole-by-hole results */}
          <div className="card2">
            <div className="card-header">Hole Results</div>
            {shown.map((hr) => {
              const typeLabel = hr.type === 'hio' ? 'HIO' : hr.type === 'eagle' ? 'Eagle' : hr.type === 'birdie' ? 'Birdie' : hr.type === 'net' ? 'Net' : null;
              const typeColor = hr.type === 'hio' ? GOLD : hr.type === 'eagle' ? GO : hr.type === 'birdie' ? G : M;
              return (
                <div key={hr.hole} style={{
                  display: "flex", alignItems: "center", gap: "10px", padding: "8px 14px",
                  borderBottom: `1px solid rgba(201,168,76,0.08)`,
                  background: hr.winner ? G + "0a" : "transparent",
                }}>
                  <div style={{ width: "28px", textAlign: "center", fontSize: "12px", fontWeight: 700, color: GOLD }}>
                    {hr.hole}
                  </div>
                  <div style={{ flex: 1, fontSize: "13px", color: hr.winner ? CREAM : M }}>
                    {hr.winner ? hr.winner.name : "Tied"}
                  </div>
                  {hr.winner && typeLabel && hr.type !== 'net' && (
                    <div style={{ fontSize: "11px", color: typeColor, fontWeight: 700 }}>{typeLabel}</div>
                  )}
                  {hr.winner && hr.type === 'net' && <div style={{ fontSize: "12px", color: G }}>Net {hr.net}</div>}
                  {hr.push && hr.tied && (
                    <div style={{ fontSize: "11px", color: M }}>{hr.tied.map(t => t.name.split(" ")[0]).join(" / ")}</div>
                  )}
                </div>
              );
            })}
            {blank.length > 0 && <Folded>{holesWord(blank)} {holeRanges(blank)}: {done ? "no birdies, gross or net" : "no birdies yet"}</Folded>}
            {toCome.length > 0 && <Folded>{holesWord(toCome)} {holeRanges(toCome)} {done ? "not played" : "still to play"}</Folded>}
            <div style={{ padding: "9px 14px", fontSize: "12px", color: M }}>
              Each scat is worth the pot divided by the holes won.
            </div>
          </div>
        </>
      ) : (
        <div style={{ textAlign: "center", color: M, padding: "40px 0", fontSize: "14px" }}>
          {course ? "Scores not entered yet for this round." : "Course not set up for this round."}
        </div>
      )}
    </div>
  );
}

function Folded({ children }) {
  return <div style={{ padding: "9px 14px", fontSize: "13px", color: M, borderBottom: "1px solid rgba(201,168,76,0.08)" }}>{children}</div>;
}
