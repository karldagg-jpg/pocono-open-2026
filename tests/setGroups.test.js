import { describe, it, expect } from "vitest";
import { GROUPS, groupIds } from "../scripts/set-groups.mjs";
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
  it("refuses a missing, doubled or extra player", () => {
    expect(() => groupIds(players.slice(1))).toThrow();
    expect(() => groupIds([...players, { id: 99, name: "Karl" }])).toThrow();
    expect(() => groupIds([...players, { id: 99, name: "New" }])).toThrow();
  });
});
