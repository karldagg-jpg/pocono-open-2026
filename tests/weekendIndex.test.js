import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

// The weekend list (weekends/_index) used to be saved whole from the phone. A
// phone whose copy hadn't loaded yet saved a list holding only its own weekend,
// named from the placeholder — which renamed Pocono 2026 to its id and dropped
// its archived lock. These pin the fix: one weekend's entry at a time, and only
// once the list and the weekend have really loaded.

const calls = [];
vi.mock("firebase/app", () => ({ initializeApp: () => ({}) }));
vi.mock("firebase/auth", () => ({
  getAuth: () => ({}), signInAnonymously: async () => ({}), onAuthStateChanged: () => () => {},
  sendSignInLinkToEmail: async () => {}, isSignInWithEmailLink: () => false, signInWithEmailLink: async () => ({}), signOut: async () => {},
}));
vi.mock("firebase/firestore", () => {
  class FieldPath { constructor(...parts) { this.parts = parts; } }
  return {
    FieldPath,
    getFirestore: () => ({}), initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    doc: (_db, ...p) => ({ path: p.join("/") }), collection: (_db, ...p) => ({ path: p.join("/") }),
    updateDoc: async (ref, ...args) => { calls.push(["update", ref.path, ...args]); if (globalThis.__missing) { const e = new Error("nf"); e.code = "not-found"; throw e; } },
    setDoc: async (ref, data) => { calls.push(["set", ref.path, data]); },
    deleteDoc: async () => {}, deleteField: () => "DEL", getDoc: async () => ({ exists: () => false }), serverTimestamp: () => 0,
    onSnapshot: (ref, ok, fail) => { globalThis.__snap = { ok, fail }; return () => {}; },
  };
});

const client = await import("../src/firebase/client.js");

beforeEach(() => { calls.length = 0; globalThis.__missing = false; });

describe("saving the weekend list", () => {
  it("writes one weekend's entry, never the whole list", async () => {
    await client.saveIndexEntry("w_new", { label: "Pinehurst Invitational", archived: false });
    expect(calls).toHaveLength(1);
    const [kind, where, field, value] = calls[0];
    expect([kind, where]).toEqual(["update", "weekends/_index"]);
    expect(field.parts).toEqual(["w_new"]);
    expect(value).toEqual({ label: "Pinehurst Invitational", archived: false });
  });

  it("creates the list only if it doesn't exist at all", async () => {
    globalThis.__missing = true;
    await client.saveIndexEntry("w_new", { label: "X", archived: false });
    expect(calls.map((c) => c[0])).toEqual(["update", "set"]);
    expect(calls[1][2]).toEqual({ w_new: { label: "X", archived: false } });
  });

  it("archives by changing that one field", async () => {
    await client.saveIndexField("pocono-2026", "archived", true);
    expect(calls[0][2].parts).toEqual(["pocono-2026", "archived"]);
    expect(calls[0][3]).toBe(true);
  });

  it("tells the app whether the list really loaded — a failed read is not an empty list", () => {
    const seen = [];
    client.subscribeIndex((idx, ok) => seen.push([idx, ok]));
    globalThis.__snap.fail(new Error("offline"));
    globalThis.__snap.ok({ exists: () => true, data: () => ({ a: { label: "A" } }) });
    expect(seen).toEqual([[{}, false], [{ a: { label: "A" } }, true]]);
  });
});

describe("App wiring", () => {
  const APP = fs.readFileSync(path.join(process.cwd(), "src/App.jsx"), "utf8");

  it("never saves the whole list", () => {
    expect(APP).not.toMatch(/saveIndex\(/);
  });

  it("only adds a missing weekend once the list and the weekend have loaded", () => {
    expect(APP).toMatch(/if \(!indexLoaded \|\| !loaded \|\| !weekendId \|\| weekendIndex\[weekendId\]\) return;/);
    expect(APP).toMatch(/if \(ok\) setIndexLoaded\(true\)/);
  });
});
