import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { holeInfo, difficultyLabel, holeYards, withLibraryYards } from "../src/lib/holeInfo.js";
import {
  fieldForRound, placeLabel, toParLabel, thruLabel, asItStands, asItStandsText, lowNetAsItStands, roundScatts,
} from "../src/lib/theField.js";
import { calcLowNet, calcWinnings, calcScatts, gamblingPlayers, strokesOnHole, getEffectiveHcp } from "../src/lib/golfLogic.js";
import { strokesOnHoleFor } from "../src/lib/holeMoney.js";
import { liveRound, liveWeekend } from "../src/lib/liveBoard.js";
import { coursesFor } from "../src/lib/courses.js";
import { playersAtRound } from "../src/lib/handicapLock.js";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";
import { roundGroups } from "../src/lib/signOff.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const LIB = archive.library;
const EV = archive.event;
const full = { ...EV, courses: coursesFor(EV, LIB) };
const id = (name) => EV.players.find((p) => p.name === name).id;
const copy = () => JSON.parse(JSON.stringify(EV));

// Round 3 part way: the first group through 12, the second through 6, the
// rest not yet off. Pairings are the real ones.
function midRound3() {
  const e = copy();
  const groups = roundGroups(e, 3);
  const thru = new Map();
  groups[0].forEach((pid) => thru.set(pid, 12));
  (groups[1] || []).forEach((pid) => thru.set(pid, 6));
  for (const [pid, s] of Object.entries(e.rounds[3].scores)) {
    const k = thru.get(Number(pid)) ?? 0;
    e.rounds[3].scores[pid] = s.map((v, h) => (h < k ? v : 0));
  }
  return { e, groups };
}

describe("hole line", () => {
  const midMedal = ENTRIES.find((x) => x.name === "Mid Pines Inn & Golf Club · Medal");

  it("reads like the tee box: hole, par, yards, how hard", () => {
    expect(holeInfo(midMedal, 5).text).toBe("Hole 6 · Par 5 · 495 yds · Hardest hole");
    expect(holeInfo(midMedal, 10).text).toBe("Hole 11 · Par 3 · 175 yds · Easiest hole");
    expect(holeInfo(midMedal, 0).short).toBe("Par 4 · 405 yds · 5th hardest");
  });

  it("leaves yards out when the course has none — every 2026 course", () => {
    const c = full.courses[EV.rounds[1].courseId];
    expect(holeYards(c, 0)).toBeNull();
    expect(holeInfo(c, 0).text).toBe(`Hole 1 · Par ${c.par[0]} · ${difficultyLabel(c.si[0])}`);
  });

  it("names the stroke index in words", () => {
    expect([1, 2, 3, 7, 11, 12, 13, 17, 18].map(difficultyLabel)).toEqual([
      "Hardest hole", "2nd hardest", "3rd hardest", "7th hardest", "11th hardest", "12th hardest", "13th hardest", "17th hardest", "Easiest hole",
    ]);
    expect(difficultyLabel(0)).toBeNull();
  });

  it("fits under the hole number on a 360px phone: never over 31 characters", () => {
    // The centre column is ~230px; at 14px that's about 31 characters.
    for (const e of ENTRIES) for (let h = 0; h < 18; h++) expect(holeInfo(e, h).short.length, `${e.name} ${h + 1}`).toBeLessThanOrEqual(31);
  });

  it("borrows the library's yards for a weekend copy taken before them, only if it's the same card", () => {
    const { yards, ...copyNoYards } = midMedal;
    expect(withLibraryYards(copyNoYards, midMedal).yards).toEqual(midMedal.yards);
    const changed = { ...midMedal, si: [...midMedal.si].reverse() };
    expect(withLibraryYards(copyNoYards, changed).yards).toBeUndefined();
    expect(withLibraryYards(midMedal, null)).toBe(midMedal);
    expect(withLibraryYards(undefined, midMedal)).toBeUndefined();
  });

  it("the stroke dots on the scoring rows are the money's strokes", () => {
    // ScoringScreen shows strokesOnHole(getEffectiveHcp(p)) on each row; that's
    // the same figure holeMoney and calcScatts settle on.
    const course = full.courses[EV.rounds[2].courseId];
    const players = playersAtRound(full, 2, EV.players);
    for (let h = 0; h < 18; h++) {
      const byLib = strokesOnHoleFor(players, course, h, true);
      players.forEach((p, i) => expect(strokesOnHole(getEffectiveHcp(p, course, true), course.si[h])).toBe(byLib[i].strokes));
    }
  });
});

