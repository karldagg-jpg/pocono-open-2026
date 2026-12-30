import { describe, it, expect } from "vitest";
import fs from "fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bestBallRound, bestBallRounds, calcBestBall, bestBallOn } from "../src/lib/bestBall.js";
import { calcWinnings, strokesOnHole } from "../src/lib/golfLogic.js";
import { settleWeekend, totalPots, settlementTransfers } from "../src/lib/settlement.js";
import { moneyPlan, bestBallFields, gameOnFields, splitEvenlyFields, isOn, gapText } from "../src/lib/moneyPlan.js";
import { potList, potStates, wonSoFar, soFarText, wonFrom, theBooks } from "../src/lib/moneyView.js";
import { bankerPlan } from "../src/lib/banker.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import { cloneWeekend } from "../src/lib/newWeekend.js";
import { withCourses } from "../src/lib/myTrip.js";
import { ENTRIES, idFor } from "../scripts/add-pinehurst-courses.mjs";
import { groupIds } from "../scripts/set-groups.mjs";
import BestBallScreen from "../src/components/BestBallScreen.jsx";
import GamesScreen from "../src/components/GamesScreen.jsx";

// The groups this weekend had when the backup below was made.
const GROUPS = {
  1: [["Karl", "Eric", "Russ", "Chuck"], ["Jake H", "Barry", "JC", "Scott"], ["Jake", "Brett", "Chris", "Dan"], ["Brian", "Steve", "Rob", "Mark"]],
  2: [["Karl", "Eric", "Rob", "Scott"], ["Jake H", "Steve", "Chris", "Chuck"], ["Jake", "Brett", "JC", "Mark"], ["Brian", "Barry", "Russ", "Dan"]],
};
const lib = Object.fromEntries(ENTRIES.map((e) => [idFor(e), e]));
const live = JSON.parse(fs.readFileSync("archives/w_my8uwa5q-before-friday-reset-2026-12-29.json", "utf8"));
const base = {
  ...live, weekendBuyIn: 120, tripExtras: 500, pairings: groupIds(live.players, GROUPS),
  games: { ...live.games, bestBall: { enabled: true, potByRound: { 1: 100, 2: 100, 3: 0 } }, ctp: { ...live.games.ctp, pot: 120 } },
  rounds: { 1: { courseId: "c_ph27_southern-pines-golf-club_white", scores: {} }, 2: { ...live.rounds[2], scores: {} }, 3: { ...live.rounds[3], scores: {} } },
};
const id = (n) => base.players.find((p) => p.name === n).id;
// Repeatable made-up cards: par or worse, now and then a birdie.
const card = (course, seed) => course.par.map((p, h) => p + [0, 1, 0, 2, 1, 0, -1, 1, 1, 0, 3][(seed * 7 + h * 5 + seed * h) % 11]);
const play = (ev, rounds, holes = 18) => ({ ...ev, rounds: Object.fromEntries(Object.entries(ev.rounds).map(([r, x]) => [r, rounds.includes(Number(r))
  ? { ...x, scores: Object.fromEntries(ev.players.map((p, i) => [p.id, card(lib[x.courseId], i + Number(r)).map((s, h) => (h < holes ? s : 0))])) } : x])) });
