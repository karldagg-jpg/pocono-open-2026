/**
 * repair-weekend-index.mjs — put the weekend list back after the whole-list
 * save bug (fixed in App.jsx / client.js, Dec 29 2026) renamed both weekends
 * and dropped Pocono 2026's archived lock. Also gives Pinehurst its start date.
 * Field by field; backs up first; reads back.
 *
 *   node scripts/repair-weekend-index.mjs           # dry run
 *   node scripts/repair-weekend-index.mjs --write
 */
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc, FieldPath } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";

const write = process.argv.includes("--write");
const WANT = {
  "pocono-2026": { label: "Pocono Open 2026", archived: true },
  w_my8uwa5q: { label: "Pinehurst Invitational", dates: "May 21–23, 2027", archived: false },
};
const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
const db = getFirestore(app);
await signInAnonymously(getAuth(app));
const ref = doc(db, "weekends", "_index");
const before = (await getDoc(ref)).data() || {};
const ph = (await getDoc(doc(db, "weekends", "w_my8uwa5q"))).data() || {};
console.log("Now:   ", JSON.stringify(before), "| Pinehurst startDate:", ph.startDate ?? "none");
console.log("Wanted:", JSON.stringify(WANT), "| Pinehurst startDate: 2027-05-21");
if (!write) { console.log("Dry run."); process.exit(0); }
fs.writeFileSync(`archives/index-before-repair-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(before, null, 2));
for (const [id, entry] of Object.entries(WANT)) for (const [k, v] of Object.entries(entry)) await updateDoc(ref, new FieldPath(id, k), v);
await updateDoc(doc(db, "weekends", "w_my8uwa5q"), { startDate: "2027-05-21" });
const after = (await getDoc(ref)).data();
const ph2 = (await getDoc(doc(db, "weekends", "w_my8uwa5q"))).data();
const ok = Object.entries(WANT).every(([id, e]) => Object.entries(e).every(([k, v]) => after[id]?.[k] === v)) && ph2.startDate === "2027-05-21"
  && Object.keys(before).every((k) => k in after) && ph2.players.length === ph.players.length;
console.log(ok ? "✓ Repaired and read back." : "✗ Read-back mismatch.", JSON.stringify(after));
process.exit(ok ? 0 : 1);
