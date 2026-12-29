/**
 * set-round-tees.mjs — put the Pinehurst rounds on the tees in ROUND_COURSES
 * (closest to 6,000 yards), one field per round: rounds.<n>.courseId.
 *
 *   node scripts/set-round-tees.mjs w_my8uwa5q           # dry run
 *   node scripts/set-round-tees.mjs w_my8uwa5q --write   # backs up, writes, reads back
 *
 * A round that already has scores is left alone — its course is changed in
 * Setup, by someone who knows whether those scores are real.
 */
import fs from "fs";
import { withoutPins } from "./withoutPins.mjs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc, FieldPath } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { ROUND_COURSES } from "./create-pinehurst-2027.mjs";

const hasScores = (round) => Object.values(round?.scores || {})
  .some((row) => Array.isArray(row) && row.some((v) => Number(v) > 0));

/** Which rounds to move, which already match, which are skipped for scores — pure. */
export function teesPlan(event, wanted = ROUND_COURSES, library = null) {
  const move = [], same = [], skipped = [], missing = [];
  for (const [r, cid] of Object.entries(wanted)) {
    const round = event?.rounds?.[r];
    if (!round) { missing.push(r); continue; }
    if (library && !library[cid]) { missing.push(r); continue; }
    if (round.courseId === cid) same.push(r);
    else if (hasScores(round)) skipped.push({ round: r, courseId: round.courseId, wanted: cid });
    else move.push({ round: r, from: round.courseId, to: cid });
  }
  return { move, same, skipped, missing };
}

async function main() {
  const [id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const write = process.argv.includes("--write");
  if (!id) { console.error("Usage: node scripts/set-round-tees.mjs <weekendId> [--write]"); process.exit(1); }
  const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
  await signInAnonymously(getAuth(app));
  const db = getFirestore(app);
  const ref = doc(db, "weekends", id);
  const event = (await getDoc(ref)).data();
  const library = (await getDoc(doc(db, "weekends", "_library"))).data() || {};
  if (!event) { console.error(`✗ No weekend ${id}.`); process.exit(1); }
  const plan = teesPlan(event, ROUND_COURSES, library);
  const name = (cid) => library[cid]?.name || cid;
  for (const m of plan.move) console.log(`  Round ${m.round}: ${name(m.from)} → ${name(m.to)}`);
  for (const r of plan.same) console.log(`  Round ${r}: already ${name(ROUND_COURSES[r])}`);
  for (const s of plan.skipped) console.log(`  Round ${s.round}: has scores, left on ${name(s.courseId)} (wanted ${name(s.wanted)})`);
  for (const r of plan.missing) console.log(`  Round ${r}: round or tees missing — skipped`);
  if (!write || !plan.move.length) process.exit(0);

  const backup = `archives/${id}-before-tees-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(backup, JSON.stringify(withoutPins(event), null, 2));
  console.log(`Backed up to ${backup}`);
  const args = plan.move.flatMap((m) => [new FieldPath("rounds", m.round, "courseId"), m.to]);
  await updateDoc(ref, ...args);
  const after = (await getDoc(ref)).data();
  const bad = plan.move.filter((m) => after.rounds?.[m.round]?.courseId !== m.to);
  const scoresKept = Object.keys(event.rounds).every((r) => JSON.stringify(after.rounds[r]?.scores) === JSON.stringify(event.rounds[r]?.scores));
  console.log(bad.length || !scoresKept ? "✗ Read-back mismatch." : `✓ Saved and read back: ${plan.move.length} round(s) moved, scores untouched.`);
  process.exit(bad.length || !scoresKept ? 1 : 0);
}

if (process.argv[1]?.endsWith("set-round-tees.mjs")) main();
