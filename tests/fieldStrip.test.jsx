import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import ScoringScreen from "../src/components/ScoringScreen.jsx";
import FieldStrip from "../src/components/FieldStrip.jsx";
import { ENTRIES, idFor } from "../scripts/add-pinehurst-courses.mjs";
import { cloneWeekend } from "../src/lib/newWeekend.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const EV = archive.event;
const LIB = archive.library;
const id = (name) => EV.players.find((p) => p.name === name).id;
let store;
beforeEach(() => {
  store = { "pocono:onCourse": "1", "pocono:scoring": JSON.stringify({ round: 3, group: 0 }) };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const scoring = (props = {}) => text(<ScoringScreen event={EV} library={LIB} saveEvent={() => {}} {...props} />);

describe("the field strip while scoring", () => {
  it("shows under the scores on course, with everyone's place, score and progress", () => {
    const t = scoring();
    expect(t).toMatch(/The field · Round 3/);
    expect(t).toMatch(/T1 Steve E · F/);
    expect(t).toMatch(/3rd Karl \+4 · F/);
    // Below the entry rows and the Next button.
    expect(t.indexOf("The field")).toBeGreaterThan(t.indexOf("Round complete"));
  });

  it("puts you first as \"You\", with what you'd take as it stands", () => {
    store["pocono:meId"] = String(id("Steve"));
    const t = scoring();
    expect(t).toMatch(/The field · Round 3 swipe → Hide T1 You E · F/);
    expect(t).toMatch(/As it stands: 2 scats \$75 · 1st on low net \$250 — \$325 if it ended now\./);
  });

  it("takes who you are from the app when it knows", () => {
    expect(scoring({ meId: id("Jake") })).toMatch(/Hide T1 You E · F/);
  });

  it("asks who you are when it doesn't know, and leads with the group being scored", () => {
    const t = scoring();
    expect(t).toMatch(/Pick your name to see where you stand/);
    expect(t).not.toMatch(/As it stands/);
  });

  it("stays hidden once hidden", () => {
    store["pocono:fieldStrip"] = "0";
    const t = scoring();
    expect(t).toMatch(/The field · Round 3 Show/);
    expect(t).not.toMatch(/T1 Steve/);
  });

  it("isn't there on an archived weekend's read-only card", () => {
    expect(scoring({ readOnly: true })).not.toMatch(/The field/);
  });

  it("isn't there in the clubhouse view", () => {
    store["pocono:onCourse"] = "0";
    expect(scoring()).not.toMatch(/The field/);
  });

  it("survives storage that throws", () => {
    globalThis.localStorage = { getItem() { throw new Error("private mode"); }, setItem() { throw new Error("x"); }, removeItem() {} };
    expect(text(<FieldStrip event={EV} library={LIB} roundId={3} />)).toMatch(/T1 Steve/);
  });

  it("renders nothing for a round without a course", () => {
    const e = JSON.parse(JSON.stringify(EV)); e.rounds[3].courseId = null;
    expect(renderToStaticMarkup(<FieldStrip event={e} library={{}} roundId={3} />)).toBe("");
  });
});

describe("the hole line while scoring", () => {
  it("2026: par and how hard, no yards", () => {
    const c = EV.courses[EV.rounds[3].courseId];
    expect(scoring()).toMatch(new RegExp(`Hole 1 Par ${c.par[0]} · ${c.si[0]}(st|nd|rd|th) hardest`));
    expect(scoring()).not.toMatch(/yds/);
  });

  it("a Pinehurst weekend shows the yards for the tees it's playing", () => {
    const lib = Object.fromEntries(ENTRIES.map((e) => [idFor(e), e]));
    const mid = ENTRIES.find((e) => e.name === "Mid Pines Inn & Golf Club · Ross");
    const e = cloneWeekend(EV, { label: "Pinehurst", roundCount: 3 });
    e.rounds[1].courseId = idFor(mid);
    store["pocono:scoring"] = JSON.stringify({ round: 1, group: 0 });
    const t = text(<ScoringScreen event={e} library={lib} saveEvent={() => {}} />);
    expect(t).toMatch(/Hole 1 Par 4 · 375 yds · 5th hardest/);
  });

  it("the clubhouse view has the whole line", () => {
    store["pocono:onCourse"] = "0";
    expect(scoring()).toMatch(/Hole 1 · Par \d · [^·]+ · SI \d+/);
  });
});
