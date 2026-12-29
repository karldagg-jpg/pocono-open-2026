// ── Settling up ───────────────────────────────────────────────────────────────
// calcWinnings answers "what did each player win", which is not the question at
// the end of a weekend. Someone who won $14 out of a $100 buy-in is down $86,
// and a screen that shows +$14 starts an argument.
//
// This nets winnings against what each player actually staked, and reports the
// reconciliation rather than hiding it: if the pots don't add up to the money
// collected, that gap is shown instead of being quietly absorbed.
import { calcWinnings, calcBirdiePool, gamblingPlayers, birdiePoolPlayers } from "./golfLogic.js";
import { bestBallPot, bestBallRounds } from "./bestBall.js";

/** Total of every configured pot, which is what the buy-ins are meant to fund. */
export function totalPots(event) {
  const g = event?.games || {};
  const scatts = g.scatts?.potByRound
    ? Object.values(g.scatts.potByRound).reduce((s, v) => s + (Number(v) || 0), 0)
    : Number(g.scatts?.pot) || 0;
  return {
    scatts,
    lowNet: Number(g.lowNet?.pot) || 0,
    ctp: Number(g.ctp?.pot) || 0,
    hio: Number(g.hio?.pot) || 0,
    bestBall: bestBallRounds(event).reduce((s, r) => s + bestBallPot(event, r), 0),
    get total() { return this.scatts + this.lowNet + this.ctp + this.hio + this.bestBall; },
  };
}

/**
 * Dollars set aside from the buy-ins that aren't in any pot. Accounted for,
 * but never played for or paid out.
 */
export function tripExtras(event) {
  return Math.max(0, Number(event?.tripExtras) || 0);
}

/**
 * What a player won, pots and birdie pool together, the same number the
 * settle-up starts from. Someone who lost more in the birdie pool than they
 * won elsewhere shows as zero here; the difference is in what they settle.
 */
export function totalWon(row) {
  return Math.max(0, row.won);
}

/** Opt-out ids that no longer match a player — stale entries worth surfacing. */
export function staleOptOuts(event) {
  const ids = new Set((event?.players || []).map(p => p.id));
  const all = [...(event?.optOuts || []), ...(event?.birdieOptOuts || [])];
  return [...new Set(all.filter(id => !ids.has(id)))];
}

/**
 * Players staked into the games who turned in no card in any round.
 *
 * `playing` on a settlement row only means "not opted out" — it says nothing
 * about whether anyone actually teed off. Russ sat in the 2026 archive staked
 * $128 (the $100 buy-in, plus $28 of birdie pool paid out to the field) for a
 * weekend he never played, and no screen said so. A roster entry added after
 * the weekend is the usual cause.
 *
 * Only reported once the weekend has started — before the first card, nobody
 * has one and flagging the whole field would say nothing.
 */
export function stakedWithoutCard(event) {
  const ev = event || {};
  const rounds = Object.values(ev.rounds || {});
  const hasCard = (c) => (c || []).some((n) => Number(n) > 0);
  const played = new Set();
  for (const r of rounds) {
    for (const [pid, card] of Object.entries(r?.scores || {})) {
      if (hasCard(card)) played.add(String(pid));
    }
  }
  if (!played.size) return [];
  return gamblingPlayers(ev).filter((p) => !played.has(String(p.id)));
}

/**
 * Net position for every player.
 *
 * staked  — the weekend buy-in, for anyone not opted out
 * won     — payouts from the pots, plus the birdie pool's own net balance
 * net     — won minus staked; this is the number people settle on
 *
 * The birdie pool is handled separately because it already nets between
 * players rather than paying out of a central pot.
 */
