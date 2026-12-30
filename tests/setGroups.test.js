import { describe, it, expect } from "vitest";
import { GROUPS, groupIds } from "../scripts/set-groups.mjs";
import { quarters, groupAverage, repeatCount, sharedGroups } from "../src/lib/pairings.js";
const names = GROUPS[1].flat();
const players = names.map((name, i) => ({ id: i + 1, name }));
describe("Pinehurst groups", () => {
  it("puts all 16 in one group each day, Karl with Eric", () => {
    const g = groupIds(players);
    for (const r of [1, 2]) {
      expect(new Set(Object.values(g[r]).flat()).size).toBe(16);
      expect(GROUPS[r].find((x) => x.includes("Karl"))).toContain("Eric");
    }
  });
  it("has one from each quarter in every group, even averages and one repeat pair", () => {
    const now = { "Jake H": 8, "Jake D": 10.4, Karl: 10.6, Steve: 11.4, Brian: 11.8, Eric: 12.4, Chris: 15.6, Brett: 16, Barry: 17.1, Rob: 17.4, Chuck: 18, Russ: 19.3, Mark: 19.4, JC: 19.8, Dan: 20.5, Scott: 24.9 };
    const field = players.map((p) => ({ ...p, hcpIndex: now[p.name] }));
    const g = groupIds(field), { quarter } = quarters(field);
    const karl = field.find((p) => p.name === "Karl").id, eric = field.find((p) => p.name === "Eric").id;
    for (const r of [1, 2]) {
      for (const x of Object.values(g[r])) expect(x.map((i) => quarter.get(i)).sort()).toEqual([0, 1, 2, 3]);
      const avg = Object.values(g[r]).map((x) => groupAverage(x, field));
      expect(Math.max(...avg) - Math.min(...avg)).toBeLessThan(0.8);
    }
    expect(repeatCount(Object.values(g[2]), sharedGroups(g, [1]), [[karl, eric]])).toBe(1);
  });
  it("refuses a missing, doubled or extra player", () => {
    expect(() => groupIds(players.slice(1))).toThrow();
    expect(() => groupIds([...players, { id: 99, name: "Karl" }])).toThrow();
    expect(() => groupIds([...players, { id: 99, name: "New" }])).toThrow();
  });
});
