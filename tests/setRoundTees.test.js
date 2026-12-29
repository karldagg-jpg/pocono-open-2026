import { describe, it, expect } from "vitest";
import { teesPlan } from "../scripts/set-round-tees.mjs";

const wanted = { 1: "sp_white", 2: "mp_regular", 3: "tr_discplow" };
const lib = { sp_white: {}, mp_regular: {}, tr_discplow: {} };

describe("set-round-tees plan", () => {
  it("moves rounds with no scores", () => {
    const ev = { rounds: { 1: { courseId: "sp_blue", scores: {} }, 2: { courseId: "mp_ross" }, 3: { courseId: "tr_disc", scores: {} } } };
    const p = teesPlan(ev, wanted, lib);
    expect(p.move.map((m) => [m.round, m.to])).toEqual([["1", "sp_white"], ["2", "mp_regular"], ["3", "tr_discplow"]]);
    expect(p.skipped).toEqual([]);
  });

  it("leaves a round with scores alone", () => {
    const ev = { rounds: { 1: { courseId: "mp_regular", scores: { a: [5, 3, 0] } }, 2: { courseId: "mp_ross", scores: {} }, 3: { courseId: "tr_discplow" } } };
    const p = teesPlan(ev, wanted, lib);
    expect(p.skipped).toEqual([{ round: "1", courseId: "mp_regular", wanted: "sp_white" }]);
    expect(p.move.map((m) => m.round)).toEqual(["2"]);
    expect(p.same).toEqual(["3"]);
  });

  it("all-zero score rows don't count as scores", () => {
    const ev = { rounds: { 1: { courseId: "x", scores: { a: Array(18).fill(0) } }, 2: { courseId: "mp_regular" }, 3: { courseId: "tr_discplow" } } };
    expect(teesPlan(ev, wanted, lib).move.map((m) => m.round)).toEqual(["1"]);
  });

  it("skips tees that aren't in the library", () => {
    const ev = { rounds: { 1: { courseId: "x" }, 2: { courseId: "y" }, 3: { courseId: "z" } } };
    const p = teesPlan(ev, wanted, { sp_white: {} });
    expect(p.missing).toEqual(["2", "3"]);
  });
});
