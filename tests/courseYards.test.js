import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  validateCourse, cleanEntry, parseHoleRow, holeProblems, yardsTotal, noYards, newTeesFrom, DEFAULT_PAR, DEFAULT_SI,
} from "../src/lib/courseLibrary.js";
import { snapshotCourse, freezeFields, libraryDiffers } from "../src/lib/courses.js";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const MID_MEDAL = ENTRIES.find((e) => e.name === "Mid Pines Inn & Golf Club · Medal");
const good = () => ({ course: "Pinehurst No. 2", tees: "Blue", slope: 138, rating: 75.1, par: [...DEFAULT_PAR], si: [...DEFAULT_SI] });
const YDS = [405, 185, 435, 315, 475, 495, 395, 175, 325, 515, 175, 405, 235, 365, 555, 445, 395, 415];

describe("yards are optional", () => {
  it("every course already in the library still passes, none of them with yards", () => {
    for (const [id, c] of Object.entries(archive.library)) {
      expect(c.yards, id).toBeUndefined();
      expect(validateCourse(c).ok, id).toBe(true);
    }
  });

  it("an empty yards row is the same as none", () => {
    expect(validateCourse({ ...good(), yards: Array(18).fill("") }).ok).toBe(true);
    expect(cleanEntry({ ...good(), yards: Array(18).fill("") })).not.toHaveProperty("yards");
    expect(cleanEntry(good())).not.toHaveProperty("yards");
  });

  it("a full row of yards passes and is kept, as numbers", () => {
    expect(validateCourse({ ...good(), yards: YDS }).ok).toBe(true);
    expect(cleanEntry({ ...good(), yards: YDS.map(String) }).yards).toEqual(YDS);
  });

  it("half a row says which holes are missing", () => {
    const y = [...YDS]; y[3] = ""; y[16] = undefined;
    expect(validateCourse({ ...good(), yards: y }).errors).toContain("Yards are missing on holes 4, 17 — fill in all 18 or leave the row empty.");
  });

  it("catches a typo'd yardage and names the hole", () => {
    const y = [...YDS]; y[5] = 4950;
    expect(validateCourse({ ...good(), yards: y }).errors).toContain("Yards run 40 to 800 a hole — check hole 6.");
    const z = [...YDS]; z[0] = 0; z[1] = 12;
    expect(validateCourse({ ...good(), yards: z }).errors).toContain("Yards run 40 to 800 a hole — check holes 1, 2.");
  });

  it("outlines the bad yards boxes on the grid", () => {
    const y = [...YDS]; y[5] = 4950; y[8] = "";
    expect([...holeProblems({ ...good(), yards: y }).yards]).toEqual([5, 8]);
    expect(holeProblems(good()).yards.size).toBe(0);
  });

  it("totals them, or says there are none", () => {
    expect(yardsTotal({ yards: YDS })).toBe(6710);
    expect(yardsTotal(good())).toBeNull();
    expect(noYards(undefined)).toBe(true);
  });

  it("new tees on a course start with no yards — they're per tee", () => {
    expect(newTeesFrom(MID_MEDAL).yards).toBeUndefined();
  });
});

describe("parseHoleRow — yards", () => {
  it("reads three-digit numbers", () => {
    expect(parseHoleRow("375 565 200 435 580 445 205 390 195", { kind: "yards" }).values).toEqual([375, 565, 200, 435, 580, 445, 205, 390, 195]);
  });

  it("drops the Out total pasted with the nine, thousands comma and all", () => {
    const r = parseHoleRow("558 392 152 535 333 148 411 178 427 3,134", { kind: "yards" });
    expect(r).toEqual({ values: [558, 392, 152, 535, 333, 148, 411, 178, 427], error: null });
  });

  it("drops Out, In and Total from a whole card row", () => {
    const row = "558 392 152 535 333 148 411 178 427 3,134 441 531 419 573 194 365 326 142 432 3,423 6,557";
    const r = parseHoleRow(row, { kind: "yards" });
    expect(r.error).toBeNull();
    expect(r.values).toEqual(ENTRIES.find((e) => e.tees === "Ripper").yards);
  });

  it("keeps a tenth number that isn't the total, and says so", () => {
    expect(parseHoleRow("375 565 200 435 580 445 205 390 195 400", { kind: "yards" }).error).toMatch(/Found 10 numbers/);
  });

  it("never splits yards run together the way par is", () => {
    expect(parseHoleRow("375565200", { kind: "yards" }).error).toMatch(/Found 1 number/);
  });

  it("leaves par and stroke index reading exactly as before", () => {
    expect(parseHoleRow("4,4,3,5,4,3,4,5,4,36").error).toMatch(/Found 10 numbers/);
    expect(parseHoleRow("1,234 5", { kind: "si" }).values).toEqual([1, 234, 5]);
  });
});

describe("the round's copy of the course carries its yards", () => {
  it("snapshotCourse keeps yards", () => {
    expect(snapshotCourse(MID_MEDAL).yards).toEqual(MID_MEDAL.yards);
    expect(snapshotCourse(archive.library[Object.keys(archive.library)[0]])).not.toHaveProperty("yards");
  });

  it("the first score of a round freezes the yards with everything else", () => {
    const ev = { rounds: { 1: { courseId: "mp", scores: {} } } };
    const f = freezeFields(ev, { mp: MID_MEDAL }, 1);
    expect(f["courses.mp"].yards).toEqual(MID_MEDAL.yards);
  });

  it("adding yards in the library doesn't flag a weekend as out of date — scoring hasn't changed", () => {
    const { yards, ...noY } = MID_MEDAL;
    expect(libraryDiffers({ courses: { mp: noY } }, { mp: MID_MEDAL }, "mp")).toBe(false);
  });
});
