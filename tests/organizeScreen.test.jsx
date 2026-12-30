// The Setup page and what it opens, against the real Pinehurst weekend.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import OrganizeScreen from "../src/components/OrganizeScreen.jsx";
import PairingsScreen from "../src/components/PairingsScreen.jsx";
import GamesScreen from "../src/components/GamesScreen.jsx";
import CourseScreen from "../src/components/CourseScreen.jsx";
import SetupScreen, { PlayerEditor } from "../src/components/SetupScreen.jsx";
import AdvancedScreen from "../src/components/AdvancedScreen.jsx";
import TripInfoScreen from "../src/components/TripInfoScreen.jsx";
import { SETUP_SCREENS } from "../src/lib/navigation.js";
import { nameTyped, clearedEvent, isBackup, backupName } from "../src/lib/backup.js";
import { openScreen } from "./helpers/screen.js";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";

const read = (f) => JSON.parse(fs.readFileSync(`archives/${f}`, "utf8"));
const raw = read("w_my8uwa5q-before-groups-2026-12-29.json");
const EV = raw.event || raw;
const POCONO = read("pocono-2026.json");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const LIB = { ...POCONO.library, ...Object.fromEntries(ENTRIES.map((e) => [`c_ph27_${slug(e.course)}_${slug(e.tees)}`, e])) };
const noop = () => {};
const html = (el) => renderToStaticMarkup(el);
const text = (el) => html(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

describe("the Setup page", () => {
  it("has a card per day with its course and groups, then the rest", () => {
    const t = text(<OrganizeScreen event={EV} library={LIB} onGo={noop} />);
    expect(t).toMatch(/^Setup Pinehurst Invitational · May 21–23, 2027 Friday/);
    expect(t).toMatch(/Mid Pines Regular · [\d,]+ yards Change Groups 4 groups set Edit Handicap lock Lock when every card is signed Lock Saturday/);
    expect(t).toMatch(/Saturday Mid Pines .* Groups Not set yet Set Handicap lock Lock when every card is signed Lock Sunday Tobacco Road Disc\/Plow · [\d,]+ yards Change Groups Set by the standings after round 2 View Handicap lock Lock when every card is signed Lock Players 16 › Pots and buy-in \$500 has no place yet \$1,600 › Handicaps Handicap index › Trip info › Advanced/);
  });

  it("offers no final-round groups until somebody has a full round", () => {
    const rounds = (e) => text(<OrganizeScreen event={e} library={LIB} onGo={noop} />).split(/ Groups /).slice(1).map((s) => /^(4 groups set Edit|Not set yet Set|Set by the standings after round 2 (?:Set|View)) Handicap lock/.exec(s)?.[1].match(/(Edit|Set|View)$/)?.[0] ?? null);
    expect(rounds(EV)).toEqual(["Edit", "Set", "View"]);
    expect(rounds({ ...POCONO.event, pairings: {} })).toEqual(["Set", "Set", "Set"]);
  });

  it("opens each day's own course and groups, and leads to every setup screen", async () => {
    const went = [];
    const ui = await openScreen(<OrganizeScreen event={EV} library={LIB} saveEvent={noop} onGo={(s, o) => went.push([s, o?.round])} />);
    for (const b of ui.find("button", /./).filter((n) => !/^Handicap lock/.test(n.textContent))) await ui.tap(b);
    await ui.close();
    expect(went).toEqual([["courses", 1], ["pairings", 1], ["courses", 2], ["pairings", 2], ["courses", 3], ["pairings", 3], ["setup", undefined], ["games", undefined], ["games", undefined], ["tripinfo", undefined], ["advanced", undefined]]);
    // Who has paid is on Pots and buy-in, and index updates on Players.
    const direct = new Set(went.map(([s]) => s));
    expect(SETUP_SCREENS.filter((s) => !direct.has(s))).toEqual(["buyins", "indexreq"]);
    expect(html(<GamesScreen event={EV} library={LIB} saveEvent={noop} onGo={noop} />)).toMatch(/<button[^>]*>.*?Who has paid/);
    expect(html(<SetupScreen event={EV} saveEvent={noop} onGo={noop} />)).toMatch(/<button[^>]*>.*?Index updates/);
    expect(html(<TripInfoScreen event={EV} saveEvent={noop} canManage />)).not.toMatch(/Index updates/);
  });

  it("counts index updates waiting, missing indexes and players still to add", () => {
    const e = { ...EV, expectedPlayers: 18, players: EV.players.map((p, i) => (i === 1 ? { ...p, hcpIndex: null } : p)), indexRequests: { [EV.players[0].id]: { value: 9, at: 1 } } };
    const t = text(<OrganizeScreen event={e} library={LIB} onGo={noop} />);
    expect(t).toMatch(/Players 1 index update waiting · No index yet: Steve 16 of 18 ›/);
  });

  it("shows how handicaps are played, and opens straight to the switch", () => {
    expect(text(<OrganizeScreen event={EV} library={LIB} onGo={noop} />)).toMatch(/Handicaps Handicap index ›/);
    const open = html(<GamesScreen event={EV} library={LIB} saveEvent={noop} open="handicaps" />);
    expect(open).toMatch(/<details open=""[^>]*><summary[^>]*><span[^>]*>Handicaps/);
    expect(html(<GamesScreen event={EV} library={LIB} saveEvent={noop} />)).not.toMatch(/<details open/);
  });

  it("uses round numbers without a date, for any number of rounds", () => {
    const t = text(<OrganizeScreen event={{ players: [], rounds: { 1: {}, 2: {}, 3: {}, 4: {} } }} onGo={noop} />);
    expect(t).toMatch(/Round 1 No course yet Nothing scores without one Choose/);
    expect(t).toMatch(/Set by the standings after round 3/);
  });
});

describe("a day's course", () => {
  const page = (e, r) => <CourseScreen event={e} library={LIB} saveEvent={noop} weekendId="w" round={r} />;
  it("shows each tee's yards, rating and slope, with today's ticked", () => {
    const t = text(page(EV, 3));
    expect(t).toMatch(/^Sunday's course Tobacco Road · Disc\/Plow/);
    expect(t).toMatch(/Disc\/Plow [\d,]+ yards · Rating [\d.]+ · Slope \d+ ✓/);
    expect(t).toMatch(/\+ New course/);
    expect(t).toMatch(/Edit courses and tees ›/);
    expect(html(page(EV, 3)).match(/aria-pressed="true"/g)).toHaveLength(1);
  });
  it("warns up front when the day has scores", () => {
    expect(text(page(EV, 1))).toMatch(/Friday already has scores\. They stay if you change the course/);
    expect(text(page(EV, 2))).not.toMatch(/already has scores/);
  });
  it("never writes the library just by being opened", () => {
    expect(fs.readFileSync("src/components/CourseScreen.jsx", "utf8")).not.toMatch(/saveLibrary\(/);
  });
});

describe("groups", () => {
  const page = (r, e = EV) => text(<PairingsScreen event={e} library={LIB} saveEvent={noop} round={r} />);
  it("opens on the day asked for", () => {
    expect(page(1)).toMatch(/^Friday groups Tap two names to swap them/);
    expect(page(1)).toMatch(/Mix them up again/);
    expect(page(2)).toMatch(/^Saturday groups/);
    expect(page(2)).toMatch(/Not in a group 16/);
    expect(page(2)).toMatch(/Make groups/);
  });
  it("shows the final round's button, off until there are scores", () => {
    expect(page(3)).toMatch(/Set by the standings after round 2/);
    expect(html(<PairingsScreen event={EV} library={LIB} saveEvent={noop} round={3} />)).toMatch(/<button[^>]*disabled=""[^>]*>Group by score/);
    expect(page(3)).not.toMatch(/Make groups|Mix them up|Keep together/);
    expect(page(3, POCONO.event)).toMatch(/Group by score again/);
  });
  it("lists who's kept together", () => {
    const [a, b] = EV.players;
    expect(page(2, { ...EV, keepTogether: [{ ids: [a.id, b.id] }] })).toMatch(/Keep together Karl and Steve Remove/);
  });
});

describe("players", () => {
  it("lists everyone by name with their index", () => {
    const t = text(<SetupScreen event={EV} saveEvent={noop} />);
    expect(t).toMatch(/^Players 16 in · tap a name to change it Barry 14\.0 Brett 16\.0 Brian 12\.0/);
  });
  it("changes one in place, and says what else goes before removing", () => {
    const p = EV.players[0];
    const saver = { save: noop };
    expect(html(<PlayerEditor event={EV} player={p} saver={saver} onClose={noop} />)).toMatch(/aria-label="Lower the index by 0\.1".*value="10\.3".*aria-label="Raise the index by 0\.1"/);
    const t = text(<PlayerEditor event={EV} player={p} saver={saver} onClose={noop} startRemoving />);
    expect(t).toMatch(/Remove Karl from this weekend\? This goes too: Their place in the Friday group Friday's score \(3 holes\) stops counting Keep Remove/);
  });
});

describe("the Money page", () => {
  const t = text(<GamesScreen event={{ ...EV, tripExtras: 500 }} library={LIB} saveEvent={noop} onGo={noop} />);
  it("leads with what comes in and whether it all has a place", () => {
    expect(t).toMatch(/^Pots and buy-in 16 players at \$100 \$1,600 All of it has a place/);
    expect(t).toMatch(/Trip extras About \$31 a player/);
    expect(t).toMatch(/What players see Pots \$1,100 Trip extras \$500/);
    expect(t).toMatch(/Buy-in appears Fri May 7, two weeks before/);
  });
  it("still has everything the Games screen had", () => {
    for (const s of ["Who holds it?", "Handicaps", "Course handicap", "Low net split", "Closest to the pin", "Birdie pool", "Who's in the games", "Split the pots evenly", "Hole in one"]) expect(t, s).toContain(s);
  });
  it("offers to place what's left over", () => {
    expect(text(<GamesScreen event={EV} library={LIB} saveEvent={noop} />)).toMatch(/Put \$500 in trip extras/);
    expect(t).not.toMatch(/Put \$/);
  });
});

describe("Advanced", () => {
  const page = (props = {}) => html(<AdvancedScreen event={EV} onGo={noop} changePin={noop} {...props} />);
  it("keeps restore, clear and test data shut until the name is typed", () => {
    for (const label of ["Clear all data", "Load test data"]) expect(page()).toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${label}`));
    expect(page()).toMatch(/<input[^>]*type="file"[^>]*disabled=""/);
    expect(nameTyped(" pinehurst  Invitational ", EV.name)).toBe(true);
    for (const s of ["", "Pinehurst", "yes"]) expect(nameTyped(s, EV.name)).toBe(false);
    expect(nameTyped("", "")).toBe(false);
  });
  it("can't touch an archived weekend", () => {
    expect(page({ archived: true })).toMatch(/This weekend is archived, so it can&#x27;t be replaced/);
    expect(page({ archived: true }).match(/<fieldset disabled=""/g)).toHaveLength(2);
  });
  it("has both PINs, or neither once organizers sign in", () => {
    expect(page()).toMatch(/Organizer PIN.*Scoring PIN/);
    expect(page({ signIn: true })).toMatch(/PINs aren&#x27;t used/);
    expect(page({ signIn: true })).not.toMatch(/Scoring PIN/);
  });
  it("clears to an empty weekend with its name and PINs", () => {
    expect(clearedEvent({ ...EV, adminPin: "x", scorePin: "y" })).toMatchObject({ players: [], rounds: {}, games: {}, name: EV.name, adminPin: "x", scorePin: "y" });
  });
  it("only restores a weekend", () => {
    expect(isBackup(EV)).toBe(true);
    for (const bad of [null, [], {}, { players: [] }, "x"]) expect(isBackup(bad)).toBe(false);
    expect(backupName(EV, new Date("2027-01-02"))).toBe("pinehurst-invitational-backup-2027-01-02.json");
  });
});
