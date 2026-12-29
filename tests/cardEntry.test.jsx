// Typing a whole paper card in at once.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import fs from "fs";
vi.mock("../src/firebase/client", () => ({ savePlayerScore: vi.fn(async () => {}), saveRoundCourse: vi.fn(async () => {}) }));
import ScoringScreen from "../src/components/ScoringScreen.jsx";
import { cardWith, cardTotals, changedIds, cardFields, cardUndo, cardUndoFields, nextHole, startHole } from "../src/lib/cardEntry.js";
import { signFields, signOffStatus } from "../src/lib/signOff.js";
import { lockRoundFields } from "../src/lib/handicapLock.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import { openScreen } from "./helpers/screen.js";

const COURSE = JSON.parse(fs.readFileSync("archives/pocono-2026.json", "utf8")).event.courses[1];
const LIB = { 1: COURSE };
const PAPER = [4, 5, 3, 6, 4, 4, 5, 3, 4, 5, 4, 12, 4, 3, 5, 4, 1, 6];
const weekend = (scores = {}, over = {}) => ({
  players: ["Al", "Bo", "Cy", "Di", "Ed", "Fi"].map((name, i) => ({ id: i + 1, name, hcpIndex: 10 })), requireSignOff: true,
  rounds: { 1: { courseId: 1, scores } }, pairings: { 1: { 0: [1, 2, 3], 1: [4, 5, 6] } }, games: {}, courses: { 1: COURSE }, ...over,
});

describe("the card being typed", () => {
  it("puts what's typed on top of what's there, blank as 0", () => {
    expect(cardWith([4, 4], { 1: 5, 2: 3 }).slice(0, 4)).toEqual([4, 5, 3, 0]);
    expect(cardWith(undefined, undefined)).toEqual(Array(18).fill(0));
  });
  it("adds up like the paper", () => {
    expect(cardTotals(PAPER)).toEqual({ out: 38, in: 44, total: 82 });
  });
  it("moves hole to hole and stops after the 18th", () => {
    expect([nextHole(0), nextHole(16), nextHole(17), nextHole(null)]).toEqual([1, 17, null, null]);
    expect([startHole([4, 4, ...Array(16).fill(0)]), startHole(PAPER)]).toEqual([2, 0]);
  });
  it("saves only cards that changed, and only for the group", () => {
    const e = weekend({ 1: PAPER });
    expect(changedIds(e.rounds[1].scores, { 1: { 0: 4 }, 2: { 0: 5 } })).toEqual(["2"]);
    expect(Object.keys(cardFields(e, 1, { 1: { 0: 4 }, 2: { 0: 5 }, 5: { 0: 5 } }, [1, 2, 3]))).toEqual(["rounds.1.scores.2"]);
  });
  it("keeps a score another phone put in on a hole that wasn't typed", () => {
    expect(cardFields(weekend({ 1: [4, 6] }), 1, { 1: { 0: 5 } }, [1])["rounds.1.scores.1"].slice(0, 3)).toEqual([5, 6, 0]);
  });
  it("undoes to exactly what was there, unless it's changed since", () => {
    const e = weekend({ 1: [4, 6] });
    const f = cardFields(e, 1, { 1: { 0: 5 }, 2: { 0: 3 } }, [1, 2]);
    const change = cardUndo(e, f, "x"), after = applyFields(e, f);
    expect(applyFields(after, cardUndoFields(after, change))).toEqual(e);
    expect(cardUndoFields(applyFields(after, { "rounds.1.scores.1": PAPER }), change)).toBe(null);
  });
});

let ui, store, event, saves, confirm, keydown;
beforeEach(() => {
  store = { "pocono:onCourse": "0" }; saves = [];
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  confirm = vi.fn(() => false);
  vi.stubGlobal("addEventListener", (n, f) => { if (n === "keydown") keydown = f; });
  globalThis.window ??= globalThis; globalThis.window.confirm = confirm;
});
afterEach(async () => { await ui?.close(); ui = null; vi.unstubAllGlobals(); });
const el = (props) => <ScoringScreen event={event} library={LIB} onPickMe={() => {}} {...props}
  saveEvent={(next, patch) => { event = next; if (patch !== true) saves.push(patch); }} />;
let shown;
const open = async (e, props) => { event = e; shown = props; ui = await openScreen(el(props)); };
const redraw = () => ui.show(el(shown));
const btn = (name) => ui.find("button", name)[0];
const start = async () => ui.tap(btn("Enter a full card"));
const enter = async (nums) => { for (const n of nums) { if (n > 9) await ui.tap(btn("10+")); await ui.tap(btn(`Score ${n}`)); } };

for (const onCourse of [false, true]) {
  it(`types a whole card and saves it once (${onCourse ? "on course" : "full card"})`, async () => {
    await open(weekend(), { meId: 2, onCourse });
    await start();
    await enter(PAPER);
    expect(ui.text()).toMatch(/Out 38/); expect(ui.text()).toMatch(/In 44/); expect(ui.text()).toMatch(/Total 82/);
    expect(saves).toEqual([]);
    await ui.tap(btn("Save Bo’s card"));
    expect(saves).toEqual([{ "rounds.1.scores.2": PAPER }]);
    await redraw();
    expect(ui.text()).toMatch(/Bo’s card saved/);
    await ui.tap(btn("Undo"));
    expect(event.rounds[1].scores).toEqual({});
  });
}

