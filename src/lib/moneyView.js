// ── What the Money screen says ───────────────────────────────────────────────
// Puts the settlement's numbers into the words a player needs. Nothing here
// works out a payout: amounts come from calcWinnings, settleWeekend and the
// settle-up lists, split into what's been won and what's still to play for.
import { calcScatts, calcLowNet, calcCTP, calcHIOBonus, calcWinnings, gamblingPlayers } from "./golfLogic.js";
import { playersAtRound } from "./handicapLock.js";
import { roundIds, roundCount } from "./rounds.js";
import { roundStarted } from "./courses.js";
import { settleWeekend, totalPots, totalWon, tripExtras } from "./settlement.js";
import { roundDate, weekday, isoDay } from "./myTrip.js";
import { roundFinished } from "./moneyPhase.js";
import { bestBallRound, bestBallRounds, bestBallPot, teamName } from "./bestBall.js";

const sum = (list, f) => list.reduce((t, x) => t + (Number(f(x)) || 0), 0);
export const dollars = (n) => `$${Math.abs(Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A "YYYY-MM-DD" day in full: "Friday, May 21", or just "Friday". */
export function longDay(iso, { date = true } = {}) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString("en-US", date ? { weekday: "long", month: "long", day: "numeric" } : { weekday: "long" });
}

/** "Saturday", or "Round 2" when the weekend isn't dated. */
export function roundName(event, roundId, { short = false } = {}) {
  const d = roundDate(event, roundId);
  if (!d) return `Round ${roundId}`;
  return short ? weekday(d) : longDay(d, { date: false });
}

/** Everything played for, and how it's won. `event` has its courses filled in. */
export function potList(event) {
  const g = event?.games || {};
  const pots = totalPots(event);
  const words = ["", "one round", "two rounds", "three rounds", "four rounds", "five rounds", "six rounds"];
  const over = words[roundCount(event)] || `${roundCount(event)} rounds`;
  const byRound = g.scatts?.potByRound
    ? roundIds(event).filter((r) => Number(g.scatts.potByRound[r]) > 0)
      .map((r) => `${dollars(g.scatts.potByRound[r])} ${roundName(event, r, { short: true })}`)
    : [];
  const places = (g.lowNet?.payoutPcts || [50, 30, 20]).filter((p) => Number(p) > 0).length;
  const rows = [
    { key: "scats", name: "Scats", pot: pots.scatts, how: `Win a hole outright.${byRound.length ? ` ${byRound.join(", ")}` : ""}` },
    { key: "lowNet", name: "Low net", pot: pots.lowNet, how: `Best net total over ${over}.${places > 1 ? ` Top ${places} paid` : ""}` },
    { key: "bestBall", name: "Team best ball", pot: pots.bestBall, how: `Your group's best two net scores a hole. ${bestBallRounds(event).map((r) => `${dollars(bestBallPot(event, r))} ${roundName(event, r, { short: true })}`).join(", ")}` },
    { key: "ctp", name: "Closest to the pin", pot: pots.ctp, how: "On the marked par 3s" },
    { key: "hio", name: "Hole in one", pot: g.hio?.enabled ? pots.hio : 0, how: "Any ace, any round" },
  ].filter((r) => r.pot > 0);
  return { rows, total: sum(rows, (r) => r.pot), over, birdiePool: birdiePoolOn(event), extras: tripExtras(event) };
}

export function birdiePoolOn(event) {
  const bp = event?.games?.birdiePool;
  return bp === true || (!!bp && typeof bp === "object" && bp.enabled !== false);
}

/** The per-player scat stake calcWinnings uses for a round. */
function scatStake(event, roundId, n) {
  const { games = {}, buyIn = 100, weekendBuyIn } = event;
  const pot = games.scatts?.potByRound?.[roundId];
  if (pot) return pot / Math.max(n, 1);
  if (games.scatts?.enabled && games.scatts?.pot) return games.scatts.pot / roundCount(event) / Math.max(n, 1);
  return weekendBuyIn ? weekendBuyIn / roundCount(event) : buyIn;
}

/**
 * One round's scats, with the same field, handicaps and pot as the settlement.
 * paid[playerId] comes from calcWinnings itself, run on that round alone.
 * Null when the round has no course or no scores.
 */
