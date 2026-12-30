import { startDate, tripPhase } from "./myTrip.js";

// ── Which weekend the app opens on ──────────────────────────────────────────
// The one this phone used last, until that's archived. Then, or on a phone
// that's never opened a weekend, the next trip that isn't over.

/** Weekends to choose between, or [] to stay on the one this phone used last. */
export function openingChoices(index, savedId) {
  const saved = savedId ? index?.[savedId] : null;
  if (savedId && !saved?.archived) return [];
  return Object.keys(index || {}).filter((id) => !index[id]?.archived);
}

/**
 * The next trip from [{ id, event }]: the soonest first-round date that isn't
 * over, then any without a date. Null if they're all over.
 */
export function nextTrip(weekends, today = new Date()) {
  const ahead = weekends.filter((w) => tripPhase(w.event, {}, { today }).phase !== "after");
  const when = (w) => startDate(w.event) || "9999";
  return ahead.sort((a, b) => when(a).localeCompare(when(b)))[0]?.id ?? null;
}
