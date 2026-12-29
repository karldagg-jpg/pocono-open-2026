// ── Two PINs ─────────────────────────────────────────────────────────────────
// The organizer PIN (event.adminPin) opens everything. The scoring PIN
// (event.scorePin) opens the screens where scores are entered and nothing else.
// With no scoring PIN, anyone with the link can keep score.
//
// A phone remembers which PIN it was given, not just that it was let in. So a
// phone that knows only the scoring PIN can never count as an organizer's, and
// changing a PIN shuts out phones that used the old one.
//
// None of this applies once organizers sign in by email (lib/organizers.js).

/** Where scores are entered — open to everyone unless there's a scoring PIN. */
export const SCORE_SCREENS = ["scoring", "thursday", "sixies"];

const LEGACY = "po_authed";        // "true" on phones let in before there were two PINs
const ADMIN = "po_pin_organizer";
const SCORE = "po_pin_scoring";
const text = (v) => (v == null ? "" : String(v).trim());

/** What this phone has been given: { legacy, admin, score }. */
export function loadPins(storage = globalThis.localStorage) {
  try {
    return { legacy: storage.getItem(LEGACY) === "true", admin: storage.getItem(ADMIN) || "", score: storage.getItem(SCORE) || "" };
  } catch { return { legacy: false, admin: "", score: "" }; }
}

/** Remember a PIN that was right. Returns what the phone now knows. */
export function rememberPin(known, level, pin, storage = globalThis.localStorage) {
  const next = { ...known, [level]: text(pin) };
  try { storage.setItem(level === "admin" ? ADMIN : SCORE, text(pin)); } catch { /* private mode */ }
  return next;
}

/** Which PIN was typed: "admin", "score" or null. */
export function pinLevel(event, typed) {
  const t = text(typed);
  if (!t || !text(event?.adminPin)) return null;
  if (t === text(event.adminPin)) return "admin";
  if (t === text(event.scorePin)) return "score";
  return null;
}

/**
 * What this phone may open: "admin", "score" or "none".
 * An old-style unlock can't say which PIN it came from, so it stops counting
 * once the weekend has a scoring PIN to tell apart from the organizer's.
 */
export function access(event, known) {
  const admin = text(event?.adminPin), score = text(event?.scorePin);
  if (!admin) return known.legacy || known.admin ? "admin" : "none";
  if (known.admin === admin || (known.legacy && !score)) return "admin";
  if (score && known.score === score) return "score";
  return "none";
}

/** Does this screen need a PIN this phone hasn't given? */
export function pinNeeded(event, known, screen, openScreens = []) {
  if (!text(event?.adminPin) || openScreens.includes(screen)) return false;
  if (SCORE_SCREENS.includes(screen) && !text(event?.scorePin)) return false;
  const a = access(event, known);
  return !(a === "admin" || (a === "score" && SCORE_SCREENS.includes(screen)));
}

/** Check a new PIN before saving it. → { ok, fields } or { ok: false, error } */
export function setPinFields(event, level, value) {
  const v = text(value);
  if (level === "admin") {
    if (!v) return { ok: true, fields: { adminPin: null, ...(event?.scorePin ? { scorePin: null } : {}) } };
    if (v === text(event?.scorePin)) return { ok: false, error: "That's the scoring PIN. Pick a different one." };
    return { ok: true, fields: { adminPin: v } };
  }
  if (!v) return { ok: true, fields: { scorePin: null } };
  if (!text(event?.adminPin)) return { ok: false, error: "Set the organizer PIN first." };
  if (v === text(event.adminPin)) return { ok: false, error: "That's the organizer PIN. Pick a different one." };
  return { ok: true, fields: { scorePin: v } };
}
