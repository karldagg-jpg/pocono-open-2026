// ── Which money screen to show ───────────────────────────────────────────────
// The buy-in is an entry fee, collected close to the weekend. So money follows
// the calendar:
//
//   before  what we're playing for, and how each pot is won
//   buyin   the same, plus your buy-in
//   during  what's been won, and what's still to play for
//   after   what you won, and settling up
//
// The first round's date starts "during", not the first score: people try the
// scoring months early, and a test card isn't a round. A weekend with no date
// has only its scores to go on.
import { startDate, tripDates, roundDate, isoDay, isDay, addDays } from "./myTrip.js";
import { roundIds } from "./rounds.js";
import { roundStarted, coursesFor } from "./courses.js";
import { groupList } from "./pairings.js";
import { signOffStatus } from "./signOff.js";
import { gamblingPlayers } from "./golfLogic.js";

/** Players first see the buy-in this many days before the first round. */
export const BUY_IN_LEAD_DAYS = 14;

/** The first day players see the buy-in, or null when there's no date to go by. */
export function buyInOpens(event) {
  if (isDay(event?.buyInOpens)) return event.buyInOpens;
  const start = startDate(event);
  return start ? addDays(start, -BUY_IN_LEAD_DAYS) : null;
}

/**
 * Is a round over? Every card that was started is full (the same test signing
 * a card uses), and nobody is still to tee off: every paired group has started,
 * or, on a dated weekend with no pairings, everyone in the games has a card.
 * Once the day has passed, whoever didn't play isn't waited for.
 */
export function roundFinished(event, roundId, { today = new Date() } = {}) {
  if (!roundStarted(event, roundId)) return false;
  if (!signOffStatus(event, roundId).every((g) => g.complete)) return false;
  const day = roundDate(event, roundId);
  if (day && isoDay(today) > day) return true;

  const scores = event.rounds?.[roundId]?.scores || {};
  const has = (id) => (scores[id] || []).some((n) => Number(n) > 0);
  const groups = groupList(event.pairings, roundId).filter((g) => g && g.length);
  if (groups.length) return groups.every((g) => g.some(has));
  return day ? gamblingPlayers(event).every((p) => has(p.id)) : true;
}

const anyFullCard = (event) => Object.values(event?.rounds || {}).some((r) =>
  Object.values(r?.scores || {}).some((c) => (c || []).filter((n) => Number(n) > 0).length === 18));

/**
 * "before" | "buyin" | "during" | "after".
 *
 * Unsigned cards don't hold back "after": the settle-up shows, marked
 * provisional. Nor does a card nobody finished once the last day has passed,
 * as long as some golf was played.
 *
 * library: the shared courses. When given, a round whose course can't be found
 * isn't over, since nothing can be paid on it. Pass null to skip that check.
 */
export function moneyPhase(event, library = null, { today = new Date(), archived = false } = {}) {
  if (archived) return "after";
  const ev = event || {};
  const ids = roundIds(ev);
  const now = isoDay(today);
  const dates = tripDates(ev);

  const begun = dates ? now >= dates.start : ids.some((r) => roundStarted(ev, r));
  if (!begun) {
    const opens = buyInOpens(ev);
    return !opens || now >= opens ? "buyin" : "before";
  }
  const courses = library ? coursesFor(ev, library) : null;
  const over = ids.every((r) => roundFinished(ev, r, { today }) && (!courses || courses[ev.rounds?.[r]?.courseId]));
  if (over) return "after";
  return dates && now > dates.end && anyFullCard(ev) ? "after" : "during";
}
