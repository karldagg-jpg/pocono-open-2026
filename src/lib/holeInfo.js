// ── The hole you're standing on ─────────────────────────────────────────────
// One line for the tee box: "Hole 6 · Par 5 · 475 yds · Hardest hole". Yards
// only when the course has them — most of the library was entered before yards
// existed, and a made-up number is worse than none.
import { noYards } from "./courseLibrary.js";

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "Hardest hole", "Easiest hole", or "7th hardest" — from the stroke index. */
export function difficultyLabel(si) {
  const n = Number(si);
  if (!Number.isInteger(n) || n < 1 || n > 18) return null;
  if (n === 1) return "Hardest hole";
  if (n === 18) return "Easiest hole";
  return `${ordinal(n)} hardest`;
}

/** The course's yards on a hole, or null when it has none. */
export function holeYards(course, holeIdx) {
  if (noYards(course?.yards) || course.yards.length !== 18) return null;
  const n = Number(course.yards[holeIdx]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Everything the hole line says.
 *   text  — "Hole 6 · Par 5 · 475 yds · Hardest hole"
 *   short — the same without "Hole 6", for under a big hole number
 */
export function holeInfo(course, holeIdx) {
  const par = course?.par?.[holeIdx] || 4;
  const si = course?.si?.[holeIdx] ?? holeIdx + 1;
  const yards = holeYards(course, holeIdx);
  const difficulty = difficultyLabel(si);
  const rest = [`Par ${par}`, yards ? `${yards} yds` : null, difficulty].filter(Boolean);
  return {
    hole: holeIdx + 1, par, si, yards, difficulty,
    short: rest.join(" · "),
    text: [`Hole ${holeIdx + 1}`, ...rest].join(" · "),
  };
}

/**
 * Yards for a round, even when the weekend's copy of the course was taken
 * before yards were added to the library. `libraryCourse` is the library entry
 * the copy was taken from (same id, same tees); its yards are used only while
 * its par and stroke index still match the copy, i.e. it's still the same card.
 * Yards never change a score, so this can't move any money.
 */
export function withLibraryYards(course, libraryCourse) {
  if (!course || !noYards(course.yards) || noYards(libraryCourse?.yards)) return course;
  const same = (k) => JSON.stringify((course[k] || []).map(Number)) === JSON.stringify((libraryCourse[k] || []).map(Number));
  return same("par") && same("si") ? { ...course, yards: libraryCourse.yards } : course;
}
