import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { moneyPhase, buyInOpens, roundFinished } from "../src/lib/moneyPhase.js";
import { potStates, stillToPlay, wonSoFar, theBooks, yourSettlement, roundScats, winners, holeRanges, scatsText } from "../src/lib/moneyView.js";
import { settleWeekend, settlementTransfers, totalWon } from "../src/lib/settlement.js";
import { calcWinnings } from "../src/lib/golfLogic.js";
import { bankerPlan } from "../src/lib/banker.js";
import { signOffStatus, signFields } from "../src/lib/signOff.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import WinningsScreen, { WhoWonWhat } from "../src/components/WinningsScreen.jsx";
import BuyInCard from "../src/components/BuyInCard.jsx";
import ScattsScreen from "../src/components/ScattsScreen.jsx";

const read = (f) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives", f), "utf8"));
const archive = read("pocono-2026.json");
const POCONO = archive.event;
const PINEHURST = read("w_my8uwa5q-before-groups-2026-12-29.json");
const copy = (x) => JSON.parse(JSON.stringify(x));
const at = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const id = (name, ev = PINEHURST) => ev.players.find((p) => p.name === name).id;
const markup = (el) => renderToStaticMarkup(el);
const text = (el) => markup(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

// The live weekend with rounds filled in: everyone on bogeys-plus so only the
// named gross birdies win holes. birdies: { 1: { Brett: [1, 2] } }, by hole.
function played(rounds, birdies = {}, over = {}) {
  const e = { ...copy(PINEHURST), tripExtras: 500, ...over };
  const cid = Object.keys(e.courses)[0];
  const par = e.courses[cid].par;
  for (const r of [1, 2, 3]) {
    e.rounds[r].courseId = cid;
    e.rounds[r].scores = {};
    if (!rounds.includes(r)) continue;
    for (const p of e.players) e.rounds[r].scores[p.id] = par.map((n) => n + 4);
    for (const [name, holes] of Object.entries(birdies[r] || {})) for (const h of holes) e.rounds[r].scores[id(name)][h - 1] = par[h - 1] - 1;
  }
  return e;
}
const SAT = at("2027-05-22");
const FRIDAY = { 1: { Brett: [1, 2, 3], Karl: [4, 5] } };
const screen = (e, props = {}) => <WinningsScreen event={e} library={{}} saveEvent={() => {}} {...props} />;

describe("moneyPhase", () => {
  const phase = (day, e = PINEHURST, o = {}) => moneyPhase(e, {}, { today: at(day), ...o });

  it("ignores test scores entered months early", () => {
    expect(Object.keys(PINEHURST.rounds[1].scores).length).toBeGreaterThan(0);
    expect(phase("2026-12-29")).toBe("before");
  });

  it("opens the buy-in 14 days out, or on the organizer's date", () => {
    expect(buyInOpens(PINEHURST)).toBe("2027-05-07");
    expect(phase("2027-05-06")).toBe("before");
    expect(phase("2027-05-07")).toBe("buyin");
    expect(phase("2027-04-30", { ...PINEHURST, buyInOpens: "2027-05-01" })).toBe("before");
    expect(phase("2027-05-01", { ...PINEHURST, buyInOpens: "2027-05-01" })).toBe("buyin");
  });

  it("starts the weekend on the first round's date, score or no score", () => {
    expect(phase("2027-05-20")).toBe("buyin");
    expect(phase("2027-05-21", played([]))).toBe("during");
  });

  it("is over when every round is complete, signed or not", () => {
    expect(phase("2027-05-22", played([1, 2]))).toBe("during");
    expect(phase("2027-05-23", played([1, 2, 3]))).toBe("after");
  });

  it("is always over once archived", () => {
    expect(phase("2026-12-29", PINEHURST, { archived: true })).toBe("after");
  });

  it("ends after the last day even if a card was never finished", () => {
    const e = played([1, 2, 3]);
    e.rounds[3].scores[id("Karl")][17] = 0;
    expect(phase("2027-05-23", e)).toBe("during");
    expect(phase("2027-05-24", e)).toBe("after");
    expect(phase("2027-05-24", PINEHURST)).toBe("during");   // three holes isn't a weekend
  });

  it("goes by scores when there's no date", () => {
    const bare = copy(POCONO);
    expect(moneyPhase(bare, archive.library)).toBe("after");
    for (const s of Object.values(bare.rounds[3].scores)) s[17] = 0;
    expect(moneyPhase(bare, archive.library)).toBe("during");
    for (const r of [1, 2, 3]) bare.rounds[r].scores = {};
    expect(moneyPhase(bare, archive.library)).toBe("buyin");
  });

  it("survives an empty weekend", () => {
    expect(moneyPhase({}, {})).toBe("buyin");
    expect(moneyPhase(undefined)).toBe("buyin");
  });
});

describe("roundFinished", () => {
  it("waits for a paired group that hasn't teed off, but not once the day is past", () => {
    const e = played([1]);
    for (const p of e.pairings[1][3]) delete e.rounds[1].scores[p];
    expect(roundFinished(e, 1, { today: at("2027-05-21") })).toBe(false);
    expect(roundFinished(e, 1, { today: SAT })).toBe(true);
  });

  it("with no pairings, waits for everyone in the games", () => {
    const e = played([1]);
    e.pairings = {};
    delete e.rounds[1].scores[id("Karl")];
    expect(roundFinished(e, 1, { today: at("2027-05-21") })).toBe(false);
    expect(roundFinished({ ...e, optOuts: [id("Karl")] }, 1, { today: at("2027-05-21") })).toBe(true);
  });
});

describe("before the weekend", () => {
  const el = screen({ ...PINEHURST, tripExtras: 500 }, { meId: id("Karl"), today: at("2026-12-29") });

  it("shows the pots and how they're won, with no names, minus signs or red", () => {
    const t = text(el);
    expect(t).toMatch(/\$1,100 in the pots across three rounds/);
    expect(t).toMatch(/Win a hole outright\. \$100 Fri, \$100 Sat, \$300 Sun \$500/);
    expect(t).toMatch(/Hole in one Any ace, any round \$100/);
    expect(t).toMatch(/Birdie pool Settled among the players in it Extra/);
    expect(t).toMatch(/Trip extras Part of your buy-in, not a pot \$500/);
    expect(t).not.toMatch(/−|-\$|owe|You’ve won|Buy-in \$/);
    for (const p of PINEHURST.players) expect(t).not.toMatch(new RegExp(`\\b${p.name}\\b`));
    expect(markup(el)).not.toMatch(/b02020/i);
  });

  it("leaves trip extras out when there are none", () => {
    expect(text(screen(PINEHURST, { today: at("2026-12-29") }))).not.toMatch(/Trip extras/);
  });

  it("adds the buy-in once it opens, for whoever's phone it is", () => {
    const may = { today: at("2027-05-11") };
    expect(text(screen(PINEHURST, { ...may, meId: id("Karl") }))).toMatch(/Buy-in \$100 Due Friday, May 21/);
    expect(text(screen(PINEHURST, may))).not.toMatch(/Buy-in \$100/);
  });

  it("keeps the organizer's notes for later", () => {
    expect(text(screen(PINEHURST, { today: at("2027-05-11"), canManage: true }))).not.toMatch(/organizer/i);
  });
});

describe("BuyInCard", () => {
  const today = at("2027-05-11");
  const karl = { id: id("Karl"), name: "Karl" };
  const card = (e = PINEHURST, o = {}) => markup(<BuyInCard event={e} me={karl} today={today} {...o} />);

  it("says the amount and when it's due, never that it's owed", () => {
    expect(card()).toMatch(/Buy-in \$100/);
    expect(card()).toMatch(/Due Friday, May 21/);
    expect(card()).not.toMatch(/owe|b02020|−/i);
  });

  it("takes a player or an id", () => {
    expect(card(PINEHURST, { me: karl.id })).toBe(card());
  });

  it("names who to pay once someone holds the money", () => {
    expect(card({ ...PINEHURST, banker: id("Steve") })).toMatch(/Pay Steve/);
    expect(card({ ...PINEHURST, banker: karl.id })).not.toMatch(/Pay Karl/);
  });

  it("turns to Paid, and back if it's unticked", () => {
    expect(card({ ...PINEHURST, buyInPaid: { [karl.id]: { at: 1 } } })).toMatch(/Paid ✓/);
    expect(card({ ...PINEHURST, buyInPaid: { [karl.id]: null } })).not.toMatch(/Paid ✓/);
  });

  it("shows nothing before it opens, after the trip, or to someone it isn't for", () => {
    expect(card(PINEHURST, { today: at("2027-05-06") })).toBe("");
    expect(card(played([1, 2, 3]), { today: at("2027-05-24") })).toBe("");
    expect(card(PINEHURST, { archived: true })).toBe("");
    expect(card(PINEHURST, { me: null })).toBe("");
    expect(card({ ...PINEHURST, optOuts: [karl.id] })).toBe("");
  });

  it("shows once a weekend with no date has a buy-in", () => {
    const { startDate: _, ...undated } = played([]);
    expect(card(undated)).toMatch(/Buy-in \$100/);
    expect(card(undated)).not.toMatch(/Due/);
  });
});

describe("during the weekend", () => {
  const e = played([1], FRIDAY);

  it("shows what you've won and folds everyone with nothing into a line", () => {
    const t = text(screen(e, { meId: id("Karl"), today: SAT }));
    expect(t).toMatch(/Saturday · after round 1/);
    expect(t).toMatch(/You’ve won \$40 2 scats at \$20 each/);
    expect(t).toMatch(/Won so far Brett 3 scats \$60 Karl 2 scats \$40 14 others still in the hunt/);
    expect(t).toMatch(/Still to play for Saturday scats \$100 Sunday scats \$300 Low net \$500 Hole in one \$100/);
    expect(t).toMatch(/Birdie pool Still in play\. Settles after Sunday\./);
    expect(t).not.toMatch(/−|-\$|Steve/);
  });

  it("starts someone with nothing at zero, not down the buy-in", () => {
    expect(text(screen(e, { meId: id("Steve"), today: SAT }))).toMatch(/You’ve won \$0 \$1,000 still to play for/);
  });

  it("keeps a round in progress out of what's been won", () => {
    const mid = played([1, 2], { ...FRIDAY, 2: { Karl: [1] } });
    for (const s of Object.values(mid.rounds[2].scores)) for (let h = 9; h < 18; h++) s[h] = 0;
    const t = text(screen(mid, { meId: id("Karl"), today: SAT }));
    expect(t).toMatch(/round 2 under way/);
    expect(t).toMatch(/You’ve won \$40/);
    expect(t).toMatch(/Saturday scats So far: Karl 1 \$100/);
  });

  it("shows the reconciliation to the organizer only", () => {
    expect(text(screen(e, { today: SAT }))).not.toMatch(/For the organizer/);
    const t = text(screen(e, { today: SAT, canManage: true }));
    expect(t).toMatch(/\$1,600 in buy-ins: \$1,100 in the pots, \$500 in trip extras\. \$100 won so far\. \$1,000 still to play for\./);
    expect(t).not.toMatch(/[Rr]ounding/);
  });
});

describe("theBooks", () => {
  it("counts trip extras as accounted for, and says what's left", () => {
    expect(theBooks(played([1], FRIDAY), { today: SAT })).toMatchObject({ extras: 500, unaccounted: 0, stillToPlay: 1000, paid: 100, rounding: 0, mismatch: 0 });
    expect(theBooks(played([1], FRIDAY, { tripExtras: 0 }), { today: SAT }).unaccounted).toBe(500);
  });

  it("calls only true rounding rounding", () => {
    const b = theBooks(played([1], { 1: { Brett: [1], Karl: [2], Steve: [3] } }), { today: SAT });   // $100 three ways
    expect(b).toMatchObject({ rounding: -1, paid: 99, stillToPlay: 1000, mismatch: 0 });
  });

  it("counts a pot nobody won as that, not as rounding", () => {
    const e = played([1, 2, 3], { 1: { Karl: [1] }, 3: { Karl: [1] } });
    expect(theBooks(e, { over: true })).toMatchObject({ unwon: 200, rounding: 0, stillToPlay: 0, mismatch: 0 });   // Saturday's scats and the ace
  });

  it("explains 2026's books down to the dollar", () => {
    const b = theBooks(POCONO, { over: true });
    const s = settleWeekend(POCONO);
    expect(b.paid).toBe(s.totals.paidOut);
    expect(b.rounding - b.unwon).toBe(s.totals.payoutDrift);
    expect(b).toMatchObject({ unaccounted: 100, mismatch: 0, stillToPlay: 0 });
  });

  it("flags a pot for a round that isn't played", () => {
    const e = played([1, 2, 3], FRIDAY);
    e.games.scatts.potByRound[4] = 50;
    expect(theBooks(e, { over: true }).mismatch).toBe(50);
  });
});

describe("the numbers match the settlement", () => {
  it("round by round, scats add up to calcWinnings", () => {
    for (const e of [POCONO, played([1, 2, 3], { 1: { Brett: [1, 2, 3], Karl: [4] }, 2: { Karl: [7], Eric: [8], Dan: [9] }, 3: { Karl: [1] } })]) {
      const all = calcWinnings(e);
      const rounds = [1, 2, 3].map((r) => roundScats(e, r));
      for (const p of e.players) expect(rounds.reduce((t, r) => t + (r.paid[p.id] || 0), 0)).toBe(all[p.id].scatts);
    }
  });

  it("nothing already won is still to play for", () => {
    const states = potStates(played([1], FRIDAY), { today: SAT });
    expect(stillToPlay(states).map((s) => s.label)).toEqual(["Saturday scats", "Sunday scats", "Low net", "Hole in one"]);
  });

  it("counts won so far from finished rounds only", () => {
    const e = played([1], { 1: { Brett: [1, 2, 3], Karl: [4, 5] } });
    const list = wonSoFar(e, { today: SAT });
    expect(list.slice(0, 2).map((r) => [r.player.name, r.won])).toEqual([["Brett", 60], ["Karl", 40]]);
    expect(scatsText(e, list[1].scats)).toBe("2 scats at $20 each");
  });
});

describe("yourSettlement", () => {
  const rows = settleWeekend(POCONO).rows;
  const transfers = settlementTransfers(rows);
  const holder = { ...POCONO, banker: id("Karl", POCONO) };
  const bank = bankerPlan(rows, holder.banker);
  const paid = (...names) => ({ buyInPaid: Object.fromEntries(names.map((n) => [id(n, POCONO), { at: 1 }])) });
  const mine = (e, name, b = null) => yourSettlement(e, { meId: id(name, POCONO), rows, bank: b, transfers });

  it("pays what they won when someone's holding the money and the buy-in is in", () => {
    expect(mine({ ...holder, ...paid("Steve") }, "Steve", bank)).toMatchObject({ kind: "collect", amount: 297, why: "Your winnings. The buy-in is already in." });
  });

  it("doesn't claim a buy-in is in when it isn't marked", () => {
    expect(mine({ ...holder, ...paid("Karl") }, "Steve", bank).why).toMatch(/once your \$100 buy-in is in\. It isn't marked paid yet/);
    expect(mine(holder, "Steve", bank).why).toMatch(/with your \$100 buy-in already paid/);
  });

  it("collects only the birdie pool from someone behind in it", () => {
    expect(mine({ ...holder, ...paid("Russ") }, "Russ", bank)).toMatchObject({ kind: "pay", amount: 28 });
  });

  it("tells the holder what they pay out", () => {
    expect(mine(holder, "Karl", bank)).toMatchObject({ kind: "bank", amount: 873 });
  });

  it("with nobody holding the money, takes the buy-in off only if it isn't paid", () => {
    expect(mine(POCONO, "Steve")).toMatchObject({ kind: "collect", amount: 197 });
    expect(mine({ ...POCONO, ...paid("Steve") }, "Steve")).toMatchObject({ kind: "collect", amount: 297 });
    expect(mine(POCONO, "Russ")).toMatchObject({ kind: "pay", amount: 128 });
    expect(mine({ ...POCONO, ...paid("Russ") }, "Russ")).toMatchObject({ kind: "pay", amount: 28 });
  });

  it("matches the payment list, plus whatever goes to the organizer", () => {
    for (const r of rows.filter((x) => x.net < 0)) {
      const m = mine(POCONO, r.player.name);
      const listed = transfers.filter((t) => t.fromId === r.player.id).reduce((t, x) => t + x.amount, 0);
      const extra = Number(/\$(\d+) of it goes to the organizer/.exec(m.why)?.[1] || 0);
      expect(listed + extra).toBe(m.amount);
    }
  });

  it("is null for a phone that isn't in the field", () => {
    expect(yourSettlement(POCONO, { meId: null, rows, transfers })).toBeNull();
  });
});

describe("after the last round", () => {
  function finished(over = {}) {
    let e = played([1, 2, 3], { 1: { Brett: [1, 2, 3], Karl: [4, 5] }, 2: { Karl: [1] }, 3: { Steve: [1] } }, { banker: id("Karl"), ...over });
    e.buyInPaid = Object.fromEntries(e.players.map((p) => [p.id, { at: 1 }]));
    return e;
  }
  const sign = (e) => {
    for (const r of [1, 2, 3]) for (const g of signOffStatus(e, r)) e = applyFields(e, signFields(e, r, g.ids, g.ids[0], () => 1));
    return e;
  };
  const SUN = at("2027-05-23");

  it("leads with what you won and what you collect", () => {
    const e = sign(finished());
    const row = settleWeekend(e).rows.find((r) => r.player.id === id("Brett"));
    const t = text(screen(e, { meId: id("Brett"), today: SUN }));
    expect(t).toMatch(/Final · all cards signed/);
    expect(t).toMatch(new RegExp(`You won \\$${totalWon(row)} `));
    expect(t).toMatch(new RegExp(`You collect Your winnings.*The buy-in is already in\\. \\$${row.won} `));
    expect(t).toMatch(/Who won what/);
    expect(t).not.toMatch(/−\$/);
  });

  it("warns while cards are unsigned, without red", () => {
    const el = screen(finished(), { today: SUN });
    expect(text(el)).toMatch(/Not final yet/);
    expect(text(el)).toMatch(/Provisional/);
    expect(markup(el)).not.toMatch(/b02020/i);
  });

  it("doesn't tell prepaid players to pay their buy-in again when nobody holds the money", () => {
    const e = sign(finished({ banker: null }));
    expect(text(screen(e, { today: SUN }))).not.toMatch(/who pays whom/);
    expect(text(screen(e, { today: SUN }))).toMatch(/The organizer pays this out from the buy-ins already collected/);
    expect(text(screen(e, { today: SUN, canManage: true }))).toMatch(/Choose who’s holding the money/);
  });

  it("says when the holder's sum counts buy-ins that aren't in", () => {
    const e = sign(finished());
    e.buyInPaid[id("Dan")] = null;
    expect(text(screen(e, { today: SUN }))).toMatch(/15 of 16 buy-ins are marked paid\. Once they’re all in, Karl holds the \$1,600/);
  });

  it("shows net on a tap, in gray", () => {
    const rows = winners(settleWeekend(POCONO).rows);
    const el = <WhoWonWhat rows={rows} buyIn={100} startOpen startNet />;
    expect(text(el)).toMatch(/JC −\$102/);
    expect(markup(el)).not.toMatch(/b02020/i);
    expect(text(<WhoWonWhat rows={rows} buyIn={100} startOpen />)).not.toMatch(/−/);
  });

  it("shows no-card and book-keeping notes to the organizer only", () => {
    const p = { archived: true, library: archive.library };
    expect(text(<WinningsScreen event={POCONO} {...p} canManage />)).toMatch(/A player with no card: Russ\. Counts for \$128 of the settlement\. Left as it was played\./);
    expect(text(<WinningsScreen event={POCONO} {...p} />)).not.toMatch(/no card|in buy-ins:/);
  });
});

describe("Scats", () => {
  it("folds the holes nobody has played", () => {
    const t = text(<ScattsScreen event={PINEHURST} library={{}} today={at("2027-05-21")} />);
    expect(t).toMatch(/Holes 4–18 still to play/);
    expect(t).toMatch(/Per Scat /);
    expect(t).not.toMatch(/Scatt/);
    expect(t).toMatch(/If the round ended now/);
  });

  it("writes hole lists short", () => {
    expect(holeRanges([4])).toBe("4");
    expect(holeRanges([4, 7])).toBe("4 and 7");
    expect(holeRanges([2, 5, 6, 7, 9])).toBe("2, 5–7 and 9");
  });

  it("agrees with the settlement when someone's opted out", () => {
    const e = played([1], FRIDAY, { optOuts: [id("Brett")] });
    const t = text(<ScattsScreen event={e} library={{}} today={SAT} />);
    expect(t).toMatch(/Karl 2 scats \$100/);
    expect(calcWinnings(e)[id("Karl")].scatts).toBe(100);
  });
});
