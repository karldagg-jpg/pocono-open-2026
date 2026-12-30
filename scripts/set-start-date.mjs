/**
 * set-start-date.mjs — the day of the first round. Later rounds follow a day apart.
 *   node scripts/set-start-date.mjs <weekendId> <YYYY-MM-DD>           # dry run
 *   node scripts/set-start-date.mjs <weekendId> <YYYY-MM-DD> --write   # backs up, writes only the date, reads back
 */
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { withoutPins } from "./withoutPins.mjs";
import { isDay, roundDate, shortDate } from "../src/lib/myTrip.js";
import { roundIds } from "../src/lib/rounds.js";

const [id, day] = process.argv.slice(2);
if (!id || !isDay(day)) { console.error("Usage: set-start-date.mjs <weekendId> <YYYY-MM-DD> [--write]"); process.exit(1); }
const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
await signInAnonymously(getAuth(app));
const ref = doc(getFirestore(app), "weekends", id);
const before = (await getDoc(ref)).data();
const days = (e) => roundIds(e).map((r) => shortDate(roundDate(e, r))).join(", ");
console.log("Now:  ", before.startDate, before.startDate ? days(before) : "");
console.log("After:", day, days({ ...before, startDate: day }));
if (!process.argv.includes("--write")) process.exit(0);
fs.writeFileSync(`archives/${id}-before-start-date-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(withoutPins(before), null, 2));
await updateDoc(ref, { startDate: day });
const after = (await getDoc(ref)).data();
const sort = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
const ok = JSON.stringify(sort(after)) === JSON.stringify(sort({ ...before, startDate: day }));
console.log(ok ? "✓ Saved, and nothing else changed." : "✗ Read-back mismatch.");
process.exit(ok ? 0 : 1);
