// ── Words for the Setup page ─────────────────────────────────────────────────
import { groupList, groupsNeeded } from "./pairings.js";
import { roundIds, isFinalRound } from "./rounds.js";
import { roundDate } from "./weather.js";
import { shortCourse } from "./hcpMethod.js";
import { yardsTotal } from "./courseLibrary.js";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Friday" on a dated weekend, "Round 1" otherwise. */
export function roundTitle(event, roundId) {
  const iso = roundDate(event, roundId);
  return iso ? DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] : `Round ${roundId}`;
}
/** "Fri" or "Round 1", for a narrow label. */
export function roundShort(event, roundId) {
  const t = roundTitle(event, roundId);
  return t.startsWith("Round") ? t : t.slice(0, 3);
}

export const yardsText = (course) => (yardsTotal(course) ? `${yardsTotal(course).toLocaleString("en-US")} yards` : "");

/** { name: "Southern Pines", detail: "White · 5,935 yards" } */
export function courseLines(course) {
  if (!course) return { name: "No course yet", detail: "" };
  return { name: shortCourse(course), detail: [course.tees, yardsText(course)].filter(Boolean).join(" · ") };
}

/** The last round goes by the standings — unless it's the only one. */
export function byStandings(event, roundId) {
  return roundIds(event).length > 1 && isFinalRound(event, roundId);
}

/** What the final round's groups are waiting for. */
export function standingsWait(event) {
  const ids = roundIds(event);
  return `Set by the standings after round ${ids[ids.length - 2]}`;
}

/** Where a round's groups stand: { set, text }. */
export function groupsLine(event, roundId) {
  const players = event?.players || [];
  const here = new Set(players.map((p) => String(p.id)));
  const groups = groupList(event?.pairings, roundId).map((g) => g.filter((id) => here.has(String(id)))).filter((g) => g.length);
  if (!groups.length) return { set: false, text: byStandings(event, roundId) ? standingsWait(event) : "Not set yet" };
  const left = players.length - new Set(groups.flat().map(String)).size;
  const made = `${groups.length} group${groups.length === 1 ? "" : "s"} set`;
  return { set: true, text: left > 0 ? `${made} · ${left} not in one` : made, needed: groupsNeeded(players.length) };
}
