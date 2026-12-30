import { useState, useEffect, useRef } from "react";
import { CARD, CARD2, CREAM, G, GO, GOLD, M, R, FD, FB } from "../constants/theme";
import { getEffectiveHcp, strokesOnHole, netHole, totalPar, gamblingPlayers } from "../lib/golfLogic";
import { groupList } from "../lib/pairings";
import { holeState, scattWorth, birdiePoolHole } from "../lib/holeMoney";
import { playersAtRound, lockStatus, driftText, autoLockFields } from "../lib/handicapLock";
import { savePlayerScore, saveRoundCourse } from "../firebase/client";
import { roundIds, roundCount, isFinalRound } from "../lib/rounds";
import { fmtIndex } from "../lib/format";
import { coursesFor, freezeFields, withFrozenCourse } from "../lib/courses";
import { pendingWrites } from "../lib/pendingWrites";
import { firstOpenHole, autoAdvanceAction, holeComplete, holesDone } from "../lib/scoringFlow";
import { applyFields, ctpResultFields, ctpClearFields } from "../lib/fieldPatch";
import { signOffStatus, groupKey, signFields, unsignFields, roundGroups } from "../lib/signOff";
import { scoringAccess, canScoreGroup, myGroupIndex } from "../lib/scoringRights";
import { cardFields, cardUndo, cardUndoFields } from "../lib/cardEntry";
import CardEntry from "./CardEntry";
import { UndoBar } from "./setupUi";
import SyncMarker from "./SyncMarker";
import FieldStrip from "./FieldStrip";
import { holeInfo, withLibraryYards } from "../lib/holeInfo";

const LOST_BALL_SECS = 180;

const holeStep = {
  width: "52px", height: "52px", borderRadius: "12px", border: "1px solid #c8d0c8", background: "#fff",
  fontSize: "30px", lineHeight: 1, color: CREAM, cursor: "pointer", touchAction: "manipulation", fontFamily: FB,
};

// What you'd call the score out loud. Gross against par, so a stroke doesn't
// turn a par into a birdie — the net figure sits beside it for that.
function scoreName(gross, par) {
  if (gross === 1) return "ACE";
  const d = gross - par;
  if (d <= -3) return "Albatross";
  if (d === -2) return "Eagle";
  if (d === -1) return "Birdie";
  if (d === 0) return "Par";
  if (d === 1) return "Bogey";
  if (d === 2) return "Double";
  return `+${d}`;
}

// Module-level AudioContext — created on first user tap so iOS allows it later
let _audioCtx = null;

function unlockAudio() {
  try {
    if (!_audioCtx) {
      _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (_audioCtx.state === "suspended") _audioCtx.resume();
    const buf = _audioCtx.createBuffer(1, 1, 22050);
    const src = _audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(_audioCtx.destination);
    src.start(0);
  } catch(e) {}
}

function playHorn() {
  try {
    const ctx = _audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const honks = [
      { startFreq: 480, endFreq: 320, start: 0.0, dur: 0.25 },
      { startFreq: 420, endFreq: 280, start: 0.3, dur: 0.25 },
      { startFreq: 360, endFreq: 220, start: 0.6, dur: 0.35 },
    ];
    honks.forEach(({ startFreq, endFreq, start, dur }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(startFreq, ctx.currentTime + start);
      osc.frequency.linearRampToValueAtTime(endFreq, ctx.currentTime + start + dur);
      env.gain.setValueAtTime(0, ctx.currentTime + start);
      env.gain.linearRampToValueAtTime(0.6, ctx.currentTime + start + 0.02);
      env.gain.setValueAtTime(0.6, ctx.currentTime + start + dur - 0.05);
      env.gain.linearRampToValueAtTime(0, ctx.currentTime + start + dur);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur + 0.05);
    });
  } catch(e) {}
}

function LostBallTimer({ offer = true }) {
  const [running, setRunning] = useState(false);
  const [secsLeft, setSecsLeft] = useState(LOST_BALL_SECS);
  const [expired, setExpired] = useState(false);
  const intervalRef = useRef(null);

  function start() {
    unlockAudio();
    setSecsLeft(LOST_BALL_SECS);
    setExpired(false);
    setRunning(true);
  }

  function cancel() {
    setRunning(false);
    setExpired(false);
    setSecsLeft(LOST_BALL_SECS);
    clearInterval(intervalRef.current);
  }

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecsLeft(s => {
        if (s <= 1) {
          clearInterval(intervalRef.current);
          setRunning(false);
          setExpired(true);
          playHorn();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [running]);

  const mins = Math.floor(secsLeft / 60);
  const secs = secsLeft % 60;
  const timeStr = `${mins}:${String(secs).padStart(2, "0")}`;
  const urgent = secsLeft <= 30 && running;
  const pct = secsLeft / LOST_BALL_SECS;

  return (
    <>
      {offer && !running && !expired && (
        <button onClick={start}
          title="Start 3-min lost ball timer"
          style={{
            position: "fixed", bottom: "20px", right: "18px", zIndex: 100,
            width: "52px", height: "52px", borderRadius: "50%",
            background: G + "18", border: `2px solid ${G}55`,
            color: G, fontSize: "22px", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 2px 8px rgba(0,0,0,0.12)", touchAction: "manipulation",
          }}>
          ⏱
        </button>
      )}

      {(running || expired) && (
        <div style={{
          position: "fixed", bottom: "0", left: "0", right: "0", zIndex: 100,
          background: expired ? R : urgent ? R + "ee" : "rgba(20,45,20,0.96)",
          borderTop: `3px solid ${expired ? R : urgent ? R : G}`,
          padding: "14px 20px",
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px",
          boxShadow: "0 -4px 16px rgba(0,0,0,0.2)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px", flex: 1 }}>
            <span style={{ fontSize: "26px" }}>{expired ? "🚫" : "⏱"}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "11px", color: expired ? "#fff" : "#b8f0c8", letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600, marginBottom: "2px" }}>
                {expired ? "Time's Up — Lost Ball!" : "Lost Ball Timer"}
              </div>
              {!expired && (
                <>
                  <div style={{ fontFamily: FB, fontSize: "32px", fontWeight: 700, color: urgent ? "#fff" : "#b8f0c8", lineHeight: 1 }}>
                    {timeStr}
                  </div>
                  <div style={{ height: "3px", background: "rgba(255,255,255,0.15)", borderRadius: "2px", marginTop: "4px" }}>
                    <div style={{
                      height: "100%", borderRadius: "2px",
                      background: urgent ? "#fff" : "#b8f0c8",
                      width: `${pct * 100}%`,
                      transition: "width 1s linear",
                    }} />
                  </div>
                </>
              )}
              {expired && (
                <div style={{ fontSize: "14px", color: "#fff", fontWeight: 600 }}>
                  Drop and play a penalty stroke
                </div>
              )}
            </div>
          </div>
          <button onClick={cancel}
            style={{
              padding: "10px 20px", borderRadius: "9px", fontFamily: FB, fontSize: "14px",
              fontWeight: 700, cursor: "pointer", touchAction: "manipulation",
              border: "2px solid rgba(255,255,255,0.4)",
              background: "rgba(255,255,255,0.15)", color: "#fff",
            }}>
            {expired ? "Dismiss" : "Cancel"}
          </button>
        </div>
      )}
    </>
  );
}

