import { describe, it, expect } from "vitest";
import fs from "fs";
import {
  fairGroups, quarters, keptPairs, sharedGroups, repeatCount, swapPlayers, groupAverage, toPairingsObject,
} from "../src/lib/pairings.js";
import { groupsByScore } from "../src/lib/finalGroups.js";

const finalGroups = (e) => groupsByScore(e)?.groups ?? null;

const read = (f) => { const j = JSON.parse(fs.readFileSync(`archives/${f}`, "utf8")); return j.event || j; };
const PINEHURST = read("w_my8uwa5q-before-groups-2026-12-29.json");
const POCONO = read("pocono-2026.json");
const id = (n) => PINEHURST.players.find((p) => p.name === n).id;
const KARL_ERIC = [[id("Karl"), id("Eric")]];

// A repeatable random source.
const rngOf = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const field = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, hcpIndex: 5 + i }));
const same = (groups) => groups.map((g) => [...g].sort().join()).sort().join("/");
const clashes = (groups, players) => {
  const { quarter } = quarters(players);
  return groups.reduce((t, g) => t + (g.length - new Set(g.map((x) => quarter.get(x))).size), 0);
};

describe("one player from each quarter of the field", () => {
  it("for the real 16, with Karl and Eric together", () => {
    for (let s = 1; s <= 20; s++) {
      const g = fairGroups(PINEHURST.players, { keep: KARL_ERIC, rng: rngOf(s) });
      expect(g.map((x) => x.length)).toEqual([4, 4, 4, 4]);
      expect(new Set(g.flat()).size).toBe(16);
      expect(clashes(g, PINEHURST.players)).toBe(0);
      expect(g.find((x) => x.includes(id("Karl")))).toContain(id("Eric"));
      const avg = g.map((x) => groupAverage(x, PINEHURST.players));
      expect(Math.max(...avg) - Math.min(...avg)).toBeLessThan(2.5);
    }
  });

  it("never puts the four highest, or one low with three of the highest, in a group", () => {
    const high = new Set(["Scott", "Chuck", "Dan", "Mark"].map(id));
    for (let s = 1; s <= 20; s++) {
      for (const g of fairGroups(PINEHURST.players, { rng: rngOf(s) })) expect(g.filter((x) => high.has(x)).length).toBe(1);
    }
  });

  it("for any size of field: everyone once, sizes within one, no quarter doubled", () => {
    for (let n = 1; n <= 26; n++) {
      const p = field(n), g = fairGroups(p, { rng: rngOf(n), tries: 12 });
      expect(new Set(g.flat()).size, `${n}`).toBe(n);
      const sizes = g.map((x) => x.length);
      expect(Math.max(...sizes) - Math.min(...sizes), `${n}`).toBeLessThanOrEqual(1);
      expect(Math.max(...sizes), `${n}`).toBeLessThanOrEqual(4);
      expect(clashes(g, p), `${n} players`).toBe(0);
    }
    expect(fairGroups([])).toEqual([]);
  });

  it("is short in the middle of an uneven field, so a threesome still has a low and a high", () => {
    for (const n of [14, 15, 18, 19]) {
      const p = field(n), { quarter } = quarters(p);
      for (const g of fairGroups(p, { rng: rngOf(3) })) {
        const q = g.map((x) => quarter.get(x));
        expect(q).toContain(0);
        expect(q).toContain(3);
      }
    }
  });
});