export function roundScats(event, roundId) {
  const round = event?.rounds?.[roundId];
  const course = event?.courses?.[round?.courseId];
  if (!course || !roundStarted(event, roundId)) return null;
  const inGames = gamblingPlayers(event);
  const useIndex = event.games?.useIndexHcp !== false;
  const r = calcScatts(round.scores || {}, course, playersAtRound(event, roundId, inGames), scatStake(event, roundId, inGames.length), useIndex);
  const alone = Object.fromEntries(Object.entries(event.rounds).map(([id, x]) => [id, String(id) === String(roundId) ? x : { ...x, scores: {} }]));
  const won = calcWinnings({ ...event, rounds: alone });
  const paid = Object.fromEntries(Object.keys(r.holeWinners).map((id) => [id, won[id]?.scatts || 0]));
  return { ...r, roundId, paid };
}

/**
 * Every pot, and whether it's settled. `over` treats them all as settled.
 * A round's scats settle when the round finishes: until then each new scat
 * makes the others worth less. Everything else waits for the last round.
 *
 * A settled pot divides exactly into paid − rounding + unwon.
 */
export function potStates(event, { today = new Date(), over = false } = {}) {
  const ids = roundIds(event);
  const finished = new Set(ids.filter((r) => over || roundFinished(event, r, { today })));
  const allDone = ids.every((r) => finished.has(r));
  const nameOf = new Map((event.players || []).map((p) => [String(p.id), p.name]));
  const tally = (counts) => Object.entries(counts).filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]).map(([id, n]) => `${nameOf.get(String(id))} ${n}`).join(", ");
  const state = (o) => ({ paid: 0, rounding: 0, unwon: 0, soFar: "", ...o });
  const g = event.games || {};
  const out = [];

  for (const roundId of ids) {
    const r = roundScats(event, roundId);
    const pot = g.scatts?.potByRound ? Number(g.scatts.potByRound[roundId]) || 0 : (Number(g.scatts?.pot) || 0) / ids.length;
    const base = { key: "scats", roundId, label: `${roundName(event, roundId)} scats`, pot, done: finished.has(roundId) };
    if (!base.done) out.push(state({ ...base, soFar: r ? tally(r.holeWinners) : "" }));
    else if (!r || !r.totalScatts) out.push(state({ ...base, unwon: pot }));
    else {
      const paid = sum(Object.values(r.paid), (v) => v);
      out.push(state({ ...base, paid, rounding: paid - pot }));
    }
  }

  for (const roundId of bestBallRounds(event)) {
    const r = bestBallRound(event, roundId);
    const base = { key: "bestBall", roundId, label: `${roundName(event, roundId)} best ball`, pot: r.pot, done: finished.has(roundId) };
    const lead = r.teams.filter((t) => t.place === 1);
    const paid = sum(Object.values(r.share), (v) => v);
    if (!base.done) out.push(state({ ...base, soFar: lead.length === 1 ? `${teamName(lead[0])} lead` : lead.length ? `${lead.length} teams tied` : "" }));
    else out.push(state(r.winners.length ? { ...base, paid, rounding: paid - r.pot } : { ...base, unwon: r.pot }));
  }

  const pots = totalPots(event);
  if (pots.lowNet) {
    const ln = calcLowNet(event);
    const paid = sum(Object.values(ln.payouts), (v) => v);
    const places = ln.positions.flat().length;
    const awarded = (pots.lowNet * sum((ln.pcts || []).slice(0, places), (p) => p)) / 100;
    const base = { key: "lowNet", label: "Low net", pot: pots.lowNet, done: allDone };
    out.push(state(allDone ? { ...base, paid, rounding: paid - awarded, unwon: pots.lowNet - awarded } : base));
  }
  if (pots.ctp) {
    const c = calcCTP(event);
    const paid = sum(Object.values(c.payouts), (v) => v);
    const base = { key: "ctp", label: "Closest to the pin", pot: pots.ctp, done: allDone };
    out.push(state(!allDone ? { ...base, soFar: tally(c.totalWins) } : paid ? { ...base, paid, rounding: paid - pots.ctp } : { ...base, unwon: pots.ctp }));
  }
  if (pots.hio) {
    const h = g.hio?.enabled ? calcHIOBonus(event) : { payouts: {}, hioWinners: [] };
    const paid = sum(Object.values(h.payouts), (v) => v);
    const counts = {};
    for (const w of h.hioWinners) counts[w.player.id] = (counts[w.player.id] || 0) + 1;
    const base = { key: "hio", label: "Hole in one", pot: pots.hio, done: allDone };
    out.push(state(!allDone ? { ...base, soFar: tally(counts) } : paid ? { ...base, paid, rounding: paid - pots.hio } : { ...base, unwon: pots.hio }));
  }
  return out;
}

