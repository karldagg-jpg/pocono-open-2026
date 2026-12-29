/**
 * set-pinehurst-games.mjs — $120 buy-in, team best ball Friday and Saturday,
 * and closest to the pin on one par 3 a day.
 *   node scripts/set-pinehurst-games.mjs <weekendId>           # dry run
 *   node scripts/set-pinehurst-games.mjs <weekendId> --write   # backs up, writes only these fields, reads back
 */
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { withoutPins } from "./withoutPins.mjs";
import { applyFields } from "../src/lib/fieldPatch.js";
import { moneyPlan, gapText } from "../src/lib/moneyPlan.js";

// Holes are stored from 0: 13 is the 14th, 10 the 11th, 16 the 17th.
export const FIELDS = {
  weekendBuyIn: 120,
  "games.bestBall": { enabled: true, potByRound: { 1: 100, 2: 100, 3: 0 } },
  "games.ctp.pot": 120,
  "games.ctp.enabled": true,
  "games.ctp.holes": { 1: [13], 2: [10], 3: [16] },
};

async function main() {
  const id = process.argv[2];
  const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
  await signInAnonymously(getAuth(app));
  const db = getFirestore(app), ref = doc(db, "weekends", id);
  const before = (await getDoc(ref)).data();
  const lib = (await getDoc(doc(db, "weekends", "_library"))).data();
  for (const [r, hs] of Object.entries(FIELDS["games.ctp.holes"])) for (const h of hs) {
    const c = lib[before.rounds[r].courseId];
    console.log(`Round ${r}: ${c.name}, hole ${h + 1}, par ${c.par[h]}`);
    if (Number(c.par[h]) !== 3) { console.error("✗ Not a par 3."); process.exit(1); }
  }
  console.log("Now:", before.weekendBuyIn, JSON.stringify(before.games.ctp), "extras", before.tripExtras);
  console.log("After:", gapText(moneyPlan(applyFields(before, FIELDS))));
  if (!process.argv.includes("--write")) process.exit(0);
  fs.writeFileSync(`archives/${id}-before-games-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(withoutPins(before), null, 2));
  await updateDoc(ref, FIELDS);
  const after = (await getDoc(ref)).data();
  const sort = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
  const ok = JSON.stringify(sort(after)) === JSON.stringify(sort(applyFields(before, FIELDS)));
  console.log(ok ? "✓ Saved, and nothing else changed." : "✗ Read-back mismatch.", moneyPlan(after).collected, JSON.stringify(moneyPlan(after).pots));
  process.exit(ok ? 0 : 1);
}
if (process.argv[1]?.endsWith("set-pinehurst-games.mjs")) main();
