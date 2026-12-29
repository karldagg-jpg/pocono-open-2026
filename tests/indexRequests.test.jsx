import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import {
  parseIndex, showIndex, indexWindow, lockNote, requestFor, submitRequest, withdrawFields,
  pendingRequests, orphanRequests, approveFields, dismissFields,
} from "../src/lib/indexRequests.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import { lockRound, playersAtRound } from "../src/lib/handicapLock.js";
import { cloneWeekend } from "../src/lib/newWeekend.js";
import IndexRequestsScreen from "../src/components/IndexRequestsScreen.jsx";
import MyIndexCard from "../src/components/MyIndexCard.jsx";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const noop = () => {};
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// A fresh 2027 weekend: no round locked yet.
const fresh = () => cloneWeekend(archive.event, { label: "Pinehurst", roundCount: 3 });
const [KARL, STEVE] = archive.event.players;

describe("parseIndex", () => {
  it("reads an ordinary index", () => {
    expect(parseIndex("9.8")).toEqual({ ok: true, value: 9.8 });
    expect(parseIndex(" 12 ")).toEqual({ ok: true, value: 12 });
    expect(parseIndex("0")).toEqual({ ok: true, value: 0 });
    expect(parseIndex("54")).toEqual({ ok: true, value: 54 });
    expect(parseIndex("9,8")).toEqual({ ok: true, value: 9.8 });
    expect(parseIndex(".5")).toEqual({ ok: true, value: 0.5 });
  });
  it("reads a plus handicap as the app stores it, negative", () => {
    expect(parseIndex("+2.1")).toEqual({ ok: true, value: -2.1 });
    expect(parseIndex("-2.1")).toEqual({ ok: true, value: -2.1 });
    expect(parseIndex("+10")).toEqual({ ok: true, value: -10 });
  });
  it("refuses anything out of range, over one decimal, or not a number", () => {
    for (const bad of ["54.1", "55", "+10.1", "-11", "100", "9.85", "abc", "", "  ", "9.8.1", null, undefined]) {
      expect(parseIndex(bad).ok, String(bad)).toBe(false);
    }
    expect(parseIndex("9.85").error).toMatch(/one decimal/i);
    expect(parseIndex("").error).toMatch(/enter/i);
  });
  it("shows a plus handicap with a plus", () => {
    expect(showIndex(-2.1)).toBe("+2.1");
    expect(showIndex(9.8)).toBe("9.8");
    expect(showIndex(null)).toBe("—");
  });
});

describe("the lock window", () => {
  it("is open before any round locks", () => {
    expect(indexWindow(fresh())).toMatchObject({ playersCanAsk: true, canApprove: true, locked: [], open: ["1", "2", "3"] });
    expect(lockNote(fresh())).toBeNull();
  });
  it("closes to players once a round locks, and tells the organizer which rounds still count", () => {
    const ev = lockRound(fresh(), "1", { now: () => 1 });
    expect(indexWindow(ev)).toMatchObject({ playersCanAsk: false, canApprove: true, locked: ["1"], open: ["2", "3"] });
    expect(lockNote(ev)).toBe("Round 1 has locked its indexes. A new index only counts from rounds 2 and 3.");
  });
  it("offers no approval once every round is locked — the 2026 weekend", () => {
    expect(indexWindow(archive.event)).toMatchObject({ playersCanAsk: false, canApprove: false });
    expect(lockNote(archive.event)).toMatch(/Every round has locked/);
  });
});

describe("a player's request", () => {
  it("is one field-level write, validated", () => {
    const r = submitRequest(fresh(), KARL.id, "9.8", { now: () => 42 });
    expect(r.fields).toEqual({ [`indexRequests.${KARL.id}`]: { value: 9.8, at: 42 } });
    expect(submitRequest(fresh(), KARL.id, "60").error).toMatch(/between/);
    expect(submitRequest(fresh(), "nobody", "9.8").error).toMatch(/name/);
    expect(submitRequest(fresh(), KARL.id, String(KARL.hcpIndex)).error).toMatch(/already/);
  });
  it("can't be sent once a round has locked", () => {
    const ev = lockRound(fresh(), "1");
    expect(submitRequest(ev, KARL.id, "9.8").error).toMatch(/locked/);
    expect(submitRequest(archive.event, KARL.id, "9.8").error).toMatch(/locked/);
  });
  it("can be taken back", () => {
    let ev = applyFields(fresh(), submitRequest(fresh(), KARL.id, "9.8").fields);
    expect(requestFor(ev, KARL.id).value).toBe(9.8);
    ev = applyFields(ev, withdrawFields(KARL.id));
    expect(requestFor(ev, KARL.id)).toBeNull();
  });
});

