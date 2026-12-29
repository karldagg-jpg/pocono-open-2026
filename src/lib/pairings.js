// ── Groups ────────────────────────────────────────────────────────────────────
// Pairings are stored as { [roundId]: { [groupIndex]: [playerId, ...] } }.
// Both the scoring and pairings screens used to read groups 0, 1 and 2 by hand,
// which happened to work for 12 players in threes of four and silently lost the
// fourth group the moment the field grew. Everything here derives the group
// count from the data instead.

export const DEFAULT_GROUP_SIZE = 4;

/** Groups for a round, as a dense array — index 0..n with no holes. */
export function groupList(pairings, roundId) {
  const obj = (pairings || {})[roundId] || {};
  const keys = Object.keys(obj).map(Number).filter(n => !Number.isNaN(n));
  if (!keys.length) return [];
  const max = Math.max(...keys);
  return Array.from({ length: max + 1 }, (_, i) => obj[i] || []);
}

/** Back to the stored shape. */
export function toPairingsObject(groups) {
  const out = {};
  groups.forEach((g, i) => { out[i] = g; });
  return out;
}

/** How many groups a field needs — never fewer than one. */
export function groupsNeeded(playerCount, groupSize = DEFAULT_GROUP_SIZE) {
  if (playerCount <= 0) return 0;
  return Math.max(1, Math.ceil(playerCount / Math.max(1, groupSize)));
}

/** Every player id already in a group this round. */
export function assignedIds(pairings, roundId) {
  return new Set(groupList(pairings, roundId).flat());
}

/** Players not yet in a group. */
export function unassignedPlayers(players, pairings, roundId) {
  const taken = assignedIds(pairings, roundId);
  return (players || []).filter(p => !taken.has(p.id));
}

/** Remove a player from every group in a round. */
export function removeFromGroups(groups, playerId) {
  return groups.map(g => g.filter(id => id !== playerId));
}

/** Add a player to a group, taking them out of any other first. */
export function addToGroup(groups, groupIndex, playerId, groupSize = DEFAULT_GROUP_SIZE) {
  const cleaned = removeFromGroups(groups, playerId);
  while (cleaned.length <= groupIndex) cleaned.push([]);
  if (cleaned[groupIndex].length >= groupSize) return groups; // full, no change
  cleaned[groupIndex] = [...cleaned[groupIndex], playerId];
  return cleaned;
}

/**
 * Split a field into balanced groups.
 *
 * Balanced matters: 14 players in fours would otherwise leave a group of two
 * playing alone. Sizes are spread so they differ by at most one — 14 becomes
 * 4/4/3/3 rather than 4/4/4/2.
 */
