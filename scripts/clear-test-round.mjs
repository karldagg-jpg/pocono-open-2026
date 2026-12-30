/**
 * clear-test-round.mjs — empty one round's scores, signatures and closest to the
 * pin, and take the handicap lock off every round.
 *   node scripts/clear-test-round.mjs <weekendId> <round>           # dry run
 *   node scripts/clear-test-round.mjs <weekendId> <round> --write   # backs up, writes only these fields, reads back
 */
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { withoutPins } from "./withoutPins.mjs";
import { applyFields } from "../src/lib/fieldPatch.js";
import { roundIds } from "../src/lib/rounds.js";

const [id, round] = process.argv.slice(2);
const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
await signInAnonymously(getAuth(app));
const ref = doc(getFirestore(app), "weekends", id);
const before = (await getDoc(ref)).data();
const rd = before.rounds?.[round];
if (!rd) { console.error("No such round."); process.exit(1); }
const list = Object.values(before.players);
const name = (p) => list.find((x) => String(x.id) === String(p))?.name || p;

const fields = { [`rounds.${round}.signOff`]: {} };
for (const [p, s] of Object.entries(rd.scores || {})) {
  const n = Object.values(s).filter((v) => Number(v) > 0).length;
  if (n) { console.log(`Round ${round}: ${name(p)}, ${n} holes`); fields[`rounds.${round}.scores.${p}`] = Array.isArray(s) ? s.map(() => 0) : Object.fromEntries(Object.keys(s).map((h) => [h, 0])); }
}
for (const k of ["results", "log", "distances"]) if (before.games?.ctp?.[k]?.[round]) { console.log(`ctp ${k}:`, JSON.stringify(before.games.ctp[k][round])); fields[`games.ctp.${k}.${round}`] = {}; }
for (const r of roundIds(before)) {
  const L = before.rounds[r].hcpLock;
  if (!L) { console.log(`Round ${r}: not locked`); continue; }
  const drift = list.filter((p) => String(L.indexes?.[p.id]) !== String(p.hcpIndex)).map((p) => `${p.name} ${L.indexes?.[p.id]}→${p.hcpIndex}`);
  console.log(`Round ${r}: locked; changed since: ${drift.join(", ") || "none"}`);
  fields[`rounds.${r}.hcpLock`] = null;
}
const other = roundIds(before).filter((r) => String(r) !== round && Object.values(before.rounds[r].scores || {}).some((s) => Object.values(s).some((v) => Number(v) > 0)));
console.log("Other rounds with scores (left alone):", other.join(", ") || "none");
console.log("Fields:", Object.keys(fields).join("\n  "));
if (!process.argv.includes("--write")) { process.exit(0); }
fs.writeFileSync(`archives/${id}-before-clear-round${round}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(withoutPins(before), null, 2));
await updateDoc(ref, fields);
const after = (await getDoc(ref)).data();
const sort = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
const ok = JSON.stringify(sort(after)) === JSON.stringify(sort(applyFields(before, fields)));
console.log(ok ? "✓ Saved, and nothing else changed." : "✗ Read-back mismatch.");
console.log("start", after.startDate, "| course hcp:", after.games.useIndexHcp === false, "|", Object.values(after.players).map((p) => `${p.name} ${p.hcpIndex}`).join(", "));
process.exit(ok ? 0 : 1);
