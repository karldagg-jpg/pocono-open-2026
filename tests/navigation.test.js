import { describe, it, expect } from "vitest";
import {
  SECTIONS, LABELS, ORGANIZER_SCREENS, SETUP_SCREENS, MORE_GROUPS, UNLOCK_SCREEN, backTo,
  visible, sectionOf, sectionTabs, sectionHome, moreMenu, isFullScreen,
} from "../src/lib/navigation.js";

const all = SECTIONS.flatMap((s) => s.screens);

describe("sections", () => {
  it("has five buttons along the bottom", () => {
    expect(SECTIONS.map((s) => s.label)).toEqual(["Home", "Score", "Board", "Money", "More"]);
  });

  it("puts each screen in exactly one section", () => {
    expect(all).toHaveLength(new Set(all).size);
  });

  it("names every screen", () => {
    for (const s of all) expect(LABELS[s], s).toBeTruthy();
    expect(LABELS.setup).toBe("Players");
    expect(LABELS.scatts).toBe("Scats");
  });

  it("knows which section each screen is in", () => {
    expect(sectionOf("home")).toBe("home");
    expect(sectionOf("scoring")).toBe("score");
    for (const s of ["live", "leaderboard", "scatts"]) expect(sectionOf(s)).toBe("board");
    expect(sectionOf("winnings")).toBe("money");
    for (const s of ["more", "thursday", "sixies", "casual", "replay", "record", "organize", "setup", "courses", "games", "pairings", "tripinfo", "buyins", "indexreq", "advanced"]) expect(sectionOf(s)).toBe("more");
    expect(sectionOf("nonsense")).toBe("home");
  });

  it("opens each section on its first screen", () => {
    expect(SECTIONS.map((s) => sectionHome(s.id))).toEqual(["home", "scoring", "live", "winnings", "more"]);
  });

  it("puts Board · Scats across the top of Board, and leaves Money on its own", () => {
    expect(sectionTabs("board")).toEqual(["live", "scatts", "bestball"]);
    expect(sectionTabs("board", { hide: ["bestball"] })).toEqual(["live", "scatts"]);
    expect(sectionTabs("board").map((s) => LABELS[s])).toEqual(["Board", "Scats", "Best ball"]);
    expect(sectionTabs("money")).toEqual(["winnings"]);
  });

  it("has no tab row in Home, Score or More", () => {
    expect(sectionTabs("home")).toEqual(["home"]);
    expect(sectionTabs("score")).toEqual(["scoring"]);
    expect(sectionTabs("more", { organizerTools: true })).toEqual([]);
  });
});

describe("the More menu", () => {
  it("groups the weekend games, the look back, then organizer tools", () => {
    expect(MORE_GROUPS.map((g) => g.title)).toEqual(["Weekend games", "Look back", "Organizer"]);
    const m = moreMenu({ organizerTools: true });
    expect(m.map((g) => g.screens)).toEqual([["thursday", "sixies", "casual"], ["replay", "record"], ["organize"]]);
    expect(m.every((g) => !g.locked)).toBe(true);
  });

  it("hides organizer tools from players, leaving a way to unlock them", () => {
    const m = moreMenu({ organizerTools: false });
    const org = m.find((g) => g.id === "organizer");
    expect(org.screens).toEqual([]);
    expect(org.locked).toBe(true);
    for (const s of ORGANIZER_SCREENS) expect(visible(s)).toBe(false);
    expect(m.flatMap((g) => g.screens)).toEqual(["thursday", "sixies", "casual", "replay", "record"]);
  });

  it("unlocks through an organizer screen — the existing sign-in or PIN", () => {
    expect(ORGANIZER_SCREENS).toContain(UNLOCK_SCREEN);
  });

  it("goes back to Setup from a setup screen, and to More from the rest", () => {
    for (const s of SETUP_SCREENS) expect(backTo(s), s).toBe("organize");
    for (const s of ["organize", "thursday", "sixies", "casual", "replay"]) expect(backTo(s), s).toBe("more");
    for (const s of ["home", "scoring", "live", "winnings", "more"]) expect(backTo(s), s).toBe(null);
  });

  it("never hides what players use", () => {
    for (const s of ["home", "scoring", "live", "scatts", "winnings", "record", "thursday", "sixies", "casual", "replay"]) {
      expect(visible(s, { organizerTools: false }), s).toBe(true);
    }
  });

  it("lets an organizer reach every screen", () => {
    const reach = new Set([
      ...SECTIONS.map((s) => sectionHome(s.id)),
      ...SECTIONS.flatMap((s) => sectionTabs(s.id, { organizerTools: true })),
      ...moreMenu({ organizerTools: true }).flatMap((g) => g.screens),
      ...SETUP_SCREENS,   // from the Setup page; tests/organizeScreen.test.jsx taps through it
    ]);
    expect(all.filter((s) => !reach.has(s))).toEqual([]);
  });
});

describe("full screen", () => {
  it("is only Scoring on course", () => {
    expect(isFullScreen("scoring", { onCourse: true })).toBe(true);
    expect(isFullScreen("scoring", { onCourse: false })).toBe(false);
    expect(isFullScreen("live", { onCourse: true })).toBe(false);
    expect(isFullScreen("home", { onCourse: true })).toBe(false);
  });

  it("isn't while the New weekend screen is open", () => {
    expect(isFullScreen("scoring", { onCourse: true, newWeekendOpen: true })).toBe(false);
  });
});