export function balancedGroupSizes(playerCount, groupSize = DEFAULT_GROUP_SIZE) {
  const n = groupsNeeded(playerCount, groupSize);
  if (!n) return [];
  const base = Math.floor(playerCount / n);
  const extra = playerCount % n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

/**
 * Auto-pair a field. `order` decides who lands together:
 *   "snake"  — by handicap, strongest spread across groups (default)
 *   "listed" — in the order given
 *   "random" — shuffled, using the supplied rng for repeatability
 */
export function autoPair(players, { groupSize = DEFAULT_GROUP_SIZE, order = "snake", rng = Math.random } = {}) {
  const list = [...(players || [])];
  if (!list.length) return [];
  const sizes = balancedGroupSizes(list.length, groupSize);
  const groups = sizes.map(() => []);

  let queue;
  if (order === "random") {
    queue = [...list];
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  } else if (order === "snake") {
    queue = [...list].sort((a, b) => (a.hcpIndex ?? 99) - (b.hcpIndex ?? 99));
  } else {
    queue = [...list];
  }

  // Deal round-robin, reversing direction each pass so groups stay even in
  // strength rather than stacking the best players together.
  let gi = 0, dir = 1;
  for (const p of queue) {
    let guard = 0;
    while (groups[gi].length >= sizes[gi]) {
      gi += dir;
      if (gi >= groups.length) { gi = groups.length - 1; dir = -1; }
      if (gi < 0) { gi = 0; dir = 1; }
      if (++guard > groups.length * 2) break;
    }
    groups[gi].push(p.id);
    gi += dir;
    if (gi >= groups.length) { gi = groups.length - 1; dir = -1; }
    else if (gi < 0) { gi = 0; dir = 1; }
  }
  return groups;
}

// ── Making fair groups ───────────────────────────────────────────────────────
// Sort the field by index and cut it in quarters: every group gets one player
// from each quarter. So the high handicaps are never all together, and no
// strong player is on his own with three weak ones. Within that rule:
//
//   · players to keep together share a group, even if they're from one quarter;
//   · players who've already shared a group another day are split up;
//   · the groups' average indexes come out close.
//
// It starts from many random deals, improves each by swapping, and picks one of
// the best. The random part comes from `rng`, so a test can repeat it.

const known = (p) => p.hcpIndex != null && p.hcpIndex !== "" && Number.isFinite(Number(p.hcpIndex));
const pairKey = (a, b) => [String(a), String(b)].sort().join("|");

/**
 * Which quarter of the field each player is in: Map of id → 0 (lowest) to 3.
 * An uneven field is short in the middle quarters first. Someone with no index
 * counts as the middle of the field.
 */
export function quarters(players) {
  const list = players || [];
  const have = list.filter(known).map((p) => Number(p.hcpIndex)).sort((a, b) => a - b);
  const middle = have.length ? have[Math.floor(have.length / 2)] : 0;
  const index = new Map(list.map((p) => [p.id, known(p) ? Number(p.hcpIndex) : middle]));
  const sorted = [...list].sort((a, b) => index.get(a.id) - index.get(b.id));
  const n = groupsNeeded(list.length);
  const short = n * 4 - list.length;
  const sizes = [n, n - (short >= 2 ? 1 : 0), n - (short >= 1 ? 1 : 0), n - (short >= 3 ? 1 : 0)];
  const quarter = new Map();
  let q = 0, left = sizes[0];
  for (const p of sorted) {
    while (left <= 0 && q < 3) left = sizes[++q];
    quarter.set(p.id, q);
    left--;
  }
  return { quarter, index };
}

/** The pairs to keep together that are both still playing, as [id, id]. */
export function keptPairs(event) {
  const byId = new Map((event?.players || []).map((p) => [String(p.id), p.id]));
  return (event?.keepTogether || [])
    .map((k) => (k?.ids || []).map((id) => byId.get(String(id))))
    .filter((ids) => ids.length === 2 && ids.every((id) => id !== undefined) && ids[0] !== ids[1]);
}

/** How often each two players share a group in these rounds: Map of pairKey → count. */
export function sharedGroups(pairings, roundList) {
  const seen = new Map();
  for (const r of roundList) {
    for (const g of groupList(pairings, r)) {
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const k = pairKey(g[i], g[j]);
        seen.set(k, (seen.get(k) || 0) + 1);
      }
    }
  }
  return seen;
}

/** Pairs in these groups who also play together another day, not counting pairs kept together. */
export function repeatCount(groups, seen, keep = []) {
  const kept = new Set(keep.map(([a, b]) => pairKey(a, b)));
  let n = 0;
  for (const g of groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const k = pairKey(g[i], g[j]);
    if (seen.has(k) && !kept.has(k)) n++;
  }
  return n;
}

const shuffled = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const sameSplit = (groups) => groups.map((g) => g.map(String).sort().join(",")).filter(Boolean).sort().join("/");

/**
 * Groups for a round, by the rule above.
 *   keep  — [[id, id], …] who must share a group
 *   seen  — from sharedGroups: who has already played together
 *   avoid — groups to come up with something different from ("Mix them up again")
 */
