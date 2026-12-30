// Only a group's own players can enter its scores: the Scoring screen, tapped.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import fs from "fs";
import path from "path";

const saved = vi.hoisted(() => ({ score: vi.fn(async () => {}), course: vi.fn(async () => {}) }));
vi.mock("../src/firebase/client", () => ({ savePlayerScore: saved.score, saveRoundCourse: saved.course }));

import ScoringScreen from "../src/components/ScoringScreen.jsx";
import { pendingWrites } from "../src/lib/pendingWrites.js";
import { signFields } from "../src/lib/signOff.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import { openScreen } from "./helpers/screen.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const COURSE = archive.event.courses[1];
const NAMES = ["Al", "Bo", "Cy", "Di", "Ed", "Fi", "Gu", "Hal", "Ike"];
// Round 1: Al Bo Cy Di / Ed Fi Gu Hal, and Ike left out. Round 2 mixes them. Round 3 has no groups.
const weekend = (over = {}) => ({
  players: NAMES.map((name, i) => ({ id: i + 1, name, hcpIndex: 10 })),
  courses: { 1: COURSE }, requireSignOff: true,
  rounds: { 1: { courseId: 1, scores: {} }, 2: { courseId: 1, scores: {} }, 3: { courseId: 1, scores: {} } },
  pairings: { 1: { 0: [1, 2, 3, 4], 1: [5, 6, 7, 8] }, 2: { 0: [5, 6, 1, 2], 1: [3, 4, 7, 8] } },
  games: { ctp: { holes: { 1: [0] } } },
  ...over,
});
const full = (ids) => Object.fromEntries(ids.map((id) => [id, Array(18).fill(4)]));

let store, saveEvent, ui, onPickMe;
beforeEach(() => {
  store = { "pocono:onCourse": "0" };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  saveEvent = vi.fn(); onPickMe = vi.fn();
  saved.score.mockReset().mockResolvedValue(); saved.course.mockReset().mockResolvedValue();
});
afterEach(async () => { await ui?.close(); ui = null; });

const el = (event, props) => <ScoringScreen event={event} library={{}} saveEvent={saveEvent} onPickMe={onPickMe} {...props} />;
const open = async (event, props) => { ui = await openScreen(el(event, props)); return ui; };
const onTheCard = () => { const t = ui.text(); return NAMES.filter((n) => new RegExp(`\\b${n}\\b (Idx|•|plays off)`).test(t)); };
const nothingSaved = () => { expect(saveEvent).not.toHaveBeenCalled(); expect(saved.score).not.toHaveBeenCalled(); expect(saved.course).not.toHaveBeenCalled(); };

/** Tap every control on the screen that enters something, disabled or not. */
async function tapEverything() {
  for (const b of [...ui.find("button", "−"), ...ui.find("button", "+"), ...ui.parBoxes(), ...ui.find("button", /^(✓ )?(Al|Bo|Cy|Di|Ed|Fi|Gu|Hal|Ike)$/),
    ...ui.find("button", /^(Clear|Sign the card|Take back)$/)]) await ui.tap(b, { force: true });
}