describe("keeping people together", () => {
  it("works for a pair from the same quarter", () => {
    const p = field(16);
    for (let s = 1; s <= 10; s++) {
      const g = fairGroups(p, { keep: [[1, 2]], rng: rngOf(s) });
      expect(g.find((x) => x.includes(1))).toContain(2);
      expect(new Set(g.flat()).size).toBe(16);
      // One quarter doubled in their group, and one in the group that makes up for it. No more.
      expect(clashes(g, p)).toBeLessThanOrEqual(2);
    }
  });

  it("works for several pairs, a run of three, and threesomes", () => {
    const g = fairGroups(field(14), { keep: [[1, 14], [2, 3], [3, 9], [5, 6]], rng: rngOf(4) });
    for (const pair of [[1, 14], [2, 3], [3, 9], [5, 6]]) expect(g.find((x) => x.includes(pair[0]))).toContain(pair[1]);
    expect(new Set(g.flat()).size).toBe(14);
  });

  it("still seats everyone when the pairs can't all fit", () => {
    const g = fairGroups(field(9), { keep: [[1, 2], [3, 4], [5, 6], [7, 8]], rng: rngOf(1) });
    expect(new Set(g.flat()).size).toBe(9);
    expect(g.map((x) => x.length)).toEqual([3, 3, 3]);
    const five = fairGroups(field(8), { keep: [[1, 2], [2, 3], [3, 4], [4, 5]], rng: rngOf(1) });
    expect(new Set(five.flat()).size).toBe(8);
  });

  it("reads the stored pairs, ignoring anyone who has left", () => {
    const e = { players: field(4), keepTogether: [{ ids: [1, 2] }, { ids: [3, 99] }, { ids: ["3", "4"] }, { ids: [1, 1] }, {}, null] };
    expect(keptPairs(e)).toEqual([[1, 2], [3, 4]]);
    expect(keptPairs({})).toEqual([]);
  });
});

describe("players without an index", () => {
  it("count as the middle of the field", () => {
    const p = field(16); p[0].hcpIndex = null; p[1].hcpIndex = "";
    const { quarter, index } = quarters(p);
    expect(quarter.get(1)).toBeGreaterThan(0);
    expect(index.get(1)).toBe(index.get(2));
    expect(quarter.get(1)).toBeLessThan(3);
    expect(new Set(fairGroups(p, { rng: rngOf(1) }).flat()).size).toBe(16);
  });
  it("a whole field without one still gets groups", () => {
    const g = fairGroups(field(13).map((p) => ({ ...p, hcpIndex: null })), { rng: rngOf(1) });
    expect(g.map((x) => x.length)).toEqual([4, 3, 3, 3]);
    expect(groupAverage(g[0], field(13).map((p) => ({ ...p, hcpIndex: null })))).toBe(null);
  });
});

describe("not repeating partners", () => {
  it("splits up people who've already played together", () => {
    for (let s = 1; s <= 10; s++) {
      const one = fairGroups(PINEHURST.players, { keep: KARL_ERIC, rng: rngOf(s) });
      const seen = sharedGroups({ 1: toPairingsObject(one) }, [1]);
      const two = fairGroups(PINEHURST.players, { keep: KARL_ERIC, seen, rng: rngOf(s + 100) });
      // Karl and Eric don't count; four groups of four can't quite avoid everybody else.
      expect(repeatCount(two, seen, KARL_ERIC)).toBeLessThanOrEqual(1);
      expect(clashes(two, PINEHURST.players)).toBe(0);
    }
  });
  it("counts pairs across the rounds it's given", () => {
    const seen = sharedGroups({ 1: { 0: [1, 2, 3] }, 2: { 0: [1, 2] }, 3: { 0: [1, 3] } }, [1, 2]);
    expect(seen.get("1|2")).toBe(2);
    expect(seen.get("1|3")).toBe(1);
    expect(repeatCount([[1, 2, 3]], seen, [[2, 1]])).toBe(2);
  });
});

