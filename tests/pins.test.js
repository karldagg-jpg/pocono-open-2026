import { describe, it, expect } from "vitest";
import fs from "fs";
import { access, pinNeeded, pinLevel, loadPins, rememberPin, setPinFields, SCORE_SCREENS } from "../src/lib/pins.js";
import { ORGANIZER_SCREENS } from "../src/lib/navigation.js";

const store = (init = {}) => { const s = { ...init }; return { s, getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } }; };
const BOTH = { adminPin: "1111", scorePin: "2222" };
const ONE = { adminPin: "1111" };
const OPEN = ["home", "live"];
const none = { legacy: false, admin: "", score: "" };

describe("the scoring PIN", () => {
  it("opens score entry and never an organizer screen", () => {
    const st = store();
    expect(pinLevel(BOTH, "2222")).toBe("score");
    rememberPin(none, "score", "2222", st);
    const known = loadPins(st);          // as after closing and reopening the app
    expect(access(BOTH, known)).toBe("score");
    for (const s of SCORE_SCREENS) expect(pinNeeded(BOTH, known, s, OPEN), s).toBe(false);
    for (const s of [...ORGANIZER_SCREENS, "replay"]) expect(pinNeeded(BOTH, known, s, OPEN), s).toBe(true);
    for (const s of SCORE_SCREENS) expect(ORGANIZER_SCREENS).not.toContain(s);
  });

  it("isn't mistaken for an organizer whatever changes later", () => {
    const known = { ...none, score: "2222" };
    for (const e of [ONE, BOTH, { ...BOTH, scorePin: "3333" }, { ...BOTH, adminPin: "4444" }]) expect(access(e, known)).not.toBe("admin");
  });

  it("stops working when it's changed or cleared", () => {
    const known = { ...none, score: "2222" };
    expect(access({ ...BOTH, scorePin: "3333" }, known)).toBe("none");
    expect(access(ONE, known)).toBe("none");
  });
});

describe("the organizer PIN", () => {
  it("opens everything", () => {
    const known = rememberPin(none, "admin", "1111", store());
    for (const s of [...ORGANIZER_SCREENS, ...SCORE_SCREENS]) expect(pinNeeded(BOTH, known, s, OPEN)).toBe(false);
  });
  it("isn't needed to score, only to set up", () => {
    for (const s of SCORE_SCREENS) expect(pinNeeded(ONE, none, s, OPEN), s).toBe(false);
    for (const s of ORGANIZER_SCREENS) expect(pinNeeded(ONE, none, s, OPEN), s).toBe(true);
    // ...unless a scoring PIN has been set.
    for (const s of SCORE_SCREENS) expect(pinNeeded(BOTH, none, s, OPEN), s).toBe(true);
    expect(pinNeeded(ONE, none, "home", OPEN)).toBe(false);
    expect(pinLevel(ONE, "")).toBe(null);
    expect(pinLevel(ONE, "2222")).toBe(null);
  });
  it("leaves a weekend with no PIN open to everyone, as before", () => {
    for (const s of [...ORGANIZER_SCREENS, "scoring"]) expect(pinNeeded({}, none, s, OPEN)).toBe(false);
    expect(pinNeeded({ scorePin: "2222" }, none, "scoring", OPEN)).toBe(false);
  });
});

describe("phones unlocked before there were two PINs", () => {
  const known = loadPins(store({ po_authed: "true" }));
  it("carry on until a scoring PIN is set, then have to say which they are", () => {
    expect(access(ONE, known)).toBe("admin");
    expect(access(BOTH, known)).toBe("none");
  });
  it("can't be made by the new code", () => {
    const st = store();
    rememberPin(rememberPin(none, "score", "2222", st), "admin", "1111", st);
    expect(st.s.po_authed).toBeUndefined();
  });
  it("survives storage that can't be read", () => {
    expect(loadPins({ getItem: () => { throw new Error("private"); } })).toEqual(none);
  });
});

describe("setting them", () => {
  it("sets and clears each, writing one field", () => {
    expect(setPinFields(ONE, "score", " 2222 ").fields).toEqual({ scorePin: "2222" });
    expect(setPinFields(BOTH, "score", "").fields).toEqual({ scorePin: null });
    expect(setPinFields(BOTH, "admin", "5555").fields).toEqual({ adminPin: "5555" });
  });
  it("clears the scoring PIN along with the organizer's", () => {
    expect(setPinFields(BOTH, "admin", "").fields).toEqual({ adminPin: null, scorePin: null });
    expect(setPinFields(ONE, "admin", "").fields).toEqual({ adminPin: null });
  });
  it("won't let them be the same, or set a scoring PIN alone", () => {
    expect(setPinFields(ONE, "score", "1111").ok).toBe(false);
    expect(setPinFields(BOTH, "admin", "2222").ok).toBe(false);
    expect(setPinFields({}, "score", "2222").ok).toBe(false);
  });
});

describe("App wiring", () => {
  const APP = fs.readFileSync("src/App.jsx", "utf8");
  it("uses no PIN at all once organizers sign in", () => {
    expect(APP).toMatch(/const needsPin = !gated && pinNeeded\(/);
    expect(APP).toMatch(/const canManage = gated \? organizer : authed;/);
    expect(APP).toMatch(/const authed = access\(event, pins\) === "admin";/);
  });
  it("lets anyone look back at the replay", () => {
    expect(APP).toMatch(/READ_ONLY_SCREENS = \[[^\]]*"replay"/);
  });
  it("keeps the handicap lock for organizers", () => {
    // It's on Setup, which only opens for an organizer.
    expect(ORGANIZER_SCREENS).toContain("organize");
    expect(APP).toMatch(/<OrganizeScreen\s[^>]*saveEvent=\{save\}/);
    expect(APP).not.toMatch(/canLock/);
  });
  it("turns what Undo takes away into a delete", () => {
    expect(APP).toMatch(/withDeletes\(patch, deleteField\)/);
  });
});
