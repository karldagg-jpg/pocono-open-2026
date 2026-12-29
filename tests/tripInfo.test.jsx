import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { linkify, addressIn, mapsUrl, tripInfoLines, cleanTripInfo, tripInfoFields, startDateFields, TRIP_INFO_MAX } from "../src/lib/tripInfo.js";
import TripInfoCard from "../src/components/TripInfoCard.jsx";
import TripInfoScreen from "../src/components/TripInfoScreen.jsx";

const html = (el) => renderToStaticMarkup(el);
const text = (el) => html(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const noop = () => {};

const SAMPLE = `Lodging: Pine Needles Lodge, 1005 Midland Rd, Southern Pines, NC 28387
Check-in 4pm Thursday

Fri: Southern Pines GC, first tee 9:10
Tobacco Road: 442 Tobacco Road, Sanford, NC 27332
Dinner Sat 7pm — menu at https://example.com/menu.`;

describe("linkify", () => {
  it("picks out http(s) links and leaves sentence punctuation off", () => {
    expect(linkify("menu at https://example.com/menu.")).toEqual([
      { type: "text", value: "menu at " },
      { type: "link", value: "https://example.com/menu", href: "https://example.com/menu" },
      { type: "text", value: "." },
    ]);
  });
  it("never makes a javascript: or data: link", () => {
    for (const s of ["javascript:alert(1)", "data:text/html,<b>x</b>", "ftp://x.com"]) {
      expect(linkify(s).every((p) => p.type === "text")).toBe(true);
    }
  });
  it("handles more than one link, and none", () => {
    expect(linkify("a http://a.com b https://b.com").filter((p) => p.type === "link").map((p) => p.href)).toEqual(["http://a.com", "https://b.com"]);
    expect(linkify("just words")).toEqual([{ type: "text", value: "just words" }]);
    expect(linkify("")).toEqual([]);
  });
});

describe("addressIn", () => {
  it("finds a street address and drops the label in front", () => {
    expect(addressIn("Lodging: Pine Needles Lodge, 1005 Midland Rd, Southern Pines, NC 28387")).toBe("1005 Midland Rd, Southern Pines, NC 28387");
    expect(addressIn("442 Tobacco Road, Sanford, NC 27332")).toBe("442 Tobacco Road, Sanford, NC 27332");
    expect(addressIn("House: 12 Pine Valley Drive")).toBe("12 Pine Valley Drive");
  });
  it("takes a town and ZIP without a street", () => {
    expect(addressIn("Hotel: The Carolina Inn, Pinehurst, NC 28374")).toBe("The Carolina Inn, Pinehurst, NC 28374");
  });
  it("leaves tee times, prices and ordinary lines alone", () => {
    for (const s of ["Fri: first tee 9:10", "Check-in 4pm Thursday", "Buy-in $100", "3 rounds, 12 players", "Bring 2 dozen balls", ""]) {
      expect(addressIn(s), s).toBeNull();
    }
  });
  it("doesn't offer a map for a line with a link", () => {
    expect(addressIn("1005 Midland Rd https://maps.example.com")).toBeNull();
  });
});

describe("mapsUrl", () => {
  it("is an Apple Maps search, safely encoded", () => {
    expect(mapsUrl("1005 Midland Rd, Southern Pines, NC 28387")).toBe("https://maps.apple.com/?q=1005%20Midland%20Rd%2C%20Southern%20Pines%2C%20NC%2028387");
    expect(mapsUrl("a&b<c>")).toBe("https://maps.apple.com/?q=a%26b%3Cc%3E");
  });
});

describe("tripInfoLines / cleanTripInfo", () => {
  it("keeps line breaks and blank lines between, trims the ends", () => {
    const lines = tripInfoLines("\n\nA\n\nB\r\nC\n\n");
    expect(lines.map((l) => (l.blank ? "" : l.parts[0].value))).toEqual(["A", "", "B", "C"]);
  });
  it("is empty for nothing", () => {
    expect(tripInfoLines(undefined)).toEqual([]);
    expect(tripInfoLines("   \n  ")).toEqual([]);
  });
  it("tidies and caps what's saved", () => {
    expect(cleanTripInfo("  A  \r\nB   \n\n")).toBe("A\nB");
    expect(cleanTripInfo("x".repeat(TRIP_INFO_MAX + 50))).toHaveLength(TRIP_INFO_MAX);
    expect(tripInfoFields(" hi ")).toEqual({ tripInfo: "hi" });
  });
  it("saves a real start date, clears a blank one, refuses a fake one", () => {
    expect(startDateFields("2027-05-21")).toEqual({ startDate: "2027-05-21" });
    expect(startDateFields("")).toEqual({ startDate: null });
    expect(startDateFields("2027-02-30")).toBeNull();
    expect(startDateFields("May 21")).toBeNull();
  });
});

describe("TripInfoCard", () => {
  it("renders nothing without trip info", () => {
    expect(html(<TripInfoCard event={{}} />)).toBe("");
    expect(html(<TripInfoCard event={{ tripInfo: "  \n " }} />)).toBe("");
    expect(html(<TripInfoCard event={null} />)).toBe("");
  });

  it("shows the text, the links and a Map link per address", () => {
    const out = html(<TripInfoCard event={{ tripInfo: SAMPLE }} />);
    expect(text(<TripInfoCard event={{ tripInfo: SAMPLE }} />)).toContain("Check-in 4pm Thursday");
    expect(out).toContain('href="https://example.com/menu" target="_blank" rel="noopener noreferrer"');
    expect(out).toContain(`href="${mapsUrl("1005 Midland Rd, Southern Pines, NC 28387").replace(/&/g, "&amp;")}"`);
    expect(out).toContain(`href="${mapsUrl("442 Tobacco Road, Sanford, NC 27332")}"`);
    expect((out.match(/>Map</g) || []).length).toBe(2);
    // One element per line, so the breaks survive.
    expect((out.match(/white-space:pre-wrap/g) || []).length).toBe(5);
  });

  it("escapes anything that looks like HTML", () => {
    const evil = `<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n<a href="javascript:alert(1)">x</a>`;
    const out = html(<TripInfoCard event={{ tripInfo: evil }} />);
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).not.toMatch(/href="javascript:/);
    expect(out).toContain("&lt;script&gt;");
  });
});

describe("TripInfoScreen", () => {
  const event = { tripInfo: SAMPLE, startDate: "2027-05-21", rounds: { 1: {}, 2: {}, 3: {} } };
  it("lets an organizer edit, and saves without a button", () => {
    const out = html(<TripInfoScreen event={event} saveEvent={noop} canManage />);
    expect(out).toContain("<textarea");
    expect(out).not.toMatch(/<textarea[^>]*readonly/i);
    expect(out).toContain("Saves when you tap away");
    expect(out).not.toContain(">Save<");
    expect(text(<TripInfoScreen event={event} saveEvent={noop} canManage />)).toContain("Round 1: Fri May 21 · Round 2: Sat May 22 · Round 3: Sun May 23");
  });
  it("is read-only when archived, or for a golfer", () => {
    for (const props of [{ canManage: true, archived: true }, { canManage: false }]) {
      const out = html(<TripInfoScreen event={event} saveEvent={noop} {...props} />);
      expect(out).toMatch(/<textarea[^>]*readonly/i);
      expect(out).not.toContain("Saves when you tap away");
    }
    expect(text(<TripInfoScreen event={event} saveEvent={noop} canManage archived />)).toContain("archived");
  });
  it("renders for an empty weekend", () => {
    expect(html(<TripInfoScreen event={{}} saveEvent={noop} canManage />)).toContain("<textarea");
  });
});