describe("mix them up again", () => {
  it("gives a different answer, just as fair, every time", () => {
    let now = fairGroups(PINEHURST.players, { rng: rngOf(1) });
    const seen = new Set([same(now)]);
    for (let s = 2; s <= 9; s++) {
      const next = fairGroups(PINEHURST.players, { avoid: now, rng: rngOf(s) });
      expect(same(next)).not.toBe(same(now));
      expect(clashes(next, PINEHURST.players)).toBe(0);
      now = next; seen.add(same(now));
    }
    expect(seen.size).toBeGreaterThan(4);
  });
  it("is repeatable with the same rng", () => {
    const opts = () => ({ keep: KARL_ERIC, rng: rngOf(42) });
    expect(fairGroups(PINEHURST.players, opts())).toEqual(fairGroups(PINEHURST.players, opts()));
  });
  it("copes when there's only one answer", () => {
    const g = fairGroups(field(4), { rng: rngOf(1) });
    expect(fairGroups(field(4), { avoid: g, rng: rngOf(2) })).toEqual(g);
  });
  it("is quick enough for a phone", () => {
    const t = performance.now();
    for (let i = 0; i < 5; i++) fairGroups(PINEHURST.players, { keep: KARL_ERIC, rng: rngOf(i + 1) });
    expect((performance.now() - t) / 5).toBeLessThan(150);
  });
});

describe("trading places", () => {
  const g = [[1, 2], [3, 4]];
  it("swaps across groups, keeping everyone's spot", () => {
    expect(swapPlayers(g, 1, 4)).toEqual([[4, 2], [3, 1]]);
    expect(swapPlayers(g, 4, 1)).toEqual([[4, 2], [3, 1]]);
  });
  it("swaps with someone who has no group", () => {
    expect(swapPlayers(g, 9, 2)).toEqual([[1, 9], [3, 4]]);
    expect(swapPlayers(g, 2, 9)).toEqual([[1, 9], [3, 4]]);
  });
  it("does nothing within a group, or for two with no group", () => {
    expect(swapPlayers(g, 1, 2)).toBe(g);
    expect(swapPlayers(g, 8, 9)).toBe(g);
    expect(swapPlayers(g, 1, 1)).toBe(g);
  });
});

describe("the final round, by the standings", () => {
  const COURSE = { par: Array(18).fill(4), si: Array.from({ length: 18 }, (_, i) => i + 1), slope: 113, rating: 72 };
  // Player i shoots i over on every full round they've played.
  const weekend = (n, played = () => 1) => ({
    players: field(n).map((p) => ({ ...p, hcpIndex: 0 })), courses: { c: COURSE },
    rounds: Object.fromEntries([1, 2, 3].map((r) => [r, { courseId: "c",
      scores: Object.fromEntries(field(n).filter((p) => played(p.id) >= r).map((p) => [p.id, [4 + p.id, ...Array(17).fill(4)]])) }])),
  });

  it("handles any size of field, leaders together", () => {
    for (let n = 1; n <= 24; n++) {
      const g = finalGroups(weekend(n));
      expect(Object.values(g).flat(), `${n}`).toEqual(field(n).map((p) => p.id));
    }
    expect(Object.values(finalGroups(weekend(16))).map((x) => x.length)).toEqual([4, 4, 4, 4]);
    expect(Object.values(finalGroups(weekend(13))).map((x) => x.length)).toEqual([4, 3, 3, 3]);
  });
  it("puts anyone without a full round at the end instead of leaving them out", () => {
    const g = Object.values(finalGroups(weekend(14, (i) => (i <= 2 ? 0 : 1))));
    expect(g.flat()).toHaveLength(14);
    expect(g[0]).toEqual([3, 4, 5, 6]);
    expect(g.flat().slice(-2).sort()).toEqual([1, 2]);
  });
  it("doesn't put one round ahead of two", () => {
    const g = Object.values(finalGroups(weekend(8, (i) => (i === 1 ? 1 : 2))));
    expect(g.flat()).toEqual([2, 3, 4, 5, 6, 7, 8, 1]);
  });
  it("is null until someone has a full round", () => {
    expect(finalGroups(weekend(16, () => 0))).toBe(null);
    expect(finalGroups(PINEHURST)).toBe(null);      // a few holes isn't a round
    expect(finalGroups({ players: [] })).toBe(null);
  });
  it("still works for the 2026 field", () => {
    const g = Object.values(finalGroups(POCONO));
    expect(g.map((x) => x.length)).toEqual([4, 4, 4]);
    expect(new Set(g.flat()).size).toBe(12);
  });
});
