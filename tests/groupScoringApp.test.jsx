// The whole app, with a pretend database: who the phone belongs to, and who
// counts as the organizer, as App works them out for Scoring.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";

const db = vi.hoisted(() => ({ event: null, index: {}, saved: "w1", others: [], opened: [], score: vi.fn(async () => {}) }));
vi.mock("firebase/firestore", () => ({
  onSnapshot: (_, cb) => { cb({ exists: () => true, data: () => db.event }); return () => {}; },
  setDoc: vi.fn(), updateDoc: vi.fn(async () => {}), deleteField: vi.fn(),
}));
vi.mock("../src/firebase/client", () => ({
  onAuth: () => () => {}, isSignInLink: () => false, completeOrganizerSignIn: vi.fn(), signOutOrganizer: vi.fn(), SIGNIN_EMAIL_KEY: "k",
  weekendDoc: () => ({}), setActiveWeekendId: (id) => { db.opened.push(id); }, getActiveWeekendId: () => "w1",
  getSavedWeekendId: () => db.saved, fetchIndex: async () => db.index, fetchWeekends: async (ids) => db.others.filter((w) => ids.includes(w.id)),
  subscribeIndex: (cb) => { cb(db.index, true); return () => {}; }, subscribeLibrary: (cb) => { cb({}); return () => {}; },
  saveIndexEntry: vi.fn(async () => {}), saveIndexField: vi.fn(), createWeekend: vi.fn(),
  savePlayerScore: db.score, saveRoundCourse: vi.fn(async () => {}),
}));
vi.mock("../src/components/UpdateBanner", () => ({ default: () => null }));
vi.mock("../src/components/WeatherCard", () => ({ default: () => null }));

import App from "../src/App.jsx";
import { meKey } from "../src/lib/myTrip.js";
import { openScreen } from "./helpers/screen.js";

const course = { name: "Test", slope: 113, rating: 72, par: Array(18).fill(4), si: Array.from({ length: 18 }, (_, i) => i + 1) };
const PIN = "organizer-word";
let store, ui, broken;
beforeEach(() => {
  store = {}; broken = false;
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null, removeItem: (k) => { delete store[k]; },
    setItem: (k, v) => { if (broken) throw new Error("private mode"); store[k] = String(v); },
  };
  globalThis.scrollTo = () => {}; globalThis.location = { href: "http://test/", pathname: "/", search: "" };
  if (!globalThis.navigator) vi.stubGlobal("navigator", { onLine: true });
  Object.assign(db, { saved: "w1", others: [], opened: [] });
  db.index = { w1: { label: "Test", archived: false } };
  db.event = {
    name: "Test", players: ["Al", "Bo", "Cy", "Di"].map((name, i) => ({ id: i + 1, name, hcpIndex: 10 })),
    courses: { 1: course }, rounds: { 1: { courseId: 1, scores: {} } }, pairings: { 1: { 0: [1, 2], 1: [3, 4] } }, games: {},
  };
  db.score.mockClear();
});
afterEach(async () => { await ui?.close(); ui = null; });

async function openScoring() {
  ui = await openScreen(<App />);
  await ui.tap(ui.get("button", /^\W*Scor(e|ing)$/));
}
const canScore = () => ui.find("button", "+").every((b) => !ui.props(b).disabled);

describe("Scoring in the app", () => {
  it("picking your name there unlocks your group, and Home's answer is kept too", async () => {
    await openScoring();
    expect(canScore()).toBe(false);
    await ui.choose(ui.get("select", "Who are you?"), 2);
    expect(store[meKey("w1")]).toBe("2");
    expect(canScore()).toBe(true);
    await ui.tap(ui.find("button", "+")[1]);
    expect(db.score.mock.calls[0].slice(0, 2)).toEqual([1, 2]);
  });

  it("works on a phone that can't save the answer", async () => {
    broken = true;
    await openScoring();
    await ui.choose(ui.get("select", "Who are you?"), 3);
    expect(canScore()).toBe(true);
  });

  it("uses the answer given on Home", async () => {
    store[meKey("w1")] = "4";
    await openScoring();
    expect(ui.text()).not.toMatch(/Only this group/);
    expect(canScore()).toBe(true);
    await ui.tap(ui.get("button", "Group 1"));
    expect(canScore()).toBe(false);
  });

  it("the organizer's PIN opens every group", async () => {
    db.event.adminPin = PIN; store.po_pin_organizer = PIN; store[meKey("w1")] = "4";
    await openScoring();
    await ui.tap(ui.get("button", "Group 1"));
    expect(ui.text()).toMatch(/Scoring this group as the organizer/);
    expect(canScore()).toBe(true);
  });

  it("with an organizer PIN, a phone without it scores only its own group", async () => {
    db.event.adminPin = PIN; store[meKey("w1")] = "4";
    await openScoring();
    await ui.tap(ui.get("button", "Group 1"));
    expect(canScore()).toBe(false);
  });

  it("the scoring PIN lets you score, not score every group", async () => {
    Object.assign(db.event, { adminPin: PIN, scorePin: "scorer-word" });
    store.po_pin_scoring = "scorer-word"; store[meKey("w1")] = "4";
    await openScoring();
    expect(canScore()).toBe(true);
    await ui.tap(ui.get("button", "Group 1"));
    expect(canScore()).toBe(false);
  });

  it("with no organizer PIN nobody is the organizer, even a phone an old PIN let in", async () => {
    store.po_authed = "true"; store.po_pin_organizer = "old-word"; store[meKey("w1")] = "4";
    await openScoring();
    await ui.tap(ui.get("button", "Group 1"));
    expect(ui.text()).toMatch(/Only this group can enter scores/);
    expect(canScore()).toBe(false);
    expect(ui.find("button", /^(Lock|Unlock)/)).toHaveLength(0);   // that's on Setup
  });

  it("an archived weekend stays read-only", async () => {
    db.index.w1.archived = true; store[meKey("w1")] = "4";
    await openScoring();
    expect(ui.text()).toMatch(/This weekend is archived/);
    expect(canScore()).toBe(false);
  });
});

describe("the weekend the app opens on", () => {
  const next = { id: "w2", event: { startDate: "2999-05-21", rounds: { 1: {} } } };
  it("moves to the next trip once last time's is archived", async () => {
    db.index = { w1: { label: "Old", archived: true }, w2: { label: "New", archived: false } }; db.others = [next];
    ui = await openScreen(<App />);
    expect(db.opened.at(-1)).toBe("w2");
  });
  it("moves a phone that has never opened one", async () => {
    db.index.w2 = { label: "New", archived: false }; db.others = [next]; db.saved = null;
    ui = await openScreen(<App />);
    expect(db.opened.at(-1)).toBe("w2");
  });
  it("otherwise stays where this phone was", async () => {
    db.index.w2 = { label: "New", archived: false }; db.others = [next];
    ui = await openScreen(<App />);
    expect(db.opened).toEqual(["w1"]);
  });
});
