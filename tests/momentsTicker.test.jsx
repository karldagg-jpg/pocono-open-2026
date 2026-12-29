import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import MomentsTicker, { loopSeconds, PX_PER_SEC, MIN_SECONDS } from "../src/components/MomentsTicker.jsx";
import LiveScreen from "../src/components/LiveScreen.jsx";
import { tickerMoments } from "../src/lib/boardRecap.js";

const archive = JSON.parse(fs.readFileSync("archives/pocono-2026.json", "utf8"));
const event = archive.event || archive.weekend || archive;
const moments = tickerMoments(event, 2);
const text = (h) => h.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("moments scroll on their own, like PVGC", () => {
  it("has real moments from round 2 of 2026 to show", () => {
    expect(moments.length).toBeGreaterThan(2);
  });

  it("draws the list twice, back to back, so the loop has no jump", () => {
    const html = renderToStaticMarkup(<MomentsTicker moments={moments} />);
    const first = moments[0].text;
    expect(text(html).split(first).length - 1).toBe(2);
    expect(html).toMatch(/translateX\(-50%\)/);
    expect((html.match(/aria-hidden="true"/g) || []).length).toBe(moments.length); // the copy isn't read twice
  });

  it("pauses under a finger, and is a plain swipe strip with reduced motion", () => {
    const html = renderToStaticMarkup(<MomentsTicker moments={moments} />);
    expect(html).toMatch(/:active \.po-track\{animation-play-state:paused\}/);
    expect(html).toMatch(/prefers-reduced-motion:reduce[\s\S]*animation:none[\s\S]*\.po-dup\{display:none\}/);
  });

  it("moves at a steady pace: longer strips take longer, never under the minimum", () => {
    expect(loopSeconds(0)).toBe(MIN_SECONDS);
    expect(loopSeconds(PX_PER_SEC * 40)).toBe(40);
    expect(loopSeconds(PX_PER_SEC * 80)).toBeGreaterThan(loopSeconds(PX_PER_SEC * 40));
  });

  it("shows nothing when nothing has happened", () => {
    expect(renderToStaticMarkup(<MomentsTicker moments={[]} />)).toBe("");
  });

  it("is what the Live board uses", () => {
    const src = fs.readFileSync("src/components/LiveScreen.jsx", "utf8");
    expect(src).toMatch(/<MomentsTicker moments=\{ticker\}/);
    expect(() => renderToStaticMarkup(<LiveScreen event={event} library={{}} weekendLabel="Pocono Open 2026" />)).not.toThrow();
  });
});
