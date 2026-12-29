import { describe, it, expect } from "vitest";
import { ENTRIES, planChanges, planWrites, checkReadBack, idFor } from "../scripts/add-pinehurst-courses.mjs";
import { validateCourse, parTotal, groupByCourse } from "../src/lib/courseLibrary.js";
import fs from "fs";
import path from "path";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));

const by = (course) => ENTRIES.filter((e) => e.course === course);
const front = (a) => a.slice(0, 9).reduce((s, v) => s + v, 0);

describe("Pinehurst 2027 courses", () => {
  it("every set of tees passes the Courses screen's checks with no warnings", () => {
    for (const e of ENTRIES) expect(validateCourse(e), e.name).toMatchObject({ ok: true, warnings: [] });
  });

  it("shows as three courses, tees grouped under each", () => {
    expect(groupByCourse(ENTRIES).map((g) => [g.course, g.entries.length])).toEqual([
      ["Southern Pines Golf Club", 4], ["Mid Pines Inn & Golf Club", 5], ["Tobacco Road Golf Club", 5],
    ]);
  });

  it("Southern Pines matches the club's card: par 35–36 = 71, hole 6 hardest", () => {
    const [e] = by("Southern Pines Golf Club");
    expect([front(e.par), parTotal(e)]).toEqual([35, 71]);
    expect(e.si.indexOf(1) + 1).toBe(6);
    expect(by("Southern Pines Golf Club").map((t) => [t.tees, t.rating, t.slope])).toEqual([
      ["Medal", 73.8, 139], ["Blue", 72, 135], ["White", 68.9, 131], ["Gold", 66.7, 121],
    ]);
  });

  it("Mid Pines matches the club's card: par 36–36 = 72, hole 6 hardest, 11 easiest", () => {
    const [e] = by("Mid Pines Inn & Golf Club");
    expect([front(e.par), parTotal(e)]).toEqual([36, 72]);
    expect(e.si.indexOf(1) + 1).toBe(6);
    expect(e.si.indexOf(18) + 1).toBe(11);
  });

  it("Tobacco Road: par 35–36 = 71, hole 9 hardest, 17 easiest", () => {
    const [e] = by("Tobacco Road Golf Club");
    expect([front(e.par), parTotal(e)]).toEqual([35, 71]);
    expect(e.si.indexOf(1) + 1).toBe(9);
    expect(e.si.indexOf(18) + 1).toBe(17);
  });

  it("names each entry the way the Courses screen does", () => {
    expect(ENTRIES[0].name).toBe("Southern Pines Golf Club · Medal");
  });

  it("every set of tees carries 18 holes of yards", () => {
    for (const e of ENTRIES) {
      expect(e.yards, e.name).toHaveLength(18);
      expect(e.yards.every((y) => Number.isInteger(y) && y > 0), e.name).toBe(true);
    }
  });

  // Checked against the cards (read 2026-12-29). Two printed totals don't add
  // up on the clubs' own cards, and the holes are what's stored:
  //  - Southern Pines Medal: holes 10–18 add to 3,315; the card prints IN 3,305
  //    and TOT 6,695. Its Lost Hole (135) is in no total.
  //  - Mid Pines Forward: holes 1–9 add to 2,455; the card prints OUT 2,405 and
  //    TOT 4,900.
  it("each tee's yards add up to the total on its scorecard", () => {
    const total = (e) => e.yards.reduce((a, b) => a + b, 0);
    expect(Object.fromEntries(ENTRIES.map((e) => [e.name, total(e)]))).toEqual({
      "Southern Pines Golf Club · Medal": 6705,
      "Southern Pines Golf Club · Blue": 6308,
      "Southern Pines Golf Club · White": 5935,
      "Southern Pines Golf Club · Gold": 5486,
      "Mid Pines Inn & Golf Club · Medal": 6710,
      "Mid Pines Inn & Golf Club · Ross": 6430,
      "Mid Pines Inn & Golf Club · Regular": 6100,
      "Mid Pines Inn & Golf Club · Executive": 5540,
      "Mid Pines Inn & Golf Club · Forward": 4950,
      "Tobacco Road Golf Club · Ripper": 6557,
      "Tobacco Road Golf Club · Disc": 6317,
      "Tobacco Road Golf Club · Disc/Plow": 6040,
      "Tobacco Road Golf Club · Plow": 5886,
      "Tobacco Road Golf Club · Points": 5302,
    });
  });

  it("Southern Pines and Mid Pines nines match the cards' Out and In", () => {
    const nines = (c) => by(c).map((e) => [e.tees, front(e.yards), e.yards.reduce((a, b) => a + b) - front(e.yards)]);
    expect(nines("Southern Pines Golf Club")).toEqual([
      ["Medal", 3390, 3315], ["Blue", 3143, 3165], ["White", 2929, 3006], ["Gold", 2710, 2776],
    ]);
    expect(nines("Mid Pines Inn & Golf Club")).toEqual([
      ["Medal", 3205, 3505], ["Ross", 3085, 3345], ["Regular", 2945, 3155], ["Executive", 2675, 2865], ["Forward", 2455, 2495],
    ]);
  });

  it("Tobacco Road's nines match the card's Out and In", () => {
    const tr = by("Tobacco Road Golf Club");
    expect(tr.map((e) => [e.tees, front(e.yards), e.yards.reduce((a, b) => a + b) - front(e.yards)])).toEqual([
      ["Ripper", 3134, 3423], ["Disc", 3032, 3285], ["Disc/Plow", 2934, 3106], ["Plow", 2845, 3041], ["Points", 2632, 2670],
    ]);
  });

  it("par 3s are the short holes on every tee", () => {
    for (const e of ENTRIES) {
      const p3 = e.yards.filter((_, i) => e.par[i] === 3);
      const rest = e.yards.filter((_, i) => e.par[i] !== 3);
      expect(Math.max(...p3), e.name).toBeLessThan(Math.min(...rest));
    }
  });
});

