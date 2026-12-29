import { describe, it, expect } from "vitest";
import fs from "fs";
import { parseName, editPlayerFields, addPlayerFields, removePlayerFields, whatGoes } from "../src/lib/roster.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import { undoFields, snapshotFields } from "../src/lib/undo.js";

const j = JSON.parse(fs.readFileSync("archives/w_my8uwa5q-before-groups-2026-12-29.json", "utf8"));
const EV = j.event || j;
const id = (n) => EV.players.find((p) => p.name === n).id;
const karl = id("Karl"), eric = id("Eric"), rob = id("Rob");
const FULL = { ...EV, keepTogether: [{ ids: [karl, eric] }, { ids: [rob, id("Dan")] }], optOuts: [eric], birdieOptOuts: [rob], banker: eric,
  indexRequests: { [eric]: { value: 11, at: 1 } }, buyInPaid: { [eric]: { at: 1 } } };

describe("editing a player", () => {
  it("keeps their id and everyone else", () => {
    const { players } = editPlayerFields(EV, String(karl), { name: "K", hcpIndex: 9.9, id: "nope" });
    expect(players.map((p) => p.id)).toEqual(EV.players.map((p) => p.id));
    expect(players[0]).toEqual({ id: karl, name: "K", hcpIndex: 9.9 });
    expect(players.slice(1)).toEqual(EV.players.slice(1));
  });
  it("won't take a blank name or one already in use", () => {
    expect(parseName(EV, "  ").ok).toBe(false);
    expect(parseName(EV, "jake").ok).toBe(false);
    expect(parseName(EV, "Jake", id("Jake")).ok).toBe(true);
    expect(parseName(EV, " Jake  S ")).toEqual({ ok: true, value: "Jake S" });
  });
  it("adds with a new id, even twice in one moment", () => {
    const one = applyFields(EV, addPlayerFields(EV, { name: "A", hcpIndex: null }, () => 5));
    const two = applyFields(one, addPlayerFields(one, { name: "B" }, () => 5));
    expect(new Set(two.players.map((p) => p.id)).size).toBe(18);
  });
});

describe("removing a player", () => {
  const f = removePlayerFields(FULL, eric);
  const after = applyFields(FULL, f);
  it("takes them out of groups, pairs and every list, one field at a time", () => {
    expect(after.players.some((p) => p.id === eric)).toBe(false);
    expect(Object.values(after.pairings[1]).flat()).not.toContain(eric);
    expect(Object.values(after.pairings[1]).flat()).toHaveLength(15);
    expect(after.keepTogether).toEqual([{ ids: [rob, id("Dan")] }]);
    expect(after.optOuts).toEqual([]);
    expect(after.banker).toBe(null);
    expect(after.indexRequests[eric]).toBe(null);
    expect(f).not.toHaveProperty("birdieOptOuts");      // they weren't on it
    expect(Object.keys(f).some((k) => k === "pairings" || k.startsWith("rounds"))).toBe(false);
  });
  it("never deletes scores or payments", () => {
    expect(after.rounds).toBe(FULL.rounds);
    expect(after.buyInPaid).toBe(FULL.buyInPaid);
  });
  it("says what else goes", () => {
    expect(whatGoes(FULL, eric)).toEqual([
      "Their place in the Friday group", "Being kept together with someone", "The new index they sent in",
      "Holding the money: nobody will be", "Friday's score (3 holes) stops counting", "Their buy-in, marked paid, stops counting",
    ]);
    expect(whatGoes({ players: EV.players }, eric)).toEqual([]);
  });
  it("comes back whole with Undo", () => {
    const c = { before: snapshotFields(FULL, f), wrote: f };
    expect(applyFields(after, undoFields(after, c))).toEqual(FULL);
  });
});