const wc = (ev) => withCourses(ev, lib);
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("team best ball", () => {
  it("counts each team's best two nets a hole — checked by hand-rolled sums", () => {
    const ev = wc(play(base, [1]));
    const course = lib[ev.rounds[1].courseId];
    const r = bestBallRound(ev, 1);
    const expected = Object.values(ev.pairings[1]).map((ids) => course.par.reduce((t, par, h) => {
      const nets = ids.map((pid) => ev.rounds[1].scores[pid][h] - strokesOnHole(Math.round(ev.players.find((p) => p.id === pid).hcpIndex), course.si[h]) - par).sort((a, b) => a - b);
      return t + nets[0] + nets[1];
    }, 0));
    for (const t of r.teams) expect(t.toPar).toBe(expected[t.index]);
    expect(r.teams.map((t) => t.toPar)).toEqual([...expected].sort((a, b) => a - b));
    expect(r.winners.every((t) => t.toPar === Math.min(...expected))).toBe(true);
    expect(r.teams.every((t) => t.complete)).toBe(true);
  });

  it("pays $25 each for $100, and splits it when teams tie", () => {
    const flat = (n) => ({ ...base, rounds: { ...base.rounds, 1: { ...base.rounds[1], scores: Object.fromEntries(base.players.map((p) => [p.id, lib[base.rounds[1].courseId].par.map((x, h) => x + (h === 0 && n.includes(p.name) ? -1 : 0))])) } }, players: base.players.map((p) => ({ ...p, hcpIndex: 0 })) });
    const one = bestBallRound(wc(flat(["Karl"])), 1);
    expect(one.winners).toHaveLength(1);
    expect(one.share).toEqual({ [id("Karl")]: 25, [id("Eric")]: 25, [id("Russ")]: 25, [id("Chuck")]: 25 });
    const two = bestBallRound(wc(flat(["Karl", "Jake"])), 1);
    expect(two.winners).toHaveLength(2);
    expect(Object.values(two.share)).toEqual(Array(8).fill(12));      // never more than the pot
    expect(two.teams.slice(0, 2).map((t) => [t.place, t.tied])).toEqual([[1, true], [1, true]]);
  });

  it("lets one player pick up, but needs two scores on a hole", () => {
    const ev = play(base, [1]);
    const drop = (names) => { const e = structuredClone(ev); for (const n of names) e.rounds[1].scores[id(n)][4] = 0; return bestBallRound(wc(e), 1).teams.find((t) => t.index === 0); };
    expect(drop(["Chuck", "Russ"]).complete).toBe(true);
    expect(drop(["Chuck", "Russ", "Eric"])).toMatchObject({ complete: false, thru: 17 });
  });

  it("only a finished team can win, and nobody is ranked before starting", () => {
    expect(bestBallRound(wc(play(base, [1], 9)), 1)).toMatchObject({ winners: [], share: {}, started: true });
    expect(bestBallRound(wc(base), 1).teams.map((t) => t.place)).toEqual([null, null, null, null]);
  });

  it("isn't played on a day with no pot, and leaves out players who aren't in the games", () => {
    expect(bestBallRounds(base)).toEqual([1, 2]);
    expect(bestBallRound(wc(base), 3)).toBeNull();
    const ev = wc({ ...play(base, [1]), optOuts: [id("Chuck")] });
    expect(bestBallRound(ev, 1).teams.find((t) => t.index === 0).players.map((p) => p.name)).toEqual(["Karl", "Eric", "Russ"]);
    expect(calcBestBall(ev)[id("Chuck")]).toBeUndefined();
  });

  it("uses the handicaps a round was locked at", () => {
    const ev = play(base, [1]);
    const before = bestBallRound(wc(ev), 1).teams.map((t) => [t.index, t.toPar]);
    const locked = { ...ev, rounds: { ...ev.rounds, 1: { ...ev.rounds[1], hcpLock: { at: 1, indexes: Object.fromEntries(ev.players.map((p) => [p.id, p.hcpIndex])) } } }, players: ev.players.map((p) => ({ ...p, hcpIndex: 36 })) };
    expect(bestBallRound(wc(locked), 1).teams.map((t) => [t.index, t.toPar])).toEqual(before);
  });
});

