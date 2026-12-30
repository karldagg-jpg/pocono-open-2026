// The last day's groups: by score, with ties settled the same way every time.
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { groupsByScore, tieText, nameList } from "../src/lib/finalGroups.js";
import PairingsScreen from "../src/components/PairingsScreen.jsx";
import { openScreen } from "./helpers/screen.js";

const COURSE = { name: "Test", par: Array(18).fill(4), si: Array.from({ length: 18 }, (_, i) => i + 1), slope: 113, rating: 72 };
// A card of fours with some holes (1–18) over or under.
const card = (over = {}) => Array.from({ length: 18 }, (_, i) => 4 + (over[i + 1] || 0));
const NAMES = ["Al", "Bo", "Cy", "Di", "Ed", "Fi", "Gus", "Hal"];
// Al, Bo and Cy lead by miles; Fi, Gus and Hal are well back. Di and Ed are fighting for the last place in group 1.
const BASE = { Al: [{ 1: -3 }, {}], Bo: [{ 1: -2 }, {}], Cy: [{ 1: -1 }, {}], Fi: [{ 1: 20 }, {}], Gus: [{ 1: 21 }, {}], Hal: [{ 1: 22 }, {}] };
function weekend(cards, { hcp = {}, sunday = {}, names = NAMES } = {}) {
  const players = names.map((name, i) => ({ id: i + 1, name, hcpIndex: hcp[name] ?? 0 }));
  const all = { ...BASE, ...cards };
  const scores = (d) => Object.fromEntries(players.filter((p) => all[p.name]?.[d]).map((p) => [p.id, card(all[p.name][d])]));
  return { startDate: "2027-05-21", players, courses: { c: COURSE }, games: {}, rounds: {
    1: { courseId: "c", scores: scores(0) }, 2: { courseId: "c", scores: scores(1) },
    3: { courseId: "c", scores: Object.fromEntries(players.filter((p) => sunday[p.name]).map((p) => [p.id, card(sunday[p.name])])) } } };
}
const lineup = (e) => groupsByScore(e).order.map((r) => r.player.name);
const fourth = (cards, opts) => { const g = groupsByScore(weekend(cards, opts)); return [g.order[3].player.name, g.ties]; };

describe("ties for the last place in a group", () => {
  it("go to the better Saturday", () => {
    const [who, ties] = fourth({ Di: [{ 1: 1 }, { 1: 4 }], Ed: [{ 1: 4 }, { 1: 1 }] });
    expect(who).toBe("Ed");
    expect(ties).toHaveLength(1);
    expect(tieText(ties[0])).toBe("Ed and Di tied on 149. Ed gets the last place in group 1: better net score on Saturday.");
  });
  it("then Saturday's back nine, last six, last three and 18th", () => {
    for (const [di, ed, why] of [[10, 9, "back nine"], [13, 12, "last six holes"], [16, 15, "last three holes"], [18, 17, "18th hole"]]) {
      const [who, ties] = fourth({ Di: [{}, { [di]: 2 }], Ed: [{}, { [ed]: 2 }] });
      expect([who, ties[0].why], why).toEqual(["Ed", `better net ${why} on Saturday`]);
    }
  });
  it("then Friday, when the Saturday cards match", () => {
    const [who, ties] = fourth({ Di: [{ 18: 2 }, {}], Ed: [{ 1: 2 }, {}] });
    expect([who, ties[0].why]).toEqual(["Ed", "better net back nine on Friday"]);
  });
  it("then the lower handicap, then the order listed", () => {
    // Ed gets one stroke, on hole 1, and uses it: the same net card.
    const a = fourth({ Di: [{ 1: 3 }, { 1: 2 }], Ed: [{ 1: 4 }, { 1: 3 }] }, { hcp: { Ed: 1 } });
    expect([a[0], a[1][0].why]).toEqual(["Di", "same card, lower handicap"]);
    const b = fourth({ Di: [{ 1: 2 }, {}], Ed: [{ 1: 2 }, {}] });
    expect([b[0], b[1][0].why]).toEqual(["Di", "same card and handicap, listed first"]);
  });
  it("compare net, not gross: strokes count on the holes they fall on", () => {
    // Ed's stroke is on the 18th, the hardest hole here, and saves him a shot there.
    const e = weekend({ Di: [{}, { 18: 2 }], Ed: [{}, { 18: 3, 1: 0 }] }, { hcp: { Ed: 1 } });
    e.courses.c = { ...COURSE, si: [...COURSE.si].reverse() };
    e.rounds[1].scores[5] = card({ 18: 1 });
    const g = groupsByScore(e);
    expect(g.order[3].total).toBe(g.order[4].total);
    expect(g.ties[0].why).toBe("same card, lower handicap");
  });
  it("name everyone in a bigger tie", () => {
    const g = groupsByScore(weekend({ Cy: [{}, { 1: 3 }], Di: [{}, { 2: 3 }], Ed: [{}, { 18: 3 }] }));
    expect(g.ties[0].names.sort()).toEqual(["Cy", "Di", "Ed"]);
    expect(tieText(g.ties[0])).toMatch(/^Cy, Di and Ed tied on 147\. Di gets/);
    expect(nameList(["Al"])).toBe("Al");
  });
  it("aren't mentioned when they're inside one group", () => {
    expect(groupsByScore(weekend({ Al: [{ 1: -3 }, {}], Bo: [{ 1: -3 }, {}], Di: [{}, { 1: 1 }], Ed: [{}, { 1: 5 }] })).ties).toEqual([]);
  });
  it("come out the same however the players are stored on the board", () => {
    const e = weekend({ Di: [{ 1: 1 }, { 1: 4 }], Ed: [{ 1: 4 }, { 1: 1 }] });
    expect(lineup({ ...e, players: [...e.players].reverse() })).toEqual(lineup(e));
  });
});

