// ── Your weekend ─────────────────────────────────────────────────────────────
// What the person holding the phone opens the app for: how long until we go,
// what they get on each course, who they're playing with today, where they
// stand and what they've won. All of it is worked out from what the weekend
// already stores; nothing here writes anything.
//
// Dates are optional. A weekend can carry event.startDate ("YYYY-MM-DD", the
// first round's day); round i is played i-1 days after it. Without one there's
// no countdown, and the weekend counts as under way once any round has a score.
//
// "Today" is always a local date. toISOString() is UTC, which on a Friday
// evening in Pennsylvania is already Saturday.
import { getEffectiveHcp } from "./golfLogic.js";
import { playersAtRound } from "./handicapLock.js";
import { roundIds, isFinalRound } from "./rounds.js";
import { coursesFor, roundStarted } from "./courses.js";
import { groupList } from "./pairings.js";
import { liveRound, liveWeekend } from "./liveBoard.js";
import { boardRecap } from "./boardRecap.js";
import { settleWeekend, totalPots } from "./settlement.js";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" for a date, in local time. */
export function isoDay(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Midday local time on a "YYYY-MM-DD" day — clear of any DST edge. */
function noon(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function isDay(s) {
  if (typeof s !== "string" || !DAY_RE.test(s)) return false;
  return isoDay(noon(s)) === s; // rejects 2027-02-30
}

/** A "YYYY-MM-DD" day plus n days. */
export function addDays(iso, n) {
  const d = noon(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

/** Whole days from today to a "YYYY-MM-DD" day (0 = today, negative = past). */
export function daysUntil(iso, today = new Date()) {
  return Math.round((noon(iso) - noon(isoDay(today))) / 86400000);
}

/** "Fri May 21". */
export function shortDate(iso) {
  return noon(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** "Fri". */
export function weekday(iso) {
  return noon(iso).toLocaleDateString("en-US", { weekday: "short" });
}

/** "Tomorrow", "5 days to go", "1 day to go". */
export function countdownText(days) {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days} days to go`;
}

/** The weekend's first day, or null if it has none (or a malformed one). */
export function startDate(event) {
  return isDay(event?.startDate) ? event.startDate : null;
}

/** The day a round is played, or null when the weekend isn't dated. */
export function roundDate(event, roundId) {
  const start = startDate(event);
  if (!start) return null;
  const i = roundIds(event).indexOf(Number(roundId));
  return i < 0 ? null : addDays(start, i);
}

/** First and last golf days, or null. */
export function tripDates(event) {
  const start = startDate(event);
  if (!start) return null;
  return { start, end: addDays(start, roundIds(event).length - 1) };
}

/** event.dates if set ("May 21–23, 2027"), else built from startDate, else "". */
export function datesText(event) {
  if (event?.dates) return String(event.dates);
  const t = tripDates(event);
  if (!t) return "";
  return t.start === t.end ? shortDate(t.start) : `${shortDate(t.start)} – ${shortDate(t.end)}`;
}

/** The event with the shared course library filled in, the way every screen reads it. */
export function withCourses(event, library) {
  return { ...(event || {}), courses: coursesFor(event, library) };
}

/** A round with a score on it and nobody part way round. */
function roundDone(ev, roundId) {
  if (!roundStarted(ev, roundId)) return false;
  const live = liveRound(ev, roundId);
  return !!live && !live.anyInProgress;
}

/**
 * Where the weekend is, from this phone's point of view.
 *
 *   phase    "before" | "during" | "after"
 *   roundId  the round to show: today's (dated), the one to play next
 *            (undated), the first (before), or null (after)
 *   daysToGo days until the first round, only before a dated weekend
 *   dated    whether the weekend has a startDate
 *   golfDay  today is a golf day (dated weekends only)
 *
 * Archived weekends are over whatever the calendar says.
 */
export function tripPhase(event, library = {}, { today = new Date(), archived = false } = {}) {
  const ev = withCourses(event, library);
  const ids = roundIds(ev);
  const dates = tripDates(ev);
  if (archived) return { phase: "after", roundId: null, daysToGo: null, dated: !!dates, golfDay: false };

  if (dates) {
    const todayIso = isoDay(today);
    if (todayIso < dates.start) {
      return { phase: "before", roundId: ids[0], daysToGo: daysUntil(dates.start, today), dated: true, golfDay: false };
    }
    if (todayIso > dates.end) return { phase: "after", roundId: null, daysToGo: null, dated: true, golfDay: false };
    const roundId = ids.find((r) => roundDate(ev, r) === todayIso) ?? null;
    return { phase: "during", roundId, daysToGo: 0, dated: true, golfDay: roundId != null };
  }

  const anyScores = ids.some((r) => roundStarted(ev, r));
  if (!anyScores) return { phase: "before", roundId: ids[0], daysToGo: null, dated: false, golfDay: false };
  const next = ids.find((r) => !roundDone(ev, r));
  if (next == null) return { phase: "after", roundId: null, daysToGo: null, dated: false, golfDay: false };
  return { phase: "during", roundId: next, daysToGo: null, dated: false, golfDay: false };
}

/** "Buck Hill Golf Club", "Blue" — library entries carry both; older ones only a name. */
export function courseParts(course) {
  if (!course) return { name: "", tees: "" };
  if (course.course) return { name: course.course, tees: course.tees || "" };
  const name = course.name || "";
  const m = /^(.*?)\s*\(([^)]*?)\s*tees?\)\s*$/i.exec(name);
  if (m) return { name: m[1], tees: m[2] };
  return { name, tees: course.tees || "" };
}

/** The player's group in a round: { index, others } or null if not paired. */
export function myGroup(event, roundId, playerId) {
  const groups = groupList(event?.pairings, roundId);
  const index = groups.findIndex((g) => (g || []).includes(playerId));
  if (index < 0) return null;
  const byId = new Map((event?.players || []).map((p) => [p.id, p]));
  const others = groups[index].filter((id) => id !== playerId).map((id) => byId.get(id)).filter(Boolean);
  return { index, others };
}

/**
 * This player's group in each round whose groups are out, and the rounds still
 * to come. The last round is paired off the standings, so it says so.
 *   → { set: [{ roundId, day, players }], toCome: "Sat to come · Sun set by the standings" }
 * players is the whole group with this player first, or null if they aren't in one.
 */
export function myGroups(event, playerId) {
  const ids = roundIds(event);
  const me = (event?.players || []).find((p) => p.id === playerId) || null;
  const day = (r) => { const d = roundDate(event, r); return d ? weekday(d) : `R${r}`; };
  const isSet = (r) => groupList(event?.pairings, r).some((g) => (g || []).length > 0);
  const set = ids.filter(isSet).map((r) => {
    const g = myGroup(event, r, playerId);
    return { roundId: r, day: day(r), players: g && me ? [me, ...g.others] : null };
  });
  const open = ids.filter((r) => !isSet(r));
  const final = ids.length > 1 ? open.find((r) => isFinalRound(event, r)) : undefined;
  const rest = open.filter((r) => r !== final).map(day);
  const list = rest.length > 1 ? `${rest.slice(0, -1).join(", ")} and ${rest[rest.length - 1]}` : rest[0];
  return { set, toCome: [list && `${list} to come`, final != null && `${day(final)} set by the standings`].filter(Boolean).join(" · ") };
}

/**
 * One line per round for this player: the day, the course and tees, and the
 * strokes they get there — the same number Scoring gives them, off the index
 * locked for that round when it's locked.
 */
export function myRounds(event, library, playerId) {
  const ev = withCourses(event, library);
  const player = (ev.players || []).find((p) => p.id === playerId);
  const useIndex = ev.games?.useIndexHcp !== false;
  return roundIds(ev).map((roundId) => {
    const course = ev.courses[ev.rounds?.[roundId]?.courseId] || null;
    const { name, tees } = courseParts(course);
    let strokes = null;
    if (player && course) {
      const p = playersAtRound(ev, roundId, [player])[0] || player;
      if (Number.isFinite(Number(p.hcpIndex))) strokes = getEffectiveHcp({ ...p, hcpIndex: Number(p.hcpIndex) }, course, useIndex);
    }
    return { roundId, date: roundDate(ev, roundId), course, courseName: name, tees, strokes, group: myGroup(ev, roundId, playerId) };
  });
}

/** Where the player sits on the weekend board, or null before they've started. */
export function myStanding(event, library, playerId) {
  const ev = withCourses(event, library);
  const { rows } = liveWeekend(ev);
  const row = rows.find((r) => r.player.id === playerId);
  if (!row || !row.started) return null;
  return {
    position: row.position,
    tied: row.tied,
    of: rows.filter((r) => r.started).length,
    netToPar: row.netToPar,
    complete: row.complete,
    leader: rows[0]?.player || null,
  };
}

/** What the player has won (and is up or down) — the Winnings screen's numbers. */
export function myMoney(event, library, playerId) {
  const ev = withCourses(event, library);
  const row = settleWeekend(ev).rows.find((r) => r.player.id === playerId);
  if (!row) return null;
  return { won: row.won, staked: row.staked, net: row.net, playing: row.playing, scatts: row.scatts, lowNet: row.lowNet, ctp: row.ctp, hio: row.hio, birdie: row.birdie };
}

/** The round before this one that has scores, for the recap. */
export function previousRound(event, library, roundId) {
  const ev = withCourses(event, library);
  const ids = roundIds(ev);
  const before = roundId == null ? ids : ids.filter((r) => r < Number(roundId));
  return [...before].reverse().find((r) => roundStarted(ev, r)) ?? null;
}

/** A short look back at a round: the player's own score and the headlines. */
export function roundRecap(event, library, roundId, playerId) {
  if (roundId == null) return null;
  const ev = withCourses(event, library);
  const live = liveRound(ev, roundId);
  if (!live) return null;
  const mine = live.rows.find((r) => r.player.id === playerId);
  const chips = boardRecap(ev, roundId);
  return {
    roundId,
    courseName: courseParts(live.course).name,
    mine: mine && mine.started ? { gross: mine.gross, netToPar: mine.netToPar, position: mine.position, tied: mine.tied, thru: mine.thru, complete: mine.complete } : null,
    lowNet: chips.lowNet,
    mostBirdies: chips.mostBirdies,
  };
}

/** What's in the pots: the buy-in, scats round by round, low net and the rest. */
export function thePots(event) {
  const g = event?.games || {};
  const pots = totalPots(event);
  const byRound = g.scatts?.potByRound
    ? roundIds(event).map((r) => ({ roundId: r, pot: Number(g.scatts.potByRound[r]) || 0 })).filter((x) => x.pot > 0)
    : [];
  return {
    buyIn: Number(event?.weekendBuyIn ?? event?.buyIn ?? 0) || 0,
    scatsByRound: byRound,
    scats: pots.scatts,
    lowNet: pots.lowNet,
    ctp: pots.ctp,
    hio: pots.hio,
  };
}

/** Net to par for people: "E", "+3", "−2". */
export function toParText(n) {
  if (!Number.isFinite(n)) return "";
  if (n === 0) return "E";
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

/** "1st", "2nd", "3rd", "11th", "22nd". */
export function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "$45", "−$20", "+$12" (signed). */
export function moneyText(n, { signed = false } = {}) {
  const v = Math.round(Number(n) || 0);
  const abs = `$${Math.abs(v).toLocaleString("en-US")}`;
  if (v < 0) return `−${abs}`;
  return signed && v > 0 ? `+${abs}` : abs;
}

// ── Who's holding the phone ──────────────────────────────────────────────────
// Asked once, on Home or the Board, and remembered per weekend, since the field
// changes from trip to trip. The board used to keep its own pick for the whole
// phone (pocono:meId). When a weekend has no answer yet and that pick is in its
// field, it's carried over, so nobody is asked again. Scoring still reads the
// old key, so it's kept in step.

export const meKey = (weekendId) => `pocono:home:me:${weekendId || "default"}`;
const LIVE_ME = "pocono:meId";

function storage(store) {
  if (store) return store;
  try { return globalThis.localStorage || null; } catch { return null; }
}

/** The player id this phone belongs to for a weekend, or null. */
export function loadMe(weekendId, players = [], store) {
  const s = storage(store);
  if (!s) return null;
  const inField = (raw) => (raw == null ? null : (players || []).find((p) => String(p.id) === String(raw))?.id ?? null);
  try {
    const here = inField(s.getItem(meKey(weekendId)));
    if (here != null) return here;
    const old = inField(s.getItem(LIVE_ME));
    if (old != null) {
      try { s.setItem(meKey(weekendId), String(old)); } catch { /* storage full: ask the old key again next time */ }
    }
    return old;
  } catch { /* private mode */ }
  return null;
}

/** Remember (or forget, with null) who this phone belongs to. */
export function saveMe(weekendId, playerId, store) {
  const s = storage(store);
  if (!s) return;
  try {
    if (playerId == null) { s.removeItem(meKey(weekendId)); s.removeItem(LIVE_ME); return; }
    s.setItem(meKey(weekendId), String(playerId));
    s.setItem(LIVE_ME, String(playerId));
  } catch { /* private mode */ }
}

/**
 * Open Scoring on this round and group. Scoring reads the card it keeps from
 * "pocono:scoring" ({ round, group }) when it opens.
 */
export function rememberScoringCard(roundId, groupIndex, store) {
  const s = storage(store);
  if (!s || roundId == null) return;
  try {
    const cur = JSON.parse(s.getItem("pocono:scoring") || "{}") || {};
    const next = { ...cur, round: Number(roundId) };
    if (Number.isInteger(groupIndex)) next.group = groupIndex;
    s.setItem("pocono:scoring", JSON.stringify(next));
  } catch { /* private mode */ }
}
