// ── Where the buy-ins go ─────────────────────────────────────────────────────
// Players × buy-in comes in; it goes to the pots and to trip extras. Trip
// extras (event.tripExtras) is money set aside that nobody plays for, so it is
// never a pot and never paid out as winnings.
//
// These only build the fields to save. What the pots pay is worked out in
// golfLogic.js and settlement.js.
import { buyInOpens } from "./moneyPhase.js";
import { gamblingPlayers } from "./golfLogic.js";
import { totalPots } from "./settlement.js";
import { roundIds, splitAcrossRounds } from "./rounds.js";
import { buyInAmount } from "./buyIn.js";
import { bestBallOn, bestBallPot } from "./bestBall.js";

export const POTS = [
  { id: "scatts", label: "Scats" },
  { id: "lowNet", label: "Low net" },
  { id: "bestBall", label: "Team best ball" },
  { id: "hio", label: "Hole in one" },
  { id: "ctp", label: "Closest to the pin" },
];

export const dollars = (n) => `$${Math.abs(Math.round(Number(n) || 0)).toLocaleString("en-US")}`;
export const extrasOf = (event) => Math.max(0, Number(event?.tripExtras) || 0);
// Best ball came later, so a weekend that never mentions it has it off.
export const isOn = (event, key) => (key === "bestBall" ? bestBallOn(event) : event?.games?.[key]?.enabled !== false);

/** Money in, money placed, and what's left over. gap > 0 has no place yet. */
export function moneyPlan(event) {
  const players = gamblingPlayers(event || {}).length;
  const buyIn = buyInAmount(event);
  const pots = totalPots(event);
  const extras = extrasOf(event);
  const collected = players * buyIn;
  return { players, buyIn, collected, pots, extras, gap: collected - pots.total - extras };
}

/** The one line that says whether it adds up. */
export function gapText({ collected, gap }) {
  if (!collected && !gap) return "Set the buy-in to start";
  if (gap > 0) return `${dollars(gap)} has no place yet`;
  if (gap < 0) return `${dollars(gap)} more than the buy-ins bring in`;
  return "All of it has a place";
}

/** Whole dollars, or an error to show. */
export function parseDollars(input) {
  const s = String(input ?? "").replace(/[$,\s]/g, "");
  if (!s) return { ok: true, value: 0 };
  return /^\d{1,6}$/.test(s) ? { ok: true, value: Number(s) } : { ok: false, error: "Whole dollars, like 100." };
}

/** Each round's scats pot, sharing out an old single figure if that's all there is. */
export function scatsByRound(event) {
  const s = event?.games?.scatts || {};
  const ids = roundIds(event);
  if (s.potByRound) return Object.fromEntries(ids.map((r) => [r, Number(s.potByRound[r]) || 0]));
  return splitAcrossRounds(s.pot || 0, ids, { remainderTo: "last" });
}

// A day with no scats pot is stored as "0", not 0. The payouts read a plain 0
// as "never set" and use the buy-in instead, which would pay out money that no
// pot holds. "0" counts as set, and is still nothing.
const stored = (byRound) => Object.fromEntries(Object.entries(byRound).map(([r, n]) => [r, Number(n) > 0 ? Number(n) : "0"]));
const switchedOn = (event, key) => (event?.games?.[key]?.enabled == null ? { [`games.${key}.enabled`]: true } : {});

export function scatsFields(event, byRound) {
  return { "games.scatts.potByRound": stored({ ...scatsByRound(event), ...byRound }), ...switchedOn(event, "scatts") };
}

/** Each round's best ball pot. A day at 0 isn't played. */
export function bestBallByRound(event) {
  return Object.fromEntries(roundIds(event).map((r) => [r, bestBallPot(event, r)]));
}
export function bestBallFields(event, byRound) {
  return { "games.bestBall.potByRound": { ...bestBallByRound(event), ...byRound }, ...switchedOn(event, "bestBall") };
}

export function potFields(event, key, amount) {
  return { [`games.${key}.pot`]: Number(amount) || 0, ...switchedOn(event, key) };
}

/**
 * Turn a game on or off. Off empties its pot too: the payouts go by the pot, so
 * a game switched off with money still in it would go on paying.
 */
export function gameOnFields(event, key, on) {
  const enabled = { [`games.${key}.enabled`]: !!on };
  if (on) return enabled;
  if (key === "scatts") return { ...enabled, "games.scatts.potByRound": stored(Object.fromEntries(roundIds(event).map((r) => [r, 0]))) };
  if (key === "bestBall") return { ...enabled, "games.bestBall.potByRound": Object.fromEntries(roundIds(event).map((r) => [r, 0])) };
  return { ...enabled, [`games.${key}.pot`]: 0 };
}

/** Share everything that isn't trip extras equally between the games that are on. */
export function splitEvenlyFields(event) {
  const { collected, extras } = moneyPlan(event);
  const on = POTS.map((p) => p.id).filter((k) => isOn(event, k));
  const total = collected - extras;
  if (!on.length || total <= 0) return {};
  const each = splitAcrossRounds(total, on);
  const ids = roundIds(event);
  // Best ball leaves out the final round, whose groups go by the standings.
  const teamDays = ids.length > 1 ? ids.slice(0, -1) : ids;
  return Object.assign({}, ...on.map((k) => (k === "scatts" ? scatsFields(event, splitAcrossRounds(each[k], ids))
    : k === "bestBall" ? bestBallFields(event, { [ids.at(-1)]: 0, ...splitAcrossRounds(each[k], teamDays) })
      : potFields(event, k, each[k]))));
}

/** The birdie pool as switches: { on, rounds: { [r]: bool } }. */
export function birdiePool(event) {
  const bp = event?.games?.birdiePool;
  const obj = bp && typeof bp === "object" ? bp : null;
  return {
    on: bp === true || (!!obj && obj.enabled !== false),
    rounds: Object.fromEntries(roundIds(event).map((r) => [r, obj ? obj[r] !== false : true])),
  };
}
export function birdiePoolFields(on, rounds) {
  return { "games.birdiePool": on ? { enabled: true, ...rounds } : { enabled: false, ...rounds } };
}

// ── Closest to the pin ───────────────────────────────────────────────────────
// One hole at a time. Results are also recorded on the course, so a change here
// never writes back more than the hole it's about.

/** Play or don't play closest to the pin on a hole. */
export function ctpHoleFields(event, roundId, hole) {
  const cur = event?.games?.ctp?.holes?.[roundId] || [];
  const next = cur.includes(hole) ? cur.filter((h) => h !== hole) : [...cur, hole].sort((a, b) => a - b);
  return { [`games.ctp.holes.${roundId}`]: next };
}
export function ctpWinnerFields(roundId, hole, playerId) {
  return { [`games.ctp.results.${roundId}.${hole}`]: playerId ?? null };
}

/** Add or take one player from an opt-out list ("optOuts" or "birdieOptOuts"). */
export function toggleOutFields(event, list, playerId) {
  const cur = event?.[list] || [];
  return { [list]: cur.includes(playerId) ? cur.filter((id) => id !== playerId) : [...cur, playerId] };
}

/** The first day players see the buy-in: the date set, else 14 days before round 1, else null (now). */
export const buyInOpensOn = (event) => buyInOpens(event);
