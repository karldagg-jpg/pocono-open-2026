// ── Entering a whole card ────────────────────────────────────────────────────
// For when the phone died on the 6th and somebody kept a paper card. What's
// typed is held as edits, { [playerId]: { [hole from 0]: score } }, until Save.
// Only the holes that were typed are saved, on top of the card as it stands at
// that moment, so a score another phone puts in meanwhile isn't lost.
import { undoFields, snapshotFields } from "./undo.js";

export const MAX_SCORE = 15;   // same as the + button
const HOLES = 18;
const num = (n) => Number(n) || 0;

/** A player's 18 scores with the edits on top. 0 is blank. */
export function cardWith(saved, edits) {
  return Array.from({ length: HOLES }, (_, h) => num(edits && h in edits ? edits[h] : saved?.[h]));
}

export const blanks = (card) => card.filter((n) => !n).length;

export function cardTotals(card) {
  const sum = (a) => a.reduce((t, n) => t + n, 0);
  const out = sum(card.slice(0, 9)), back = sum(card.slice(9));
  return { out, in: back, total: out + back };
}

/** Does this edit change anything? */
export const cardChanged = (saved, edits) => Object.entries(edits || {}).some(([h, n]) => num(saved?.[h]) !== num(n));

/** The player ids with something to save. */
export function changedIds(scores, edits) {
  return Object.keys(edits || {}).filter((id) => cardChanged(scores?.[id], edits[id]));
}

/** The fields to save: each changed player's card and nothing else. */
export function cardFields(event, roundId, edits, allowedIds) {
  const scores = event?.rounds?.[roundId]?.scores || {};
  const ok = new Set((allowedIds || []).map(String));
  return Object.fromEntries(changedIds(scores, edits).filter((id) => ok.has(id))
    .map((id) => [`rounds.${roundId}.scores.${id}`, cardWith(scores[id], edits[id])]));
}

/** What Undo needs to put those cards back. */
export const cardUndo = (event, fields, label) => ({ label, before: snapshotFields(event, fields), wrote: fields });
/** The fields that put them back, or null if one has changed since. */
export const cardUndoFields = (event, change) => undoFields(event, change);

/** Where typing goes next: the following hole, or null after the 18th. */
export const nextHole = (h) => (h == null || h >= HOLES - 1 ? null : h + 1);

/** The first blank hole, or the 1st on a full card. */
export function startHole(card) {
  const h = card.findIndex((n) => !n);
  return h < 0 ? 0 : h;
}
