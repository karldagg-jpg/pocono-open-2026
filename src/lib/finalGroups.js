// ── The final round's groups, by score ───────────────────────────────────────
// Leaders together in the first group, on net totals from the rounds before the
// last one. The last round itself never counts, so pressing the button again
// once it's under way gives the same groups.
//
// Someone who has played fewer rounds comes after those who've played more, since
// one good round isn't ahead of two, and anyone without a full round goes last.
//
// Ties are settled by matching cards, all net:
//   1. the most recent round's total, then its back nine, last six, last three
//      and last hole;
//   2. the same for the round before it, and so on;
//   3. the lower handicap index;
//   4. the order they're listed in Players.
// This only decides who plays with whom. Tied players still share the low net money.
import { calcLeaderboard, getEffectiveHcp, strokesOnHole } from "./golfLogic.js";
import { playersAtRound } from "./handicapLock.js";
import { balancedGroupSizes } from "./pairings.js";
import { roundIds } from "./rounds.js";
import { roundTitle } from "./setupPage.js";

const STRETCHES = [[18, "score"], [9, "back nine"], [6, "last six holes"], [3, "last three holes"], [1, "18th hole"]];

/** Net score over a player's last n holes of a round. */
function lastHoles(event, roundId, player, n) {
  const round = event.rounds[roundId], course = event.courses[round.courseId];
  const hcp = getEffectiveHcp(playersAtRound(event, roundId, [player])[0], course, event.games?.useIndexHcp !== false);
  const scores = round.scores[player.id];
  if (n === 18) return scores.reduce((t, s) => t + s, 0) - hcp;
  let net = 0;
  for (let h = 18 - n; h < 18; h++) net += scores[h] - strokesOnHole(hcp, course.si?.[h] ?? 18);
  return net;
}

/**
 * Everyone in order, and the groups that makes. Null until somebody has a full
 * round. `event` needs its courses filled in.
 *   order  — [{ player, total, roundsPlayed }], best first
 *   groups — { 0: [id, …], … }, the stored shape
 *   short  — players without every earlier round
 *   ties   — [{ names, total, winner, group, why }] for each tie that decided
 *            who got the last place in a group; ties inside a group don't matter
 */
export function groupsByScore(event) {
  const ids = roundIds(event);
  const before = ids.slice(0, -1);
  const played = { ...event, rounds: Object.fromEntries(before.filter((r) => event?.rounds?.[r]).map((r) => [r, event.rounds[r]])) };
  if (!Object.keys(played.rounds).length) return null;
  const counted = roundIds(played);
  const board = calcLeaderboard(played);
  if (!board.some((r) => r.roundsPlayed >= 1)) return null;

  const listed = new Map(event.players.map((p, i) => [p.id, i]));
  const latest = [...counted].reverse();
  const rows = board.map((r) => ({
    player: r.player, total: r.total, roundsPlayed: r.roundsPlayed,
    // Lower is better all the way along; a round not played sorts last.
    keys: [
      ...latest.flatMap((rd) => STRETCHES.map(([n, what]) => ({
        v: r.roundNets[counted.indexOf(rd)] == null ? Infinity : lastHoles(played, rd, r.player, n),
        why: `better net ${what} on ${roundTitle(event, rd)}`.replace("on Round", "in round"),
      }))),
      { v: Number.isFinite(parseFloat(r.player.hcpIndex)) ? Number(r.player.hcpIndex) : Infinity, why: "same card, lower handicap" },
      { v: listed.get(r.player.id), why: "same card and handicap, listed first" },
    ],
  }));
  const splitBy = (a, b) => a.keys.findIndex((k, i) => k.v !== b.keys[i].v);
  const level = (a, b) => a.roundsPlayed === b.roundsPlayed && a.total === b.total;
  rows.sort((a, b) => {
    if (a.roundsPlayed !== b.roundsPlayed) return b.roundsPlayed - a.roundsPlayed;
    if (a.total !== b.total) return a.total - b.total;
    const i = splitBy(a, b);
    return i < 0 ? 0 : a.keys[i].v < b.keys[i].v ? -1 : 1;
  });

  const groups = {}, ties = [];
  let at = 0;
  balancedGroupSizes(rows.length).forEach((size, g) => {
    groups[g] = rows.slice(at, at + size).map((r) => r.player.id);
    at += size;
    const last = rows[at - 1], next = rows[at];
    if (next && last.roundsPlayed && level(last, next)) {
      ties.push({
        names: rows.filter((r) => level(r, last)).map((r) => r.player.name),
        total: last.total, winner: last.player.name, group: g + 1, why: last.keys[splitBy(last, next)].why,
      });
    }
  });

  return {
    order: rows.map(({ player, total, roundsPlayed }) => ({ player, total, roundsPlayed })),
    groups, ties,
    short: rows.filter((r) => r.roundsPlayed < before.length).map((r) => r.player),
  };
}

/** "Karl", "Karl and Steve", "Karl, Steve and Rob". */
export function nameList(names) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Karl and Steve tied on 142. Karl gets the last place in group 1: better net score on Saturday." */
export function tieText(t) {
  return `${nameList(t.names)} tied on ${t.total}. ${t.winner} gets the last place in group ${t.group}: ${t.why}.`;
}
