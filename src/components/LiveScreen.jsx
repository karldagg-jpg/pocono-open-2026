import { useEffect, useMemo, useRef, useState } from "react";
import { liveRound, liveWeekend, positionDelta, rankByNetToPar, weekendMovement } from "../lib/liveBoard";
import { boardRecap, tickerMoments } from "../lib/boardRecap";
import { totalPar } from "../lib/golfLogic";
import MomentsTicker from "./MomentsTicker";
import { coursesFor } from "../lib/courses";
import { fmtIndex } from "../lib/format";
import { loadMe, saveMe } from "../lib/myTrip";

// Broadcast-style board. Deliberately dark and self-contained rather than using
// the app's light theme — it's meant to be readable across a room or one-handed
// in a cart, so it carries its own palette and doesn't inherit page chrome.
const INK = "#fff";
const BOARD = "#0d2317";
const BAR = "#08180f";
const LINE = "rgba(255,255,255,.055)";
const MUTED = "#9fc4ad";
const DIM = "#6d9481";
const GOLDL = "#c6a44e";
const UNDER = "#5fd493";
const OVER = "#f0a0a0";
const HILITE = "rgba(31,122,72,.22)";
// Alternating bands are what make this read as a green board rather than a
// black one — on a flat ground the club green disappears into near-black.
const BAND = "rgba(31,122,72,.10)";

