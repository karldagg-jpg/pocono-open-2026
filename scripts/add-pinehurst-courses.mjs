/**
 * add-pinehurst-courses.mjs — put the May 2027 Pinehurst trip's courses in the
 * course library, one set of tees per entry, the way the Courses screen stores them.
 *
 *   node scripts/add-pinehurst-courses.mjs           # dry run: checks every entry, shows what it would do
 *   node scripts/add-pinehurst-courses.mjs --write   # backs up the library, then writes
 *
 * Adds course by course (never replaces the library). Tees already there are
 * left alone, except that one missing its yards gets them — that one field
 * only, `<id>.yards`, so nothing else on the entry can change. Backs up first
 * and reads the library back afterwards.
 *
 * Yards (read 2026-12-29): Southern Pines and Mid Pines from the same club
 * scorecards as below. Tobacco Road per tee from GolfPass and TheGrint, which
 * agree hole for hole and sum to each tee's published total. (The club's own
 * site shows one unnamed set that matches none of the tees.) Two printed
 * totals don't add up on the clubs' own cards; the holes are what's stored:
 * Southern Pines Medal's IN is printed 3,305 (its holes add to 3,315, so 6,705
 * not 6,695) and Mid Pines Forward's OUT 2,405 (holes add to 2,455, so 4,950
 * not 4,900).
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
import { getFirestore, doc, getDoc, updateDoc, FieldPath } from "firebase/firestore";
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

// Hole by hole, 1–18. Southern Pines' "Lost Hole" isn't one of the 18.
const y = (s) => s.split(/\s+/).filter(Boolean).map(Number);
const YARDS = {
  SP: {
    Medal: y("375 565 200 435 580 445 205 390 195  365 325 425 420 190 495 315 415 365"),
    Blue: y("356 518 194 384 535 418 194 366 178  328 321 415 397 178 470 314 404 338"),
    White: y("334 488 167 369 509 400 161 340 161  326 295 400 376 159 455 291 392 312"),
    Gold: y("298 463 148 353 477 394 137 298 142  294 281 386 318 150 387 279 380 301"),
  },
  MP: {
    Medal: y("405 185 435 315 475 495 395 175 325  515 175 405 235 365 555 445 395 415"),
    Ross: y("375 185 405 295 465 475 385 175 325  495 155 395 215 355 535 425 365 405"),
    Regular: y("365 165 385 285 445 465 365 155 315  485 145 365 195 345 485 385 365 385"),
    Executive: y("345 155 245 265 415 445 355 145 305  425 135 345 175 325 445 355 345 315"),
    Forward: y("315 155 245 255 375 385 305 125 295  375 115 275 135 275 375 305 325 315"),
  },
  TR: {
    Ripper: y("558 392 152 535 333 148 411 178 427  441 531 419 573 194 365 326 142 432"),
    Disc: y("547 377 147 507 322 143 401 173 415  421 511 412 536 178 358 321 134 414"),
    "Disc/Plow": y("521 344 147 507 322 143 383 173 394  398 511 380 497 178 358 281 134 369"),
    Plow: y("521 344 125 478 315 133 383 152 394  398 486 380 497 152 351 281 127 369"),
    Points: y("478 301 112 466 309 107 353 142 364  365 361 347 455 111 311 266 102 352"),
  },
};

const TEES = [
  [SP, "Medal", 73.8, 139, YARDS.SP.Medal], [SP, "Blue", 72.0, 135, YARDS.SP.Blue], [SP, "White", 68.9, 131, YARDS.SP.White], [SP, "Gold", 66.7, 121, YARDS.SP.Gold],
  [MP, "Medal", 73.5, 142, YARDS.MP.Medal], [MP, "Ross", 72.3, 138, YARDS.MP.Ross], [MP, "Regular", 70.4, 136, YARDS.MP.Regular], [MP, "Executive", 67.8, 129, YARDS.MP.Executive], [MP, "Forward", 64.7, 118, YARDS.MP.Forward],
  [TR, "Ripper", 72.5, 145, YARDS.TR.Ripper], [TR, "Disc", 71.3, 143, YARDS.TR.Disc], [TR, "Disc/Plow", 70.0, 136, YARDS.TR["Disc/Plow"]], [TR, "Plow", 69.4, 132, YARDS.TR.Plow], [TR, "Points", 66.9, 125, YARDS.TR.Points],
];

export const ENTRIES = TEES.map(([c, tees, rating, slope, yards]) => cleanEntry({ ...c, tees, rating, slope, yards }));

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const idFor = (e) => `c_ph27_${slug(e.course)}_${slug(e.tees)}`;

/**
 * What a write would do to the library, worked out without touching it.
 *   add     — tees not in the library at all: the whole entry, at idFor(e)
 *   yards   — tees already there without yards: [{ id, entry, yards }] — only
 *             the yards field is written, at `<id>.yards`, wherever the entry
 *             lives (it may have been added by hand under another id)
 *   same    — tees already there that need nothing
 */
