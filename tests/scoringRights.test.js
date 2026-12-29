import { describe, it, expect } from "vitest";
import { scoringAccess, canScoreGroup, myGroupIndex } from "../src/lib/scoringRights.js";
import { roundGroups } from "../src/lib/signOff.js";

const players = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const EV = { players, pairings: { 1: { 0: [1, 2, 3, 4], 1: [5, 6, 7, 8] }, 2: { 0: [5, 1], 1: [2, 6] } } };
const at = (round, group, who) => [scoringAccess(EV, round, group, who), canScoreGroup(EV, round, group, who)];

describe("who can score a group", () => {
  it("the players in it", () => {
    for (const id of [1, 2, 3, 4]) expect(at(1, 0, { meId: id })).toEqual(["mine", true]);
  });
  it("not a player in another group", () => {
    expect(at(1, 1, { meId: 1 })).toEqual(["other", false]);
  });
  it("not a phone that hasn't said who it is", () => {
    for (const who of [undefined, {}, { meId: null }, { meId: undefined }]) expect(at(1, 0, who)).toEqual(["who", false]);
  });
  it("not a player who isn't in a group, including the ones listed as left over", () => {
    expect(at(1, 0, { meId: 9 })).toEqual(["none", false]);
    expect(roundGroups(EV, 1)[2]).toEqual([9, 10]);
    expect(at(1, 2, { meId: 9 })).toEqual(["none", false]);
    expect(at(1, 2, { meId: 1 })).toEqual(["other", false]);
    expect(at(1, 2, { organizer: true })).toEqual(["organizer", true]);
  });
  it("the organizer, for any group, known or not", () => {
    expect(at(1, 1, { meId: 1, organizer: true })).toEqual(["organizer", true]);
    expect(at(1, 1, { organizer: true })).toEqual(["organizer", true]);
    expect(at(1, 0, { meId: 1, organizer: true })).toEqual(["mine", true]);
  });
  it("nobody on an archived weekend, the organizer included", () => {
    expect(at(1, 0, { meId: 1, organizer: true, readOnly: true })).toEqual(["archived", false]);
    expect(scoringAccess({ players }, 1, 0, { readOnly: true })).toBe("archived");
  });
  it("goes by the round's own groups", () => {
    expect(at(1, 0, { meId: 2 })[1]).toBe(true);
    expect(at(2, 0, { meId: 2 })[1]).toBe(false);
    expect(at(2, 1, { meId: 2 })[1]).toBe(true);
  });
  it("treats 1 and \"1\" as the same player, either way round", () => {
    expect(at(1, 0, { meId: "1" })).toEqual(["mine", true]);
    const text = { players, pairings: { 1: { 0: ["1", "2"], 1: ["3"] } } };
    expect(canScoreGroup(text, 1, 0, { meId: 1 })).toBe(true);
    expect(canScoreGroup(text, "1", 1, { meId: 1 })).toBe(false);
  });
  it("doesn't mistake 1 for 11, or a missing player for a blank place", () => {
    const e = { players, pairings: { 1: { 0: [11, null, undefined], 1: [2] } } };
    expect(canScoreGroup(e, 1, 0, { meId: 1 })).toBe(false);
    expect(canScoreGroup(e, 1, 0, { meId: null })).toBe(false);
  });
  it("is open to anyone while the round has no groups", () => {
    for (const pairings of [undefined, {}, { 1: {} }, { 1: { 0: [], 1: [] } }]) {
      expect(scoringAccess({ players, pairings }, 1, 0, {})).toBe("open");
      expect(canScoreGroup({ players, pairings }, 1, 0, {})).toBe(true);
    }
    expect(canScoreGroup(undefined, 1, 0)).toBe(true);
  });
  it("is nobody's for a group that doesn't exist", () => {
    expect(canScoreGroup(EV, 1, 7, { meId: 1 })).toBe(false);
  });
  it("counts groups the way the screen does when one is empty", () => {
    const e = { players, pairings: { 1: { 0: [], 1: [1, 2], 2: [3] } } };
    expect(myGroupIndex(e, 1, 3)).toBe(1);
    expect(roundGroups(e, 1)[1]).toEqual([3]);
    expect(myGroupIndex(e, 1, 9)).toBe(-1);
    expect(myGroupIndex(e, 1, null)).toBe(-1);
  });
});
