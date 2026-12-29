// ── Who can enter a group's scores ───────────────────────────────────────────
// Each group keeps its own card. A phone says who it belongs to (loadMe in
// lib/myTrip.js) and can score the group that player is in for that round, and
// nobody else's. The organizer can score any group: a dead phone, a correction.
//
// Groups are read from the event every time, so a new pairing takes effect as
// soon as it arrives. This stops mix-ups, not mischief: people choose their own
// name, and the database doesn't check it.
import { groupList } from "./pairings.js";

const has = (ids, id) => id != null && (ids || []).some((x) => String(x) === String(id));

/** The groups set for a round. Same order and numbering as roundGroups in lib/signOff.js. */
const setGroups = (event, roundId) => groupList(event?.pairings || {}, roundId).filter((g) => g && g.length);

/** Which group a player is in for a round, or -1. */
export function myGroupIndex(event, roundId, meId) {
  return setGroups(event, roundId).findIndex((g) => has(g, meId));
}

/**
 * How this phone stands with one group's card.
 *   Can score:  "mine"      — the player is in this group
 *               "organizer" — not their group, but they run the weekend
 *               "open"      — no groups set for this round yet, so anyone can
 *   View only:  "archived"  — the weekend is the record
 *               "who"       — the phone hasn't said who it belongs to
 *               "none"      — the player isn't in a group this round
 *               "other"     — the player is in a different group
 * Players left out of the pairings show as one more group at the end. It isn't
 * a real group, so only the organizer can score it.
 */
export function scoringAccess(event, roundId, groupIndex, { meId = null, organizer = false, readOnly = false } = {}) {
  if (readOnly) return "archived";
  const groups = setGroups(event, roundId);
  if (!groups.length) return "open";
  if (has(groups[groupIndex], meId)) return "mine";
  if (organizer) return "organizer";
  if (meId == null) return "who";
  return groups.some((g) => has(g, meId)) ? "other" : "none";
}

/** Can this phone enter or change this group's scores? */
export function canScoreGroup(event, roundId, groupIndex, who) {
  return ["mine", "organizer", "open"].includes(scoringAccess(event, roundId, groupIndex, who));
}
