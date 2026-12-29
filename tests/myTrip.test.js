import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  isoDay, isDay, addDays, daysUntil, shortDate, countdownText, startDate, roundDate, tripDates, datesText,
  tripPhase, courseParts, myGroup, myGroups, myRounds, myStanding, myMoney, previousRound, roundRecap,
  toParText, ordinal, moneyText, meKey, loadMe, saveMe, rememberScoringCard,
} from "../src/lib/myTrip.js";
import { buildWeekend } from "../scripts/create-pinehurst-2027.mjs";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";
import { wonSoFar } from "../src/lib/moneyView.js";
import { settleWeekend } from "../src/lib/settlement.js";
import { coursesFor } from "../src/lib/courses.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const ev26 = archive.event;
const lib26 = archive.library;
const id = (name) => ev26.players.find((p) => p.name === name).id;
const KARL = id("Karl");

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const phLib = Object.fromEntries(ENTRIES.map((e) => [`c_ph27_${slug(e.course)}_${slug(e.tees)}`, e]));
const pinehurst = buildWeekend(ev26);

// Local dates at midday, as a phone would have them.
const on = (iso, h = 12) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, h); };

function store() {
  const m = {};
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
}

describe("dates", () => {
  it("uses the local day, not UTC", () => {
    // 11pm on Friday is still Friday here, whatever UTC says.
    expect(isoDay(new Date(2027, 4, 21, 23, 30))).toBe("2027-05-21");
    expect(isoDay(new Date(2027, 4, 21, 0, 5))).toBe("2027-05-21");
  });

  it("checks a day is real", () => {
    expect(isDay("2027-05-21")).toBe(true);
    expect(isDay("2027-02-30")).toBe(false);
    expect(isDay("May 21")).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });

  it("adds days across months and years", () => {
    expect(addDays("2027-05-31", 1)).toBe("2027-06-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-13", 1)).toBe("2027-03-14"); // spring forward weekend
  });

  it("counts days to go from a fixed today", () => {
    expect(daysUntil("2027-05-21", on("2026-12-29"))).toBe(143);
    expect(daysUntil("2027-05-21", on("2027-05-20", 23))).toBe(1);
    expect(daysUntil("2027-05-21", on("2027-05-21", 1))).toBe(0);
    expect(daysUntil("2027-05-21", on("2027-05-24"))).toBe(-3);
  });

  it("says it like a person", () => {
    expect(countdownText(143)).toBe("143 days to go");
    expect(countdownText(2)).toBe("2 days to go");
    expect(countdownText(1)).toBe("Tomorrow");
    expect(countdownText(0)).toBe("Today");
    expect(shortDate("2027-05-21")).toMatch(/Fri.*May 21/);
  });
});

describe("the Pinehurst weekend's days", () => {
  it("starts on Friday May 21 and plays one round a day", () => {
    expect(startDate(pinehurst)).toBe("2027-05-21");
    expect([1, 2, 3].map((r) => roundDate(pinehurst, r))).toEqual(["2027-05-21", "2027-05-22", "2027-05-23"]);
    expect(tripDates(pinehurst)).toEqual({ start: "2027-05-21", end: "2027-05-23" });
  });

  it("shows the weekend's own date text", () => {
    expect(datesText(pinehurst)).toBe("May 21–23, 2027");
    expect(datesText({ ...pinehurst, dates: undefined })).toMatch(/May 21.*May 23/);
  });

  it("has no dates without a startDate, or with a bad one", () => {
    expect(startDate(ev26)).toBeNull();
    expect(roundDate(ev26, 1)).toBeNull();
    expect(tripDates(ev26)).toBeNull();
    expect(datesText(ev26)).toBe("");
    expect(startDate({ startDate: "2027-13-01" })).toBeNull();
  });
});