const fmtToPar = (n) => (n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`);
const scoreColor = (n) => (n < 0 ? UNDER : n === 0 ? INK : OVER);

// startView: "today" | "weekend" | "gross" — which board to open on.
export default function LiveScreen({ event, library, weekendId, meId: meIdProp, weekendLabel, startView = "today", onExit = null }) {
  // The same player Home remembers for this weekend. Only asked here when
  // nobody has said yet.
  const players = event.players || [];
  const [pickedMe, setPickedMe] = useState(null);
  const meId = meIdProp ?? loadMe(weekendId, players) ?? pickedMe;
  function pickMe(v) {
    const id = players.find((p) => String(p.id) === String(v))?.id ?? null;
    saveMe(weekendId, id);
    setPickedMe(id);
  }

  // The stored event doc has no name field, so fall back to the index label.
  const title = event.name || weekendLabel || "Leaderboard";
  const courses = useMemo(() => coursesFor(event, library), [event, library]);
  const ev = useMemo(() => ({ ...event, courses }), [event, courses]);

  const roundIds = useMemo(
    () => Object.keys(ev.rounds || {}).sort((a, b) => Number(a) - Number(b)),
    [ev.rounds]
  );

  // Default to the round actually being played, else the last one with scores.
  const liveRoundId = useMemo(() => {
    let last = roundIds[0];
    for (const id of roundIds) {
      const lb = liveRound(ev, id);
      if (!lb) continue;
      if (lb.playersStarted > 0) last = id;
      if (lb.anyInProgress) return id;
    }
    return last;
  }, [ev, roundIds]);

  const [view, setView] = useState(startView);
  const [showWaiting, setShowWaiting] = useState(false);
  const [roundId, setRoundId] = useState(liveRoundId);
  useEffect(() => { setRoundId(liveRoundId); }, [liveRoundId]);

  const round = useMemo(() => liveRound(ev, roundId), [ev, roundId]);
  const weekend = useMemo(() => liveWeekend(ev), [ev]);

  const rows = useMemo(() => {
    if (view === "weekend") return weekend.rows;
    if (!round) return [];
    if (view !== "gross") return round.rows;
    // Gross view: same field, ranked on raw strokes rather than net.
    return rankByNetToPar(round.rows.map((r) => ({ ...r, netToPar: r.toPar })));
  }, [view, round, weekend]);

  // Today and Gross: movement since the previous update of the same board.
  const board = `${view}:${roundId}`;
  const prevRef = useRef({ board, rows: [] });
  const [delta, setDelta] = useState({});
  useEffect(() => {
    setDelta(prevRef.current.board === board ? positionDelta(prevRef.current.rows, rows) : {});
    prevRef.current = { board, rows };
  }, [rows, board]);
  // Weekend: places moved since the last round.
  const moved = useMemo(() => weekendMovement(weekend), [weekend]);
  const recap = useMemo(() => boardRecap(ev, roundId), [ev, roundId]);
  const ticker = useMemo(() => tickerMoments(ev, roundId), [ev, roundId]);

  if (!roundIds.length) {
    return <Empty onExit={onExit}>No rounds set up yet. Add one on the Courses tab.</Empty>;
  }
  const anyLive = round?.anyInProgress;
  const par = round?.course ? totalPar(round.course) : null;
  const scoreOf = (r) => (view === "gross" ? r.toPar : r.netToPar);
  const noCourse = view !== "weekend" && !round;
  // Only people with scores are ranked; the rest fold into one line.
  const ranked = rows.filter((r) => r.started);
  const waiting = rows.filter((r) => !r.started);

  return (
    <div style={{ background: BOARD, color: INK, borderRadius: "14px", overflow: "hidden", maxWidth: "760px", margin: "0 auto" }}>

      <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 14px", background: BAR, borderBottom: "1px solid rgba(255,255,255,.08)" }}>
        {/* The board fills the screen, as in PVGC; this is the way back. */}
        {onExit && (
          <button onClick={onExit}
            style={{ background: "rgba(255,255,255,.12)", border: "none", color: INK, borderRadius: "8px", padding: "6px 10px", fontSize: "13px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
            ‹ Menu
          </button>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 800, letterSpacing: ".12em" }}>
          <span style={{
            width: "8px", height: "8px", borderRadius: "50%",
            background: anyLive ? "#ff5b52" : DIM,
            animation: anyLive ? "poPulse 1.8s infinite" : "none",
          }} />
          {anyLive ? "LIVE" : "BOARD"}
        </div>
        <div style={{ flex: 1, minWidth: 0, fontSize: "12px", lineHeight: 1.35, color: MUTED, textAlign: "right", overflowWrap: "anywhere" }}>
          {title}{view === "weekend" ? " · All rounds" : ` · Round ${roundId}`}
          {view !== "weekend" && round?.course && (
            <><br />{round.course.name} · Par {par}</>
          )}
        </div>
      </div>

      {/* ── Who's looking ── asked only when neither Home nor this board knows. */}
      {meId == null && players.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px", background: "rgba(31,122,72,.22)", borderBottom: `1px solid ${LINE}` }}>
          <label htmlFor="po-me" style={{ fontSize: "14px", fontWeight: 700, color: INK, flex: 1 }}>Which one are you?</label>
          <select id="po-me" value="" onChange={(e) => pickMe(e.target.value)}
            style={{ background: "#fff", color: "#1a1f1a", border: "none", borderRadius: "8px", padding: "7px 10px", fontSize: "14px", fontWeight: 600 }}>
            <option value="">Pick your name</option>
            {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}

      {/* ── Moments ──
          The order is on the table below. This is what people are talking
          about. It glides on its own, like the PVGC board; hold to pause. */}
      <MomentsTicker moments={ticker} labelColor={UNDER}
        background="rgba(31,122,72,.14)" border={`1px solid ${LINE}`}
        colorFor={(m) => (m.kind === "birdie" ? MUTED : m.kind === "eagle" ? UNDER : GOLDL)}
        weightFor={(m) => (m.kind === "birdie" ? 500 : 700)}
        prefix={(m) => (m.kind === "hio" ? "🎯 " : m.kind === "eagle" ? "🦅 " : "")} />

      {/* ── The recap chips ──
          Each is dropped rather than dashed when the round can't answer it. */}
      {recap.anyStarted && view !== "weekend" && (
        <div style={{ display: "flex", gap: "6px", padding: "9px 14px 0" }}>
          {recap.lowNet && (
            <Chip k={recap.lowNet.complete ? "Low round" : "Low so far"}
              v={recap.lowNet.player.name.split(" ")[0]}
              s={fmtToPar(recap.lowNet.netToPar)} />
          )}
          {recap.mostBirdies && (
            <Chip k={recap.mostBirdies.count === 1 ? "Birdie" : "Most birdies"}
              v={recap.mostBirdies.players.map((p) => p.name.split(" ")[0]).join(", ")}
              s={String(recap.mostBirdies.count)} />
          )}
          {recap.margin && (
            /* "by 2" rather than "+2" — next to a name, a signed number reads
               as that player's score, which is the one thing it isn't. */
            <Chip hot={recap.margin.shots <= 1}
              k={recap.margin.shots === 0 ? "Tied up top" : "Leads"}
              v={recap.margin.leader.name.split(" ")[0]}
              s={recap.margin.shots === 0 ? "T" : `by ${recap.margin.shots}`} />
          )}
        </div>
      )}

      <div style={{ display: "flex", padding: "9px 14px 0", gap: "6px" }}>
        {[["today", "Today"], ["weekend", "Weekend"], ["gross", "Gross"]].map(([id, label]) => (
          <button key={id} onClick={() => setView(id)}
            style={{
              flex: 1, textAlign: "center", padding: "7px", borderRadius: "7px", cursor: "pointer",
              border: "none", fontFamily: "inherit", fontSize: "13px", fontWeight: 700, minHeight: "40px",
              background: view === id ? "#1f7a48" : "rgba(255,255,255,.07)",
              color: view === id ? INK : MUTED,
            }}>{label}</button>
        ))}
      </div>

      {roundIds.length > 1 && view !== "weekend" && (
        <div style={{ display: "flex", gap: "6px", padding: "8px 14px 0" }}>
          {roundIds.map((id) => (
            <button key={id} onClick={() => setRoundId(id)}
              style={{
                padding: "8px 14px", borderRadius: "6px", cursor: "pointer", border: "none",
                fontFamily: "inherit", fontSize: "12px", fontWeight: 700,
                background: roundId === id ? "rgba(255,255,255,.16)" : "transparent",
                color: roundId === id ? INK : DIM,
              }}>R{id}</button>
          ))}
        </div>
      )}

      {noCourse && <Quiet>Round {roundId} has no course assigned yet.</Quiet>}
      {!noCourse && !ranked.length && <Quiet>No scores yet.</Quiet>}

      {ranked.length > 0 && view === "weekend" && (
        <WeekendRows rows={ranked} roundIds={weekend.roundIds} moved={moved} meId={meId} />
      )}
      {ranked.length > 0 && view !== "weekend" && (
        <>
          <div style={head}>
            <span style={{ width: "26px" }} />
            <span style={{ flex: 1 }}>Player</span>
            <span style={{ width: "46px", textAlign: "center" }}>Thru</span>
            <span style={{ width: "50px", textAlign: "right" }}>{view === "gross" ? "Gross" : "Net"}</span>
            {/* Movement since the last update: ▲ up the board, ▼ down. */}
            <span style={{ width: "16px", textAlign: "center", letterSpacing: 0 }} title="Movement" aria-label="Movement">±</span>
          </div>
          {ranked.map((r, i) => {
            const d = delta[r.player.id] || 0;
            return (
              <div key={r.player.id} {...mine(r, meId)} style={{ ...rowStyle(r, i, meId), display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ ...place, width: "26px" }}>{placeOf(r)}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={nameStyle}>{r.player.name}</div>
                  <div style={{ fontSize: "12px", fontWeight: 500, color: DIM, marginTop: "3px" }}>Plays off {r.courseHcp}</div>
                </div>
                <div style={{ width: "46px", textAlign: "center", fontSize: "12px", fontWeight: 600, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
                  {r.complete ? "F" : r.thru}
                </div>
                <div style={{ ...score, width: "50px", color: scoreColor(scoreOf(r)) }}>{fmtToPar(scoreOf(r))}</div>
                <Moved d={d} width="16px" />
              </div>
            );
          })}
        </>
      )}

      {/* ── Yet to tee off ── one line, opened by tapping. */}
      {waiting.length > 0 && (
        <>
          <button onClick={() => setShowWaiting((v) => !v)} aria-expanded={showWaiting}
            style={{ display: "flex", alignItems: "center", gap: "6px", width: "100%", minHeight: "46px", padding: "0 14px", border: "none", borderTop: `1px solid ${LINE}`, background: "transparent", color: "#cfe3d6", fontFamily: "inherit", fontSize: "14px", fontWeight: 600, textAlign: "left", cursor: "pointer" }}>
            {waiting.length} not started
            <span aria-hidden="true" style={{ transform: showWaiting ? "rotate(90deg)" : "none" }}>›</span>
          </button>
          {showWaiting && waiting.map((r) => (
            <div key={r.player.id} {...mine(r, meId)} style={{ ...nameStyle, padding: "9px 14px", borderTop: `1px solid ${LINE}`, fontSize: "15px", color: MUTED, background: sameMe(r, meId) ? HILITE : "transparent" }}>
              {r.player.name}
            </div>
          ))}
        </>
      )}

      <div style={{ padding: "10px 14px", background: BAR, fontSize: "12px", lineHeight: 1.5, color: DIM, borderTop: "1px solid rgba(255,255,255,.08)" }}>
        {view === "gross"
          ? "Gross to par over holes played."
          : view === "weekend"
            ? "To par counts every hole played. Net adds up finished rounds. Arrows show places moved since the last round."
            : "Net to par — handicap strokes counted on the holes actually played."}
        {view !== "weekend" && round && ` · ${round.playersStarted} of ${rows.length} started`}
        {meId != null && (
        <div style={{ marginTop: "7px", display: "flex", alignItems: "center", gap: "7px" }}>
          <span>You</span>
          <select value={meId ?? ""} onChange={(e) => pickMe(e.target.value)}
            style={{
              background: "rgba(255,255,255,.07)", color: MUTED, border: `1px solid ${LINE}`,
              borderRadius: "6px", padding: "4px 7px", fontSize: "12px", outline: "none",
            }}>
            <option value="">nobody</option>
            {players.map((p) => (
              <option key={p.id} value={p.id} style={{ color: "#000" }}>{p.name}</option>
            ))}
          </select>
        </div>
        )}
      </div>

      <style>{`@keyframes poPulse{70%{box-shadow:0 0 0 7px rgba(255,91,82,0)}100%{box-shadow:0 0 0 0 rgba(255,91,82,0)}}`}</style>
    </div>
  );
}

const head = { display: "flex", gap: "10px", padding: "12px 14px 6px", fontSize: "10.5px", fontWeight: 700, letterSpacing: ".09em", color: DIM, textTransform: "uppercase" };
const place = { fontSize: "15px", fontWeight: 800, fontVariantNumeric: "tabular-nums", color: GOLDL, whiteSpace: "nowrap" };
const nameStyle = { fontSize: "16px", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const score = { textAlign: "right", fontSize: "19px", fontWeight: 800, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

const sameMe = (r, meId) => meId != null && String(r.player.id) === String(meId);
const mine = (r, meId) => (sameMe(r, meId) ? { "data-you": "true" } : {});
const placeOf = (r) => `${r.tied ? "T" : ""}${r.position}`;
const rowStyle = (r, i, meId) => ({ padding: "9px 14px", borderTop: `1px solid ${LINE}`, background: sameMe(r, meId) ? HILITE : i % 2 ? BAND : "transparent" });

/** The whole weekend: place, net strokes, to par and movement, with every round underneath. */
function WeekendRows({ rows, roundIds, moved, meId }) {
  return (
    <>
      <div style={{ ...head, gap: "8px" }}>
        <span style={{ width: "28px" }} />
        <span style={{ flex: 1 }}>Player</span>
        <span style={{ width: "40px", textAlign: "right" }}>Net</span>
        <span style={{ width: "54px", textAlign: "right", whiteSpace: "nowrap" }}>To par</span>
        <span style={{ width: "28px", textAlign: "right", letterSpacing: 0 }} title="Movement" aria-label="Movement">±</span>
      </div>
      {rows.map((r, i) => {
        const done = r.byRound.filter((x) => x?.complete);
        return (
          <div key={r.player.id} {...mine(r, meId)} style={rowStyle(r, i, meId)}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{ ...place, width: "28px" }}>{placeOf(r)}</div>
              <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", gap: "7px" }}>
                <span style={{ ...nameStyle, minWidth: 0 }}>{r.player.name}</span>
                <span style={{ fontSize: "12px", color: DIM, flexShrink: 0 }} aria-label={`Index ${fmtIndex(r.player.hcpIndex)}`}>{fmtIndex(r.player.hcpIndex)}</span>
              </div>
              <div style={{ width: "40px", textAlign: "right", fontSize: "15px", fontWeight: 600, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
                {done.length ? done.reduce((n, x) => n + x.net, 0) : "–"}
              </div>
              <div style={{ ...score, width: "54px", color: scoreColor(r.netToPar) }}>{fmtToPar(r.netToPar)}</div>
              <Moved d={moved[r.player.id]} count width="28px" />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "3px 14px", margin: "4px 0 0 36px", fontSize: "13px", color: DIM, fontVariantNumeric: "tabular-nums" }}>
              {r.byRound.map((x, k) => (
                <span key={roundIds[k]} style={{ whiteSpace: "nowrap" }}>
                  R{roundIds[k]}{" "}
                  {x ? (
                    <>
                      {x.complete && <b style={{ color: MUTED, fontWeight: 600 }}>{x.net} </b>}
                      <b style={{ color: scoreColor(x.netToPar), fontWeight: 600 }}>{fmtToPar(x.netToPar)}</b>
                      {!x.complete && ` thru ${x.thru}`}
                    </>
                  ) : "–"}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** ▲ ▼ or a dash; nothing at all when there's no earlier place to compare. */
function Moved({ d, count = false, width }) {
  return (
    <div style={{ width, textAlign: count ? "right" : "center", fontSize: "11px", fontWeight: 700, whiteSpace: "nowrap", color: d > 0 ? UNDER : d < 0 ? OVER : "#4a6b57" }}
      aria-label={d == null ? undefined : d > 0 ? `Up ${d}` : d < 0 ? `Down ${-d}` : "No change"}>
      {d == null ? "" : d > 0 ? `▲${count ? d : ""}` : d < 0 ? `▼${count ? -d : ""}` : "–"}
    </div>
  );
}

const Quiet = ({ children }) => <div style={{ padding: "26px 14px", textAlign: "center", fontSize: "14px", color: MUTED }}>{children}</div>;

/** One recap chip: what it measures, who holds it, and the number. */
function Chip({ k, v, s, hot }) {
  return (
    <div style={{
      flex: 1, minWidth: 0, padding: "7px 9px", borderRadius: "8px",
      background: hot ? "rgba(31,122,72,.28)" : "rgba(255,255,255,.055)",
      border: `1px solid ${hot ? "rgba(95,212,147,.35)" : "transparent"}`,
    }}>
      <div style={{ fontSize: "10px", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: DIM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: "5px", marginTop: "2px" }}>
        <span style={{ fontSize: "14px", fontWeight: 700, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v}</span>
        <span style={{ fontSize: "12px", fontWeight: 700, color: UNDER, marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{s}</span>
      </div>
    </div>
  );
}

// The board fills the screen, so even an empty one needs the way back.
function Empty({ children, onExit = null }) {
  return (
    <div style={{ background: BOARD, color: MUTED, borderRadius: "14px", padding: "40px 20px", textAlign: "center", fontSize: "14px", maxWidth: "760px", margin: "0 auto" }}>
      <div>{children}</div>
      {onExit && (
        <button onClick={onExit}
          style={{ marginTop: "16px", background: "rgba(255,255,255,.12)", border: "none", color: INK, borderRadius: "8px", padding: "8px 14px", fontSize: "14px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          ‹ Menu
        </button>
      )}
    </div>
  );
}
