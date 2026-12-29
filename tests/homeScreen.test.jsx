import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import HomeScreen, { WhosComing } from "../src/components/HomeScreen.jsx";
import { buildWeekend } from "../scripts/create-pinehurst-2027.mjs";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";
import { meKey } from "../src/lib/myTrip.js";
import MyIndexCard from "../src/components/MyIndexCard.jsx";
import WeatherCard from "../src/components/WeatherCard.jsx";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const ev26 = archive.event;
const lib26 = archive.library;
const id = (name) => ev26.players.find((p) => p.name === name).id;
const KARL = id("Karl");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const phLib = Object.fromEntries(ENTRIES.map((e) => [`c_ph27_${slug(e.course)}_${slug(e.tees)}`, e]));
const pinehurst = buildWeekend(ev26);
const on = (iso, h = 12) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, h); };

// 2026 replayed as if it were dated: Fri May 15, after round 1 only.
const golfDay = {
  ...ev26,
  startDate: "2026-05-15",
  rounds: { ...ev26.rounds, 2: { ...ev26.rounds[2], scores: {} }, 3: { ...ev26.rounds[3], scores: {} } },
};

let store;
beforeEach(() => {
  store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});

const html = (props) => renderToStaticMarkup(<HomeScreen onGo={() => {}} {...props} />);
const text = (props) => html(props).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const asKarl = (weekendId) => { store[meKey(weekendId)] = String(KARL); };

describe("Home: who are you", () => {
  it("asks the first time, listing the field", () => {
    const t = text({ event: pinehurst, library: phLib, weekendId: "ph", today: on("2026-12-29") });
    expect(t).toMatch(/Who are you\?/);
    for (const p of pinehurst.players) expect(t).toContain(p.name);
  });

  it("stops asking once it knows, with a way to change it", () => {
    asKarl("ph");
    const t = text({ event: pinehurst, library: phLib, weekendId: "ph", today: on("2026-12-29") });
    expect(t).not.toMatch(/Who are you\?/);
    expect(t).toMatch(/Hi, Karl/);
    expect(t).toMatch(/Not Karl\?/);
  });

  it("asks again on a different weekend", () => {
    asKarl("ph");
    expect(text({ event: pinehurst, library: phLib, weekendId: "other", today: on("2026-12-29") })).toMatch(/Who are you\?/);
  });

  it("says there's nobody yet on an empty weekend", () => {
    expect(text({ event: { name: "New", players: [], rounds: {} }, library: {}, weekendId: "x" })).toMatch(/No players on this weekend yet/);
  });

  it("works with no localStorage at all", () => {
    globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() {} };
    expect(text({ event: pinehurst, library: phLib, weekendId: "ph" })).toMatch(/Who are you\?/);
  });
});