/** Pots nobody can count on yet, in the order they'll be decided. */
export function stillToPlay(states) {
  return states.filter((s) => !s.done && s.pot > 0);
}

/**
 * Who has won what so far, best first. Only pots that can't move any more, so
 * nobody's number ever goes down. The birdie pool waits for the last round.
 * → [{ player, won, bestBall, scats: [{ roundId, n, each, amount }] }]
 */
export function wonSoFar(event, { today = new Date() } = {}) {
  const over = roundIds(event).filter((r) => roundFinished(event, r, { today }));
  const done = over.map((r) => roundScats(event, r)).filter(Boolean);
  const teams = over.map((r) => bestBallRound(event, r)).filter(Boolean);
  return gamblingPlayers(event).map((player) => {
    const scats = done.filter((r) => r.holeWinners[player.id])
      .map((r) => ({ roundId: r.roundId, n: r.holeWinners[player.id], each: r.scattValue, amount: r.paid[player.id] }));
    const bestBall = sum(teams, (t) => t.share[player.id]);
    return { player, scats, bestBall, won: sum(scats, (s) => s.amount) + bestBall };
  }).sort((a, b) => b.won - a.won || a.player.name.localeCompare(b.player.name));
}

/** "2 scats at $20 each", or "Friday $40 · Saturday $14" once there's more than one round. */
export function scatsText(event, scats) {
  if (!scats.length) return "";
  if (scats.length > 1) return `Scats: ${scats.map((s) => `${roundName(event, s.roundId)} ${dollars(s.amount)}`).join(" · ")}`;
  const [s] = scats;
  const each = Math.round(s.each);
  return s.n === 1 ? "1 scat" : `${s.n} scats${each * s.n === s.amount ? ` at ${dollars(each)} each` : ""}`;
}

/** What a player has won mid-weekend: "2 scats at $20 each · Best ball $25". */
export function soFarText(event, row) {
  return [scatsText(event, row.scats), row.bestBall > 0 && `Best ball ${dollars(row.bestBall)}`].filter(Boolean).join(" · ");
}

/** Where a player's winnings came from: "Scats $140 · Low net $50, less $8 in the birdie pool". */
export function wonFrom(row) {
  const from = [["Scats", row.scatts], ["Low net", row.lowNet], ["Best ball", row.bestBall], ["Closest to the pin", row.ctp], ["Hole in one", row.hio], ["Birdie pool", row.birdie]]
    .filter(([, v]) => v > 0).map(([k, v]) => `${k} ${dollars(v)}`).join(" · ");
  return from && row.birdie < 0 ? `${from}, less ${dollars(row.birdie)} in the birdie pool` : from;
}

/** The settlement's rows with the total each player won, biggest first. */
export function winners(rows) {
  return rows.map((r) => ({ ...r, total: totalWon(r) }))
    .sort((a, b) => b.total - a.total || b.net - a.net || a.player.name.localeCompare(b.player.name));
}

const paidRecord = (rec) => !!rec && typeof rec === "object";

/** How many buy-ins are ticked as paid: { marked, of, all, none }. */
export function buyInsMarked(event) {
  const field = gamblingPlayers(event);
  const marked = field.filter((p) => paidRecord(event.buyInPaid?.[p.id])).length;
  return { marked, of: field.length, all: field.length > 0 && marked === field.length, none: marked === 0 };
}

/**
 * What one player collects or pays, and why, in words that are true for them.
 *
 * The two settle-up lists start from different places. With someone holding
 * the money, the list counts every buy-in as already in, so a player is due
 * what they won. With nobody holding it, the list counts no buy-in as paid, so
 * a player is due what they won less the buy-in. event.buyInPaid says which is
 * true for this player.
 *
 * → { kind: "collect" | "pay" | "square" | "bank", amount, why } or null
 */
