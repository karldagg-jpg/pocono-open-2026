import { describe, it, expect } from "vitest";
import { openingChoices, nextTrip } from "../src/lib/openingWeekend.js";

const INDEX = { old: { archived: true }, a: { archived: false }, b: {} };
const trip = (id, startDate, rounds = { 1: {}, 2: {}, 3: {} }) => ({ id, event: { startDate, rounds } });
const TODAY = new Date(2027, 4, 22, 9);

describe("choosing the weekend to open", () => {
  it("only looks further when last time's is archived, or there isn't one", () => {
    expect(openingChoices(INDEX, "a")).toEqual([]);
    expect(openingChoices(INDEX, "old")).toEqual(["a", "b"]);
    expect(openingChoices(INDEX, null)).toEqual(["a", "b"]);
  });
  it("stays put when the list couldn't be read, or doesn't have it", () => {
    expect(openingChoices(null, "old")).toEqual([]);
    expect(openingChoices(INDEX, "gone")).toEqual([]);
  });
  it("takes the soonest that isn't over, counting one being played", () => {
    const on = trip("on", "2027-05-21"), later = trip("later", "2027-09-10"), past = trip("past", "2027-05-01");
    expect(nextTrip([later, past, on], TODAY)).toBe("on");
    expect(nextTrip([later, past], TODAY)).toBe("later");
  });
  it("puts an undated trip after dated ones, and picks none if all are over", () => {
    expect(nextTrip([trip("tbd", null), trip("later", "2027-09-10")], TODAY)).toBe("later");
    expect(nextTrip([trip("tbd", null)], TODAY)).toBe("tbd");
    expect(nextTrip([trip("past", "2027-05-01")], TODAY)).toBe(null);
  });
});