describe("Home before the trip (Pinehurst, today)", () => {
  beforeEach(() => asKarl("ph"));
  const t = () => text({ event: pinehurst, library: phLib, weekendId: "ph", today: on("2026-12-29") });

  it("counts down, with the dates and the field", () => {
    expect(t()).toMatch(/143 days to go/);
    expect(t()).toMatch(/May 21–23, 2027/);
    expect(t()).toMatch(new RegExp(`${pinehurst.players.length} players · see who’s coming`));
  });

  it("lists who's coming with their indexes only once tapped", () => {
    const field = (startOpen) => renderToStaticMarkup(<WhosComing players={pinehurst.players} startOpen={startOpen} />).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(t()).not.toContain("Steve");
    expect(field(false)).not.toContain("Steve");
    for (const p of pinehurst.players) expect(field(true)).toContain(`${p.name} ${p.hcpIndex == null ? "—" : Number(p.hcpIndex).toFixed(1)}`);
  });

  it("shows your group for the rounds that are set, and one line for the rest", () => {
    const g = [["Steve", "Karl", "Jake", "Rob"].map(id)];
    const show = (pairings) => text({ event: { ...pinehurst, pairings }, library: phLib, weekendId: "ph", today: on("2026-12-29") });
    expect(show({ 1: { 0: g[0] } })).toMatch(/Your group Fri Karl Steve Jake Rob Sat to come · Sun set by the standings/);
    expect(show({ 1: { 0: g[0] }, 2: { 0: g[0] } })).toMatch(/Your groups Fri Karl Steve Jake Rob Sat Karl Steve Jake Rob Sun set by the standings/);
    expect(show({})).toMatch(/Your group Fri and Sat to come · Sun set by the standings/);
    expect(show({ 1: { 0: [id("Steve")] } })).toMatch(/Fri You’re not in a group yet/);
  });

  it("keeps the index form behind one line under your strokes", () => {
    const props = { event: pinehurst, library: phLib, weekendId: "ph", today: on("2026-12-29"), myIndex: (me) => <MyIndexCard event={pinehurst} playerId={me.id} saveEvent={() => {}} /> };
    expect(text(props)).toMatch(/Your strokes .* Your index: \d+\.\d · Update/);
    expect(html(props)).not.toMatch(/<input/);
  });

  it("has no weather card at all until a forecast can exist", () => {
    const at = (day) => text({ event: pinehurst, library: phLib, weekendId: "ph", today: on(day), weather: <WeatherCard event={pinehurst} library={phLib} today={day} /> });
    expect(at("2026-12-29")).not.toMatch(/Forecast|Weather/);
    expect(at("2027-05-05")).not.toMatch(/Forecast|Weather/);
    expect(at("2027-05-06")).toMatch(/Forecast/);
  });

  it("gives Karl his strokes on each course", () => {
    const s = t();
    expect(s).toMatch(/Your strokes/);
    expect(s).toMatch(/Southern Pines Golf Club Fri · White tees 10/);
    expect(s).toMatch(/Mid Pines Inn &amp; Golf Club Sat · Regular tees 10/);
    expect(s).toMatch(/Tobacco Road Golf Club Sun · Disc\/Plow tees 10/);
  });

  it("leaves the pots and the buy-in to Money", () => {
    expect(t()).not.toMatch(/The pots|Buy-in|\$/);
  });

  it("has no golf-day card or Score button yet", () => {
    expect(t()).not.toMatch(/Score my round/);
  });

  it("says Tomorrow on Thursday night", () => {
    expect(text({ event: pinehurst, library: phLib, weekendId: "ph", today: on("2027-05-20", 22) })).toMatch(/Tomorrow/);
  });

  it("shows no countdown without a startDate", () => {
    const ev = { ...pinehurst, startDate: undefined, dates: undefined };
    const s = text({ event: ev, library: phLib, weekendId: "ph", today: on("2026-12-29") });
    expect(s).not.toMatch(/days to go/);
    expect(s).toMatch(/Getting ready/);
    expect(s).toMatch(/Southern Pines Golf Club Round 1 · White tees/);
  });
});

describe("Home on a golf day (2026 as if dated, Saturday)", () => {
  beforeEach(() => asKarl("g"));
  const t = () => text({ event: golfDay, library: lib26, weekendId: "g", today: on("2026-05-16") });

  it("leads with today's round, strokes and group", () => {
    const s = t();
    expect(s).toMatch(/Today · Round 2 of 3/);
    expect(s).toMatch(/Great Bear Golf Club Blue tees/);
    expect(s).toMatch(/You get 10/);
    expect(s).toMatch(/Your group Steve, Jake, Rob/);
    expect(s).toMatch(/Score my round/);
    expect(s.indexOf("Score my round")).toBeLessThan(s.indexOf("Where you stand"));
  });

  it("shows where Karl stands and what he's won after round 1", () => {
    const s = t();
    expect(s).toMatch(/Where you stand (T)?\d+(st|nd|rd|th) of 11/);
    expect(s).toMatch(/Won so far \$\d+/);
    expect(s).not.toMatch(/buy-in|down \$/);
  });

  it("recaps round 1", () => {
    expect(t()).toMatch(/Round 1 · Buck Hill Golf Club White\/blue You shot \d+/);
  });

  it("is Up next, not Today, when the weekend isn't dated", () => {
    const ev = { ...golfDay, startDate: undefined };
    expect(text({ event: ev, library: lib26, weekendId: "g" })).toMatch(/Up next · Round 2 of 3/);
  });

  it("says when you're not paired yet", () => {
    const ev = { ...golfDay, pairings: {} };
    expect(text({ event: ev, library: lib26, weekendId: "g", today: on("2026-05-16") })).toMatch(/Your group Not paired yet/);
  });
});

