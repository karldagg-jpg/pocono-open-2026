import { describe, it, expect } from "vitest";
import { undoFields, snapshotFields, withDeletes, sameValue } from "../src/lib/undo.js";
import { applyFields } from "../src/lib/fieldPatch.js";

const P = (id, name, hcpIndex) => ({ id, name, hcpIndex });
const EV = { tripExtras: 0, players: [P(1, "Karl", 10.3), P(2, "Eric", 12), P(3, "Rob", 17.8)], pairings: { 1: { 0: [1, 2, 3] } }, games: { lowNet: { pot: 500 } } };
/** Make a change; hand back the new event and what undo needs. */
const change = (e, wrote) => [applyFields(e, wrote), { before: snapshotFields(e, wrote), wrote }];

describe("undo", () => {
  it("puts back exactly the fields that changed, and only those", () => {
    const [after, c] = change(EV, { tripExtras: 500, "games.lowNet.pot": 300 });
    const f = undoFields(after, c);
    expect(f).toEqual({ tripExtras: 0, "games.lowNet.pot": 500 });
    expect(applyFields(after, f)).toEqual(EV);
  });

  it("takes away a field that wasn't there before", () => {
    const [after, c] = change(EV, { keepTogether: [{ ids: [1, 2] }], "pairings.2": { 0: [3, 2, 1] } });
    const f = undoFields(after, c);
    expect(Object.keys(f)).toEqual(["keepTogether", "pairings.2"]);
    expect(applyFields(after, f)).toEqual(EV);
    expect("keepTogether" in applyFields(after, f)).toBe(false);
    expect(withDeletes(f, () => "DELETE")).toEqual({ keepTogether: "DELETE", "pairings.2": "DELETE" });
  });

  it("tells null, 0, false and missing apart", () => {
    for (const was of [null, 0, false, ""]) {
      const e = { a: was };
      const [after, c] = change(e, { a: 5 });
      expect(undoFields(after, c)).toEqual({ a: was });
      expect(withDeletes({ a: was }, () => "DELETE")).toEqual({ a: was });
    }
  });

  it("leaves it alone when another phone has changed the same thing since", () => {
    const [after, c] = change(EV, { "pairings.1": { 0: [3, 2, 1] } });
    expect(undoFields(applyFields(after, { "pairings.1": { 0: [2, 1, 3] } }), c)).toBe(null);
    // Something else changing is no reason to refuse.
    expect(undoFields(applyFields(after, { tripExtras: 9 }), c)).toEqual({ "pairings.1": { 0: [1, 2, 3] } });
  });

  it("doesn't mind the database handing keys back in another order", () => {
    expect(sameValue({ a: 1, b: { c: [1], d: 2 } }, { b: { d: 2, c: [1] }, a: 1 })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameValue([1, 2], [2, 1])).toBe(false);
    expect(sameValue([], {})).toBe(false);
  });
});

describe("undo on the players list", () => {
  const edit = (e, id, x) => ({ players: e.players.map((p) => (p.id === id ? { ...p, ...x } : p)) });

  it("restores an edit, a removal and an addition exactly", () => {
    for (const wrote of [edit(EV, 2, { hcpIndex: 11 }), { players: EV.players.filter((p) => p.id !== 2) }, { players: [...EV.players, P(9, "New", null)] }]) {
      const [after, c] = change(EV, wrote);
      expect(applyFields(after, undoFields(after, c))).toEqual(EV);
    }
  });

  it("keeps another phone's change to someone else", () => {
    const [after, c] = change(EV, edit(EV, 2, { hcpIndex: 11 }));
    const later = applyFields(after, edit(after, 3, { hcpIndex: 16 }));
    expect(undoFields(later, c).players).toEqual([P(1, "Karl", 10.3), P(2, "Eric", 12), P(3, "Rob", 16)]);
  });

  it("puts a removed player back in place, with later changes kept", () => {
    const [after, c] = change(EV, { players: EV.players.filter((p) => p.id !== 2) });
    const later = applyFields(after, { players: [...after.players, P(9, "New", 5)] });
    expect(undoFields(later, c).players.map((p) => p.id)).toEqual([1, 2, 3, 9]);
  });

  it("doesn't overwrite the same player's index if it moved on again", () => {
    const [after, c] = change(EV, edit(EV, 2, { hcpIndex: 11, name: "Rick" }));
    const later = applyFields(after, edit(after, 2, { hcpIndex: 9 }));
    expect(undoFields(later, c).players[1]).toEqual(P(2, "Eric", 9));
  });
});
