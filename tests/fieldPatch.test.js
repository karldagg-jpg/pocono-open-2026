import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { applyFields, fieldsUnder, ctpResultFields, ctpClearFields } from "../src/lib/fieldPatch.js";
import { calcCTP } from "../src/lib/golfLogic.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));

describe("applyFields", () => {
  it("sets a value deep inside, creating what's missing", () => {
    expect(applyFields({}, { "games.ctp.results.2.6": 7 })).toEqual({ games: { ctp: { results: { 2: { 6: 7 } } } } });
  });

  it("leaves everything else alone — the whole point", () => {
    const ev = { games: { ctp: { results: { 1: { 2: 5 } }, pot: 50 }, lowNet: { pot: 500 } }, players: [1] };
    const out = applyFields(ev, { "games.ctp.results.2.6": 7 });
    expect(out.games.ctp.results).toEqual({ 1: { 2: 5 }, 2: { 6: 7 } });
    expect(out.games.ctp.pot).toBe(50);
    expect(out.games.lowNet).toBe(ev.games.lowNet);   // untouched branches are shared, not copied
    expect(out.players).toBe(ev.players);
  });

  it("never changes the original", () => {
    const ev = { a: { b: 1 } };
    applyFields(ev, { "a.b": 2, "a.c": 3 });
    expect(ev).toEqual({ a: { b: 1 } });
  });

  it("applies several fields in order", () => {
    expect(applyFields({}, { "a.b": 1, "a.c": 2, d: 3 })).toEqual({ a: { b: 1, c: 2 }, d: 3 });
  });

  it("replaces an array or scalar in the way rather than merging into it", () => {
    expect(applyFields({ a: [1, 2] }, { "a.x": 1 })).toEqual({ a: { x: 1 } });
    expect(applyFields({ a: 5 }, { "a.x": 1 })).toEqual({ a: { x: 1 } });
  });

  it("removes a key when the value is undefined", () => {
    expect(applyFields({ a: { b: 1, c: 2 } }, { "a.b": undefined })).toEqual({ a: { c: 2 } });
  });

  it("does nothing with no fields", () => {
    const ev = { a: 1 };
    expect(applyFields(ev, {})).toBe(ev);
    expect(applyFields(ev, undefined)).toBe(ev);
  });
});

describe("fieldsUnder", () => {
  it("prefixes each key", () => {
    expect(fieldsUnder("sixies", { scores: {}, game: "back" })).toEqual({ "sixies.scores": {}, "sixies.game": "back" });
  });
});

describe("closest to the pin", () => {
  it("records one hole without touching another group's", () => {
    const ev = { games: { ctp: { results: { 1: { 2: 111 } }, distances: { 1: { 2: "4'02\"" } } } } };
    const out = applyFields(ev, ctpResultFields(1, 6, { winnerId: 222, distance: "8'10\"", log: [{ name: "Karl" }] }));
    expect(out.games.ctp.results[1]).toEqual({ 2: 111, 6: 222 });
    expect(out.games.ctp.distances[1][2]).toBe("4'02\"");
  });

  it("two groups saving different holes both survive, in either order", () => {
    // This is the bug: each used to write the whole block from its own copy.
    const start = { games: { ctp: { results: {} } } };
    const a = ctpResultFields(1, 2, { winnerId: 111 });
    const b = ctpResultFields(1, 6, { winnerId: 222 });
    const ab = applyFields(applyFields(start, a), b);
    const ba = applyFields(applyFields(start, b), a);
    expect(ab.games.ctp.results).toEqual({ 1: { 2: 111, 6: 222 } });
    expect(ba.games.ctp.results).toEqual(ab.games.ctp.results);
  });

  it("clears to a blank the payouts treat as no winner", () => {
    const players = [{ id: 1, name: "A" }, { id: 2, name: "B" }];
    const ev = applyFields(
      { players, games: { ctp: { pot: 100, results: { 1: { 2: 1, 6: 2 } } } } },
      ctpClearFields(1, 6),
    );
    expect(ev.games.ctp.results[1][6]).toBeNull();
    const r = calcCTP(ev);
    expect(r.payouts[1]).toBe(100);
    expect(r.payouts[2]).toBe(0);
  });
});