for (const [view, onCourse] of [["the full card", false], ["on course", true]]) {
  describe(`${view}: your own group`, () => {
    it("opens on your group, and + − and tap-for-par save for everyone in it", async () => {
      await open(weekend(), { meId: 6, onCourse });
      expect(onTheCard()).toEqual(["Ed", "Fi", "Gu", "Hal"]);
      expect(ui.text()).not.toMatch(/Only this group/);
      await ui.tap(ui.find("button", "+")[0]);
      await ui.tap(ui.find("button", "−")[1]);
      await ui.tap(ui.parBoxes()[3]);
      const par = COURSE.par[0];
      expect(saved.score.mock.calls.map((c) => [c[0], c[1], c[2][0]])).toEqual([[1, 5, par + 1], [1, 6, par - 1], [1, 8, par]]);
      // This phone's copy changes on screen, but only the score goes to the server.
      expect(saveEvent.mock.calls.every((c) => c[1] === true)).toBe(true);
    });

    it("works when ids are text in one place and numbers in another", async () => {
      await open(weekend({ pairings: { 1: { 0: ["1", "2"], 1: ["5", "6"] } } }), { meId: 6, onCourse });
      expect(onTheCard()).toEqual(["Ed", "Fi"]);
      await ui.tap(ui.find("button", "+")[0]);
      expect(saved.score).toHaveBeenCalledTimes(1);
    });
  });

  describe(`${view}: another group`, () => {
    const lookAtGroup2 = async (event = weekend()) => {
      await open(event, { meId: 1, onCourse });
      if (onCourse) await ui.tap(ui.get("button", /R1 · Group/));
      await ui.tap(ui.get("button", "Group 2"));
    };

    it("shows their scores with every score button off", async () => {
      const e = weekend(); e.rounds[1].scores = { 5: [7, ...Array(17).fill(0)] };
      await lookAtGroup2(e);
      expect(onTheCard()).toEqual(["Ed", "Fi", "Gu", "Hal"]);
      expect(ui.text()).toMatch(/Only this group can enter scores\./);
      expect(ui.text()).toMatch(/\b7\b/);
      expect(ui.text()).not.toMatch(/PAR tap|tap =/);
      const buttons = [...ui.find("button", "+"), ...ui.find("button", "−")];
      expect(buttons).toHaveLength(8);
      expect(buttons.every((b) => ui.props(b).disabled)).toBe(true);
    });

    it("saves nothing even if a tap gets through", async () => {
      await lookAtGroup2();
      await tapEverything();
      nothingSaved();
    });

    it("goes back to your group in one tap, and scores again", async () => {
      await lookAtGroup2();
      await ui.tap(ui.get("button", "Go to my group"));
      expect(onTheCard()).toEqual(["Al", "Bo", "Cy", "Di"]);
      expect(ui.text()).not.toMatch(/Only this group/);
      await ui.tap(ui.find("button", "+")[0]);
      expect(saved.score).toHaveBeenCalledTimes(1);
    });
  });

  describe(`${view}: a phone that hasn't said who it is`, () => {
    it("can look but not score, and asks once", async () => {
      await open(weekend(), { onCourse });
      expect(ui.find("select", "Who are you?")).toHaveLength(1);
      expect(ui.text()).not.toMatch(/Pick your name to see where you stand/);
      await tapEverything();
      nothingSaved();
    });

    it("isn't let in by the board's old key", async () => {
      store["pocono:meId"] = "1";
      await open(weekend(), { onCourse });
      await tapEverything();
      nothingSaved();
    });

    it("scores as soon as they pick someone in the group", async () => {
      const e = weekend();
      await open(e, { onCourse });
      await ui.choose(ui.get("select", "Who are you?"), 3);
      expect(onPickMe).toHaveBeenCalledWith(3);
      await ui.show(el(e, { onCourse, meId: 3 }));
      expect(ui.text()).not.toMatch(/Who are you|Only this group/);
      expect(onTheCard()).toEqual(["Al", "Bo", "Cy", "Di"]);
      await ui.tap(ui.find("button", "+")[2]);
      expect(saved.score.mock.calls[0][1]).toBe(3);
    });

    it("goes to their group when they pick someone in another one", async () => {
      const e = weekend();
      await open(e, { onCourse });
      await ui.choose(ui.get("select", "Who are you?"), 7);
      await ui.show(el(e, { onCourse, meId: 7 }));
      expect(onTheCard()).toEqual(["Ed", "Fi", "Gu", "Hal"]);
      expect(ui.props(ui.find("button", "+")[0]).disabled).toBe(false);
    });
  });

  it(`${view}: not in a group, so view only and told so`, async () => {
    store["pocono:scoring"] = JSON.stringify({ round: 1, group: 2 });   // the left-over group, with Ike in it
    await open(weekend(), { meId: 9, onCourse });
    expect(onTheCard()).toEqual(["Ike"]);
    expect(ui.text()).toMatch(/You’re not in a group this round/);
    expect(ui.find("button", "Go to my group")).toHaveLength(0);
    await tapEverything();
    nothingSaved();
  });

  it(`${view}: the organizer scores any group, and is told whose card it is`, async () => {
    store["pocono:scoring"] = JSON.stringify({ round: 1, group: 1 });
    await open(weekend(), { organizer: true, onCourse });
    expect(ui.text()).toMatch(/Scoring this group as the organizer/);
    await ui.tap(ui.find("button", "+")[0]);
    expect(saved.score.mock.calls[0][1]).toBe(5);
  });

  it(`${view}: archived is read-only for everyone, with no question asked`, async () => {
    await open(weekend(), { meId: 1, organizer: true, readOnly: true, onCourse });
    expect(ui.text()).toMatch(/This weekend is archived/);
    expect(ui.text()).not.toMatch(/Only this group|Who are you/);
    await tapEverything();
    nothingSaved();
  });

  it(`${view}: with no groups set, anyone can score, as before`, async () => {
    store["pocono:scoring"] = JSON.stringify({ round: 3, group: 0 });
    await open(weekend(), { onCourse });
    expect(onTheCard()).toHaveLength(9);
    await ui.tap(ui.find("button", "+")[8]);
    expect(saved.score.mock.calls[0].slice(0, 2)).toEqual([3, 9]);
  });
}