export function settleWeekend(event) {
  const ev = event || {};
  const players = ev.players || [];
  const inPot = new Set(gamblingPlayers(ev).map(p => p.id));
  const inBirdie = new Set(birdiePoolPlayers(ev).map(p => p.id));
  const buyIn = Number(ev.weekendBuyIn ?? ev.buyIn ?? 0) || 0;

  const winnings = calcWinnings(ev);

  // Birdie pool nets across rounds; absent or disabled it contributes nothing.
  // The config is either the legacy literal `true` or an object whose rounds can
  // be switched off individually — same shape WinningsScreen reads.
  const birdieNet = {};
  const bp = ev.games?.birdiePool;
  const birdieOn = bp === true || (bp && typeof bp === "object" && bp.enabled !== false);
  if (birdieOn) {
    for (const rNum of Object.keys(ev.rounds || {})) {
      if (bp !== true && bp[rNum] === false) continue;
      const course = (ev.courses || {})[ev.rounds[rNum]?.courseId];
      if (!course) continue;
      const r = calcBirdiePool(ev.rounds[rNum]?.scores || {}, course, birdiePoolPlayers(ev));
      for (const [pid, v] of Object.entries(r?.netBalance || {})) {
        birdieNet[pid] = (birdieNet[pid] || 0) + (Number(v) || 0);
      }
    }
  }

  const rows = players.map(p => {
    const w = winnings[p.id] || { scatts: 0, lowNet: 0, ctp: 0, hio: 0, total: 0 };
    const birdie = Number(birdieNet[p.id]) || 0;
    const staked = inPot.has(p.id) ? buyIn : 0;
    const won = (w.total || 0) + birdie;
    return {
      player: p,
      playing: inPot.has(p.id),
      inBirdiePool: inBirdie.has(p.id),
      staked,
      scatts: w.scatts || 0,
      lowNet: w.lowNet || 0,
      ctp: w.ctp || 0,
      hio: w.hio || 0,
      bestBall: w.bestBall || 0,
      birdie,
      won,
      net: won - staked,
    };
  }).sort((a, b) => b.net - a.net);

  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const pots = totalPots(ev);
  const collected = sum("staked");
  const paidOut = rows.reduce((s, r) => s + r.scatts + r.lowNet + r.ctp + r.hio + r.bestBall, 0);

  return {
    rows,
    buyIn,
    pots,
    totals: {
      collected,
      pots: pots.total,
      paidOut,
      net: sum("net"),
      // Money taken that no pot accounts for — usually food, tips or a pot not
      // yet configured. Shown rather than absorbed so it can be explained.
      unallocated: collected - pots.total,
      // The part of that set aside on purpose, and what's left unexplained.
      tripExtras: tripExtras(ev),
      unaccounted: collected - pots.total - tripExtras(ev),
      // Payouts against the pot total. Mid-weekend this is mostly money still
      // to be played for, not rounding: theBooks in moneyView.js splits it up.
      payoutDrift: paidOut - pots.total,
    },
    staleOptOuts: staleOptOuts(ev),
    stakedWithoutCard: stakedWithoutCard(ev),
  };
}

/** Who pays whom, greedily — fewest transfers that clear every balance. */
export function settlementTransfers(rows, round = Math.round) {
  const owed = rows.filter(r => r.net > 0).map(r => ({ id: r.player.id, name: r.player.name, amt: r.net }));
  const owes = rows.filter(r => r.net < 0).map(r => ({ id: r.player.id, name: r.player.name, amt: -r.net }));
  owed.sort((a, b) => b.amt - a.amt);
  owes.sort((a, b) => b.amt - a.amt);

  const out = [];
  let i = 0, j = 0;
  while (i < owes.length && j < owed.length) {
    const pay = Math.min(owes[i].amt, owed[j].amt);
    if (pay > 0) out.push({ from: owes[i].name, fromId: owes[i].id, to: owed[j].name, toId: owed[j].id, amount: round(pay) });
    owes[i].amt -= pay;
    owed[j].amt -= pay;
    if (owes[i].amt <= 0.0001) i++;
    if (owed[j].amt <= 0.0001) j++;
  }
  return out;
}
