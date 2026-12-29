import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { roundRecapData, recapChoices, recapData, drawRecap, recapFileName } from "../src/lib/recapCard.js";
import { calcLeaderboard, calcWinnings, calcScatts, gamblingPlayers } from "../src/lib/golfLogic.js";
import { roundMoments } from "../src/lib/boardRecap.js";
import { coursesFor } from "../src/lib/courses.js";
import { playersAtRound } from "../src/lib/handicapLock.js";
import ShareRecap from "../src/components/ShareRecap.jsx";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const EV = archive.event;
const LIB = archive.library;
const full = { ...EV, courses: coursesFor(EV, LIB) };
const day = (r) => roundRecapData(EV, r, { label: "Pocono Open 2026", library: LIB });
const copy = () => JSON.parse(JSON.stringify(EV));
const id = (name) => EV.players.find((p) => p.name === name).id;

describe("round recap — Pocono 2026, checked against the libraries", () => {
  it("every round is finished and ready to share", () => {
    expect(recapChoices(EV, { library: LIB })).toEqual({ rounds: [1, 2, 3], weekend: true });
  });

  it("the day's low net is the lowest round net calcLeaderboard has, ties named together", () => {
    const board = calcLeaderboard(full);
    for (const r of [1, 2, 3]) {
      const nets = board.map((b) => b.roundNets[r - 1]).filter((n) => n != null);
      const low = Math.min(...nets);
      const who = board.filter((b) => b.roundNets[r - 1] === low).map((b) => b.player.name);
      expect(day(r).lowNet, `round ${r}`).toEqual({ pos: 1, names: who, total: low });
    }
    expect(day(1).lowNet).toEqual({ pos: 1, names: ["Steve", "Jake"], total: 72 });
    expect(day(2).lowNet).toEqual({ pos: 1, names: ["Karl"], total: 69 });
    expect(day(3).lowNet).toEqual({ pos: 1, names: ["Steve", "Jake"], total: 72 });
  });

  it("a tie for first fills first and second, so the next is third", () => {
    expect(day(1).podium.map((p) => p.pos)).toEqual([1, 3]);
    expect(day(2).podium).toEqual([
      { pos: 1, names: ["Karl"], total: 69 }, { pos: 2, names: ["Steve"], total: 70 }, { pos: 3, names: ["Jake"], total: 74 },
    ]);
  });

  it("the three rounds' winners add up to the weekend's: Steve 72 + 70 + 72 = 214", () => {
    const steve = calcLeaderboard(full).find((r) => r.player.name === "Steve");
    expect(steve.roundNets).toEqual([72, 70, 72]);
    expect(recapData(EV, { library: LIB }).podium[0]).toEqual({ pos: 1, names: ["Steve"], total: 214 });
  });

  it("scats are this round's only, at what the settlement paid", () => {
    const paid = calcWinnings(full);
    const total = {};
    for (const r of [1, 2, 3]) {
      const d = day(r);
      const course = full.courses[EV.rounds[r].courseId];
      const { totalScatts, holeWinners } = calcScatts(EV.rounds[r].scores, course, playersAtRound(full, r, gamblingPlayers(full)), 1, true);
      expect(d.scats.totalScatts).toBe(totalScatts);
      expect(d.moneyTitle).toBe(`SCATS · ${totalScatts} WON`);
      for (const x of d.scats.byPlayer) {
        expect(x.count).toBe(holeWinners[x.player.id]);
        total[x.player.id] = (total[x.player.id] || 0) + x.amount;
      }
    }
    for (const p of gamblingPlayers(full)) expect(total[p.id] || 0, p.name).toBe(paid[p.id].scatts);
    // Round 1: $100 over 7 scats — Jake's three are $43.
    expect(day(1).money[0]).toEqual({ name: "Jake", net: 43, note: "3 scats" });
    expect(day(3).money.slice(0, 2).map((m) => m.net)).toEqual([75, 75]);
  });

  it("counts the day's birdies from the cards", () => {
    for (const r of [1, 2, 3]) {
      const n = roundMoments(full, r).filter((m) => m.kind === "birdie").length;
      expect(day(r).birdies.count).toBe(n);
      expect(day(r).moments.at(-1)).toMatch(new RegExp(`^${n} birdies? — most, `));
    }
    expect(day(1).birdies).toEqual({ count: 13, most: 4, who: ["Karl", "Jake"] });
  });

  it("puts round 2's hole in one on the card", () => {
    expect(day(2).moments[0]).toBe("Jeff — hole in one on 11");
  });

  it("gives low gross its own line, since the winner is on net", () => {
    expect(day(2).moments).toContain("Low gross — Karl 79");
  });

  it("names the day's course and round", () => {
    expect(day(2)).toMatchObject({ kicker: "ROUND 2", subtitle: "Great Bear Golf Club", title: "Pocono Open 2026", finished: true });
  });
});