describe("the full card grid", () => {
  it("moves to a hole and never saves", async () => {
    await open(weekend(), { meId: 1 });
    await ui.tap(ui.find("td", /—$/)[4]);
    expect(ui.text()).toMatch(/Hole 5 ·/);
    nothingSaved();
  });
});

describe("groups that change", () => {
  it("follows you to your group in each round", async () => {
    await open(weekend(), { meId: 3 });
    expect(onTheCard()).toEqual(["Al", "Bo", "Cy", "Di"]);
    await ui.tap(ui.get("button", "Round 2"));
    expect(onTheCard()).toEqual(["Cy", "Di", "Gu", "Hal"]);
    await ui.tap(ui.get("button", "Group 1"));
    await tapEverything();
    nothingSaved();
    await ui.tap(ui.get("button", "Round 1"));
    expect(onTheCard()).toEqual(["Al", "Bo", "Cy", "Di"]);
  });

  it("takes new groups the moment they arrive", async () => {
    const e = weekend();
    await open(e, { meId: 1 });
    await ui.show(el({ ...e, pairings: { 1: { 0: [5, 6, 7, 8], 1: [1, 2, 3, 9] } } }, { meId: 1 }));
    expect(onTheCard()).toEqual(["Al", "Bo", "Cy", "Ike"]);
    expect(ui.props(ui.find("button", "+")[0]).disabled).toBe(false);
  });

  it("closes an open round once its groups are set", async () => {
    const e = weekend();
    store["pocono:scoring"] = JSON.stringify({ round: 3, group: 0 });
    await open(e, { meId: null });
    expect(ui.props(ui.find("button", "+")[0]).disabled).toBe(false);
    await ui.show(el({ ...e, pairings: { ...e.pairings, 3: { 0: [1, 2], 1: [3, 4] } } }, { meId: null }));
    expect(ui.props(ui.find("button", "+")[0]).disabled).toBe(true);
  });

  it("still sends a score entered with no signal, whatever happens to the groups after", async () => {
    let arrive;
    saved.score.mockImplementation(() => new Promise((ok) => { arrive = ok; }));
    const e = weekend(), before = pendingWrites.size();
    await open(e, { meId: 1 });
    await ui.tap(ui.find("button", "+")[0]);     // no signal: the save is left waiting
    await ui.show(el({ ...e, pairings: { 1: { 0: [2, 3], 1: [1, 4] } } }, { meId: 2 }));
    expect(saved.score).toHaveBeenCalledTimes(1);
    expect(pendingWrites.size()).toBe(before + 1);
    arrive();
    await ui.show(el(e, { meId: 1 }));
    expect(pendingWrites.size()).toBe(before);
  });
});

