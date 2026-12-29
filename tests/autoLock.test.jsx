// A round's handicaps lock when its last card is signed, and by hand from Setup.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import fs from "fs";
vi.mock("../src/firebase/client", () => ({ savePlayerScore: vi.fn(async () => {}), saveRoundCourse: vi.fn(async () => {}) }));
import ScoringScreen from "../src/components/ScoringScreen.jsx";
import OrganizeScreen from "../src/components/OrganizeScreen.jsx";
import { signFields, unsignFields, allCardsSigned } from "../src/lib/signOff.js";
import { autoLockFields, lockRoundFields, unlockFields, lockStatus, playersAtRound } from "../src/lib/handicapLock.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import { openScreen } from "./helpers/screen.js";

const COURSE = JSON.parse(fs.readFileSync("archives/pocono-2026.json", "utf8")).event.courses[1];
const LIB = { 1: COURSE };
const NAMES = ["Al", "Bo", "Cy", "Di", "Ed", "Fi", "Gu", "Hal"];
const A = [1, 2, 3, 4], B = [5, 6, 7, 8];
const full = (ids) => Object.fromEntries(ids.map((id) => [id, Array(18).fill(4)]));
const weekend = (scored = [...A, ...B], over = {}) => ({
  players: NAMES.map((name, i) => ({ id: i + 1, name, hcpIndex: 10 + i })), requireSignOff: true,
  rounds: { 1: { courseId: 1, scores: full(scored) }, 2: { courseId: 1, scores: {} } },
  pairings: { 1: { 0: A, 1: B }, 2: { 0: A, 1: B } }, games: {}, ...over,
});
const sign = (e, ...groups) => groups.reduce((x, g) => applyFields(x, signFields(x, 1, g, g[0], () => 5)), e);
const locks = (e, opts) => "rounds.1.hcpLock" in autoLockFields(e, LIB, 1, opts);

describe("when a round is finished", () => {
  it("needs every group in and signed", () => {
    expect(allCardsSigned(weekend(), 1)).toBe(false);
    expect(allCardsSigned(sign(weekend(), A), 1)).toBe(false);
    expect(allCardsSigned(sign(weekend(), A, B), 1)).toBe(true);
  });
  it("counts a group that hasn't teed off, or is part way round, as not finished", () => {
    expect(allCardsSigned(sign(weekend(A), A), 1)).toBe(false);
    const e = weekend(); e.rounds[1].scores[5] = [4, 4, 4];
    expect(allCardsSigned(sign(e, A, B), 1)).toBe(false);
  });
  it("isn't held up by one no-show, or by players in no group who didn't play", () => {
    expect(allCardsSigned(sign(weekend([1, 2, 3, ...B]), A, B), 1)).toBe(true);
    const e = weekend(); e.players.push({ id: 9, name: "Ike", hcpIndex: 5 });
    expect(allCardsSigned(sign(e, A, B), 1)).toBe(true);
    e.rounds[1].scores[9] = Array(18).fill(5);
    expect(allCardsSigned(sign(e, A, B), 1)).toBe(false);
  });
  it("stops counting a card whose score changed, or whose signature was taken back", () => {
    const e = sign(weekend(), A, B);
    expect(allCardsSigned(applyFields(e, unsignFields(1, A)), 1)).toBe(false);
    e.rounds[1].scores[1] = Array(18).fill(5);
    expect(allCardsSigned(e, 1)).toBe(false);
  });
  it("with no groups, waits for everyone's card", () => {
    const all = [...A, ...B];
    expect(allCardsSigned(sign(weekend(all, { pairings: {} }), all), 1)).toBe(true);
    expect(allCardsSigned(sign(weekend(A, { pairings: {} }), all), 1)).toBe(false);
    expect(allCardsSigned({ requireSignOff: true, rounds: { 1: {} } }, 1)).toBe(false);
  });
});

describe("the automatic lock", () => {
  it("saves that round's indexes and its course, and nothing else", () => {
    const f = autoLockFields(sign(weekend(), A, B), LIB, 1, { now: () => 7 });
    expect(Object.keys(f).sort()).toEqual(["courses.1", "rounds.1.hcpLock"]);
    expect(f["rounds.1.hcpLock"]).toEqual({ at: 7, indexes: { 1: 10, 2: 11, 3: 12, 4: 13, 5: 14, 6: 15, 7: 16, 8: 17 } });
  });
  it("keeps the round's indexes when one changes later, and the next round uses the new one", () => {
    let e = sign(weekend(), A, B); e = applyFields(e, autoLockFields(e, LIB, 1));
    e = applyFields(e, { players: e.players.map((p) => (p.id === 1 ? { ...p, hcpIndex: 3 } : p)) });
    expect(playersAtRound(e, 1)[0].hcpIndex).toBe(10);
    expect(playersAtRound(e, 2)[0].hcpIndex).toBe(3);
  });
  it("never replaces a lock, and leaves the organizer's unlock alone until a card is signed again", () => {
    let e = sign(weekend(), A, B); e = applyFields(e, lockRoundFields(e, LIB, 1));
    expect(locks(e, { again: true })).toBe(false);
    e = applyFields(e, unlockFields(1));
    expect(locks(e)).toBe(false);
    expect(locks(e, { again: true })).toBe(true);
  });
  it("doesn't touch weekends that don't sign cards", () => {
    expect(locks(sign(weekend(undefined, { requireSignOff: false }), A, B))).toBe(false);
  });
});

