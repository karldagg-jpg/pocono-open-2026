import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { SECTIONS, ORGANIZER_SCREENS, SETUP_SCREENS, moreMenu, sectionTabs, sectionHome, currentScreen } from "../src/lib/navigation.js";

// Live and Casual were built, routed, deployed — and unreachable, because they
// were never added to the nav lists. Nothing failed: the build was clean, the
// tests passed, the code was live. It just couldn't be opened.
//
// This reads App.jsx as text rather than rendering it, because the question is
// about the source of truth for the nav, not about what React does with it.
const APP = fs.readFileSync(path.join(process.cwd(), "src/App.jsx"), "utf8");

// The fourteen screens the app had before the bottom bar. None may be lost:
// each still opens, itself or the screen it was folded into.
const ORIGINAL_TABS = ["live", "leaderboard", "scoring", "scatts", "winnings", "replay", "games", "pairings", "courses", "setup", "thursday", "sixies", "casual", "record"];

const screens = (() => {
  const m = /const SCREENS = \[([^\]]*)\]/.exec(APP);
  if (!m) throw new Error("could not find SCREENS in App.jsx");
  return [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]);
})();
const inSections = SECTIONS.flatMap((s) => s.screens);

// What an organizer can tap to: the bottom bar, the tabs in each section, and
// every row of the More menu — whose Setup row leads to the setup screens
// (tests/organizeScreen.test.jsx follows those links).
const reachable = new Set([
  ...SECTIONS.map((s) => sectionHome(s.id)),
  ...SECTIONS.flatMap((s) => sectionTabs(s.id)),
  ...moreMenu({ organizerTools: true }).flatMap((g) => g.screens),
  ...SETUP_SCREENS,
]);

describe("every screen can actually be opened", () => {
  it("still has every screen it had before the bottom bar", () => {
    for (const id of ORIGINAL_TABS) expect(screens, id).toContain(currentScreen(id));
  });

  it("puts every screen in exactly one section", () => {
    expect(screens.filter((id) => !inSections.includes(id))).toEqual([]);
    expect(inSections).toHaveLength(new Set(inSections).size);
  });

  it("navigates only to screens that exist", () => {
    for (const id of inSections) expect(screens, `nav lists "${id}" but App doesn't`).toContain(id);
  });

  it("lets an organizer reach every screen by tapping", () => {
    expect(screens.filter((id) => !reachable.has(id))).toEqual([]);
  });

  it("routes every screen to a component", () => {
    // A screen in the nav with no route renders a blank page.
    for (const id of screens) {
      expect(APP, `no route for "${id}"`).toMatch(new RegExp(`screen === "${id}"`));
    }
  });
});

describe("the old Leaderboard", () => {
  it("lands on the board's Weekend view, not a blank page or Home", () => {
    expect(currentScreen("leaderboard")).toBe("live");
    expect(APP).toMatch(/const to = currentScreen\(next\);\s*setScreenState\(SCREENS\.includes\(to\) \? to : "home"\);/);
    expect(APP).toMatch(/setBoardView\(next === "leaderboard" \? "weekend" : "today"\)/);
    expect(APP).toMatch(/<LiveScreen [^>]*startView=\{boardView\}/);
  });
});

describe("the layout", () => {
  it("opens on Home", () => {
    expect(APP).toMatch(/useState\("home"\)/);
  });

  it("has the bottom bar, the section tabs and the slim top bar", () => {
    expect(APP).toMatch(/<BottomNav /);
    expect(APP).toMatch(/<SectionTabs /);
    expect(APP).toMatch(/<SaveStatus>/);
  });

  it("keeps the old tab lists gone", () => {
    expect(APP).not.toMatch(/const PLAY = /);
    expect(APP).not.toMatch(/function NavBtn/);
  });

  it("keeps the getting-ready screens together behind organizer sign-in", () => {
    expect(ORGANIZER_SCREENS).toEqual(["organize", "setup", "courses", "games", "pairings", "tripinfo", "buyins", "indexreq", "advanced"]);
  });
});