export function planChanges(library, entries = ENTRIES) {
  const byName = new Map(Object.entries(library || {}).map(([id, c]) => [(c?.name || "").toLowerCase(), id]));
  const add = [], yards = [], same = [];
  for (const e of entries) {
    const id = byName.get(e.name.toLowerCase());
    if (id == null) { add.push(e); continue; }
    const have = library[id]?.yards;
    if (e.yards && !(Array.isArray(have) && have.length === 18)) yards.push({ id, entry: e, yards: e.yards });
    else same.push(e);
  }
  return { add, yards, same };
}

/**
 * The field-by-field writes for a plan: [path segments, value], one per change.
 * Segments rather than a dotted string, so an id typed by hand with a dot or a
 * dash in it can't be misread as a different field.
 */
export function planWrites(plan) {
  return [
    ...plan.add.map((e) => [[idFor(e)], e]),
    ...plan.yards.map((u) => [[u.id, "yards"], u.yards]),
  ];
}

/** After a write: every planned change is there, and nothing else went missing. */
export function checkReadBack(before, after, plan) {
  const notSaved = [
    ...plan.add.filter((e) => JSON.stringify(after[idFor(e)]) !== JSON.stringify(e)).map((e) => e.name),
    ...plan.yards.filter((u) => JSON.stringify(after[u.id]?.yards) !== JSON.stringify(u.yards)).map((u) => u.entry.name),
  ];
  const lost = Object.keys(before).filter((k) => !(k in after));
  // A yards update must leave the rest of the entry exactly as it was.
  const changed = plan.yards.filter((u) => {
    const { yards: _a, ...was } = before[u.id] || {};
    const { yards: _b, ...now } = after[u.id] || {};
    return JSON.stringify(was) !== JSON.stringify(now);
  }).map((u) => u.entry.name);
  return { notSaved, lost, changed, ok: !notSaved.length && !lost.length && !changed.length };
}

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
  const plan = planChanges(before);
  const yardsFor = new Set(plan.yards.map((u) => u.entry));

  console.log(`Library has ${Object.keys(before).length} entries. Adding ${plan.add.length}, adding yards to ${plan.yards.length}, leaving ${plan.same.length} as they are:`);
  for (const e of ENTRIES) {
    const mark = plan.add.includes(e) ? "+" : yardsFor.has(e) ? "y" : "=";
    const yds = e.yards ? `  ${e.yards.reduce((a, b) => a + b)} yds` : "";
    console.log(`  ${mark} ${e.name}  ${e.rating}/${e.slope}  par ${e.par.reduce((a, b) => a + b)}${yds}`);
  }
  console.log("  (+ new tees · y yards added to tees already there · = nothing to do)");
  const writes = planWrites(plan);
  if (!writes.length) { console.log("\nNothing to write."); process.exit(0); }
  if (!write) { console.log("\nDry run. Add --write to save."); process.exit(0); }

  const backup = `archives/library-before-pinehurst-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(backup, JSON.stringify(before, null, 2));
  console.log(`\nBacked up the library to ${backup}`);
  for (const [path, value] of writes) await updateDoc(ref, new FieldPath(...path), value);

  const after = (await getDoc(ref)).data() || {};
  const r = checkReadBack(before, after, plan);
  console.log(!r.ok
    ? `✗ Read-back mismatch: ${r.notSaved.length} not saved, ${r.lost.length} old entries gone, ${r.changed.length} changed beyond their yards.`
    : `✓ Saved and read back: ${plan.add.length} added, yards on ${plan.yards.length}, all ${Object.keys(before).length} existing entries otherwise untouched.`);
  process.exit(r.ok ? 0 : 1);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error("✗", e.message); process.exit(1); });