describe("closest to the pin on the round card", () => {
  // 2026 had no CTP holes set, so add two the way the scoring screen records them.
  const withCtp = () => {
    const e = copy();
    e.games.ctp = { ...e.games.ctp, pot: 60, holes: { ...e.games.ctp.holes, 2: [2, 10] },
      results: { 2: { 2: id("Steve"), 10: id("Rob") } }, distances: { 2: { 2: "4'02\"", 10: "11'00\"" } } };
    return e;
  };

  it("lists each par 3's winner and distance, in hole order", () => {
    const d = roundRecapData(withCtp(), 2, { library: LIB });
    expect(d.ctp).toEqual([
      { hole: 3, name: "Steve", distance: "4'02\"" },
      { hole: 11, name: "Rob", distance: "11'00\"" },
    ]);
    expect(d.ctpPerWin).toBe(30);
    expect(d.moments).toContain("Closest on 3 — Steve 4'02\"");
    // The birdie line always makes the card.
    expect(d.moments).toHaveLength(4);
    expect(d.moments.at(-1)).toMatch(/birdies? — most/);
  });

  it("only the day's CTPs", () => {
    expect(roundRecapData(withCtp(), 1, { library: LIB }).ctp).toEqual([]);
  });
});

describe("a round still being played", () => {
  it("isn't ready until every card is in", () => {
    const e = copy();
    e.rounds[3].scores[id("Karl")][17] = 0;
    expect(roundRecapData(e, 3, { library: LIB }).finished).toBe(false);
    expect(recapChoices(e, { library: LIB }).rounds).toEqual([1, 2]);
  });

  it("a round nobody has played isn't offered", () => {
    const e = copy();
    e.rounds[3].scores = {};
    expect(recapChoices(e, { library: LIB }).rounds).toEqual([1, 2]);
  });
});

describe("drawing the round card", () => {
  function fakeCtx() {
    const drawn = [];
    return {
      drawn, fillRect() {}, fillText(t) { drawn.push(String(t)); },
      measureText(t) { return { width: String(t).length * 20 }; },
      set fillStyle(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {},
    };
  }

  it("heads it with the round and the low net, and lists scats with their count", () => {
    const ctx = fakeCtx();
    drawRecap(ctx, day(2));
    const all = ctx.drawn.join(" | ");
    expect(all).toMatch(/^ROUND 2 \| Pocono Open 2026 \| Great Bear Golf Club/);
    expect(all).toMatch(/LOW NET \| Karl \| 69/);
    expect(all).toMatch(/SCATS · 7 WON \| Mark \| 2 scats \| \+\$29/);
    expect(all).not.toMatch(/FINAL|TOOK THE MONEY/);
  });

  it("the weekend card is drawn as before", () => {
    const ctx = fakeCtx();
    drawRecap(ctx, recapData(EV, { label: "Pocono Open 2026", library: LIB }));
    expect(ctx.drawn.join(" | ")).toMatch(/^FINAL .*WINNER \| Steve \| 214.*TOOK THE MONEY \| Steve \| \+\$197/);
  });

  it("names the file for the round", () => {
    expect(recapFileName("Pocono Open 2026", 2)).toBe("pocono-open-2026-round-2-recap.png");
    expect(recapFileName("Pocono Open 2026")).toBe("pocono-open-2026-recap.png");
  });
});

describe("ShareRecap — choosing the card", () => {
  const html = (e = EV) => renderToStaticMarkup(<ShareRecap event={e} library={LIB} label="Pocono Open 2026" />)
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("offers each round and the whole weekend, the weekend first once it's over", () => {
    const t = html();
    expect(t).toMatch(/Round 1 Round 2 Round 3 Whole weekend/);
    expect(t).toMatch(/Share the recap of the weekend/);
  });

  it("mid-weekend, offers the last finished round", () => {
    const e = copy();
    for (const s of Object.values(e.rounds[3].scores)) s[17] = 0;
    const t = html(e);
    expect(t).not.toMatch(/Whole weekend|Round 3/);
    expect(t).toMatch(/Share the recap of round 2/);
  });

  it("with one round done, just the button", () => {
    const e = copy();
    e.rounds[2].scores = {}; e.rounds[3].scores = {};
    const t = html(e);
    expect(t).not.toMatch(/Round 1 /);
    expect(t).toMatch(/Share the recap of round 1/);
  });
});