describe("the script against a library that already has the courses", () => {
  // The live library today: the 14 entries added in 1025f39, without yards,
  // alongside the courses already there.
  const withoutYards = () => {
    const lib = JSON.parse(JSON.stringify(archive.library));
    for (const e of ENTRIES) { const { yards, ...rest } = e; lib[idFor(e)] = rest; }
    return lib;
  };

  it("adds nothing new, and yards to all 14", () => {
    const plan = planChanges(withoutYards());
    expect(plan.add).toEqual([]);
    expect(plan.yards).toHaveLength(14);
    expect(plan.same).toEqual([]);
  });

  it("writes only the yards field of each, never the whole entry", () => {
    const writes = planWrites(planChanges(withoutYards()));
    expect(writes).toHaveLength(14);
    for (const [p, value] of writes) {
      expect(p).toHaveLength(2);
      expect(p[1]).toBe("yards");
      expect(value).toHaveLength(18);
    }
  });

  it("finds tees added by hand under another id, by name", () => {
    const lib = withoutYards();
    const sp = ENTRIES[0];
    lib.c_typed = lib[idFor(sp)];
    delete lib[idFor(sp)];
    const plan = planChanges(lib);
    expect(plan.yards.find((u) => u.entry === sp).id).toBe("c_typed");
  });

  it("leaves tees that already have yards alone, and runs again as a no-op", () => {
    const lib = withoutYards();
    for (const e of ENTRIES) lib[idFor(e)].yards = e.yards;
    expect(planWrites(planChanges(lib))).toEqual([]);
  });

  it("adds whole entries to a library that doesn't have them", () => {
    const plan = planChanges(archive.library);
    expect(plan.add).toHaveLength(14);
    expect(planWrites(plan)[0]).toEqual([[idFor(ENTRIES[0])], ENTRIES[0]]);
  });

  it("the read-back passes when only yards changed", () => {
    const before = withoutYards();
    const plan = planChanges(before);
    const after = JSON.parse(JSON.stringify(before));
    for (const u of plan.yards) after[u.id].yards = u.yards;
    expect(checkReadBack(before, after, plan)).toMatchObject({ ok: true });
  });

  it("the read-back fails if a yards write touched anything else, or something went missing", () => {
    const before = withoutYards();
    const plan = planChanges(before);
    const after = JSON.parse(JSON.stringify(before));
    for (const u of plan.yards) after[u.id].yards = u.yards;
    after[plan.yards[0].id].slope = 99;
    delete after[Object.keys(archive.library)[0]];
    const r = checkReadBack(before, after, plan);
    expect(r.ok).toBe(false);
    expect(r.changed).toEqual([plan.yards[0].entry.name]);
    expect(r.lost).toHaveLength(1);
    delete after[plan.yards[1].id].yards;
    expect(checkReadBack(before, after, plan).notSaved).toEqual([plan.yards[1].entry.name]);
  });
});
