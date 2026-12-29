// ── The field, while you play ────────────────────────────────────────────────
// A strip under your scores on course: where everyone stands in this round,
// worked out by the same live board the Board screen uses, so the two can never
// disagree. Your row first, then the field best-first.
//
// Underneath, one line of what you'd take if it all stopped now — this round's
// scats and your low net place. Both come from the libraries that settle the
// weekend, run on the cards as they are. Nothing is estimated.
import { liveRound, liveWeekend } from "./liveBoard.js";
import { calcScatts, calcWinnings, gamblingPlayers, lowNetShares } from "./golfLogic.js";
import { playersAtRound } from "./handicapLock.js";
import { coursesFor } from "./courses.js";

const withCourses = (event, library) => ({ ...(event || {}), courses: coursesFor(event, library) });
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * Every player in the round, ranked on net to par for the holes they've played.
 * → [{ player, position, tied, netToPar, thru, started, complete, you, inGroup }]
 * Ordered: you first (or, if we don't know who you are, the group you're
 * scoring), then everyone else best-first.
 */
export function fieldForRound(event, library, roundId, { meId = null, groupIds = [] } = {}) {
  const lb = liveRound(withCourses(event, library), roundId);
  if (!lb) return [];
  const rows = lb.rows.map((r) => ({
    player: r.player, position: r.position, tied: r.tied, netToPar: r.netToPar,
    thru: r.thru, started: r.started, complete: r.complete,
    you: sameId(r.player.id, meId),
    inGroup: groupIds.some((id) => sameId(id, r.player.id)),
  }));
  const lead = rows.some((r) => r.you) ? rows.filter((r) => r.you) : rows.filter((r) => r.inGroup);
  return [...lead, ...rows.filter((r) => !lead.includes(r))];
}

/** "1st", "T2", "—" for someone yet to tee off. */
export function placeLabel(row) {
  if (!row?.started || !row.position) return "—";
  if (row.tied) return `T${row.position}`;
  const n = row.position, s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "E", "+3", "-2". */
export function toParLabel(n) {
  return n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`;
}

/** "thru 12", "F", or "not started". */
export function thruLabel(row) {
  if (!row?.started) return "not started";
  return row.complete ? "F" : `thru ${row.thru}`;
}

/**
 * The same weekend with only this round's cards, so calcWinnings pays out
 * exactly this round's scats. Other rounds stay in place (empty) because the
 * per-round pot depends on how many rounds the weekend has.
 */
function onlyRound(ev, roundId) {
  const rounds = {};
  for (const [id, r] of Object.entries(ev.rounds || {})) {
    rounds[id] = String(id) === String(roundId) ? r : { ...r, scores: {} };
  }
  return { ...ev, rounds };
}

/**
 * One round's scats: how many each player won and what the settlement pays
 * for them (calcWinnings, rounded the same way). Mid-round it's the cards as
 * they are; holes still to be played by other groups can change it.
 * → { totalScatts, byPlayer: [{ player, count, amount }] } most money first.
 */
export function roundScatts(event, library, roundId) {
  const ev = withCourses(event, library);
  const round = ev.rounds?.[roundId];
  const course = ev.courses?.[round?.courseId];
  if (!round || !course) return { totalScatts: 0, byPlayer: [] };
  const useIndex = ev.games?.useIndexHcp !== false;
  const inPot = playersAtRound(ev, roundId, gamblingPlayers(ev));
  const { holeWinners, totalScatts } = calcScatts(round.scores || {}, course, inPot, 1, useIndex);
  const paid = totalScatts ? calcWinnings(onlyRound(ev, roundId)) : {};
  const byPlayer = inPot
    .filter((p) => holeWinners[p.id])
    .map((p) => ({ player: p, count: holeWinners[p.id], amount: paid[p.id]?.scatts || 0 }))
    .sort((a, b) => b.amount - a.amount || b.count - a.count);
  return { totalScatts, byPlayer };
}

/**
 * Low net as it stands: the weekend board including the round in progress,
 * split with the same rule as the final payout. Only players in the pot who
 * have teed off are placed.
 * → { pot, positions: [[row…]…], payouts: { id: $ } } or null when there's no pot.
 */
export function lowNetAsItStands(event, library = {}) {
  const ev = withCourses(event, library);
  const cfg = ev.games?.lowNet || {};
  const pot = cfg.pot || 0;
  if (!pot) return null;
  const inPot = new Set(gamblingPlayers(ev).map((p) => String(p.id)));
  const rows = liveWeekend(ev).rows.filter((r) => r.started && inPot.has(String(r.player.id)));
  const positions = [];
  for (let i = 0; i < rows.length;) {
    const group = rows.filter((r) => r.netToPar === rows[i].netToPar);
    positions.push(group);
    i += group.length;
  }
  const { payouts } = lowNetShares(positions, pot, cfg.payoutPcts || [50, 30, 20]);
  return { pot, positions, payouts };
}

/**
 * What one player would take if the round ended now.
 * → null if they aren't in the money games, else
 *   { scats: { count, amount }, lowNet: { place, tied, payout } | null, total, anything }
 */
export function asItStands(event, library, roundId, playerId) {
  const ev = withCourses(event, library);
  const round = ev.rounds?.[roundId];
  const course = ev.courses?.[round?.courseId];
  if (!round || !course) return null;
  if (!gamblingPlayers(ev).some((p) => sameId(p.id, playerId))) return null;

  // Scats: how many are this player's, and what calcWinnings would pay for them.
  const mine = roundScatts(ev, {}, roundId).byPlayer.find((r) => sameId(r.player.id, playerId));
  const count = mine?.count || 0;
  const amount = mine?.amount || 0;

  let lowNet = null;
  const ln = lowNetAsItStands(ev);
  if (ln) {
    const at = ln.positions.findIndex((g) => g.some((r) => sameId(r.player.id, playerId)));
    if (at >= 0) {
      const place = ln.positions.slice(0, at).reduce((n, g) => n + g.length, 0) + 1;
      lowNet = { place, tied: ln.positions[at].length > 1, payout: ln.payouts[playerId] || 0 };
    }
  }

  const total = amount + (lowNet?.payout || 0);
  return { scats: { count, amount }, lowNet, total, anything: total > 0 };
}

/** The line itself: "As it stands: 2 scats $67 · 3rd on low net $100 — $167 if it ended now." */
export function asItStandsText(s) {
  if (!s) return null;
  const parts = [];
  if (s.scats.count) parts.push(`${s.scats.count} scat${s.scats.count === 1 ? "" : "s"} $${s.scats.amount}`);
  if (s.lowNet) {
    const place = placeLabel({ started: true, position: s.lowNet.place, tied: s.lowNet.tied });
    parts.push(`${place} on low net${s.lowNet.payout ? ` $${s.lowNet.payout}` : ""}`);
  }
  if (!parts.length) return "As it stands: nothing won yet this round.";
  return `As it stands: ${parts.join(" · ")}${s.total ? ` — $${s.total} if it ended now.` : "."}`;
}
