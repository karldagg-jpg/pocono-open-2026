// ── Replacing a whole weekend ────────────────────────────────────────────────

const tidy = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Typed the weekend's name? Capitals and stray spaces don't matter. */
export const nameTyped = (typed, name) => !!tidy(name) && tidy(typed) === tidy(name);

/** What clearing leaves: the weekend's name, its dates and its PINs. */
export function clearedEvent(event) {
  const kept = ["name", "dates", "startDate", "requireSignOff", "adminPin", "scorePin"];
  return { players: [], courses: {}, rounds: {}, pairings: {}, games: {}, ...Object.fromEntries(kept.filter((k) => event?.[k] != null).map((k) => [k, event[k]])) };
}

/** Does this look like a weekend that was exported? */
export function isBackup(data) {
  return !!data && typeof data === "object" && Array.isArray(data.players) && !!data.rounds && typeof data.rounds === "object";
}

/** "pinehurst-invitational-backup-2026-12-29.json" */
export function backupName(event, now = new Date()) {
  return `${tidy(event?.name).replace(/[^a-z0-9]+/g, "-") || "weekend"}-backup-${now.toISOString().slice(0, 10)}.json`;
}
