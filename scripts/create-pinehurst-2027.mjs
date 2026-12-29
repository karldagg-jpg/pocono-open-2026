/**
 * create-pinehurst-2027.mjs — set up the Pinehurst Invitational, May 21–23 2027,
 * exactly as the app's New weekend button would: players, games and buy-in
 * carried from Pocono 2026, results left behind, three rounds.
 *
 *   node scripts/create-pinehurst-2027.mjs           # dry run
 *   node scripts/create-pinehurst-2027.mjs --write   # creates it, adds it to the weekend list
 *
 * Each round starts on a set of tees from the course library (see
 * add-pinehurst-courses.mjs); change them in Setup before the round is played.
 * Refuses to run twice: it looks for a weekend with the same name first.
 */
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { cloneWeekend } from "../src/lib/newWeekend.js";

const write = process.argv.includes("--write");
export const LABEL = "Pinehurst Invitational";
export const DATES = "May 21–23, 2027";
// The first round's day; round i is played i-1 days later. Home counts down to it.
export const START_DATE = "2027-05-21";
// Round → tees, closest to 6,000 yards at each course.
export const TARGET_YARDS = 6000;
export const ROUND_COURSES = {
  1: "c_ph27_southern-pines-golf-club_white", // Fri May 21 · 5,935 yds
  2: "c_ph27_mid-pines-inn-golf-club_regular", // Sat May 22 · 6,100 yds
  3: "c_ph27_tobacco-road-golf-club_disc-plow", // Sun May 23 · 6,040 yds
};

/** The new weekend doc, built by the app's own clone. */
export function buildWeekend(source) {
  const next = cloneWeekend(source, { label: LABEL, roundCount: 3, keepPlayers: true, keepGames: true });
  for (const [r, cid] of Object.entries(ROUND_COURSES)) next.rounds[r].courseId = cid;
  next.expectedPlayers = next.players.length;
  next.dates = DATES;
  next.startDate = START_DATE;
  return next;
}

async function main() {
  const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
  const db = getFirestore(app);
  await signInAnonymously(getAuth(app));
  const index = (await getDoc(doc(db, "weekends", "_index"))).data() || {};
  if (Object.values(index).some((w) => w?.label === LABEL)) {
    console.error(`✗ "${LABEL}" already exists — nothing done.`);
    process.exit(1);
  }
  const library = (await getDoc(doc(db, "weekends", "_library"))).data() || {};
  for (const cid of Object.values(ROUND_COURSES)) {
    if (!library[cid]) { console.error(`✗ ${cid} isn't in the course library.`); process.exit(1); }
  }
  const source = (await getDoc(doc(db, "weekends", "pocono-2026"))).data();
  const next = buildWeekend(source);

  console.log(`${LABEL} · ${DATES}`);
  console.log(`Players (${next.players.length}): ${next.players.map((p) => `${p.name} ${p.hcpIndex}`).join(", ")}`);
  for (const [r, cid] of Object.entries(ROUND_COURSES)) console.log(`Round ${r}: ${library[cid].name} (${library[cid].rating}/${library[cid].slope})`);
  const on = Object.entries(next.games).filter(([, g]) => g && g.enabled).map(([k]) => k).join(", ");
  console.log(`Games on: ${on} · scats pots ${JSON.stringify(next.games.scatts?.potByRound)} · buy-in $${next.weekendBuyIn}`);
  if (!write) { console.log("\nDry run. Add --write to create it."); process.exit(0); }

  const id = `w_${Date.now().toString(36)}`;
  await setDoc(doc(db, "weekends", id), next);
  await updateDoc(doc(db, "weekends", "_index"), { [id]: { label: LABEL, dates: DATES, archived: false } });
  const back = (await getDoc(doc(db, "weekends", id))).data();
  const idxBack = (await getDoc(doc(db, "weekends", "_index"))).data();
  const ok = back?.name === LABEL && back.players.length === next.players.length && idxBack[id] && idxBack["pocono-2026"];
  console.log(ok ? `✓ Created ${id} and added it to the weekend list (Pocono 2026 still listed).` : "✗ Read-back didn't match.");
  process.exit(ok ? 0 : 1);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error("✗", e.message); process.exit(1); });
