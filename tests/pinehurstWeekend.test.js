import { describe, it, expect } from "vitest";
import fs from "fs";
import { buildWeekend, ROUND_COURSES, LABEL, TARGET_YARDS } from "../scripts/create-pinehurst-2027.mjs";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";

const pocono = JSON.parse(fs.readFileSync("archives/pocono-2026.json", "utf8"));
const src = pocono.event || pocono.weekend || pocono;
const w = buildWeekend(src);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const libIds = new Set(ENTRIES.map((e) => `c_ph27_${slug(e.course)}_${slug(e.tees)}`));

describe("Pinehurst Invitational setup", () => {
  it("is named and dated", () => {
    expect(w.name).toBe(LABEL);
    expect(w.dates).toBe("May 21–23, 2027");
    expect(w.startDate).toBe("2027-05-21");
  });

  it("brings the 2026 field and buy-in, and none of 2026's results", () => {
    expect(w.players.map((p) => p.name)).toEqual(src.players.map((p) => p.name));
    expect(w.expectedPlayers).toBe(src.players.length);
    expect(w.weekendBuyIn).toBe(src.weekendBuyIn ?? 100);
    expect(w.pairings).toEqual({});
    for (const r of [1, 2, 3]) expect(w.rounds[r].scores).toEqual({});
    expect(w.sixies).toBeUndefined();
  });

  it("plays Southern Pines, Mid Pines, Tobacco Road in that order, on tees in the library", () => {
    expect(Object.keys(w.rounds)).toEqual(["1", "2", "3"]);
    expect([1, 2, 3].map((r) => w.rounds[r].courseId)).toEqual([ROUND_COURSES[1], ROUND_COURSES[2], ROUND_COURSES[3]]);
    for (const cid of Object.values(ROUND_COURSES)) expect(libIds.has(cid), cid).toBe(true);
  });

  it("plays the tees closest to 6,000 yards at each course", () => {
    const total = (e) => e.yards.reduce((a, b) => a + b, 0);
    const idOf = (e) => `c_ph27_${slug(e.course)}_${slug(e.tees)}`;
    const courses = [...new Set(ENTRIES.map((e) => e.course))];
    const closest = courses.map((c) => ENTRIES.filter((e) => e.course === c)
      .sort((a, b) => Math.abs(total(a) - TARGET_YARDS) - Math.abs(total(b) - TARGET_YARDS))[0]);
    expect([1, 2, 3].map((r) => ROUND_COURSES[r])).toEqual(closest.map(idOf));
    expect(closest.map((e) => e.tees)).toEqual(["White", "Regular", "Disc/Plow"]);
  });

  it("keeps the scats pots adding up to the same total across the three rounds", () => {
    const sum = (o) => Object.values(o || {}).reduce((t, v) => t + v, 0);
    expect(sum(w.games.scatts?.potByRound)).toBe(sum(src.games.scatts?.potByRound));
  });
});