describe("the organizer's side", () => {
  const withRequests = () => {
    let ev = fresh();
    ev = applyFields(ev, submitRequest(ev, STEVE.id, "11.2", { now: () => 2 }).fields);
    ev = applyFields(ev, submitRequest(ev, KARL.id, "9.8", { now: () => 1 }).fields);
    return ev;
  };

  it("lists waiting requests oldest first, with the change", () => {
    const list = pendingRequests(withRequests());
    expect(list.map((r) => r.player.name)).toEqual([KARL.name, STEVE.name]);
    expect(list[0]).toMatchObject({ value: 9.8, current: KARL.hcpIndex, change: Math.round((9.8 - KARL.hcpIndex) * 10) / 10 });
  });

  it("approve sets the index and clears the request in one save", () => {
    const ev = withRequests();
    const { fields } = approveFields(ev, KARL.id);
    expect(Object.keys(fields).sort()).toEqual(["indexRequests." + KARL.id, "players"].sort());
    const after = applyFields(ev, fields);
    expect(after.players.find((p) => p.id === KARL.id).hcpIndex).toBe(9.8);
    expect(after.players.find((p) => p.id === STEVE.id).hcpIndex).toBe(STEVE.hcpIndex);
    expect(pendingRequests(after).map((r) => r.player.name)).toEqual([STEVE.name]);
    expect(approveFields(after, KARL.id).error).toMatch(/already/);
  });

  it("an approval after round 1 locked leaves round 1 alone", () => {
    const ev = lockRound(withRequests(), "1", { now: () => 1 });
    const after = applyFields(ev, approveFields(ev, KARL.id).fields);
    expect(playersAtRound(after, "1").find((p) => p.id === KARL.id).hcpIndex).toBe(KARL.hcpIndex);
    expect(playersAtRound(after, "2").find((p) => p.id === KARL.id).hcpIndex).toBe(9.8);
  });

  it("won't approve when every round is locked", () => {
    const ev = { ...archive.event, indexRequests: { [KARL.id]: { value: 9.8, at: 1 } } };
    expect(approveFields(ev, KARL.id).error).toMatch(/Every round/);
  });

  it("dismiss clears the request and leaves the index", () => {
    const ev = withRequests();
    const after = applyFields(ev, dismissFields(KARL.id));
    expect(requestFor(after, KARL.id)).toBeNull();
    expect(after.players).toBe(ev.players);
  });

  it("a request from a removed player is left out, and can be cleared", () => {
    const ev = { ...withRequests(), players: fresh().players.filter((p) => p.id !== KARL.id) };
    expect(pendingRequests(ev).map((r) => r.player.name)).toEqual([STEVE.name]);
    expect(orphanRequests(ev)).toEqual([String(KARL.id)]);
    expect(approveFields(ev, KARL.id).error).toBeTruthy();
  });

  it("copes with junk in the requests", () => {
    const ev = { ...fresh(), indexRequests: { [KARL.id]: null, [STEVE.id]: { value: "x" }, junk: 5 } };
    expect(pendingRequests(ev)).toEqual([]);
    expect(orphanRequests(ev)).toEqual([]);
  });
});

describe("IndexRequestsScreen", () => {
  const ev = applyFields(fresh(), submitRequest(fresh(), KARL.id, "9.8").fields);
  it("shows the request with approve and dismiss", () => {
    const t = text(<IndexRequestsScreen event={ev} saveEvent={noop} canManage />);
    expect(t).toContain(KARL.name);
    expect(t).toContain("9.8");
    expect(t).toContain("Approve");
    expect(t).toContain("Dismiss");
  });
  it("says so when rounds have locked, and drops Approve when all have", () => {
    const part = lockRound(ev, "1");
    expect(text(<IndexRequestsScreen event={part} saveEvent={noop} canManage />)).toContain("Round 1 has locked its indexes");
    const all = { ...archive.event, indexRequests: { [KARL.id]: { value: 9.8, at: 1 } } };
    const t = text(<IndexRequestsScreen event={all} saveEvent={noop} canManage />);
    expect(t).toContain("Every round has locked");
    expect(t).not.toContain("Approve");
  });
  it("offers no buttons to a golfer or on an archived weekend", () => {
    for (const props of [{ canManage: false }, { canManage: true, archived: true }]) {
      const t = text(<IndexRequestsScreen event={ev} saveEvent={noop} {...props} />);
      expect(t).not.toContain("Approve");
      expect(t).not.toContain("Dismiss");
    }
  });
  it("renders an empty weekend", () => {
    expect(text(<IndexRequestsScreen event={{}} saveEvent={noop} canManage />)).toContain("No updates waiting");
  });
});

describe("MyIndexCard", () => {
  it("is one line until it's tapped", () => {
    const h = renderToStaticMarkup(<MyIndexCard event={fresh()} playerId={KARL.id} saveEvent={noop} />);
    expect(h).toContain('aria-expanded="false"');
    expect(h).not.toContain("<input");
  });
  it("shows the player's index and a box to send a new one", () => {
    const t = text(<MyIndexCard event={fresh()} playerId={KARL.id} saveEvent={noop} />);
    expect(t).toContain(`Your index: ${KARL.hcpIndex.toFixed(1)} · Update`);
    expect(renderToStaticMarkup(<MyIndexCard event={fresh()} playerId={KARL.id} saveEvent={noop} startOpen />)).toContain('aria-label="Your new index"');
  });
  it("shows a waiting request instead of the box", () => {
    const ev = applyFields(fresh(), submitRequest(fresh(), KARL.id, "9.8").fields);
    const t = text(<MyIndexCard event={ev} playerId={KARL.id} saveEvent={noop} startOpen />);
    expect(t).toContain("Waiting for an organizer to approve 9.8");
    expect(text(<MyIndexCard event={ev} playerId={KARL.id} saveEvent={noop} />)).toContain("9.8 waiting for approval");
  });
  it("never asks who you are: Home already knows", () => {
    expect(renderToStaticMarkup(<MyIndexCard event={fresh()} saveEvent={noop} />)).toBe("");
  });
  it("renders nothing once indexes are locked, when archived, or for an unknown player", () => {
    expect(renderToStaticMarkup(<MyIndexCard event={archive.event} playerId={KARL.id} saveEvent={noop} />)).toBe("");
    expect(renderToStaticMarkup(<MyIndexCard event={fresh()} playerId={KARL.id} saveEvent={noop} archived />)).toBe("");
    expect(renderToStaticMarkup(<MyIndexCard event={fresh()} playerId="nobody" saveEvent={noop} />)).toBe("");
    expect(renderToStaticMarkup(<MyIndexCard event={{}} saveEvent={noop} />)).toBe("");
  });
});