describe("the money", () => {
  it("$120 from 16 covers every pot and the trip extras", () => {
    expect(moneyPlan(base)).toMatchObject({ collected: 1920, extras: 500, gap: 0 });
    expect(totalPots(base)).toMatchObject({ scatts: 500, lowNet: 500, hio: 100, ctp: 120, bestBall: 200, total: 1420 });
    expect(gapText(moneyPlan(base))).toBe("All of it has a place");
  });

  it("reaches winnings, the settle-up, the bank and the books, and they agree", () => {
    const ev = wc(play(base, [1, 2, 3]));
    const best = calcBestBall(ev);
    expect(Object.values(best).reduce((a, b) => a + b, 0)).toBeGreaterThan(150);
    const w = calcWinnings(ev), s = settleWeekend(ev);
    for (const r of s.rows) {
      expect(r.bestBall).toBe(best[r.player.id] || 0);
      expect(w[r.player.id].total).toBe(r.scatts + r.lowNet + r.ctp + r.hio + r.bestBall);
      expect(r.won).toBe(w[r.player.id].total + r.birdie);
    }
    expect(s.totals.paidOut).toBe(s.rows.reduce((t, r) => t + w[r.player.id].total, 0));
    expect(bankerPlan(s.rows, id("Karl"), { paid: {} }).totals.payOut).toBeGreaterThan(0);
    expect(settlementTransfers(s.rows).length).toBeGreaterThan(0);
    const b = theBooks(ev, { over: true });
    expect(b.unaccounted).toBe(0);
    expect(b.mismatch).toBe(0);
    expect(wonFrom(s.rows.find((r) => r.bestBall > 0))).toMatch(/Best ball \$\d+/);
  });

  it("shows up mid-weekend once the round is finished, not before", () => {
    const sat = new Date(2027, 4, 22, 9);
    const ev = wc(play(base, [1]));
    const list = wonSoFar(ev, { today: sat });
    const mine = list.find((r) => r.bestBall > 0);
    expect(mine.won).toBe(mine.scats.reduce((t, s) => t + s.amount, 0) + mine.bestBall);
    expect(soFarText(ev, mine)).toMatch(/Best ball \$\d+/);
    const during = wc(play(base, [1], 9));
    expect(wonSoFar(during, { today: new Date(2027, 4, 21, 12) }).every((r) => r.won === 0)).toBe(true);
    expect(potStates(during, { today: new Date(2027, 4, 21, 12) }).find((p) => p.key === "bestBall" && p.roundId === 1)).toMatchObject({ done: false, pot: 100 });
    expect(potList(wc(base)).rows.find((r) => r.key === "bestBall")).toMatchObject({ pot: 200, how: "Your group's best two net scores a hole. $100 Fri, $100 Sat" });
  });

  it("changes nothing for 2026, which never had it", () => {
    const po = JSON.parse(fs.readFileSync("archives/pocono-2026.json", "utf8"));
    const ev = withCourses(po.event, po.library || {});
    expect(bestBallOn(ev)).toBe(false);
    expect(isOn(ev, "bestBall")).toBe(false);
    expect(Object.values(calcWinnings(ev)).some((w) => "bestBall" in w)).toBe(false);
    expect(settleWeekend(ev).pots.total).toBe(1100);
  });

  it("can be set by day, switched off, split evenly and carried to a new weekend", () => {
    const f = bestBallFields(base, { 2: 60 });
    expect(f["games.bestBall.potByRound"]).toEqual({ 1: 100, 2: 60, 3: 0 });
    const off = applyFields(base, gameOnFields(base, "bestBall", false));
    expect([isOn(off, "bestBall"), totalPots(off).bestBall]).toEqual([false, 0]);
    const even = applyFields(base, splitEvenlyFields(base));
    expect(moneyPlan(even).gap).toBe(0);
    expect(bestBallRounds(even)).toEqual([1, 2]);
    const carried = cloneWeekend(base, { label: "x", roundCount: 4 }).games.bestBall.potByRound;
    expect([carried[1] + carried[2] + carried[3], carried[4]]).toEqual([200, 0]);
  });
});

describe("the Best ball page", () => {
  it("shows teams, then who won and how much each", () => {
    const before = text(<BestBallScreen event={base} library={lib} meId={id("Karl")} />);
    expect(before).toMatch(/Friday Saturday Teams \$100 pot – Karl, Eric, Russ, Chuck Not started/);
    const after = text(<BestBallScreen event={play(base, [1])} library={lib} meId={id("Karl")} today={new Date(2027, 4, 22, 9)} />);
    expect(after).toMatch(/Final \$100 pot/);
    expect(after).toMatch(/Won \$\d+ each/);
    expect(text(<BestBallScreen event={{ ...base, pairings: {} }} library={lib} />)).toMatch(/groups for Friday aren(’|'|&#x27;)t set yet/);
    expect(text(<BestBallScreen event={{ ...base, games: {} }} library={lib} />)).toMatch(/No best ball this weekend/);
  });
  it("has its pots in Setup, beside an editable buy-in", () => {
    const h = renderToStaticMarkup(<GamesScreen event={base} library={lib} saveEvent={() => {}} />);
    expect(h).toMatch(/aria-label="Buy-in[^"]*"[^>]*value="120"|value="120"[^>]*aria-label="Buy-in/);
    expect(h).toMatch(/Team best ball, Friday/);
  });
});
