import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import LiveScreen from "../src/components/LiveScreen.jsx";
import { meKey } from "../src/lib/myTrip.js";
import { calcLeaderboard } from "../src/lib/golfLogic.js";
import { coursesFor } from "../src/lib/courses.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const KARL = String(archive.event.players.find((p) => p.name === "Karl").id);
let store;
beforeEach(() => {
  store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});
const html = (props = {}) => renderToStaticMarkup(<LiveScreen event={archive.event} library={archive.library} weekendId="w" weekendLabel="Pocono Open 2026" {...props} />);
const render = (props) => html(props)
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("Live board", () => {
  it("asks who's looking, at the top, the first time", () => {
    const t = render();
    expect(t).toMatch(/Which one are you\?/);
    expect(t.indexOf("Which one are you?")).toBeLessThan(t.indexOf("PLAYER") === -1 ? t.indexOf("Player") : t.indexOf("PLAYER"));
    expect(t).not.toMatch(/ You nobody/);
  });

  it("stops asking once it knows, and keeps a quiet way to change it", () => {
    store[meKey("w")] = KARL;
    const t = render();
    expect(t).not.toMatch(/Which one are you\?/);
    expect(t).toMatch(/ You /);
  });

  it("uses the player Home remembers, and lights up that row only", () => {
    store[meKey("w")] = KARL;
    expect(html().match(/data-you="true"/g)).toHaveLength(1);
    expect(html()).toMatch(/data-you="true"[^>]*>(<[^>]+>|[^<])*?Karl/);
    expect(html({ startView: "weekend" }).match(/data-you="true"/g)).toHaveLength(1);
  });

  it("carries over the pick this board used to keep for itself", () => {
    store["pocono:meId"] = KARL;
    expect(render()).not.toMatch(/Which one are you\?/);
    expect(store[meKey("w")]).toBe(KARL);
  });

  it("asks when the remembered player isn't in this field", () => {
    store["pocono:meId"] = "999";
    expect(render()).toMatch(/Which one are you\?/);
  });

  it("says plays off, without the index jargon", () => {
    const t = render();
    expect(t).toMatch(/Steve Plays off 14/);
    expect(t).not.toMatch(/ idx/);
  });

  it("folds whoever hasn't started into one line, unranked, in every view", () => {
    for (const startView of ["today", "weekend", "gross"]) {
      const t = render({ startView });
      expect(t).toMatch(/1 not started ›/);
      expect(t).not.toMatch(/(–|\d) Russ /);
    }
  });

  it("ranks nobody before the first score", () => {
    const fresh = { ...archive.event, rounds: Object.fromEntries(Object.entries(archive.event.rounds).map(([k, x]) => [k, { ...x, scores: {} }])) };
    for (const startView of ["today", "weekend", "gross"]) expect(render({ event: fresh, startView })).toMatch(/No scores yet\. 12 not started ›/);
  });

  it("shares a place when gross scores are level", () => {
    expect(render({ startView: "gross" })).toMatch(/1 Jake .* T2 Steve .* T2 Karl .* 4 Brian/);
  });

  it("labels the movement column", () => {
    expect(renderToStaticMarkup(<LiveScreen event={archive.event} library={archive.library} />)).toMatch(/aria-label="Movement"/);
  });
});

describe("the Weekend view, which replaced the Leaderboard", () => {
  const ev = { ...archive.event, courses: coursesFor(archive.event, archive.library) };

  it("keeps every number the Leaderboard had: total, each round's net, index", () => {
    const t = render({ startView: "weekend" });
    for (const row of calcLeaderboard(ev).filter((x) => x.total != null)) {
      const at = t.indexOf(` ${row.player.name} ${row.player.hcpIndex.toFixed(1)} ${row.total} `);
      expect(at, row.player.name).toBeGreaterThan(0);
      row.roundNets.forEach((n, i) => expect(t.slice(at, at + 90), row.player.name).toMatch(new RegExp(`R${i + 1} ${n} `)));
    }
  });

  it("shows places moved since the last round", () => {
    const t = render({ startView: "weekend" });
    expect(t).toMatch(/2 Jake 8\.5 218 \+3 ▲1/);
    expect(t).toMatch(/3 Karl 10\.3 219 \+4 ▼1/);
  });

  it("counts a round in progress to par, without calling it finished", () => {
    const mid = JSON.parse(JSON.stringify(archive.event));
    mid.rounds[3].scores[KARL].fill(0, 10);
    expect(render({ event: mid, startView: "weekend" })).toMatch(/Karl 10\.3 143 [^R]*R1 74 \+2 R2 69 -2 R3 \+\d+ thru 10/);
  });

  it("has nothing that scrolls sideways or wraps a name", () => {
    const h = html({ startView: "weekend" }).replace(/<style>[\s\S]*?<\/style>/g, "");
    expect(h).not.toMatch(/overflow-x:auto|<table/);
    for (const m of h.matchAll(/<span style="([^"]*)">(Karl|Steve|Scott)<\/span>/g)) expect(m[1]).toMatch(/white-space:nowrap/);
  });

  it("still opens from a round with no course", () => {
    const e = { ...archive.event, rounds: { ...archive.event.rounds, 3: { courseId: null, scores: {} } } };
    expect(render({ event: { players: e.players, rounds: { 1: { courseId: null, scores: {} } } }, library: {} })).toMatch(/Weekend .*Round 1 has no course assigned yet/);
    expect(render({ event: e, startView: "weekend" })).toMatch(/1 Steve/);
  });
});

describe("full screen, with a way back", () => {
  const exit = () => {};
  it("has a Menu button on the board", () => {
    expect(renderToStaticMarkup(<LiveScreen event={archive.event} library={archive.library} onExit={exit} />)).toMatch(/‹ Menu/);
  });

  it("has it on an empty board too — a new weekend can't strand anyone", () => {
    const html = renderToStaticMarkup(<LiveScreen event={{ players: [], rounds: {} }} library={{}} onExit={exit} />);
    expect(html).toMatch(/No rounds set up yet/);
    expect(html).toMatch(/‹ Menu/);
  });

  it("and on a round with no course yet", () => {
    const e = { players: archive.event.players, rounds: { 1: { courseId: null, scores: {} } } };
    expect(renderToStaticMarkup(<LiveScreen event={e} library={{}} onExit={exit} />)).toMatch(/‹ Menu/);
  });
});