export function yourSettlement(event, { meId, rows, bank = null, transfers = [] }) {
  const row = rows.find((r) => String(r.player.id) === String(meId));
  if (!row) return null;
  const isIn = paidRecord(event.buyInPaid?.[row.player.id]);
  const stake = row.staked;

  if (bank?.banker) {
    if (String(bank.banker.id) === String(meId)) {
      return { kind: "bank", amount: bank.totals.payOut, why: `You're holding the money.${bank.totals.collect > 0 ? ` You also collect ${dollars(bank.totals.collect)}.` : ""}` };
    }
    const entry = !stake ? "" : isIn ? " The buy-in is already in."
      : buyInsMarked(event).none ? ` That's with your ${dollars(stake)} buy-in already paid.`
        : ` That's once your ${dollars(stake)} buy-in is in. It isn't marked paid yet.`;
    if (row.won > 0) return { kind: "collect", amount: row.won, why: `Your winnings.${entry}` };
    if (row.won < 0) return { kind: "pay", amount: -row.won, why: `Your share of the birdie pool.${entry}` };
    return { kind: "square", amount: 0, why: `Nothing to settle.${entry}` };
  }

  if (isIn || !stake) {
    const entry = stake ? " The buy-in is already in." : "";
    if (row.won > 0) return { kind: "collect", amount: row.won, why: `Your winnings.${entry}` };
    if (row.won < 0) return { kind: "pay", amount: -row.won, why: `Your share of the birdie pool.${entry}` };
    return { kind: "square", amount: 0, why: `Nothing to settle.${entry}` };
  }

  if (row.net > 0) return { kind: "collect", amount: row.net, why: `Your winnings, after the ${dollars(stake)} buy-in.` };
  if (row.net < 0) {
    // More is staked than the pots pay back when some of it isn't in a pot.
    // The list only covers what goes to other players.
    const toPlayers = sum(transfers.filter((t) => String(t.fromId) === String(meId)), (t) => t.amount);
    const rest = Math.round(-row.net - toPlayers);
    return {
      kind: "pay", amount: -row.net,
      why: `The ${dollars(stake)} buy-in${totalWon(row) > 0 ? `, less the ${dollars(totalWon(row))} you won` : ""}${row.won < 0 ? `, plus ${dollars(row.won)} for the birdie pool` : ""}.`
        + (rest > 0 && buyInsMarked(event).none ? ` ${dollars(rest)} of it goes to the organizer.` : ""),
    };
  }
  return { kind: "square", amount: 0, why: `You won back the ${dollars(stake)} buy-in.` };
}

/**
 * The organizer's reconciliation. Every dollar of buy-in is in a pot, in trip
 * extras, or `unaccounted`; every dollar of pot is paid, still to play for,
 * not won by anyone, or `mismatch` (a pot for a round that isn't played, say).
 * Only `rounding` is rounding.
 */
export function theBooks(event, { today = new Date(), over = false } = {}) {
  const { totals } = settleWeekend(event);
  const states = potStates(event, { today, over });
  const paid = sum(states, (s) => s.paid);
  const rounding = sum(states, (s) => s.rounding);
  const unwon = sum(states, (s) => s.unwon);
  const open = sum(stillToPlay(states), (s) => s.pot);
  const whole = (n) => Math.round(n * 100) / 100 || 0;
  return {
    buyIns: totals.collected,
    pots: totals.pots,
    extras: totals.tripExtras,
    unaccounted: whole(totals.unaccounted),
    paid: whole(paid),
    stillToPlay: whole(open),
    unwon: whole(unwon),
    rounding: whole(rounding),
    mismatch: whole(totals.pots - (paid - rounding + unwon + open)),
  };
}

/** "Saturday · after round 1", "Round 2 under way". */
export function progressText(event, { today = new Date() } = {}) {
  const ids = roundIds(event);
  const done = ids.filter((r) => roundFinished(event, r, { today }));
  const playing = ids.find((r) => !done.includes(r) && roundStarted(event, r));
  const day = roundDate(event, ids[0]) ? longDay(isoDay(today), { date: false }) : null;
  const where = playing ? `round ${playing} under way` : done.length ? `after round ${done.at(-1)}` : "round 1 to come";
  return day ? `${day} · ${where}` : where[0].toUpperCase() + where.slice(1);
}

/** "4", "4 and 7", "4–18", "2, 5–7 and 9". */
export function holeRanges(holes) {
  const runs = [];
  for (const h of holes) {
    const last = runs.at(-1);
    if (last && h === last[1] + 1) last[1] = h;
    else runs.push([h, h]);
  }
  const text = runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(", ");
  return text.replace(/, ([^,]*)$/, " and $1");
}
