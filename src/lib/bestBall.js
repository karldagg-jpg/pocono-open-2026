// ── Team best ball ───────────────────────────────────────────────────────────
// Each foursome is a team. On every hole its best two net scores count, and the
// lowest total against par wins the day's pot, shared equally by the team.
// Teams that tie share the pot between them.
//
//   games.bestBall = { enabled: true, potByRound: { [r]: dollars } }
//
// A day with no pot isn't played, so the final round, when groups go by the
// standings, is normally left at nothing. Missing means off: weekends from
// before this game have no such setting, and must pay what they always paid.
import { getEffectiveHcp, strokesOnHole, gamblingPlayers } from "./golfLogic.js";
import { playersAtRound } from "./handicapLock.js";
import { groupList } from "./pairings.js";
import { roundIds } from "./rounds.js";

export const BALLS = 2;

export const bestBallOn = (event) => event?.games?.bestBall?.enabled === true;

/** The day's pot, or 0 when it isn't played that day. */
export function bestBallPot(event, roundId) {
  return bestBallOn(event) ? Math.max(0, Number(event.games.bestBall.potByRound?.[roundId]) || 0) : 0;
}

export const bestBallRounds = (event) => roundIds(event).filter((r) => bestBallPot(event, r) > 0);

/**
 * One day's teams, best first. `event` has its courses filled in.
 *
 * A hole counts for a team once two of its players have a score on it, so
 * someone picking up doesn't put the team out. A team has finished when all 18
 * count, and only a finished team can win. Players out of the games don't count
 * towards a team, since they can't win a pot.
 *
 * → null when there's no pot that day, else { roundId, pot, teams, winners,
 *   share, started } where each team is { index, players, holes, toPar, thru,
 *   complete, place, tied }
 */
export function bestBallRound(event, roundId) {
  const pot = bestBallPot(event, roundId);
  if (!pot) return null;
  const round = event.rounds?.[roundId];
  const course = event.courses?.[round?.courseId];
  const useIndex = event.games?.useIndexHcp !== false;
  const field = new Map(playersAtRound(event, roundId, gamblingPlayers(event)).map((p) => [String(p.id), p]));

  const teams = groupList(event.pairings, roundId).map((ids, index) => {
    const players = (ids || []).map((id) => field.get(String(id))).filter(Boolean);
    const strokes = course ? players.map((p) => getEffectiveHcp(p, course, useIndex)) : [];
    const holes = [];
    for (let h = 0; course && h < 18; h++) {
      const nets = players.map((p, i) => {
        const gross = Number(round.scores?.[p.id]?.[h]) || 0;
        return gross ? { player: p, toPar: gross - strokesOnHole(strokes[i], course.si[h]) - course.par[h] } : null;
      }).filter(Boolean).sort((a, b) => a.toPar - b.toPar);
      if (nets.length < BALLS) continue;
      const counted = nets.slice(0, BALLS);
      holes.push({ hole: h + 1, counted, toPar: counted.reduce((t, n) => t + n.toPar, 0) });
    }
    return { index, players, holes, thru: holes.length, complete: holes.length === 18, toPar: holes.reduce((t, x) => t + x.toPar, 0) };
  }).filter((t) => t.players.length >= BALLS);

  const started = teams.filter((t) => t.thru > 0);
  const place = (t) => ({
    ...t,
    place: t.thru ? 1 + started.filter((o) => o.toPar < t.toPar).length : null,
    tied: !!t.thru && started.filter((o) => o.toPar === t.toPar).length > 1,
  });
  const ranked = teams.map(place)
    .sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.thru - a.thru || a.index - b.index);

  const done = ranked.filter((t) => t.complete);
  const best = Math.min(...done.map((t) => t.toPar));
  const winners = done.filter((t) => t.toPar === best);
  // Each winning team takes an equal part, split between its players. Rounded
  // down, so the pot never pays out more than it holds.
  const share = Object.fromEntries(winners.flatMap((t) => t.players.map((p) => [p.id, Math.floor(pot / winners.length / t.players.length)])));
  return { roundId, pot, teams: ranked, winners, share, started: started.length > 0 };
}

/** What each player has won across the days it's played: { [playerId]: dollars }. */
export function calcBestBall(event) {
  const payouts = {};
  for (const r of bestBallRounds(event)) {
    for (const [id, n] of Object.entries(bestBallRound(event, r).share)) payouts[id] = (payouts[id] || 0) + n;
  }
  return payouts;
}

/** "Karl, Eric, Russ, Chuck" */
export const teamName = (team) => team.players.map((p) => p.name).join(", ");
