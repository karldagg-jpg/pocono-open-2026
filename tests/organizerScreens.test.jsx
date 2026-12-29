// Every new organizer screen and Home card, against the same real and awkward
// weekends as screens.test.jsx — a crash here is a crash on the first tee.
import { describe, it, expect, beforeAll } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { cloneWeekend } from "../src/lib/newWeekend.js";

beforeAll(() => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const LIB = archive.library;
const noop = () => {};
const first = archive.event.players[0].id;

const WEEKENDS = {
  "Pocono 2026 (archived)": archive.event,
  "Pinehurst, just created, indexes wiped": cloneWeekend(archive.event, { label: "Pinehurst", roundCount: 3, resetIndexes: true }),
  "everything filled in, some of it stale": {
    ...cloneWeekend(archive.event, { label: "Pinehurst", roundCount: 4 }),
    startDate: "2027-05-21",
    tripInfo: "Lodging: 1005 Midland Rd, Southern Pines, NC 28387\n\nhttps://example.com",
    buyInPaid: { [first]: { at: 1, how: "venmo" }, 999: { at: 2 }, 998: null },
    indexRequests: { [first]: { value: 9.8, at: 1 }, 999: { value: 3, at: 2 }, 997: null },
  },
  "bad data": { players: [{ id: 1, name: "X", hcpIndex: null }], rounds: { 1: {} }, startDate: "not a date", tripInfo: 42, buyInPaid: "oops", indexRequests: [] },
  "empty weekend": { players: [], courses: {}, rounds: {}, pairings: {}, games: {} },
};

const COMPONENTS = {
  TripInfoScreen: (event) => ({ event, saveEvent: noop, canManage: true }),
  BuyInScreen: (event) => ({ event, saveEvent: noop, canManage: true }),
  IndexRequestsScreen: (event) => ({ event, saveEvent: noop, canManage: true }),
  TripInfoCard: (event) => ({ event }),
  WeatherCard: (event) => ({ event, library: LIB }),
  MyIndexCard: (event) => ({ event, playerId: first, saveEvent: noop }),
};

for (const [wname, event] of Object.entries(WEEKENDS)) {
  describe(wname, () => {
    for (const [name, props] of Object.entries(COMPONENTS)) {
      for (const mode of [{}, { archived: true }, { canManage: false }]) {
        it(`${name} renders ${JSON.stringify(mode)}`, async () => {
          const C = (await import(`../src/components/${name}.jsx`)).default;
          expect(() => renderToStaticMarkup(React.createElement(C, { ...props(event), ...mode }))).not.toThrow();
        });
      }
    }
  });
}
