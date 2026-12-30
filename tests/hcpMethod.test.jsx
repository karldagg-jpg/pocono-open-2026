import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { methodOf, useIndexFor, strokesPreview, shortCourse, METHODS } from "../src/lib/hcpMethod.js";
import { HcpMethodPicker } from "../src/components/GamesScreen.jsx";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";

const tee = (course, tees) => ENTRIES.find((e) => e.course.startsWith(course) && e.tees === tees);
const rounds = [
  { id: "1", course: tee("Southern Pines", "White") },
  { id: "2", course: tee("Mid Pines", "Regular") },
  { id: "3", course: tee("Tobacco Road", "Disc/Plow") },
];
const players = [
  { id: 1, name: "Karl", hcpIndex: 10.3 }, { id: 2, name: "Jake", hcpIndex: 8.5 },
  { id: 3, name: "Scott", hcpIndex: 24.9 }, { id: 4, name: "Rob", hcpIndex: 17.8 },
  { id: 5, name: "New guy", hcpIndex: "" },
];

describe("handicap method", () => {
  it("reads the stored flag — missing means index, as before", () => {
    expect(methodOf(undefined)).toBe("index");
    expect(methodOf(true)).toBe("index");
    expect(methodOf(false)).toBe("course");
    expect(useIndexFor("course")).toBe(false);
    expect(useIndexFor("index")).toBe(true);
    expect(METHODS.map((m) => m.id)).toEqual(["course", "index"]);
  });

  it("index: everyone plays their rounded index on every course", () => {
    const rows = strokesPreview(players, rounds, "index");
    expect(rows.map((r) => r.name)).toEqual(["Jake", "Karl", "Rob", "Scott", "New guy"]);
    expect(rows.slice(0, 4).map((r) => r.strokes)).toEqual([[9, 9, 9], [10, 10, 10], [18, 18, 18], [25, 25, 25]]);
  });

  it("course: slope and rating change strokes per course", () => {
    const rows = strokesPreview(players, rounds, "course");
    const karl = strokesPreview([players[0]], rounds, "course")[0];
    // 10.3 × slope/113 + rating − par
    expect(karl.strokes).toEqual([
      Math.round(10.3 * 131 / 113 + 68.9 - 71),
      Math.round(10.3 * 136 / 113 + 70.4 - 72),
      Math.round(10.3 * 136 / 113 + 70.0 - 71),
    ]);
    expect(rows[3].strokes.every((s) => s > 25)).toBe(true);
  });

  it("lists players with no index last, and shows — for a round with no course", () => {
    const rows = strokesPreview(players, [{ id: "1", course: null }], "course");
    expect(rows.at(-1)).toMatchObject({ name: "New guy", index: null });
    expect(strokesPreview(players, rounds, "index").at(-1).strokes).toEqual([null, null, null]);
    expect(rows[0].strokes).toEqual([null]);
    expect(strokesPreview([], rounds, "course")).toEqual([]);
  });

  it("shows every player in the table, not a sample", () => {
    const field = Array.from({ length: 16 }, (_, i) => ({ id: i, name: `Player ${i}`, hcpIndex: i + 5 }));
    for (const method of ["course", "index"]) {
      const html = renderToStaticMarkup(<HcpMethodPicker method={method} onChange={() => {}} players={field} rounds={rounds} />);
      for (const p of field) expect(html).toContain(`>${p.name}<`);
      expect(html.match(/<tr/g)).toHaveLength(17);
    }
  });

  it("shortens course names for the column headers", () => {
    expect(rounds.map((r) => shortCourse(r.course))).toEqual(["Southern Pines", "Mid Pines", "Tobacco Road"]);
    expect(shortCourse(null)).toBe("—");
  });

  it("renders a two-way switch with the chosen side checked", () => {
    const html = renderToStaticMarkup(<HcpMethodPicker method="course" onChange={() => {}} players={players} rounds={rounds} />);
    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/aria-checked="true"[^>]*>Course handicap/);
    expect(html).toMatch(/aria-checked="false"[^>]*>Handicap index/);
    expect(html).toContain("Southern Pines");
    expect(html).toContain("slope and rating");
    expect(html).not.toContain('type="checkbox"');
  });
});