describe("the entry screen", () => {
  it("does several players in one save", async () => {
    await open(weekend(), { meId: 1 }); await start();
    await enter(PAPER); await ui.tap(btn("Cy")); await enter([4, 4]);
    await ui.tap(btn("Save 2 cards"));
    expect(Object.keys(saves[0])).toEqual(["rounds.1.scores.1", "rounds.1.scores.3"]);
    expect(saves).toHaveLength(1);
  });
  it("picks up where the card stopped", async () => {
    await open(weekend({ 1: PAPER.slice(0, 6) }), { meId: 1 }); await start();
    expect(ui.text()).toMatch(/12 holes blank/);
    await enter(PAPER.slice(6)); await ui.tap(btn("Save Al’s card"));
    expect(saves[0]["rounds.1.scores.1"]).toEqual(PAPER);
  });
  it("ignores taps after the 18th, and Erase goes back to it", async () => {
    await open(weekend(), { meId: 1 }); await start(); await enter(PAPER);
    await ui.tap(btn("Score 9"), { force: true });
    expect(ui.text()).toMatch(/Total 82/);
    await ui.tap(btn("Erase"));
    expect(ui.text()).toMatch(/1 hole blank/);
    await enter([5]);
    expect(ui.text()).toMatch(/Total 81/);
  });
  it("fixes one hole by tapping it", async () => {
    await open(weekend({ 1: PAPER, 2: PAPER, 3: PAPER }), { meId: 1 }); await start();
    await ui.tap(btn("Hole 4, 6")); await enter([5]); await ui.tap(btn("Save Al’s card"));
    expect(saves[0]["rounds.1.scores.1"]).toEqual(PAPER.map((n, i) => (i === 3 ? 5 : n)));
  });
  it("asks before leaving with unsaved scores, and not otherwise", async () => {
    await open(weekend(), { meId: 1 }); await start(); await ui.tap(btn("Close"));
    expect(confirm).not.toHaveBeenCalled();
    await start(); await enter([4]); await ui.tap(btn("Close"));
    expect(confirm).toHaveBeenCalledTimes(1); expect(ui.find("div", "Enter a full card")).toHaveLength(1);
    confirm.mockReturnValue(true); await ui.tap(btn("Close"));
    expect(ui.find("div", "Enter a full card")).toHaveLength(0);
    expect(saves).toEqual([]);
  });
  it("takes a computer's number keys", async () => {
    await open(weekend(), { meId: 1 }); await start();
    const { act } = await import("react");
    const press = (key, extra) => act(async () => keydown({ key, preventDefault: () => {}, ...extra }));
    await press("4"); await press("5"); await press("Backspace"); await press("6"); await press("7", { metaKey: true });
    await ui.tap(btn("Save Al’s card"));
    expect(saves[0]["rounds.1.scores.1"].slice(0, 3)).toEqual([4, 6, 0]);
  });
  it("keeps the course with the round's first scores, and Undo leaves that alone", async () => {
    await open(weekend({}, { courses: {} }), { meId: 1 }); await start(); await enter([4]); await ui.tap(btn("Save Al’s card"));
    expect(Object.keys(saves[0]).sort()).toEqual(["courses.1", "rounds.1.scores.1"]);
    await redraw(); await ui.tap(btn("Undo"));
    expect(Object.keys(saves[1])).toEqual(["rounds.1.scores.1"]);
  });
  it("won't undo over a score that's changed since", async () => {
    await open(weekend(), { meId: 1 }); await start(); await enter([4]); await ui.tap(btn("Save Al’s card"));
    event = applyFields(event, { "rounds.1.scores.1": PAPER }); await redraw(); await ui.tap(btn("Undo"));
    expect(saves).toHaveLength(1); expect(ui.text()).toMatch(/changed since/);
  });
});

describe("who can use it, and what it does to a signed card", () => {
  it("is for the group and the organizer", async () => {
    const has = async (props) => { await open(weekend(), props); const n = ui.find("button", "Enter a full card").length; await ui.close(); return n; };
    expect(await has({ meId: 1 })).toBe(1);
    expect(await has({ meId: null })).toBe(0);
    expect(await has({ meId: 1, readOnly: true })).toBe(0);
    expect(await has({ meId: null, organizer: true })).toBe(1);
    await open(weekend(), { meId: 1 }); await ui.tap(btn("Group 2"));
    expect(ui.find("button", "Enter a full card")).toHaveLength(0);
  });
  it("needs signing again after a change, and keeps the handicap lock", async () => {
    let e = weekend({ 1: PAPER, 2: PAPER, 3: PAPER });
    e = applyFields(e, signFields(e, 1, [1, 2, 3], 1)); e = applyFields(e, lockRoundFields(e, LIB, 1));
    await open(e, { meId: 1 }); await start();
    await ui.tap(btn("Hole 1, 4")); await enter([5]); await ui.tap(btn("Save Al’s card")); await redraw();
    expect(signOffStatus(event, 1)[0]).toMatchObject({ signed: null, stale: true });
    expect(event.rounds[1].hcpLock).toEqual(e.rounds[1].hcpLock);
    expect(ui.text()).toMatch(/The card changed after it was signed/);
    await ui.tap(btn("Undo"));
    expect(signOffStatus(event, 1)[0].signed.byName).toBe("Al");
  });
});
