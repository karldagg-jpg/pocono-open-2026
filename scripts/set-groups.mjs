/**
 * set-groups.mjs — save Friday and Saturday groups for the Pinehurst weekend.
 *   node scripts/set-groups.mjs <weekendId>           # dry run
 *   node scripts/set-groups.mjs <weekendId> --write   # backs up, writes pairings.1 and .2, reads back
 * One player from each quarter of the field per group; Karl and Eric together.
 */
import fs from "fs";
import { withoutPins } from "./withoutPins.mjs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";

// Every way to put one player from each quarter in a group was compared, on the
// December 30 indexes. One repeat pair besides Karl and Eric is the fewest possible.
export const GROUPS = {
  1: [["Karl", "Eric", "Russ", "Dan"], ["Jake H", "Brian", "Rob", "Scott"], ["Jake D", "Chris", "Chuck", "JC"], ["Steve", "Brett", "Barry", "Mark"]],
  2: [["Karl", "Eric", "Barry", "Scott"], ["Jake H", "Brett", "Chuck", "Dan"], ["Jake D", "Chris", "Rob", "Mark"], ["Steve", "Brian", "Russ", "JC"]],
};

/** Names → ids. Throws unless every player is in exactly one group per round. */
export function groupIds(players, groups = GROUPS) {
  const out = {};
  for (const [r, gs] of Object.entries(groups)) {
    const ids = gs.map((g) => g.map((n) => {
      const hit = players.filter((p) => p.name.trim() === n);
      if (hit.length !== 1) throw new Error(`${n}: ${hit.length} players with that name`);
      return hit[0].id;
    }));
    const flat = ids.flat();
    if (new Set(flat).size !== flat.length || flat.length !== players.length) throw new Error(`Round ${r}: groups don't match the field`);
    out[r] = Object.fromEntries(ids.map((g, i) => [i, g]));
  }
  return out;
}

async function main() {
  const id = process.argv[2], write = process.argv.includes("--write");
  const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
  await signInAnonymously(getAuth(app));
  const ref = doc(getFirestore(app), "weekends", id);
  const before = (await getDoc(ref)).data();
  const g = groupIds(before.players);
  console.log("Field matches; rounds", Object.keys(g).join(", "));
  if (!write) process.exit(0);
  const backup = `archives/${id}-before-groups-${new Date().toISOString().slice(0, 10)}.json`;
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, JSON.stringify(withoutPins(before), null, 2));
  await updateDoc(ref, { "pairings.1": g[1], "pairings.2": g[2] });
  const after = (await getDoc(ref)).data();
  const n = Object.fromEntries(after.players.map((p) => [p.id, p.name]));
  for (const r of [1, 2]) for (const k of Object.keys(g[r])) {
    if (JSON.stringify(after.pairings[r][k]) !== JSON.stringify(g[r][k])) throw new Error("Read-back mismatch");
    console.log(`R${r}`, after.pairings[r][k].map((i) => n[i]).join(", "));
  }
  console.log("✓ Saved. Scores unchanged:", JSON.stringify(before.rounds[1].scores) === JSON.stringify(after.rounds[1].scores));
  process.exit(0);
}
if (process.argv[1]?.endsWith("set-groups.mjs")) main();
