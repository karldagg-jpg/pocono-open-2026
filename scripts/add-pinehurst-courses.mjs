/**
 * add-pinehurst-courses.mjs — put the May 2027 Pinehurst trip's courses in the
 * course library, one set of tees per entry, the way the Courses screen stores them.
 *
 *   node scripts/add-pinehurst-courses.mjs           # dry run: checks every entry, shows what it would add
 *   node scripts/add-pinehurst-courses.mjs --write   # backs up the library, then adds
 *
 * Adds course by course (never replaces the library), skips any tees already
 * there, and reads the library back afterwards.
 *
 * Sources (read 2026-12-29):
 *  - Southern Pines GC: the club's own scorecard,
 *    southernpinesgolfclub.com/wp-content/uploads/sites/4/2026/05/scorecard-with-lost-hole.pdf
 *    Par 71 for men (holes 4, 6 and 12 are "4/5": 4 for men, 5 from the forward
 *    tees). Men's handicap row. The card's columns are labelled the wrong way
 *    round (Slope/Rating) — the 73.8 is the rating, the 139 the slope.
 *    The "Lost Hole" (an extra par 3 between 4 and 5) isn't one of the 18.
 *    Red and Baby Blue are left out: their par is 74 and they use the other
 *    handicap row.
 *  - Mid Pines: the club's own scorecard (Gentlemen's ratings),
 *    midpinesinn.com/wp-content/uploads/sites/3/2026/05/MP-Scorecard-1.pdf
 *  - Tobacco Road: par confirmed on tobaccoroadgolf.com; the club doesn't publish
 *    hole handicaps or ratings, so those are from GolfPass and TheGrint, which agree.
 *    Disc/Plow is from TheGrint only. Cultivator (4,296 yds) left out.
 */
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { validateCourse, cleanEntry } from "../src/lib/courseLibrary.js";

const write = process.argv.includes("--write");

const SP = {
  course: "Southern Pines Golf Club",
  par: [4, 5, 3, 4, 5, 4, 3, 4, 3, 4, 4, 4, 4, 3, 5, 4, 4, 4],
  si: [11, 7, 13, 3, 5, 1, 17, 9, 15, 10, 14, 2, 8, 18, 6, 16, 4, 12],
};
const MP = {
  course: "Mid Pines Inn & Golf Club",
  par: [4, 3, 4, 4, 5, 5, 4, 3, 4, 5, 3, 4, 3, 4, 5, 4, 4, 4],
  si: [5, 15, 7, 13, 9, 1, 3, 17, 11, 2, 18, 8, 10, 16, 12, 6, 14, 4],
};
const TR = {
  course: "Tobacco Road Golf Club",
  par: [5, 4, 3, 5, 4, 3, 4, 3, 4, 4, 5, 4, 5, 3, 4, 4, 3, 4],
  si: [3, 11, 17, 9, 15, 13, 7, 5, 1, 6, 10, 14, 2, 8, 12, 16, 18, 4],
};

const TEES = [
  [SP, "Medal", 73.8, 139], [SP, "Blue", 72.0, 135], [SP, "White", 68.9, 131], [SP, "Gold", 66.7, 121],
  [MP, "Medal", 73.5, 142], [MP, "Ross", 72.3, 138], [MP, "Regular", 70.4, 136], [MP, "Executive", 67.8, 129], [MP, "Forward", 64.7, 118],
  [TR, "Ripper", 72.5, 145], [TR, "Disc", 71.3, 143], [TR, "Disc/Plow", 70.0, 136], [TR, "Plow", 69.4, 132], [TR, "Points", 66.9, 125],
];

export const ENTRIES = TEES.map(([c, tees, rating, slope]) => cleanEntry({ ...c, tees, rating, slope }));

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const idFor = (e) => `c_ph27_${slug(e.course)}_${slug(e.tees)}`;

async function main() {
  // Check every entry exactly as the Courses screen would before saving.
  let bad = 0;
  for (const e of ENTRIES) {
    const v = validateCourse(e);
    if (!v.ok || v.warnings.length) console.log(`${e.name}: ${[...v.errors, ...v.warnings].join(" ")}`);
    if (!v.ok) bad++;
  }
  if (bad) { console.error(`✗ ${bad} entries failed the app's checks — nothing written.`); process.exit(1); }

  const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
  const db = getFirestore(app);
  await signInAnonymously(getAuth(app));
  const ref = doc(db, "weekends", "_library");
  const before = (await getDoc(ref)).data() || {};
  const have = new Set(Object.values(before).map((c) => (c.name || "").toLowerCase()));
  const toAdd = ENTRIES.filter((e) => !have.has(e.name.toLowerCase()));

  console.log(`Library has ${Object.keys(before).length} entries. Adding ${toAdd.length}, skipping ${ENTRIES.length - toAdd.length} already there:`);
  for (const e of ENTRIES) console.log(`  ${toAdd.includes(e) ? "+" : "="} ${e.name}  ${e.rating}/${e.slope}  par ${e.par.reduce((a, b) => a + b)}`);
  if (!write) { console.log("\nDry run. Add --write to save."); process.exit(0); }

  const backup = `archives/library-before-pinehurst-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(backup, JSON.stringify(before, null, 2));
  console.log(`\nBacked up the library to ${backup}`);
  for (const e of toAdd) await updateDoc(ref, { [idFor(e)]: e });

  const after = (await getDoc(ref)).data() || {};
  const missing = toAdd.filter((e) => JSON.stringify(after[idFor(e)]) !== JSON.stringify(e));
  const lost = Object.keys(before).filter((k) => !(k in after));
  console.log(missing.length || lost.length
    ? `✗ Read-back mismatch: ${missing.length} not saved, ${lost.length} old entries gone.`
    : `✓ Saved and read back: ${toAdd.length} added, all ${Object.keys(before).length} existing entries untouched.`);
  process.exit(missing.length || lost.length ? 1 : 0);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error("✗", e.message); process.exit(1); });
