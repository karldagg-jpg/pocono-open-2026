// ── Taking back the last change ──────────────────────────────────────────────
// The Setup screens save each change as it's made, so there is no Save button
// to not press. Undo is what makes that safe: it remembers what the changed
// fields held before, and writes back exactly those fields and nothing else.
//
// Another phone may have changed the same thing since. Putting the old value
// back would then throw their change away, so undo refuses instead.
//
// The players list is the exception: Firestore can't write one entry of a list,
// so every change to one player saves the whole list. Undo there puts back only
// what this change touched and keeps anything else that has moved on since.

/** The value at a dot-path, or undefined. */
export function valueAt(obj, path) {
  return path.split(".").reduce((n, k) => (n && typeof n === "object" ? n[k] : undefined), obj);
}

/** Same content, whatever order the keys come back from the database in. */
export function sameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && sameValue(a[k], b[k]));
}

/** What a set of fields holds now — undefined for ones that aren't there. */
export function snapshotFields(event, fields) {
  return Object.fromEntries(Object.keys(fields).map((p) => [p, valueAt(event, p)]));
}

const idOf = (p) => String(p?.id);

/** The players list with one earlier change taken out of it. */
function undoPlayers(now, before, wrote) {
  if (sameValue(now, wrote)) return before;
  const was = new Map((before || []).map((p) => [idOf(p), p]));
  const set = new Map((wrote || []).map((p) => [idOf(p), p]));
  const out = (now || [])
    .filter((p) => !(set.has(idOf(p)) && !was.has(idOf(p))))     // added by the change
    .map((p) => {
      const b = was.get(idOf(p)), w = set.get(idOf(p));
      if (!b || !w || sameValue(b, w)) return p;
      const next = { ...p };
      for (const k of new Set([...Object.keys(b), ...Object.keys(w)])) {
        if (sameValue(b[k], w[k]) || !sameValue(p[k], w[k])) continue;
        if (k in b) next[k] = b[k]; else delete next[k];
      }
      return next;
    });
  (before || []).forEach((p, i) => {                             // removed by the change
    if (!set.has(idOf(p)) && !out.some((q) => idOf(q) === idOf(p))) out.splice(Math.min(i, out.length), 0, p);
  });
  return out;
}

/**
 * The fields to write to take a change back, or null if something it touched
 * has been changed again since. A field that didn't exist before comes back as
 * undefined, which saves as a delete.
 *   change: { before, wrote } — both keyed by dot-path
 */
export function undoFields(eventNow, { before, wrote }) {
  const out = {};
  for (const path of Object.keys(wrote)) {
    const now = valueAt(eventNow, path);
    if (path === "players") { out.players = undoPlayers(now, before.players, wrote.players); continue; }
    if (!sameValue(now, wrote[path])) return null;
    out[path] = before[path];
  }
  return out;
}

/** Undefined can't be stored; it means "take this field away". */
export function withDeletes(fields, deleteField) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === undefined ? deleteField() : v]));
}
