import { describe, it, expect } from "vitest";
import { calcScatts } from "../src/lib/golfLogic.js";

// The group's rule: tied birdies kill the hole. It doesn't pass down to a net birdie.
const course = { par: Array(18).fill(4), si: Array.from({ length: 18 }, (_, i) => i + 1), slope: 113, rating: 72 };
const p = (id, hcpIndex) => ({ id, name: id, hcpIndex });
const hole1 = (scores) => {
  const players = [p("Karl", 10), p("Brett", 16), p("Brian", 12)];
  const cards = Object.fromEntries(Object.entries(scores).map(([k, g]) => [k, [g, ...Array(17).fill(0)]]));
  return calcScatts(cards, course, players, 10, true).holeResults[0];
};

describe("scats when birdies tie", () => {
  it("nobody wins, even with one lone net birdie behind them", () => {
    const h = hole1({ Karl: 3, Brett: 3, Brian: 4 });
    expect(h.winner).toBeNull();
    expect(h.tied.map((t) => t.name)).toEqual(["Karl", "Brett"]);
  });
  it("a lone birdie wins, and a lone net birdie wins with no birdies", () => {
    expect(hole1({ Karl: 3, Brett: 4, Brian: 4 }).winner.name).toBe("Karl");
    expect(hole1({ Karl: 5, Brett: 5, Brian: 4 }).winner.name).toBe("Brian");
  });
});