describe("what counts", () => {
  const cards = { Di: [{}, { 1: 1 }], Ed: [{}, { 1: 2 }] };
  it("never the last day itself, even part way through or finished", () => {
    const before = groupsByScore(weekend(cards)).groups;
    const sunday = Object.fromEntries(NAMES.map((n, i) => [n, { 1: -i }]));
    expect(groupsByScore(weekend(cards, { sunday })).groups).toEqual(before);
  });
  it("lists who's missing a round, and puts them last", () => {
    const g = groupsByScore(weekend({ ...cards, Al: [{ 1: -3 }] }));
    expect(g.short.map((p) => p.name)).toEqual(["Al"]);
    expect(g.order.at(-1).player.name).toBe("Al");
  });
  it("breaks a tie between two people who each missed a different day", () => {
    const g = groupsByScore(weekend({ ...cards, Al: [{}], Bo: [undefined, {}] }));
    expect(g.order.slice(-2).map((r) => r.player.name)).toEqual(["Bo", "Al"]);
  });
  it("nothing, with no scores, no players or a one-round weekend", () => {
    expect(groupsByScore({ players: [] })).toBe(null);
    expect(groupsByScore(weekend(Object.fromEntries(NAMES.map((n) => [n, []]))))).toBe(null);
    const e = weekend(cards);
    expect(groupsByScore({ ...e, rounds: { 1: e.rounds[1] } })).toBe(null);
  });
});

describe("the Group by score button", () => {
  afterEach(() => { vi.restoreAllMocks(); delete globalThis.confirm; });
  const open = async (event, answer = true) => {
    const saves = [], asked = [];
    globalThis.window ??= globalThis;
    globalThis.window.confirm = (m) => { asked.push(m); return answer; };
    const ui = await openScreen(<PairingsScreen event={event} library={{}} round={3} saveEvent={(e, f) => { saves.push(f); }} />);
    return { ui, saves, asked, press: async () => ui.tap(ui.find("button", /^Group by score/)[0]) };
  };
  const tied = { Di: [{ 1: 1 }, { 1: 4 }], Ed: [{ 1: 4 }, { 1: 1 }] };
  it("saves the groups in one tap and says how a tie was settled", async () => {
    const e = weekend(tied);
    const s = await open(e);
    expect(s.ui.text()).toMatch(/Ed gets the last place in group 1/);
    await s.press(); await s.ui.close();
    expect(s.asked).toEqual([]);
    expect(s.saves.at(-1)["pairings.3"]).toEqual({ 0: [1, 2, 3, 5], 1: [4, 6, 7, 8] });
  });
  it("asks first when someone is missing a round, and stops on no", async () => {
    const s = await open(weekend({ ...tied, Hal: [{ 1: 22 }] }), false);
    await s.press(); await s.ui.close();
    expect(s.asked[0]).toMatch(/^Hal doesn't have every round in yet/);
    expect(s.saves).toEqual([]);
  });
  it("says when the saved groups no longer match the scores", async () => {
    const s = await open({ ...weekend(tied), pairings: { 3: { 0: [1, 2, 3, 4], 1: [5, 6, 7, 8] } } });
    expect(s.ui.text()).toMatch(/These groups don't match the scores now/);
    expect(s.ui.text()).not.toMatch(/gets the last place/);
    await s.ui.close();
  });
});