describe("Home after the weekend (the 2026 archive)", () => {
  beforeEach(() => asKarl("pocono-2026"));
  const t = () => text({ event: ev26, library: lib26, weekendId: "pocono-2026", archived: true });

  it("shows the final place and the money", () => {
    const s = t();
    expect(s).toMatch(/How you finished 3rd of 11/);
    expect(s).toMatch(/\+4 net for the weekend/);
    expect(s).toMatch(/You won \$274 Scats \$118 · Low net \$100 · Birdie pool \$56/);
    expect(s).toMatch(/Settle up/);
    expect(s).not.toMatch(/Score my round/);
  });

  it("recaps the last round", () => {
    expect(t()).toMatch(/Round 3 · Woodloch Springs/);
  });

  it("is over without the archive flag once every round is in", () => {
    expect(text({ event: ev26, library: lib26, weekendId: "pocono-2026" })).toMatch(/How you finished/);
  });

  it("is over the day after a dated weekend", () => {
    const ev = { ...ev26, startDate: "2026-05-15" };
    expect(text({ event: ev, library: lib26, weekendId: "pocono-2026", today: on("2026-05-18") })).toMatch(/How you finished/);
  });
});

describe("Home's slots for cards built elsewhere", () => {
  beforeEach(() => { asKarl("ph"); asKarl("g"); });
  const Trip = () => <div data-card="trip">TRIP INFO CARD</div>;
  const Weather = () => <div data-card="weather">WEATHER CARD</div>;

  it("renders nothing for them when they're not given", () => {
    const h = html({ event: pinehurst, library: phLib, weekendId: "ph", today: on("2026-12-29") });
    expect(h).not.toMatch(/TRIP INFO CARD|WEATHER CARD/);
  });

  it("shows them before the trip", () => {
    const h = html({ event: pinehurst, library: phLib, weekendId: "ph", today: on("2026-12-29"), tripInfo: <Trip />, weather: <Weather /> });
    expect(h).toMatch(/TRIP INFO CARD/);
    expect(h).toMatch(/WEATHER CARD/);
  });

  it("puts the buy-in card after the forecast, given as a card or as a function of you", () => {
    const base = { event: pinehurst, library: phLib, weekendId: "ph", today: on("2027-05-11"), weather: <Weather /> };
    for (const buyIn of [<p>BUY-IN Karl</p>, (me) => <p>BUY-IN {me.name}</p>]) {
      const s = text({ ...base, buyIn });
      expect(s).toMatch(/WEATHER CARD BUY-IN Karl Your group/);
      expect(text({ event: golfDay, library: lib26, weekendId: "g", today: on("2026-05-16"), weather: <Weather />, buyIn })).toMatch(/WEATHER CARD BUY-IN Karl/);
    }
    expect(text(base)).not.toMatch(/BUY-IN/);
  });

  it("shows weather under today's round on a golf day", () => {
    const h = html({ event: golfDay, library: lib26, weekendId: "g", today: on("2026-05-16"), weather: <Weather /> });
    expect(h.indexOf("Score my round")).toBeLessThan(h.indexOf("WEATHER CARD"));
  });
});

describe("Home on a narrow phone", () => {
  beforeEach(() => asKarl("g"));
  it("keeps names and course names on one line", () => {
    const h = html({ event: golfDay, library: lib26, weekendId: "g", today: on("2026-05-16") });
    // The greeting, course and group lines all carry nowrap + ellipsis.
    const lines = [...h.matchAll(/<div style="([^"]*)">(Hi, Karl|Great Bear Golf Club|Steve, Jake, Rob)<\/div>|<h1 style="([^"]*)">Hi, Karl<\/h1>/g)];
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const m of lines) {
      const style = m[1] || m[3];
      expect(style).toMatch(/white-space:nowrap/);
      expect(style).toMatch(/text-overflow:ellipsis/);
    }
  });

  it("keeps player names in the picker on one line", () => {
    const h = html({ event: pinehurst, library: phLib, weekendId: "nobody" });
    const names = [...h.matchAll(/<span style="([^"]*)">(Karl|Steve|Mark)<\/span>/g)];
    expect(names).toHaveLength(3);
    for (const m of names) expect(m[1]).toMatch(/white-space:nowrap/);
  });
});