describe("the field — finished 2026 rounds", () => {
  it("ranks round 3 the way the live board does", () => {
    const rows = fieldForRound(EV, LIB, 3);
    const board = liveRound(full, 3).rows;
    expect(rows.map((r) => r.player.id)).toEqual(board.map((r) => r.player.id));
    expect(rows.slice(0, 3).map((r) => `${placeLabel(r)} ${r.player.name} ${toParLabel(r.netToPar)} ${thruLabel(r)}`))
      .toEqual(["T1 Steve E F", "T1 Jake E F", "3rd Karl +4 F"]);
  });

  it("puts your row first, the rest best-first", () => {
    const rows = fieldForRound(EV, LIB, 3, { meId: id("Brian") });
    expect(rows[0]).toMatchObject({ you: true, player: { name: "Brian" } });
    expect(rows.slice(1).map((r) => r.player.name).slice(0, 3)).toEqual(["Steve", "Jake", "Karl"]);
    expect(rows.filter((r) => r.you)).toHaveLength(1);
  });

  it("without knowing who you are, puts the group you're scoring first", () => {
    const g = [id("Mark"), id("JC")];
    const rows = fieldForRound(EV, LIB, 3, { groupIds: g });
    expect(rows.slice(0, 2).map((r) => r.player.name).sort()).toEqual(["JC", "Mark"]);
    expect(rows.some((r) => r.you)).toBe(false);
  });

  it("matches a string id from storage to a number id", () => {
    expect(fieldForRound(EV, LIB, 3, { meId: String(id("Karl")) })[0].player.name).toBe("Karl");
  });

  it("is empty for a round with no course", () => {
    const e = copy(); e.rounds[3].courseId = null;
    expect(fieldForRound(e, {}, 3)).toEqual([]);
  });
});

describe("the field — part way round", () => {
  const { e, groups } = midRound3();

  it("says how far each player has got", () => {
    const rows = fieldForRound(e, LIB, 3);
    const of = (pid) => rows.find((r) => r.player.id === pid);
    expect(thruLabel(of(groups[0][0]))).toBe("thru 12");
    expect(thruLabel(of(groups[1][0]))).toBe("thru 6");
    expect(thruLabel(of(groups[2][0]))).toBe("not started");
    expect(placeLabel(of(groups[2][0]))).toBe("—");
    // Not started goes last.
    expect(rows.at(-1).started).toBe(false);
  });

  it("scores net to par on the holes played, as the live board does", () => {
    const board = liveRound({ ...e, courses: coursesFor(e, LIB) }, 3).rows;
    for (const r of fieldForRound(e, LIB, 3)) {
      expect(r.netToPar).toBe(board.find((b) => b.player.id === r.player.id).netToPar);
    }
  });
});

