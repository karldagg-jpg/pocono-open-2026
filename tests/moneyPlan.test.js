import { describe, it, expect } from "vitest";
import fs from "fs";
import {
  moneyPlan, gapText, parseDollars, scatsByRound, scatsFields, potFields, gameOnFields, splitEvenlyFields,
  birdiePool, birdiePoolFields, toggleOutFields, ctpHoleFields, ctpWinnerFields, buyInOpensOn, isOn,
} from "../src/lib/moneyPlan.js";
import { applyFields, ctpResultFields } from "../src/lib/fieldPatch.js";
import { calcWinnings } from "../src/lib/golfLogic.js";
import { settleWeekend, totalPots } from "../src/lib/settlement.js";
import { potBalance, weekendReadiness } from "../src/lib/weekendSetup.js";

const read = (f) => { const j = JSON.parse(fs.readFileSync(`archives/${f}`, "utf8")); return j.event || j; };
const PINEHURST = read("w_my8uwa5q-before-groups-2026-12-29.json");
const POCONO = read("pocono-2026.json");
const scatsPaid = (e) => Object.values(calcWinnings(e)).reduce((t, w) => t + w.scatts, 0);

describe("where the buy-ins go", () => {
  it("finds the $500 at Pinehurst that no pot holds", () => {
    const p = moneyPlan(PINEHURST);
    expect(p).toMatchObject({ players: 16, buyIn: 100, collected: 1600, extras: 0, gap: 500 });
    expect(p.pots.total).toBe(1100);
    expect(gapText(p)).toBe("$500 has no place yet");
  });
  it("is square once that's in trip extras, which never becomes a pot", () => {
    const e = { ...PINEHURST, tripExtras: 500 };
    expect(moneyPlan(e).gap).toBe(0);
    expect(gapText(moneyPlan(e))).toBe("All of it has a place");
    expect(totalPots(e).total).toBe(1100);
    expect(calcWinnings(e)).toEqual(calcWinnings(PINEHURST));
    expect(potBalance(e)).toMatchObject({ gap: 0, balanced: true, extras: 500 });
    expect(weekendReadiness(e).warnings.some((w) => w.id === "pots")).toBe(false);
  });
  it("says when more is promised than comes in, and when there's nothing yet", () => {
    expect(gapText(moneyPlan({ ...PINEHURST, tripExtras: 700 }))).toBe("$200 more than the buy-ins bring in");
    expect(gapText(moneyPlan({}))).toBe("Set the buy-in to start");
  });
  it("counts the same players as the settlement", () => {
    const e = { ...POCONO, optOuts: [POCONO.players[0].id] };
    expect(moneyPlan(e).collected).toBe(settleWeekend(e).totals.collected);
  });
});

describe("saving a pot", () => {
  it("reads dollars however they're typed", () => {
    expect(parseDollars(" $1,100 ")).toEqual({ ok: true, value: 1100 });
    expect(parseDollars("")).toEqual({ ok: true, value: 0 });
    for (const bad of ["12.50", "-5", "ten"]) expect(parseDollars(bad).ok, bad).toBe(false);
  });
  it("changes one day's scats and keeps the others", () => {
    const f = scatsFields(PINEHURST, { 2: 150 });
    expect(f).toEqual({ "games.scatts.potByRound": { 1: 100, 2: 150, 3: 300 } });
  });
  it("shares out an old single scats figure by round", () => {
    const e = { rounds: { 1: {}, 2: {}, 3: {} }, games: { scatts: { enabled: true, pot: 100 } } };
    expect(scatsByRound(e)).toEqual({ 1: 33, 2: 33, 3: 34 });
  });
  it("a day set to $0 pays nothing, and the other days are untouched", () => {
    const zero = applyFields(POCONO, scatsFields(POCONO, { 1: 0 }));
    expect(totalPots(zero).scatts).toBe(400);
    expect(scatsByRound(zero)[1]).toBe(0);
    const day1 = Object.fromEntries(Object.entries(POCONO.rounds).filter(([r]) => r === "1"));
    expect(scatsPaid({ ...POCONO, rounds: day1 })).toBeGreaterThan(0);
    expect(scatsPaid({ ...zero, rounds: day1 })).toBe(0);
  });
  it("switches a game on when it never said either way", () => {
    expect(potFields({ games: {} }, "hio", 100)).toEqual({ "games.hio.pot": 100, "games.hio.enabled": true });
    expect(potFields(PINEHURST, "hio", 50)).toEqual({ "games.hio.pot": 50 });
  });
  it("a game switched off stops paying", () => {
    for (const key of ["scatts", "lowNet"]) {
      const kind = key === "scatts" ? "scatts" : "lowNet";
      expect(Object.values(calcWinnings(POCONO)).some((w) => w[kind] > 0)).toBe(true);
      const off = applyFields(POCONO, gameOnFields(POCONO, key, false));
      expect(isOn(off, key)).toBe(false);
      expect(Object.values(calcWinnings(off)).every((w) => w[kind] === 0), key).toBe(true);
    }
    expect(gameOnFields(POCONO, "ctp", true)).toEqual({ "games.ctp.enabled": true });
  });
  it("splits evenly between the games that are on, leaving trip extras alone", () => {
    let e = applyFields({ ...PINEHURST, tripExtras: 400 }, gameOnFields(PINEHURST, "ctp", false));
    e = applyFields(e, splitEvenlyFields(e));
    expect(totalPots(e)).toMatchObject({ scatts: 400, lowNet: 400, hio: 400, ctp: 0 });
    expect(moneyPlan(e).gap).toBe(0);
    expect(splitEvenlyFields({})).toEqual({});
  });
});