// meId: who's holding the phone. They can score the group they're in for the
// round and look at the others (lib/scoringRights.js). null means the phone
// hasn't said yet; onPickMe(id) is called when it does.
// organizer: can score any group.
export default function ScoringScreen({ event, saveEvent, library, onCourse: onCourseProp, setOnCourse: setOnCourseProp, readOnly = false, meId = null, onPickMe = null, organizer = false }) {
  const { players = [], courses: eventCourses = {}, rounds = {}, pairings = {}, games = {} } = event;
  const courses = coursesFor(event, library);
  // Which round and group this phone keeps the card for. Remembered, because
  // the same person scores the same group all weekend and every reload used to
  // drop them back on Group 1, hole 1.
  const remembered = (() => { try { return JSON.parse(localStorage.getItem("pocono:scoring") || "{}"); } catch { return {}; } })();
  const [activeRound, setActiveRound] = useState(() => (roundIds(event).includes(remembered.round) ? remembered.round : roundIds(event)[0]));
  // The phone's own group for the round, unless they've gone to look at another.
  const [pickedGroup, setPickedGroup] = useState(() => (Number.isInteger(remembered.group) ? remembered.group : 0));
  const [ownGroup, setOwnGroup] = useState(true);
  const myGroup = myGroupIndex(event, activeRound, meId);
  const activeGroup = ownGroup && myGroup >= 0 ? myGroup : pickedGroup;
  const [activeHole, setActiveHole] = useState(0); // 0-indexed
  const [showSetup, setShowSetup] = useState(false);       // on course: round/group/holes panel
  const [advancedFrom, setAdvancedFrom] = useState(null);  // hole we just moved on from
  const advance = useRef({ timer: null, hole: null });
  const signRef = useRef(null);
  useEffect(() => {
    try { localStorage.setItem("pocono:scoring", JSON.stringify({ round: activeRound, group: activeGroup })); } catch {}
  }, [activeRound, activeGroup]);
  const [ctpFt, setCtpFt] = useState("");
  const [ctpIn, setCtpIn] = useState("");
  const [showCtpLog, setShowCtpLog] = useState(false);
  // On-course mode: the full scorecard is for the clubhouse. Walking down the
  // fairway you want this hole and nothing else. Remembered per phone, because
  // whoever keeps the card wants it on every time they pick the phone up.
  // The app owns it when it can, because on course the app hides its own
  // header and tabs — the whole screen is the hole you're on.
  const [onCourseLocal, setOnCourseLocal] = useState(() => {
    try { return localStorage.getItem("pocono:onCourse") === "1"; } catch { return false; }
  });
  const onCourse = onCourseProp ?? onCourseLocal;
  function toggleOnCourse() {
    const next = !onCourse;
    if (setOnCourseProp) { setOnCourseProp(next); return; }
    try { localStorage.setItem("pocono:onCourse", next ? "1" : "0"); } catch {}
    setOnCourseLocal(next);
  }

  const round = rounds[activeRound] || {};
  // A weekend copy taken before the library had yards borrows them, for the
  // hole line only — yards never change a score.
  const course = withLibraryYards(courses[round.courseId || activeRound], library?.[round.courseId || activeRound]);
  const scores = round.scores || {};

  const groupsObj = pairings[activeRound] || {};
  const hasGroups = Object.keys(groupsObj).length > 0;
  // However many groups the round actually has — reading 0,1,2 by hand silently
  // dropped the fourth group once the field grew past twelve.
  // Same groups the card sign-off uses — including anyone the pairings left
  // out, who used to have no group button and so couldn't be scored here.
  const groups = roundGroups(event, activeRound);
  // Resolved against the round's handicap lock, so the strokes shown on the tee
  // are the strokes the scats and low net will actually be settled on.
  const groupPlayers = playersAtRound(event, activeRound,
    (groups[activeGroup] || groups[0] || []).map((id) => players.find((p) => String(p.id) === String(id))).filter(Boolean));
  const groupIds = groupPlayers.map((p) => p.id);
  const shownGroup = groups[activeGroup] ? activeGroup : 0;

  // Whose card this is to keep. Every save below checks canScore for itself, so
  // a control that slipped through still couldn't change another group's card.
  const who = { meId, organizer, readOnly };
  const access = scoringAccess(event, activeRound, shownGroup, who);
  const canScore = canScoreGroup(event, activeRound, shownGroup, who);
  function goRound(r) { setActiveRound(r); setOwnGroup(true); closeEntry(); }
  function goGroup(gi) { closeEntry(); setPickedGroup(gi); setOwnGroup(gi === myGroup); }
  function pickMe(value) {
    const p = players.find((x) => String(x.id) === String(value));
    if (!p) return;
    setPickedGroup(shownGroup);   // not in a group: stay on the one they're looking at
    setOwnGroup(true);
    onPickMe(p.id);
  }

  // Open on the first hole this group hasn't finished, not hole 1.
  useEffect(() => {
    setActiveHole(firstOpenHole(groupIds, (rounds[activeRound] || {}).scores || {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRound, activeGroup, groups.length]);

  // ── Moving on ─────────────────────────────────────────────────────────────
  // On course, finishing a hole moves to the next one after a moment. Another
  // tap on that hole restarts the wait (bogey, then double), clearing a score
  // cancels it, and fixing a finished hole later never jumps away from you.
  function cancelAdvance() {
    if (advance.current.timer) clearTimeout(advance.current.timer);
    advance.current = { timer: null, hole: null };
  }
  useEffect(() => cancelAdvance, []);
  useEffect(() => {
    if (advancedFrom == null) return;
    const id = setTimeout(() => setAdvancedFrom(null), 6000);
    return () => clearTimeout(id);
  }, [advancedFrom]);
  function goHole(h) {
    cancelAdvance();
    setAdvancedFrom(null);
    setActiveHole(Math.max(0, Math.min(17, h)));
  }
  const hcpLock = lockStatus(event, activeRound);

  async function setScore(pid, holeIdx, val) {
    // Another group's card, or an archived weekend's: the scores are theirs.
    if (!canScore || !groupIds.includes(pid)) return;
    const v = parseInt(val);
    const playerScores = [...(scores[pid] || Array(18).fill(0))];
    playerScores[holeIdx] = isNaN(v) || v < 0 ? 0 : v;

    // The round's first score is when the weekend takes its own copy of the
    // course, so a library edit later can't re-score a round already played.
    const freeze = freezeFields(event, library, activeRound);
    const updated = withFrozenCourse({
      ...event,
      rounds: {
        ...rounds,
        [activeRound]: {
          ...round,
          courseId: round.courseId || activeRound,
          scores: { ...scores, [pid]: playerScores },
        },
      },
    }, library, activeRound);
    saveEvent(updated, true);

    if (onCourse) {
      const after = { ...scores, [pid]: playerScores };
      const waiting = advance.current.timer != null && advance.current.hole === holeIdx;
      const action = autoAdvanceAction(groupIds, scores, after, holeIdx, waiting);
      if (action === "cancel") cancelAdvance();
      if (action === "schedule" && holeIdx === activeHole) {
        cancelAdvance();
        advance.current = {
          hole: holeIdx,
          timer: setTimeout(() => {
            advance.current = { timer: null, hole: null };
            setActiveHole(holeIdx + 1);
            setAdvancedFrom(holeIdx);
          }, 1500),
        };
      }
    }

    try {
      await pendingWrites.track(savePlayerScore(activeRound, pid, playerScores, round.courseId || activeRound, freeze), "score");
    } catch (e) {
      console.warn("Score save queued offline:", e.message);
    }
  }

  function stepScore(pid, holeIdx, delta) {
    const current = (scores[pid] || [])[holeIdx] || 0;
    const par = course?.par?.[holeIdx] || 4;
    const next = current === 0 ? par + delta : current + delta;
    if (next < 1) return;
    if (next > 15) return;
    setScore(pid, holeIdx, next);
  }

  // CTP helpers
  const ctpHoles = games?.ctp?.holes?.[activeRound] || [];
  const isCTPHole = ctpHoles.includes(activeHole);
  const ctpWinnerId = games?.ctp?.results?.[activeRound]?.[activeHole] ?? null;
  const ctpWinner = ctpWinnerId != null ? players.find(p => p.id === ctpWinnerId) : null;
  const ctpSavedDist = games?.ctp?.distances?.[activeRound]?.[activeHole] ?? "";

  useEffect(() => {
    const m = ctpSavedDist.match(/^(\d+)'(\d+)"$/);
    if (m) { setCtpFt(m[1]); setCtpIn(m[2]); }
    else { setCtpFt(""); setCtpIn(""); }
  }, [activeHole, activeRound]);

  function ctpDistStr() {
    if (!ctpFt && !ctpIn) return "";
    return `${ctpFt || 0}'${String(ctpIn || 0).padStart(2, "0")}"`;
  }

  const ctpLog = games?.ctp?.log?.[activeRound]?.[activeHole] || [];

  function saveCTP(winnerId, distance) {
    if (!canScore) return;
    const ctp = games?.ctp || {};
    const player = players.find(p => p.id === winnerId);
    const logEntry = { name: player?.name || "?", distance, ts: Date.now() };
    // This hole only. Every group records its own par 3s at the same time,
    // and writing the whole games block let one wipe out another's.
    const f = ctpResultFields(activeRound, activeHole, {
      winnerId, distance, log: [...(ctp.log?.[activeRound]?.[activeHole] || []), logEntry],
    });
    saveEvent(applyFields(event, f), f);
  }

  function clearCTP() {
    if (!canScore) return;
    const f = ctpClearFields(activeRound, activeHole);
    saveEvent(applyFields(event, f), f);
    setCtpFt(""); setCtpIn(""); setShowCtpLog(false);
  }

  async function setRoundCourseHandler(cId) {
    if (!canScore) return;
    saveEvent({
      ...event,
      rounds: { ...rounds, [activeRound]: { ...round, courseId: cId } },
    }, true);
    try {
      await pendingWrites.track(saveRoundCourse(activeRound, cId), "change");
    } catch (e) {
      console.warn("Course save queued offline:", e.message);
    }
  }

  function scoreClass(gross, par, chcp, si) {
    if (!gross) return "score-empty";
    const net = netHole(gross, chcp, si);
    const diff = net - par;
    if (diff <= -2) return "score-eagle";
    if (diff === -1) return "score-birdie";
    if (diff === 0) return "score-par";
    if (diff === 1) return "score-bogey";
    return "score-double";
  }

  const useIndex = games?.useIndexHcp !== false;

  function playerTotals(pid) {
    const ps = scores[pid] || [];
    const chcp = getEffectiveHcp(players.find((p) => p.id === pid), course, useIndex);
    let grossF = 0, netF = 0, grossB = 0, netB = 0;
    let countF = 0, countB = 0;
    for (let h = 0; h < 18; h++) {
      if (!ps[h]) continue;
      const net = netHole(ps[h], chcp, course.si[h]);
      if (h < 9) { grossF += ps[h]; netF += net; countF++; }
      else { grossB += ps[h]; netB += net; countB++; }
    }
    return {
      grossF, netF, grossB, netB, countF, countB,
      grossTotal: grossF + grossB,
      netTotal: netF + netB,
      countTotal: countF + countB,
    };
  }

  // Hole navigation: two rows of 9
  const holeNav = (start, end) => (
    <div style={{ display: "flex", gap: "4px" }}>
      {Array.from({ length: end - start }, (_, i) => {
        const h = start + i;
        const isActive = h === activeHole;
        const hasScore = groupPlayers.some(p => (scores[p.id] || [])[h]);
        return (
          <button
            key={h}
            onClick={() => goHole(h)}
            style={{
              flex: 1, padding: "7px 2px", borderRadius: "7px",
              fontFamily: FB, fontSize: "13px", fontWeight: isActive ? 700 : 500,
              cursor: "pointer", border: "none", touchAction: "manipulation",
              background: isActive ? G : hasScore ? G + "18" : CARD2,
              color: isActive ? "#fff" : hasScore ? G : M,
              boxShadow: isActive ? `0 0 0 2px ${G}44` : "none",
              transition: "background 0.15s",
            }}>
            {h + 1}
          </button>
        );
      })}
    </div>
  );

  const par = course?.par?.[activeHole] || 4;
  const si = course?.si?.[activeHole] || (activeHole + 1);
  const info = holeInfo(course, activeHole);
  // Archived: the scores show, but the buttons don't take taps.
  const lockedStyle = readOnly ? { pointerEvents: "none", opacity: 0.6 } : {};
  // A whole card typed in at once, with Undo. The course copy that goes with a
  // round's first score isn't undone: another group may be relying on it by then.
  const [entering, setEntering] = useState(false);
  const [entry, setEntry] = useState({ last: null, message: "" });
  function saveCards(edits) {
    if (!canScore) return false;
    const cards = cardFields(event, activeRound, edits, groupIds);
    const ids = Object.keys(cards);
    if (!ids.length) return false;
    const f = { ...cards, ...freezeFields(event, library, activeRound), ...(round.courseId ? {} : { [`rounds.${activeRound}.courseId`]: activeRound }) };
    const one = groupPlayers.find((p) => ids[0] === `rounds.${activeRound}.scores.${p.id}`);
    setEntry({ last: cardUndo(event, cards, ids.length === 1 && one ? `${one.name}’s card saved` : `${ids.length} cards saved`), message: "" });
    cancelAdvance();
    saveEvent(applyFields(event, f), f);
    return true;
  }
  function undoCards() {
    if (!canScore || !entry.last) return;
    const f = cardUndoFields(event, entry.last);
    setEntry({ last: null, message: f ? "Put back as it was" : "A score has changed since, so it was left alone." });
    if (f) saveEvent(applyFields(event, f), f);
  }
  const closeEntry = () => setEntry({ last: null, message: "" });

  // Two groups can sign at the same moment, or one while offline, and neither
  // sees the other's signature in time. Whoever sees the full set locks it.
  useEffect(() => {
    if (access !== "mine") return;
    const f = autoLockFields(event, library, activeRound);
    if (Object.keys(f).length) saveEvent(applyFields(event, f), f);
  }, [event, library, activeRound, access, saveEvent]);

  // Someone else's card: the scores stay easy to read, only the buttons fade.
  const offStyle = canScore ? {} : { opacity: 0.3, cursor: "default" };
  const accessNote = (
    <AccessNote access={access} players={players} onPickMe={onPickMe && pickMe}
      onMyGroup={myGroup >= 0 && myGroup !== shownGroup ? () => goGroup(myGroup) : null} />
  );

  // This group's card, on weekends that ask for a signature.
  const card = event.requireSignOff ? signOffStatus(event, activeRound).find((g) => g.key === groupKey(groupIds)) : null;
  const toSign = !!card?.complete && !card.signed && canScore;
  const signJump = (
    <button onClick={() => signRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" })}
      style={{ width: "100%", height: "54px", borderRadius: "12px", border: "none", background: G, color: "#fff", fontFamily: FB, fontSize: "17px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>
      Check and sign the card ↓
    </button>
  );

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "22px 14px", paddingBottom: "90px" }}>
      {readOnly && <ArchivedNote />}
      {entering && canScore && course && groupPlayers.length > 0 && (
        <CardEntry title={`Round ${activeRound}${groups.length > 1 ? ` · Group ${shownGroup + 1}` : ""}`} players={groupPlayers}
          scores={scores} par={course.par} meId={meId} onSave={saveCards} onClose={() => setEntering(false)} />
      )}
      {canScore && !entering && <UndoBar saver={{ ...entry, undo: undoCards, clear: closeEntry }} />}
      {/* On course, everything chosen once a morning — round, group, the hole
          grid, the lock — folds into one line, so the four players are on
          screen as soon as you look at the phone. */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: onCourse ? "10px" : "4px" }}>
        {onCourse ? (
          <button onClick={() => setShowSetup((v) => !v)} aria-expanded={showSetup}
            style={{
              display: "flex", alignItems: "center", gap: "6px", minWidth: 0,
              padding: "8px 12px", borderRadius: "999px", border: "1px solid #c8d0c8", background: CARD,
              fontFamily: FB, fontSize: "14px", fontWeight: 700, color: CREAM, cursor: "pointer", touchAction: "manipulation",
            }}>
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              R{activeRound} · {groups.length > 1 ? `Group ${shownGroup + 1}` : "Everyone"} · {holesDone(groupIds, scores)}/18
            </span>
            <span aria-hidden style={{ color: M, fontSize: "11px" }}>{showSetup ? "▲" : "▼"}</span>
          </button>
        ) : (
        <div style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM }}>
          Scoring
        </div>
        )}
        {onCourse && <span style={{ marginLeft: "auto" }}><SyncMarker /></span>}
        <button onClick={toggleOnCourse}
          style={{
            marginLeft: onCourse ? 0 : "auto", padding: onCourse ? "8px 14px" : "6px 12px", borderRadius: "999px", cursor: "pointer",
            fontFamily: FB, fontSize: onCourse ? "14px" : "12px", fontWeight: 700, touchAction: "manipulation",
            border: `1px solid ${onCourse ? "#c8d0c8" : "#c8d0c8"}`,
            background: onCourse ? CARD : "transparent",
            color: onCourse ? CREAM : M,
          }}>
          {onCourse ? "Exit" : "On course"}
        </button>
      </div>

      {/* Round tabs */}
      {(!onCourse || showSetup) && (
      <div className="round-tabs">
        {roundIds(event).map((r) => (
          <button key={r}
            onClick={() => goRound(r)}
            className={`round-tab${activeRound === r ? " active" : ""}`}>
            Round {r}
          </button>
        ))}
      </div>
      )}

      {/* Course selector */}
      {!round.courseId && (
        <div style={{ background: CARD, border: `1px solid ${GO}44`, borderRadius: "10px", padding: "12px 14px", marginBottom: "14px" }}>
          <div style={{ fontSize: "12px", color: GO, marginBottom: "8px" }}>Select course for Round {activeRound}:</div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {Object.entries(courses).map(([cId, c]) => (
              <button key={cId} onClick={() => setRoundCourseHandler(cId)} disabled={!canScore} className="btn" style={{ padding: "7px 14px", ...offStyle }}>
                {c.name || `Course ${cId}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {course ? (
        <>
          {(!onCourse || showSetup) && (<>
          {/* Course info */}
          <div style={{ fontSize: "12px", color: M, marginBottom: "12px" }}>
            {course.name} · Par {totalPar(course)} · Slope {course.slope} · Rating {course.rating}
          </div>

          {/* Locked when the last card is signed; changed from Setup (lib/handicapLock.js). */}
          {hcpLock.locked && (
            <div style={{ fontSize: "12px", color: M, marginBottom: "14px", lineHeight: 1.45 }}>
              <strong style={{ color: G }}>Handicaps locked</strong>
              {hcpLock.drifted.length > 0 && ` · ${driftText(hcpLock)}`}
            </div>
          )}

          {/* Group selector */}
          {groups.length > 1 && (
            <div style={{ display: "flex", gap: "6px", marginBottom: "14px" }}>
              {groups.map((g, gi) => (
                <button key={gi}
                  onClick={() => goGroup(gi)}
                  className={`round-tab${shownGroup === gi ? " active" : ""}`}>
                  Group {gi + 1}
                </button>
              ))}
            </div>
          )}

          </>)}

          {accessNote}

          {(!onCourse || showSetup) && (<>
          {/* Hole navigation */}
          <div style={{ background: CARD, border: `1px solid #d0d8d0`, borderRadius: "12px", padding: "10px 12px", marginBottom: "14px" }}>
            <div style={{ fontSize: "10px", color: M, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600, marginBottom: "6px" }}>
              OUT &nbsp;·&nbsp; Par {course.par.slice(0, 9).reduce((a, b) => a + b, 0)}
            </div>
            {holeNav(0, 9)}
            <div style={{ fontSize: "10px", color: M, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600, margin: "8px 0 6px" }}>
              IN &nbsp;·&nbsp; Par {course.par.slice(9).reduce((a, b) => a + b, 0)}
            </div>
            {holeNav(9, 18)}
            <div style={{ marginTop: "8px", fontSize: "11px", color: M, textAlign: "center" }}>
              {info.text} · SI {si}
            </div>
          </div>
          </>)}

          {/* On course: the hole you're on, big, with a step either side. */}
          {onCourse && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
              <button onClick={() => goHole(activeHole - 1)} disabled={activeHole === 0} aria-label="Previous hole"
                style={{ ...holeStep, opacity: activeHole === 0 ? 0.35 : 1 }}>‹</button>
              <div style={{ flex: 1, textAlign: "center" }}>
                <div style={{ fontSize: "30px", fontWeight: 800, color: CREAM, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>Hole {activeHole + 1}</div>
                {/* One line, never two: at 360px this column is ~230px wide. */}
                <div style={{ fontSize: "14px", color: M, fontWeight: 600, marginTop: "2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{info.short}</div>
              </div>
              <button onClick={() => goHole(activeHole + 1)} disabled={activeHole === 17} aria-label="Next hole"
                style={{ ...holeStep, opacity: activeHole === 17 ? 0.35 : 1 }}>›</button>
            </div>
          )}
          {onCourse && advancedFrom != null && (
            <div role="status" style={{ fontSize: "13px", color: M, textAlign: "center", marginBottom: "10px" }}>
              Hole {advancedFrom + 1} done.{" "}
              <button onClick={() => goHole(advancedFrom)}
                style={{ border: "none", background: "transparent", padding: 0, color: G, fontFamily: FB, fontSize: "13px", fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>
                Back to hole {advancedFrom + 1}
              </button>
            </div>
          )}

          {/* CTP card — only on configured par-3 CTP holes */}
          {isCTPHole && (
            <div style={{ background: CARD, border: `2px solid ${GOLD}66`, borderRadius: "14px", padding: "14px", marginBottom: "16px" }}>
              {/* Header row */}
              <div style={{ display: "flex", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "16px", marginRight: "8px" }}>🎯</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: CREAM }}>CTP — Hole {activeHole + 1}</div>
                  {ctpWinner
                    ? <div style={{ fontSize: "12px", color: G, fontWeight: 600 }}>{ctpWinner.name}{ctpSavedDist ? ` · ${ctpSavedDist}` : ""}</div>
                    : <div style={{ fontSize: "11px", color: M }}>{canScore ? "Enter distance then tap player" : "No one yet"}</div>
                  }
                </div>
                <div style={{ display: "flex", gap: "6px" }}>
                  {ctpLog.length > 0 && (
                    <button onClick={() => setShowCtpLog(v => !v)} style={{ padding: "4px 10px", borderRadius: "6px", border: `1px solid #c8d0c8`, background: "transparent", color: M, fontSize: "11px", cursor: "pointer" }}>
                      Log ({ctpLog.length}) {showCtpLog ? "▲" : "▼"}
                    </button>
                  )}
                  {canScore && (ctpWinnerId != null || ctpLog.length > 0) && (
                    <button onClick={clearCTP} style={{ padding: "4px 10px", borderRadius: "6px", border: `1px solid ${R}44`, background: "transparent", color: R, fontSize: "11px", cursor: "pointer" }}>
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {canScore && (<>
              {/* Feet + inches inputs */}
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "12px" }}>
                <span style={{ fontSize: "12px", color: M }}>Dist</span>
                <input
                  type="number" min="0" max="99" value={ctpFt}
                  onChange={e => setCtpFt(e.target.value)}
                  placeholder="0"
                  style={{ width: "60px", padding: "7px 8px", borderRadius: "8px", border: "1px solid #c8d0c8", background: "#fff", color: CREAM, fontSize: "15px", fontWeight: 700, outline: "none", textAlign: "center" }}
                />
                <span style={{ fontSize: "12px", color: M }}>ft</span>
                <input
                  type="number" min="0" max="11" value={ctpIn}
                  onChange={e => setCtpIn(e.target.value)}
                  placeholder="0"
                  style={{ width: "60px", padding: "7px 8px", borderRadius: "8px", border: "1px solid #c8d0c8", background: "#fff", color: CREAM, fontSize: "15px", fontWeight: 700, outline: "none", textAlign: "center" }}
                />
                <span style={{ fontSize: "12px", color: M }}>in</span>
              </div>

              {/* Player grid — entire field, grey out non-leaders once set */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: "6px" }}>
                {players.map(p => {
                  const isLeader = p.id === ctpWinnerId;
                  const dimmed = ctpWinnerId != null && !isLeader;
                  return (
                    <button
                      key={p.id}
                      onClick={() => saveCTP(p.id, ctpDistStr())}
                      style={{
                        padding: "10px 8px",
                        borderRadius: "9px",
                        border: `2px solid ${isLeader ? G : "#c8d0c8"}`,
                        background: isLeader ? G + "18" : "#fff",
                        color: isLeader ? G : dimmed ? "#aab0aa" : CREAM,
                        fontSize: "13px",
                        fontWeight: isLeader ? 700 : 500,
                        cursor: "pointer",
                        textAlign: "center",
                        touchAction: "manipulation",
                        opacity: dimmed ? 0.5 : 1,
                        transition: "opacity 0.2s",
                      }}>
                      {isLeader ? `✓ ${p.name.split(" ")[0]}` : p.name.split(" ")[0]}
                    </button>
                  );
                })}
              </div>

              </>)}

              {/* Collapsible measurement log */}
              {showCtpLog && ctpLog.length > 0 && (
                <div style={{ marginTop: "12px", borderTop: "1px solid #e8ede8", paddingTop: "10px" }}>
                  {ctpLog.map((entry, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", padding: "3px 0", borderBottom: "1px solid #f0f4f0" }}>
                      <span style={{ color: entry.name === ctpWinner?.name ? G : CREAM, fontWeight: entry.name === ctpWinner?.name ? 700 : 400 }}>
                        {entry.name === ctpWinner?.name ? "✓ " : ""}{entry.name}
                      </span>
                      <span style={{ color: M }}>{entry.distance || "—"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── What's on this hole ──
              The scorecard says what happened. This says what's at stake right
              now: who's leading the hole, whether it's heading for a push, and
              what a scat is currently worth. */}
          {onCourse && course && (() => {
            const hs = holeState(groupPlayers, course, scores, activeHole, useIndex);
            const bp = birdiePoolHole(groupPlayers, course, scores, activeHole);
            const dayPot = games?.scatts?.potByRound?.[activeRound];
            const scattPot = dayPot != null ? Number(dayPot) : (games?.scatts?.pot ? games.scatts.pot / roundCount(event) : 0);
            const worth = scattPot
              ? scattWorth(scores, course, playersAtRound(event, activeRound, gamblingPlayers(event)), scattPot, useIndex)
              : null;

            const lead = hs.leaders.length === 1 ? hs.leaders[0] : null;
            const first = (r) => r.player.name.split(" ")[0];
            // "Leads" and "wins it" are different claims, and so are "heading
            // for a push" and "pushed" — the difference is whether every card
            // is in, which is exactly what someone standing on the green needs.
            const headline = lead
              ? `${first(lead)} ${hs.settled ? "wins it" : "leads"}`
              : hs.posted === 0 ? "Nobody in yet"
              : hs.leaders.length > 1
                ? `${hs.settled ? "Pushed" : "Tied"} — ${hs.leaders.map(first).join(" & ")}`
                : hs.settled ? "Pushed — nobody wins it" : "Heading for a push";
            const tone = lead && hs.settled ? G : lead ? GO : M;

            return (
              <div style={{ background: CARD, border: `1px solid ${tone}55`, borderRadius: "12px", padding: "12px 14px", marginBottom: "12px" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "11px", letterSpacing: ".08em", textTransform: "uppercase", color: M, fontWeight: 600 }}>
                    This hole
                  </span>
                  <span style={{ marginLeft: "auto", fontSize: "15px", fontWeight: 700, color: tone }}>{headline}</span>
                </div>

                {worth && (
                  <div style={{ fontSize: "12px", color: M, marginTop: "6px", lineHeight: 1.5 }}>
                    {worth.scatts > 0
                      ? <>Scats are worth <strong style={{ color: GO }}>${Math.round(worth.valueNow)}</strong> each
                          if the round ended now — {worth.scatts} won, {worth.pushes} pushed.
                          One more and they drop to ${Math.round(worth.valueIfOneMoreScatt)}.</>
                      : <>No scats won yet — all ${scattPot} is still out there.</>}
                  </div>
                )}

                {bp.events.length > 0 && (
                  <div style={{ fontSize: "12px", color: GO, marginTop: "5px" }}>
                    {bp.events.map((e, i) => (
                      <span key={i}>{i > 0 ? " · " : ""}{e.player.name.split(" ")[0]} {e.type} — collects ${e.collects}</span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ── Compact entry rows (on course) ──
              The card grid gives each player ~160px of height, so a foursome
              runs off the screen and you scroll to enter a score. These are one
              row each — the whole group and the hole strip fit in a glance,
              which is the layout PVGC settled on for the same reason. */}
          {onCourse && (
            <div style={{ marginBottom: "16px", ...lockedStyle }} aria-disabled={!canScore || undefined}>
              {groupPlayers.map((p) => {
                const chcp = getEffectiveHcp(p, course, useIndex);
                const strokes = strokesOnHole(chcp, si);
                const gross = (scores[p.id] || [])[activeHole] || 0;
                const net = gross ? netHole(gross, chcp, si) : null;
                const vsPar = net !== null ? net - par : null;
                const netColor = vsPar === null ? M : vsPar < 0 ? R : vsPar === 0 ? G : CREAM;

                return (
                  <div key={p.id} style={{
                    display: "flex", alignItems: "center", gap: "8px",
                    background: CARD, border: "1px solid #d0d8d0", borderRadius: "10px",
                    padding: "6px 8px 6px 11px", marginBottom: "7px",
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: "17px", fontWeight: 700, color: CREAM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {p.name}
                      </div>
                      <div style={{ fontSize: "12.5px", color: strokes > 0 ? G : M, marginTop: "1px", fontWeight: strokes > 0 ? 700 : 500 }}>
                        {strokes > 0 ? `${"•".repeat(strokes)} ${strokes} stroke${strokes > 1 ? "s" : ""} here` : `plays off ${chcp} · no shot`}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                      <button onClick={() => stepScore(p.id, activeHole, -1)} disabled={!canScore}
                        style={{
                          width: "44px", height: "52px", borderRadius: "9px 0 0 9px",
                          border: "1px solid #c8d0c8", borderRight: "none", background: "rgba(26,61,36,0.06)",
                          color: CREAM, fontSize: "21px", cursor: "pointer", touchAction: "manipulation", ...offStyle,
                        }}>−</button>
                      <div onClick={() => !gross && setScore(p.id, activeHole, par)}
                        style={{
                          width: "54px", height: "52px",
                          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                          border: gross || !canScore ? "1px solid #c8d0c8" : `2px dashed ${G}88`,
                          background: gross || !canScore ? "rgba(26,61,36,0.06)" : `${G}15`,
                          cursor: gross || !canScore ? "default" : "pointer", touchAction: "manipulation",
                        }}>
                        <span style={{ fontSize: gross ? "22px" : "13px", fontWeight: 800, lineHeight: 1, color: gross ? CREAM : canScore ? G : M }}>
                          {gross || (canScore ? "PAR" : "–")}
                        </span>
                        {(gross > 0 || canScore) && <span style={{ fontSize: "10.5px", lineHeight: 1, marginTop: "3px", color: gross ? M : G, fontWeight: 600 }}>
                          {gross ? scoreName(gross, par) : `tap = ${par}`}
                        </span>}
                      </div>
                      <button onClick={() => stepScore(p.id, activeHole, +1)} disabled={!canScore}
                        style={{
                          width: "44px", height: "52px", borderRadius: "0 9px 9px 0",
                          border: "1px solid #c8d0c8", borderLeft: "none", background: "rgba(26,61,36,0.06)",
                          color: CREAM, fontSize: "21px", cursor: "pointer", touchAction: "manipulation", ...offStyle,
                        }}>+</button>
                    </div>

                    <div style={{ width: "36px", textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontSize: "21px", fontWeight: 800, lineHeight: 1, color: gross ? netColor : M }}>
                        {gross ? net : "–"}
                      </div>
                      <div style={{ fontSize: "10.5px", color: M, marginTop: "3px", fontWeight: 600 }}>net</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Next hole, where the thumb already is. Filled once everyone's in. */}
          {onCourse && (() => {
            const done = holeComplete(groupIds, scores, activeHole);
            const last = activeHole >= 17;
            if (last && toSign) return <div style={{ marginBottom: "16px" }}>{signJump}</div>;
            return (
              <button onClick={() => goHole(activeHole + 1)} disabled={last}
                style={{
                  width: "100%", height: "54px", borderRadius: "12px", marginBottom: "16px",
                  border: done && !last ? "none" : "1px solid #c8d0c8",
                  background: done && !last ? G : "#fff", color: done && !last ? "#fff" : last ? M : CREAM,
                  fontFamily: FB, fontSize: "17px", fontWeight: 700, cursor: last ? "default" : "pointer", touchAction: "manipulation",
                }}>
                {last ? (holesDone(groupIds, scores) === 18 ? "Round complete" : "Last hole") : `Next: hole ${activeHole + 2} →`}
              </button>
            );
          })()}

          {/* Where everyone stands. Not on an archived weekend — nothing's in play. */}
          {onCourse && !readOnly && (
            <FieldStrip event={event} library={library} roundId={activeRound} groupIds={groupIds} meId={meId}
              onPickMe={onPickMe && pickMe} ask={access !== "who" || !onPickMe} />
          )}

          {canScore && groupPlayers.length > 0 && (
            <button onClick={() => { closeEntry(); setEntering(true); }}
              style={{ width: "100%", minHeight: "44px", marginBottom: "16px", borderRadius: "12px", border: "1px solid #c8d0c8", background: "transparent", color: G, fontFamily: FB, fontSize: "15px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>
              Enter a full card
            </button>
          )}

          {/* In the clubhouse, the way down to the signing box. */}
          {!onCourse && toSign && <div style={{ marginBottom: "16px" }}>{signJump}</div>}

          {/* Player stepper cards — the roomier clubhouse layout */}
          {!onCourse && (
          <div aria-disabled={!canScore || undefined} style={{
            display: "grid",
            gridTemplateColumns: groupPlayers.length <= 2 ? "1fr 1fr" : "repeat(auto-fill, minmax(180px, 1fr))",
            gap: "10px",
            marginBottom: "16px",
            ...lockedStyle,
          }}>
            {groupPlayers.map((p) => {
              const chcp = getEffectiveHcp(p, course, useIndex);
              const strokes = strokesOnHole(chcp, si);
              const gross = (scores[p.id] || [])[activeHole] || 0;
              const net = gross ? netHole(gross, chcp, si) : null;
              const vsPar = net !== null ? net - par : null;

              const netColor = vsPar === null ? M : vsPar < 0 ? R : vsPar === 0 ? G : CREAM;

              const feat = !gross ? null : gross === 1 ? { text: "HOLE IN ONE", color: GOLD }
                : gross <= par - 2 ? { text: "EAGLE", color: GO } : gross === par - 1 ? { text: "BIRDIE", color: G } : null;

              return (
                <div key={p.id} style={{
                  background: CARD, border: `1px solid #d0d8d0`,
                  borderRadius: "12px", padding: "14px 12px",
                  display: "flex", flexDirection: "column", gap: "8px",
                }}>
                  {/* Player header */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <div style={{ fontSize: "14px", fontWeight: 700, color: CREAM }}>{p.name}</div>
                      <div style={{ fontSize: "11px", color: M, marginTop: "1px" }}>
                        {useIndex ? `Idx ${fmtIndex(p.hcpIndex)} → ${chcp}` : `HCP ${chcp}`}{strokes > 0 ? ` · +${strokes}` : ""}
                      </div>
                    </div>
                    {/* Net score badge */}
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: "10px", color: M, marginBottom: "2px" }}>NET</div>
                      <div style={{ fontSize: "22px", fontWeight: 700, color: netColor, lineHeight: 1 }}>
                        {net !== null ? net : "—"}
                      </div>
                      <div style={{ fontSize: "10px", color: netColor, fontWeight: 600, height: "14px" }}>
                        {vsPar === null ? "" : vsPar === 0 ? "E" : vsPar > 0 ? `+${vsPar}` : vsPar}
                      </div>
                    </div>
                  </div>

                  {/* Gross stepper */}
                  <div>
                    {/* The birdie sits on this line, so every score box lines up. */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: "20px", marginBottom: "4px" }}>
                      <span style={{ fontSize: "10px", color: M, letterSpacing: "0.06em" }}>GROSS</span>
                      {feat && <span style={{ fontSize: "11px", fontWeight: 700, lineHeight: "20px", color: feat.color, background: feat.color + "18", borderRadius: "6px", padding: "0 8px" }}>{feat.text}</span>}
                    </div>
                    <div className="stepper" style={{ width: "100%", overflow: !gross ? "visible" : "hidden" }}>
                      <button
                        onClick={() => stepScore(p.id, activeHole, -1)} disabled={!canScore}
                        style={{ ...offStyle, touchAction: "manipulation", borderRadius: !gross ? "8px 0 0 8px" : undefined }}>
                        −
                      </button>
                      <div
                        onClick={() => !gross && setScore(p.id, activeHole, par)}
                        style={{
                          flex: 1, height: "52px",
                          display: "flex", flexDirection: "column",
                          alignItems: "center", justifyContent: "center", gap: "3px",
                          cursor: !gross && canScore ? "pointer" : "default",
                          touchAction: "manipulation",
                          background: !gross && canScore ? `${G}15` : "transparent",
                          ...(gross ? {} : {
                            border: `2px dashed ${G}88`,
                            borderRadius: "4px",
                            margin: "0",
                            height: "52px",
                          }),
                        }}>
                        {!gross && !canScore ? (
                          <span style={{ fontSize: "20px", fontWeight: 700, color: M }}>–</span>
                        ) : !gross ? (
                          <>
                            <span style={{ fontSize: "13px", fontWeight: 700, color: G, lineHeight: 1 }}>PAR</span>
                            <span style={{ fontSize: "11px", color: G, opacity: 0.8, lineHeight: 1.4 }}>tap = {par}</span>
                          </>
                        ) : (
                          <span style={{ fontSize: "24px", fontWeight: 700, color: "#1a1f1a" }}>{gross}</span>
                        )}
                      </div>
                      <button
                        onClick={() => stepScore(p.id, activeHole, 1)} disabled={!canScore}
                        style={{ ...offStyle, touchAction: "manipulation", borderRadius: !gross ? "0 8px 8px 0" : undefined }}>
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}

          {/* Running totals strip */}
          {groupPlayers.length > 0 && (
            <div style={{
              background: CARD2, border: `1px solid #d0d8d0`, borderRadius: "10px",
              padding: "10px 0", marginBottom: "16px", overflowX: "auto",
              display: "grid", gridTemplateColumns: `repeat(${groupPlayers.length}, minmax(78px, 1fr))`,
            }}>
              {groupPlayers.map((p, i) => {
                const totals = playerTotals(p.id);
                const holesIn = totals.countTotal;
                const netVsPar = holesIn > 0
                  ? totals.netTotal - (holesIn <= 9
                      ? course.par.slice(0, 9).reduce((a, b) => a + b, 0)
                      : totalPar(course))
                  : null;
                const netColor = netVsPar === null ? M : netVsPar < 0 ? R : netVsPar === 0 ? G : CREAM;
                return (
                  <div key={p.id} style={{
                    minWidth: 0, textAlign: "center", padding: "0 6px",
                    borderLeft: i ? "1px solid #d0d8d0" : "none",
                  }}>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: CREAM, marginBottom: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {p.name.split(" ")[0]}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", fontVariantNumeric: "tabular-nums" }}>
                      {[["Gross", totals.grossTotal, CREAM], ["Net", totals.netTotal, netColor]].map(([label, n, color]) => (
                        <div key={label}>
                          <div style={{ fontSize: "16px", fontWeight: 700, lineHeight: 1.2, color: holesIn > 0 ? color : M }}>{holesIn > 0 ? n : "—"}</div>
                          <div style={{ fontSize: "10px", color: M }}>{label}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ fontSize: "10px", color: M, marginTop: "4px" }}>
                      {holesIn > 0 ? `${holesIn} holes` : "no scores"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full scorecard grid — the clubhouse view, hidden while on course */}
          {!onCourse && (
          <div className="card2">
            <div className="scorecard-wrap">
              <table className="scorecard">
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", paddingLeft: "10px", position: "sticky", left: 0, background: CARD2, zIndex: 2 }}>Player</th>
                    {Array.from({ length: 9 }, (_, i) => (
                      <th key={i} style={{ background: i === activeHole ? G + "22" : undefined, color: i === activeHole ? G : undefined }}>
                        {i + 1}
                      </th>
                    ))}
                    <th className="nine-sep" style={{ color: GO }}>OUT</th>
                    {Array.from({ length: 9 }, (_, i) => (
                      <th key={i + 9} style={{ background: (i + 9) === activeHole ? G + "22" : undefined, color: (i + 9) === activeHole ? G : undefined }}>
                        {i + 10}
                      </th>
                    ))}
                    <th className="nine-sep" style={{ color: GO }}>IN</th>
                    <th style={{ color: GO }}>TOT</th>
                    <th style={{ color: G }}>NET</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="par-row">
                    <td style={{ textAlign: "left", paddingLeft: "10px", position: "sticky", left: 0, background: CARD2, zIndex: 1, color: GO, fontWeight: 600 }}>Par</td>
                    {course.par.slice(0, 9).map((p, i) => (
                      <td key={i} style={{ background: i === activeHole ? G + "18" : undefined }}>{p}</td>
                    ))}
                    <td className="nine-sep total-cell" style={{ color: GO }}>{course.par.slice(0, 9).reduce((a, b) => a + b, 0)}</td>
                    {course.par.slice(9).map((p, i) => (
                      <td key={i + 9} style={{ background: (i + 9) === activeHole ? G + "18" : undefined }}>{p}</td>
                    ))}
                    <td className="nine-sep total-cell" style={{ color: GO }}>{course.par.slice(9).reduce((a, b) => a + b, 0)}</td>
                    <td className="total-cell" style={{ color: GO }}>{totalPar(course)}</td>
                    <td></td>
                  </tr>

                  <tr className="si-row">
                    <td style={{ textAlign: "left", paddingLeft: "10px", fontSize: "10px", position: "sticky", left: 0, background: CARD2, zIndex: 1 }}>SI</td>
                    {course.si.slice(0, 9).map((s, i) => (
                      <td key={i} style={{ background: i === activeHole ? G + "18" : undefined }}>{s}</td>
                    ))}
                    <td className="nine-sep"></td>
                    {course.si.slice(9).map((s, i) => (
                      <td key={i + 9} style={{ background: (i + 9) === activeHole ? G + "18" : undefined }}>{s}</td>
                    ))}
                    <td className="nine-sep"></td>
                    <td></td>
                    <td></td>
                  </tr>

                  {groupPlayers.map((p) => {
                    const chcp = getEffectiveHcp(p, course, useIndex);
                    const ps = scores[p.id] || [];
                    const totals = playerTotals(p.id);
                    const netVsPar = totals.countTotal > 0
                      ? totals.netTotal - (totals.countB > 0 ? totalPar(course) : course.par.slice(0, 9).reduce((a, b) => a + b, 0))
                      : null;
                    const netColor = netVsPar === null ? M : netVsPar < 0 ? R : netVsPar === 0 ? G : CREAM;

                    return (
                      <tr key={p.id} style={{ borderBottom: "1px solid #d8ddd8" }}>
                        <td className="player-name">
                          {p.name}
                          <span style={{ fontSize: "10px", color: GO, marginLeft: "6px" }}>{chcp}</span>
                        </td>
                        {Array.from({ length: 9 }, (_, h) => {
                          const gross = ps[h] || 0;
                          const isActive = h === activeHole;
                          const siVal = course.si?.[h] ?? (h + 1);
                          const strokes = strokesOnHole(chcp, siVal);
                          return (
                            <td key={h}
                              className={`hole-cell ${isActive ? "active" : ""} ${scoreClass(gross, course.par[h], chcp, siVal)}`}
                              onClick={() => setActiveHole(h)}>
                              <HoleScore gross={gross} par={course.par[h]} strokes={strokes} />
                            </td>
                          );
                        })}
                        <td className="nine-sep total-cell" style={{ color: totals.countF > 0 ? CREAM : M }}>
                          {totals.countF > 0 ? totals.grossF : "—"}
                        </td>
                        {Array.from({ length: 9 }, (_, i) => {
                          const h = i + 9;
                          const gross = ps[h] || 0;
                          const isActive = h === activeHole;
                          const siVal = course.si?.[h] ?? (h + 1);
                          const strokes = strokesOnHole(chcp, siVal);
                          return (
                            <td key={h}
                              className={`hole-cell ${isActive ? "active" : ""} ${scoreClass(gross, course.par[h], chcp, siVal)}`}
                              onClick={() => setActiveHole(h)}>
                              <HoleScore gross={gross} par={course.par[h]} strokes={strokes} />
                            </td>
                          );
                        })}
                        <td className="nine-sep total-cell" style={{ color: totals.countB > 0 ? CREAM : M }}>
                          {totals.countB > 0 ? totals.grossB : "—"}
                        </td>
                        <td className="total-cell" style={{ color: totals.countTotal > 0 ? CREAM : M }}>
                          {totals.countTotal > 0 ? totals.grossTotal : "—"}
                        </td>
                        <td className="total-cell" style={{ color: totals.countTotal > 0 ? netColor : M }}>
                          {totals.countTotal > 0 ? totals.netTotal : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ padding: "8px 14px", borderTop: "1px solid rgba(0,0,0,0.06)", fontSize: "11px", color: M }}>
              Tap a hole to navigate · Net = Gross − Index · • = stroke hole · B/E/HIO = gross achievement
            </div>
          </div>
          )}

          {/* Signing the card, last, under the scores it asks you to check. */}
          {card?.complete && (
            <div ref={signRef} style={{ marginTop: "16px" }}>
              <SignCard key={`${card.key}|${meId}`} status={card} players={groupPlayers} meId={meId} canSign={canScore}
                onSign={(byId) => { if (!canScore) return; const sig = signFields(event, activeRound, groupIds, byId);
                  // The last signature of the round locks its handicaps too.
                  const f = { ...sig, ...autoLockFields(applyFields(event, sig), library, activeRound, { again: true }) };
                  saveEvent(applyFields(event, f), f); }}
                onUnsign={() => {
                  if (!canScore) return;
                  if (!window.confirm("Take back the signature on this card?")) return;
                  const f = unsignFields(activeRound, groupIds); saveEvent(applyFields(event, f), f);
                }} />
            </div>
          )}
        </>
      ) : (
        <>
          {accessNote}
          <div style={{ textAlign: "center", color: M, padding: "40px 0", fontSize: "14px" }}>
            Set up courses first, then assign a course to Round {activeRound}.
          </div>
        </>
      )}

      {/* Nobody is looking for a ball once the card is full, and it sat on the scores. */}
      <LostBallTimer offer={!(groupIds.length > 0 && holesDone(groupIds, scores) === 18)} />
    </div>
  );
}

// One hole on the scorecard. Always three lines, dots, score, letter, blank or
// not, so the scores run straight across the row.
function HoleScore({ gross, par, strokes }) {
  const [mark, color] = gross === 1 ? ["HIO", GOLD] : gross && par && gross <= par - 2 ? ["E", GO] : gross && gross === par - 1 ? ["B", G] : ["", M];
  return (
    <>
      <div className="hole-dots">{"•".repeat(Math.max(0, strokes))}</div>
      <div className="hole-gross">{gross || "—"}</div>
      <div className="hole-mark" style={{ color }}>{mark}</div>
    </>
  );
}

// ── Sign the card ────────────────────────────────────────────────────────────
// Check the scores with the group, then one of you signs. Another group sees
// where the card stands but can't sign it or take it back. Changing a score
// afterwards drops the signature, and the money waits until it's signed again.
function SignCard({ status, players, meId, canSign, onSign, onUnsign }) {
  const inGroup = players.some((p) => String(p.id) === String(meId));
  const [by, setBy] = useState(inGroup ? String(meId) : String(players[0]?.id ?? ""));
  const when = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  if (status.signed) {
    return (
      <div role="status" style={{ display: "flex", alignItems: "center", gap: "10px", background: "#e8f4ed", border: `1px solid ${G}55`, borderRadius: "12px", padding: "12px 14px", marginBottom: "16px" }}>
        <span aria-hidden style={{ fontSize: "20px", color: G }}>✓</span>
        <div style={{ flex: 1, fontSize: "14px", color: CREAM }}>
          Card signed by <strong>{status.signed.byName}</strong>
          <span style={{ color: M }}> · {when(status.signed.at)}</span>
        </div>
        {canSign && <button onClick={onUnsign} style={{ border: "none", background: "transparent", color: M, fontFamily: FB, fontSize: "13px", textDecoration: "underline", cursor: "pointer" }}>Take back</button>}
      </div>
    );
  }

  if (!canSign) {
    return (
      <div role="status" style={{ background: CARD, border: "1px solid #d0d8d0", borderRadius: "12px", padding: "12px 14px", marginBottom: "16px", fontSize: "14px", color: M }}>
        {status.stale ? "The card changed after it was signed." : "Card complete, not signed yet."}
      </div>
    );
  }

  return (
    <div style={{ background: CARD, border: `2px solid ${GO}`, borderRadius: "12px", padding: "14px", marginBottom: "16px" }}>
      <div style={{ fontSize: "16px", fontWeight: 700, color: CREAM }}>
        {status.stale ? "The card changed after it was signed" : "Card complete — sign it"}
      </div>
      <div style={{ fontSize: "13px", color: M, margin: "4px 0 12px", lineHeight: 1.45 }}>
        Check every score with your group. The money for this round waits until the card is signed.
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <select value={by} onChange={(e) => setBy(e.target.value)} aria-label="Signed by"
          style={{ flex: 1, minWidth: 0, padding: "11px 10px", borderRadius: "9px", border: "1px solid #c8d0c8", background: "#fff", fontFamily: FB, fontSize: "15px", color: CREAM }}>
          {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button onClick={() => onSign(by)} disabled={!by}
          style={{ padding: "11px 16px", borderRadius: "9px", border: "none", background: G, color: "#fff", fontFamily: FB, fontSize: "15px", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
          Sign the card
        </button>
      </div>
    </div>
  );
}

// ── Whose card is this? ──────────────────────────────────────────────────────
// Shown when the phone is looking at a card it doesn't keep: why the buttons
// are off, and the way to a card it can score.
function AccessNote({ access, players, onPickMe, onMyGroup }) {
  const text = {
    other: "Only this group can enter scores.",
    who: "Only this group can enter scores.",
    none: "You’re not in a group this round, so you can only look. The organizer can add you.",
    organizer: "Scoring this group as the organizer.",
  }[access];
  if (!text) return null;
  return (
    <div role="status" style={{ display: "flex", gap: "10px", alignItems: "center", background: CARD, border: "1px solid #d0d8d0", borderRadius: "12px", padding: "10px 14px", marginBottom: "14px", fontSize: "14px", color: M, lineHeight: 1.4 }}>
      <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
      {access === "who" && onPickMe && (
        <select value="" onChange={(e) => onPickMe(e.target.value)} aria-label="Who are you?"
          style={{ maxWidth: "55%", padding: "9px", borderRadius: "9px", border: `1px solid ${G}`, background: "#fff", fontFamily: FB, fontSize: "16px", fontWeight: 600, color: CREAM }}>
          <option value="">Who are you?</option>
          {[...players].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      {onMyGroup && (
        <button onClick={onMyGroup}
          style={{ flexShrink: 0, padding: "9px 12px", borderRadius: "9px", border: `1px solid ${G}`, background: "#fff", color: G, fontFamily: FB, fontSize: "14px", fontWeight: 700, whiteSpace: "nowrap", cursor: "pointer", touchAction: "manipulation" }}>
          Go to my group
        </button>
      )}
    </div>
  );
}

// Shown on an archived weekend, where nothing can be changed.
export function ArchivedNote({ children = "This weekend is archived — its scores are the record and can't be changed." }) {
  return (
    <div role="status" style={{ display: "flex", gap: "10px", alignItems: "center", background: "rgba(138,106,0,.08)", border: "1px solid rgba(138,106,0,.3)", borderRadius: "12px", padding: "11px 14px", marginBottom: "14px", fontSize: "14px", color: "#1a1f1a", lineHeight: 1.45 }}>
      <span aria-hidden style={{ fontSize: "18px" }}>🔒</span>
      <span>{children}</span>
    </div>
  );
}