describe("closest to the pin", () => {
  const won = () => { const e = weekend(); e.games.ctp = { holes: { 1: [0] }, results: { 1: { 0: 9 } }, distances: { 1: { 0: `4'02"` } }, log: { 1: { 0: [{ name: "Ike", distance: `4'02"`, ts: 1 }] } } }; return e; };

  it("your group records any player in the field, and only that hole is written", async () => {
    await open(weekend(), { meId: 1 });
    await ui.tap(ui.get("button", "Ike"));
    expect(Object.keys(saveEvent.mock.calls[0][1])).toEqual(["games.ctp.results.1.0", "games.ctp.distances.1.0", "games.ctp.log.1.0"]);
    expect(saveEvent.mock.calls[0][1]["games.ctp.results.1.0"]).toBe(9);
  });

  it("your group can clear it", async () => {
    await open(won(), { meId: 1 });
    await ui.tap(ui.get("button", "Clear"));
    expect(saveEvent.mock.calls[0][1]["games.ctp.results.1.0"]).toBe(null);
  });

  it("on another group's card it shows the leader and nothing to tap", async () => {
    await open(won(), { meId: 1 });
    await ui.tap(ui.get("button", "Group 2"));
    expect(ui.text()).toMatch(/Ike · 4'02"/);
    expect(ui.find("button", "Clear")).toHaveLength(0);
    expect(ui.find("button", /Ike/)).toHaveLength(0);
    expect(ui.find("input", /./)).toHaveLength(0);
  });
});

describe("signing the card", () => {
  const done = () => { const e = weekend(); e.rounds[1].scores = full([1, 2, 3, 4, 5, 6, 7, 8]); return e; };
  const signed = () => { const e = done(); return applyFields(e, signFields(e, 1, [5, 6, 7, 8], 5)); };

  it("starts on your name and signs for your group", async () => {
    await open(done(), { meId: 3 });
    expect(ui.props(ui.get("select", "Signed by")).value).toBe("3");
    await ui.tap(ui.get("button", "Sign the card"));
    expect(saveEvent.mock.calls[0][1]["rounds.1.signOff.1-2-3-4"].byName).toBe("Cy");
  });

  it("comes after the scorecard, with a button down to it until it's signed", async () => {
    await open(done(), { meId: 5 });
    expect(ui.text().indexOf("Card complete — sign it")).toBeGreaterThan(ui.text().indexOf("Tap a hole to navigate"));
    expect(ui.find("button", /Check and sign/)).toHaveLength(1);
    await ui.show(el(signed(), { meId: 5 }));
    expect(ui.find("button", /Check and sign/)).toHaveLength(0);
  });

  it("another group sees it's waiting, or signed, and can't touch either", async () => {
    await open(done(), { meId: 1 });
    await ui.tap(ui.get("button", "Group 2"));
    expect(ui.text()).toMatch(/Card complete, not signed yet/);
    expect(ui.find("button", "Sign the card")).toHaveLength(0);
    await ui.show(el(signed(), { meId: 1 }));
    expect(ui.text()).toMatch(/Card signed by Ed/);
    expect(ui.find("button", "Take back")).toHaveLength(0);
  });

  it("the organizer signs for a group with one of its own names", async () => {
    await open(done(), { meId: 1, organizer: true });
    await ui.tap(ui.get("button", "Group 2"));
    await ui.tap(ui.get("button", "Sign the card"));
    expect(saveEvent.mock.calls[0][1]["rounds.1.signOff.5-6-7-8"].byName).toBe("Ed");
  });
});

describe("picking the course for a round without one", () => {
  const bare = () => { const e = weekend(); e.rounds[1] = { scores: {} }; return e; };
  it("is for someone who can score it", async () => {
    await open(bare(), {});
    await ui.tap(ui.get("button", COURSE.name), { force: true });
    nothingSaved();
    await ui.show(el(bare(), { meId: 1 }));
    await ui.tap(ui.get("button", COURSE.name));
    expect(saved.course).toHaveBeenCalledWith(1, "1");
  });
});