describe("as it stands", () => {
  it("at the end of 2026 it is exactly what was paid: low net", () => {
    const ln = lowNetAsItStands(EV, LIB);
    const paid = calcLowNet(full).payouts;
    for (const p of gamblingPlayers(full)) expect(ln.payouts[p.id] || 0, p.name).toBe(paid[p.id] || 0);
    expect(asItStands(EV, LIB, 3, id("Steve")).lowNet).toEqual({ place: 1, tied: false, payout: 250 });
    expect(asItStands(EV, LIB, 3, id("Jake")).lowNet).toEqual({ place: 2, tied: false, payout: 150 });
    expect(asItStands(EV, LIB, 3, id("Karl")).lowNet).toEqual({ place: 3, tied: false, payout: 100 });
  });

  it("at the end of 2026, each round's scats add up to what calcWinnings paid", () => {
    const paid = calcWinnings(full);
    const sum = {};
    for (const r of [1, 2, 3]) for (const x of roundScatts(EV, LIB, r).byPlayer) sum[x.player.id] = (sum[x.player.id] || 0) + x.amount;
    for (const p of gamblingPlayers(full)) expect(sum[p.id] || 0, p.name).toBe(paid[p.id].scatts);
  });

  it("counts each player's scats in the round as calcScatts does", () => {
    const course = full.courses[EV.rounds[3].courseId];
    const { holeWinners, totalScatts } = calcScatts(EV.rounds[3].scores, course, playersAtRound(full, 3, gamblingPlayers(full)), 1, true);
    const sc = roundScatts(EV, LIB, 3);
    expect(sc.totalScatts).toBe(totalScatts);
    expect(totalScatts).toBe(8);
    for (const x of sc.byPlayer) expect(x.count).toBe(holeWinners[x.player.id]);
    // Round 3's pot is $300 over 8 scats: $37.50 each, two of them $75.
    expect(asItStands(EV, LIB, 3, id("Karl")).scats).toEqual({ count: 2, amount: 75 });
  });

  it("says it in one line", () => {
    expect(asItStandsText(asItStands(EV, LIB, 3, id("Steve")))).toBe("As it stands: 2 scats $75 · 1st on low net $250 — $325 if it ended now.");
    expect(asItStandsText(asItStands(EV, LIB, 3, id("Jake")))).toBe("As it stands: 2nd on low net $150 — $150 if it ended now.");
    expect(asItStandsText(asItStands(EV, LIB, 3, id("Dan")))).toBe("As it stands: T9 on low net.");
    expect(asItStandsText({ scats: { count: 0, amount: 0 }, lowNet: null, total: 0 })).toBe("As it stands: nothing won yet this round.");
    expect(asItStandsText(null)).toBeNull();
  });

  it("mid-round, ranks low net on the weekend board including the round in progress", () => {
    const { e } = midRound3();
    const ln = lowNetAsItStands(e, LIB);
    const live = liveWeekend({ ...e, courses: coursesFor(e, LIB) }).rows.filter((r) => r.started);
    expect(ln.positions.flat().map((r) => r.player.id)).toEqual(live.map((r) => r.player.id).filter((pid) => gamblingPlayers(e).some((p) => p.id === pid)));
    // The pot is split $250/$150/$100 over the top three places, whoever they are.
    const paid = Object.values(ln.payouts).filter(Boolean).reduce((a, b) => a + b, 0);
    expect(paid).toBeGreaterThanOrEqual(498);
    expect(paid).toBeLessThanOrEqual(502);
  });

  it("mid-round, scats are the ones won on the holes played so far", () => {
    const { e } = midRound3();
    const ev = { ...e, courses: coursesFor(e, LIB) };
    const { totalScatts } = calcScatts(e.rounds[3].scores, ev.courses[e.rounds[3].courseId], playersAtRound(ev, 3, gamblingPlayers(ev)), 1, true);
    const sc = roundScatts(e, LIB, 3);
    expect(sc.totalScatts).toBe(totalScatts);
    expect(sc.totalScatts).toBeLessThan(8);
    if (totalScatts) expect(sc.byPlayer.reduce((t, x) => t + x.amount, 0)).toBeCloseTo(300, -1);
  });

  it("is nothing for a player who isn't in the money games", () => {
    const e = copy(); e.optOuts = [id("Karl")];
    expect(asItStands(e, LIB, 3, id("Karl"))).toBeNull();
  });

  it("has no low net line when there's no low net pot", () => {
    const e = copy(); e.games.lowNet.pot = 0;
    expect(asItStands(e, LIB, 3, id("Steve")).lowNet).toBeNull();
    expect(lowNetAsItStands(e, LIB)).toBeNull();
  });
});