let ui, store, saveEvent;
beforeEach(() => {
  store = { "pocono:onCourse": "0" };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  saveEvent = vi.fn();
});
afterEach(async () => { await ui?.close(); ui = null; vi.unstubAllGlobals(); });
const scoring = async (event, meId, props) => { ui = await openScreen(<ScoringScreen event={event} library={LIB} saveEvent={saveEvent} onPickMe={() => {}} meId={meId} {...props} />); };
const keys = () => saveEvent.mock.calls.map((c) => Object.keys(c[1]).map((k) => k.split(".").slice(0, 3).join(".")).sort());

describe("signing on the Scoring screen", () => {
  it("only signs while another group is still out", async () => {
    await scoring(weekend(A), 1);
    await ui.tap(ui.find("button", "Sign the card")[0]);
    expect(keys()).toEqual([["rounds.1.signOff"]]);
  });
  it("locks in the same save as the last signature", async () => {
    await scoring(sign(weekend(), A), 5);
    await ui.tap(ui.find("button", "Sign the card")[0]);
    expect(keys()).toEqual([["courses.1", "rounds.1.hcpLock", "rounds.1.signOff"]]);
    expect(lockStatus(saveEvent.mock.calls[0][0], 1).locked).toBe(true);
  });
  it("catches two groups signing at the same moment", async () => {
    await scoring(sign(weekend(), A, B), 1);
    expect(keys()).toEqual([["courses.1", "rounds.1.hcpLock"]]);
  });
  it("doesn't lock from a phone that's only looking, or on an archived weekend", async () => {
    await scoring(sign(weekend(), A, B), null); await ui.close();
    await scoring(sign(weekend(), A, B), 1, { readOnly: true });
    expect(saveEvent).not.toHaveBeenCalled();
  });
  it("doesn't undo the organizer's unlock", async () => {
    await scoring(applyFields(sign(weekend(), A, B), unlockFields(1)), 1);
    expect(saveEvent).not.toHaveBeenCalled();
  });
  it("says nothing about handicaps until they're locked", async () => {
    await scoring(weekend(A), 1);
    expect(ui.text()).not.toMatch(/Handicaps (not )?locked/);
  });
});

describe("the lock on Setup", () => {
  const setup = async (event, props) => { ui = await openScreen(<OrganizeScreen event={event} library={LIB} saveEvent={saveEvent} onGo={() => {}} {...props} />); };
  const locked = () => { const e = sign(weekend(), A, B); return applyFields(e, lockRoundFields(e, LIB, 1)); };
  const button = (word) => ui.find("button", new RegExp(`^Handicap lock.*${word}$`));
  it("locks one day, with Undo", async () => {
    await setup(weekend());
    expect(button("Lock")).toHaveLength(2);
    await ui.tap(button("Lock")[0]);
    expect(keys()).toEqual([["courses.1", "rounds.1.hcpLock"]]);
    expect(ui.text()).toMatch(/Round 1 handicaps locked/);
    expect(ui.find("button", "Undo")).toHaveLength(1);
  });
  it("asks before unlocking", async () => {
    vi.stubGlobal("window", Object.assign(globalThis.window || {}, { confirm: vi.fn(() => false) }));
    await setup(locked());
    await ui.tap(button("Unlock")[0]);
    expect(saveEvent).not.toHaveBeenCalled();
    window.confirm.mockReturnValue(true);
    await ui.tap(button("Unlock")[0]);
    expect(saveEvent.mock.calls[0][1]).toEqual({ "rounds.1.hcpLock": null });
  });
  it("says whose index has changed since", async () => {
    const e = locked(); e.players[0].hcpIndex = 3;
    await setup(e);
    expect(ui.text()).toMatch(/Locked · Al played off 10, now 3/);
  });
  it("can't be changed on an archived weekend", async () => {
    await setup(locked(), { archived: true });
    expect(button("(Lock|Unlock)")).toHaveLength(0);
  });
});