describe("the other games settings", () => {
  it("turns the birdie pool off and on without forgetting its rounds", () => {
    const e = applyFields(PINEHURST, birdiePoolFields(true, { 1: true, 2: false, 3: true }));
    const off = applyFields(e, birdiePoolFields(false, birdiePool(e).rounds));
    expect(birdiePool(off)).toEqual({ on: false, rounds: { 1: true, 2: false, 3: true } });
    expect(settleWeekend(applyFields(POCONO, birdiePoolFields(false, {}))).rows.every((r) => r.birdie === 0)).toBe(true);
  });
  it("reads every way it's been stored, including a fourth round", () => {
    const four = { rounds: { 1: {}, 2: {}, 3: {}, 4: {} } };
    expect(birdiePool({ ...four, games: { birdiePool: true } })).toEqual({ on: true, rounds: { 1: true, 2: true, 3: true, 4: true } });
    expect(birdiePool({ ...four, games: { birdiePool: { enabled: true, 4: false } } }).rounds[4]).toBe(false);
    expect(birdiePool({ ...four, games: { birdiePool: false } }).on).toBe(false);
    expect(birdiePool(four).on).toBe(false);
  });
  it("opts one player out and back in", () => {
    const e = applyFields(PINEHURST, toggleOutFields(PINEHURST, "optOuts", 7));
    expect(e.optOuts).toEqual([7]);
    expect(toggleOutFields(e, "optOuts", 7)).toEqual({ optOuts: [] });
  });
  it("closest to the pin saves one hole, never the results recorded on the course", () => {
    expect(ctpWinnerFields(2, 6, 7)).toEqual({ "games.ctp.results.2.6": 7 });
    expect(ctpWinnerFields(2, 6, null)).toEqual({ "games.ctp.results.2.6": null });
    const f = ctpHoleFields({ games: { ctp: { holes: { 2: [11] } } } }, 2, 6);
    expect(f).toEqual({ "games.ctp.holes.2": [6, 11] });
    const live = applyFields(POCONO, ctpResultFields(2, 6, { winnerId: 5 }));
    for (const g of [f, potFields(live, "ctp", 50), gameOnFields(live, "ctp", false), scatsFields(live, { 1: 5 })]) {
      expect(applyFields(live, g).games.ctp.results[2][6]).toBe(5);
    }
  });
});

describe("when players first see the buy-in", () => {
  it("is the date set, else two weeks before, else now", () => {
    expect(buyInOpensOn(PINEHURST)).toBe("2027-05-07");
    expect(buyInOpensOn({ ...PINEHURST, buyInOpens: "2027-04-01" })).toBe("2027-04-01");
    expect(buyInOpensOn({ ...PINEHURST, buyInOpens: null })).toBe("2027-05-07");
    expect(buyInOpensOn({})).toBe(null);
  });
});