describe("where the weekend is", () => {
  it("is before the trip, with a countdown, today", () => {
    expect(tripPhase(pinehurst, phLib, { today: on("2026-12-29") })).toEqual({ phase: "before", roundId: 1, daysToGo: 143, dated: true, golfDay: false });
  });

  it("is the eve of the trip late on Thursday", () => {
    expect(tripPhase(pinehurst, phLib, { today: on("2027-05-20", 23) }).daysToGo).toBe(1);
  });

  it("is each round on its day", () => {
    expect(tripPhase(pinehurst, phLib, { today: on("2027-05-21", 6) })).toMatchObject({ phase: "during", roundId: 1, golfDay: true });
    expect(tripPhase(pinehurst, phLib, { today: on("2027-05-22") })).toMatchObject({ phase: "during", roundId: 2, golfDay: true });
    expect(tripPhase(pinehurst, phLib, { today: on("2027-05-23", 22) })).toMatchObject({ phase: "during", roundId: 3, golfDay: true });
  });

  it("is over the day after", () => {
    expect(tripPhase(pinehurst, phLib, { today: on("2027-05-24") })).toMatchObject({ phase: "after", roundId: null });
  });

  it("is over once archived, whatever the date", () => {
    expect(tripPhase(pinehurst, phLib, { today: on("2027-05-22"), archived: true }).phase).toBe("after");
  });

  describe("without a startDate", () => {
    const noScores = { ...ev26, rounds: Object.fromEntries(Object.entries(ev26.rounds).map(([k, r]) => [k, { ...r, scores: {} }])) };
    const afterR1 = { ...ev26, rounds: { ...ev26.rounds, 2: { ...ev26.rounds[2], scores: {} }, 3: { ...ev26.rounds[3], scores: {} } } };

    it("is before, with no countdown, until anyone scores", () => {
      expect(tripPhase(noScores, lib26)).toEqual({ phase: "before", roundId: 1, daysToGo: null, dated: false, golfDay: false });
    });

    it("is under way once a round has scores, showing the next round to play", () => {
      expect(tripPhase(afterR1, lib26)).toMatchObject({ phase: "during", roundId: 2, golfDay: false });
    });

    it("stays on a round while someone is part way round", () => {
      const midR2 = JSON.parse(JSON.stringify(afterR1));
      midR2.rounds[2].scores = { [KARL]: [4, 5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
      expect(tripPhase(midR2, lib26)).toMatchObject({ phase: "during", roundId: 2 });
    });

    it("is over when every round is in (the 2026 archive)", () => {
      expect(tripPhase(ev26, lib26).phase).toBe("after");
    });
  });
});

describe("your rounds", () => {
  it("splits library names into course and tees", () => {
    expect(courseParts({ name: "Great Bear Golf Club (Blue Tees)" })).toEqual({ name: "Great Bear Golf Club", tees: "Blue" });
    expect(courseParts({ name: "x · Blue", course: "Southern Pines Golf Club", tees: "Blue" })).toEqual({ name: "Southern Pines Golf Club", tees: "Blue" });
    expect(courseParts({ name: "Honey Brook Tee 5" })).toEqual({ name: "Honey Brook Tee 5", tees: "" });
    expect(courseParts(null)).toEqual({ name: "", tees: "" });
  });

  it("gives Karl his strokes at Pinehurst, day by day", () => {
    const rs = myRounds(pinehurst, phLib, KARL);
    expect(rs.map((r) => [r.roundId, r.date, r.courseName, r.tees])).toEqual([
      [1, "2027-05-21", "Southern Pines Golf Club", "White"],
      [2, "2027-05-22", "Mid Pines Inn & Golf Club", "Regular"],
      [3, "2027-05-23", "Tobacco Road Golf Club", "Disc/Plow"],
    ]);
    // The weekend plays off the rounded index, as Scoring does.
    const karl = pinehurst.players.find((p) => p.id === KARL);
    for (const r of rs) expect(r.strokes).toBe(Math.round(karl.hcpIndex));
  });

  it("uses the slope and rating when the weekend plays off course handicaps", () => {
    const ev = { ...pinehurst, games: { ...pinehurst.games, useIndexHcp: false } };
    const rs = myRounds(ev, phLib, KARL);
    const c = phLib[pinehurst.rounds[1].courseId];
    const par = c.par.reduce((a, b) => a + b, 0);
    const karl = pinehurst.players.find((p) => p.id === KARL);
    expect(rs[0].strokes).toBe(Math.round(karl.hcpIndex * (c.slope / 113) + (c.rating - par)));
  });

  it("uses the index locked for a round, not today's", () => {
    // 2026 round 1 was locked; change Karl's index now and his round-1 strokes stay.
    const ev = { ...ev26, players: ev26.players.map((p) => (p.id === KARL ? { ...p, hcpIndex: 2 } : p)) };
    expect(myRounds(ev, lib26, KARL)[0].strokes).toBe(Math.round(ev26.rounds[1].hcpLock.indexes[KARL]));
  });

  it("says when there's no course yet", () => {
    const ev = { ...pinehurst, rounds: { ...pinehurst.rounds, 3: { ...pinehurst.rounds[3], courseId: "" } } };
    const r3 = myRounds(ev, phLib, KARL)[2];
    expect(r3.course).toBeNull();
    expect(r3.strokes).toBeNull();
  });

  it("lists your groups for the weekend, you first, and what's to come", () => {
    const g = myGroups(ev26, KARL);
    expect(g.set.map((r) => r.roundId)).toEqual([1, 2, 3]);
    expect(g.set[1]).toMatchObject({ day: "R2" });
    expect(g.set[1].players.map((p) => p.name)).toEqual(["Karl", "Steve", "Jake", "Rob"]);
    expect(g.toCome).toBe("");
    expect(myGroups(pinehurst, KARL)).toEqual({ set: [], toCome: "Fri and Sat to come · Sun set by the standings" });
    // One round has no standings to go by; four rounds read as a list.
    expect(myGroups({ rounds: { 1: {} }, players: [] }, KARL).toCome).toBe("R1 to come");
    expect(myGroups({ rounds: { 1: {}, 2: {}, 3: {}, 4: {} }, players: [] }, KARL).toCome).toBe("R1, R2 and R3 to come · R4 set by the standings");
  });

  it("finds your group from the pairings", () => {
    const g = myGroup(ev26, 2, KARL);
    expect(g.index).toBe(0);
    expect(g.others.map((p) => p.name)).toEqual(["Steve", "Jake", "Rob"]);
    expect(myGroup(pinehurst, 1, KARL)).toBeNull();
  });
});

describe("standing, money and the recap (2026)", () => {
  it("has Karl 3rd of 11 at +4 for the weekend", () => {
    expect(myStanding(ev26, lib26, KARL)).toMatchObject({ position: 3, of: 11, netToPar: 4, complete: true });
  });

  it("is null before you've played", () => {
    expect(myStanding(pinehurst, phLib, KARL)).toBeNull();
  });

  it("matches the Winnings screen's settle-up row", () => {
    const row = settleWeekend({ ...ev26, courses: coursesFor(ev26, lib26) }).rows.find((r) => r.player.id === KARL);
    const m = myMoney(ev26, lib26, KARL);
    expect(m).toMatchObject({ won: row.won, net: row.net, staked: 100 });
    expect(m.won).toBe(274);
    expect(m.net).toBe(174);
  });

  it("looks back at the last round with scores", () => {
    expect(previousRound(ev26, lib26, 2)).toBe(1);
    expect(previousRound(ev26, lib26, 1)).toBeNull();
    expect(previousRound(ev26, lib26, null)).toBe(3);
    const r = roundRecap(ev26, lib26, 2, KARL);
    expect(r).toMatchObject({ roundId: 2, courseName: "Great Bear Golf Club", mine: { gross: 79, netToPar: -2, position: 1 } });
    expect(r.lowNet.player.name).toBe("Karl");
    expect(roundRecap(ev26, lib26, null, KARL)).toBeNull();
  });

  it("mid-weekend, Home counts the same winnings Money does", () => {
    const ev = { ...ev26, startDate: "2026-07-31", rounds: { ...ev26.rounds, 3: { ...ev26.rounds[3], scores: {} } } };
    const today = new Date(2026, 7, 1, 20);
    const list = wonSoFar({ ...ev, courses: coursesFor(ev, lib26) }, { today });
    expect(list.length).toBeGreaterThan(0);
    for (const p of ev.players) {
      const m = myMoney(ev, lib26, p.id, { soFar: true, today });
      if (m) expect(m.won).toBe(list.find((w) => w.player.id === p.id)?.won || 0);
    }
  });
});

describe("formatting", () => {
  it("reads to par, places and money", () => {
    expect([toParText(0), toParText(3), toParText(-2)]).toEqual(["E", "+3", "−2"]);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
    expect([moneyText(274), moneyText(-20), moneyText(12, { signed: true }), moneyText(1500)]).toEqual(["$274", "−$20", "+$12", "$1,500"]);
  });
});

describe("who's holding the phone", () => {
  it("remembers per weekend", () => {
    const s = store();
    expect(loadMe("pinehurst", ev26.players, s)).toBeNull();
    saveMe("pinehurst", KARL, s);
    expect(s.m[meKey("pinehurst")]).toBe(String(KARL));
    expect(loadMe("pinehurst", ev26.players, s)).toBe(KARL);
  });

  it("starts from the Live board's pick when it's in this field", () => {
    const s = store();
    s.setItem("pocono:meId", String(id("Steve")));
    expect(loadMe("w_new", ev26.players, s)).toBe(id("Steve"));
    // Carried over, so a later change to the old key can't rename you here.
    expect(s.m[meKey("w_new")]).toBe(String(id("Steve")));
    s.setItem("pocono:meId", String(id("Jake")));
    expect(loadMe("w_new", ev26.players, s)).toBe(id("Steve"));
  });

  it("forgets you everywhere when told to, and carries over nobody from another field", () => {
    const s = store();
    saveMe("w_new", KARL, s);
    saveMe("w_new", null, s);
    expect(loadMe("w_new", ev26.players, s)).toBeNull();
    s.setItem("pocono:meId", "999");
    expect(loadMe("w_new", ev26.players, s)).toBeNull();
  });

  it("ignores someone who isn't in this weekend's field", () => {
    const s = store();
    saveMe("w1", 12345, s);
    expect(loadMe("w1", ev26.players, s)).toBeNull();
  });

  it("keeps working when storage throws", () => {
    const bad = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
    expect(loadMe("w1", ev26.players, bad)).toBeNull();
    expect(() => saveMe("w1", KARL, bad)).not.toThrow();
    expect(() => rememberScoringCard(2, 1, bad)).not.toThrow();
  });

  it("opens Scoring on your round and group", () => {
    const s = store();
    s.setItem("pocono:scoring", JSON.stringify({ round: 1, group: 2 }));
    rememberScoringCard(3, 0, s);
    expect(JSON.parse(s.m["pocono:scoring"])).toEqual({ round: 3, group: 0 });
    rememberScoringCard(2, undefined, s);
    expect(JSON.parse(s.m["pocono:scoring"])).toEqual({ round: 2, group: 0 });
  });
});