export function fairGroups(players, { keep = [], seen = new Map(), avoid = null, rng = Math.random, tries = 40 } = {}) {
  const list = players || [];
  if (!list.length) return [];
  const { quarter, index } = quarters(list);
  const sizes = balancedGroupSizes(list.length);
  const mean = list.reduce((t, p) => t + index.get(p.id), 0) / list.length;
  const kept = new Set(keep.map(([a, b]) => pairKey(a, b)));

  // Players who move as one. A run of pairs (A–B, B–C) is one unit, as long as
  // it still fits in a group.
  let units = list.map((p) => [p.id]);
  for (const [a, b] of keep) {
    const ua = units.find((u) => u.includes(a)), ub = units.find((u) => u.includes(b));
    if (!ua || !ub || ua === ub || ua.length + ub.length > sizes[0]) continue;
    units = [...units.filter((u) => u !== ua && u !== ub), [...ua, ...ub]];
  }

  // What it costs to put two players together, worked out once: it's looked up
  // tens of thousands of times below, on a phone.
  const at = new Map(list.map((p, i) => [p.id, i]));
  const together = list.map((p) => list.map((o) => (p === o ? 0
    : (quarter.get(p.id) === quarter.get(o.id) ? 1000 : 0)
      + (kept.has(pairKey(p.id, o.id)) ? 0 : 8 * (seen.get(pairKey(p.id, o.id)) || 0)))));
  const strength = list.map((p) => index.get(p.id));

  const costOf = (g) => {
    const who = [];
    for (const u of g) for (const id of u) who.push(at.get(id));
    if (!who.length) return 0;
    let c = 0, total = 0;
    for (let i = 0; i < who.length; i++) {
      total += strength[who[i]];
      const row = together[who[i]];
      for (let j = i + 1; j < who.length; j++) c += row[who[j]];
    }
    return c + (total / who.length - mean) ** 2;
  };
  const size = (g) => g.reduce((t, u) => t + u.length, 0);
  const biggest = Math.min(3, Math.max(...units.map((u) => u.length)));

  // One random deal. Big units first, or they may not fit; one that still
  // doesn't is split up, since everybody has to play.
  const deal = () => {
    const groups = sizes.map(() => []);
    let split = 0;
    for (const u of shuffled(units, rng).sort((a, b) => b.length - a.length)) {
      const room = groups.map((g, i) => [i, sizes[i] - size(g)]).filter(([, r]) => r >= u.length);
      if (room.length) {
        // The emptiest first, so pairs don't use up each other's room.
        const most = Math.max(...room.map(([, r]) => r));
        const pick = u.length > 1 ? room.filter(([, r]) => r === most) : room;
        groups[pick[Math.floor(rng() * pick.length)][0]].push(u);
      } else {
        split++;
        for (const id of u) groups.find((g, i) => size(g) < sizes[i]).push([id]);
      }
    }
    return { groups, split };
  };

  // Every way to take units out of a group that add up to n players.
  const takes = (g, n, from = 0) => {
    if (n === 0) return [[]];
    const out = [];
    for (let i = from; i < g.length; i++) {
      if (g[i].length <= n) for (const rest of takes(g, n - g[i].length, i + 1)) out.push([g[i], ...rest]);
    }
    return out;
  };

  const improve = (groups) => {
    const cost = groups.map(costOf);
    for (let pass = 0; pass < 200; pass++) {
      let best = null;
      for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
        for (let n = 1; n <= biggest; n++) {
          const fromA = takes(groups[a], n), fromB = takes(groups[b], n);
          for (const ta of fromA) for (const tb of fromB) {
            if (n > 1 && ta.length > 1 && tb.length > 1) continue;   // smaller swaps cover it
            const ga = [...groups[a].filter((u) => !ta.includes(u)), ...tb];
            const gb = [...groups[b].filter((u) => !tb.includes(u)), ...ta];
            const ca = costOf(ga), cb = costOf(gb);
            const gain = cost[a] + cost[b] - ca - cb;
            if (gain > 1e-9 && (!best || gain > best.gain)) best = { gain, a, b, ga, gb, ca, cb };
          }
        }
      }
      if (!best) break;
      groups[best.a] = best.ga; groups[best.b] = best.gb;
      cost[best.a] = best.ca; cost[best.b] = best.cb;
    }
    return cost.reduce((t, c) => t + c, 0);
  };

  const found = new Map();
  for (let t = 0; t < tries; t++) {
    const { groups, split } = deal();
    const cost = improve(groups) + split * 1e6;
    const ids = groups.map((g) => g.flat());
    found.set(sameSplit(ids), { ids, cost });
  }
  // Anything about as good as the best will do — which one is left to chance,
  // so asking again gives a different answer rather than a worse one.
  const old = avoid ? sameSplit(avoid) : null;
  const all = [...found.entries()].sort((x, y) => x[1].cost - y[1].cost);
  const fresh = all.filter(([k]) => k !== old);
  const best = (fresh.length ? fresh : all);
  const good = best.filter(([, v]) => v.cost <= best[0][1].cost + 1.5);
  const { ids } = good[Math.floor(rng() * good.length)][1];
  // Lowest index first in each group; the longer groups go out first.
  return shuffled(ids, rng).sort((a, b) => b.length - a.length)
    .map((g) => [...g].sort((a, b) => index.get(a) - index.get(b)));
}

/**
 * Trade two players' places. One of them may not be in a group yet: they take
 * the other's place, and the other waits. Returns the same groups when there's
 * nothing to do (same group, or neither has a place).
 */
export function swapPlayers(groups, a, b) {
  const ga = groups.findIndex((g) => g.includes(a)), gb = groups.findIndex((g) => g.includes(b));
  if (a === b || ga === gb) return groups;
  return groups.map((g) => g.map((id) => (id === a ? b : id === b ? a : id)));
}

/** A group's average index, to one decimal — null if nobody in it has one. */
export function groupAverage(group, players) {
  const v = group.map((id) => (players || []).find((p) => p.id === id)).filter((p) => p && known(p)).map((p) => Number(p.hcpIndex));
  return v.length ? Math.round((v.reduce((t, n) => t + n, 0) / v.length) * 10) / 10 : null;
}
