import { describe, it, expect } from "vitest";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";
import { validateCourse, parTotal, groupByCourse } from "../src/lib/courseLibrary.js";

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
});
