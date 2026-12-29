// ── Players updating their own index before the trip ─────────────────────────
// A player types "my index is 9.8 now"; it waits as a request until an
// organizer approves it (which changes the player's index) or dismisses it.
//
//   event.indexRequests = { [playerId]: { value, at } }   (null once handled)
//
// Indexes are locked onto each round as it starts (handicapLock.js). A locked
// round keeps the indexes it was played off whatever happens here, so:
//   · players can only ask while no round has locked — before the trip;
//   · an organizer can still approve once some rounds have locked, and is told
//     which rounds the new index will count for; once every round has locked,
//     approving would change nothing, so it isn't offered.
import { lockedIndexes } from "./handicapLock.js";

export const INDEX_MIN = -10;
export const INDEX_MAX = 54;

/**
 * Read what a player typed. One decimal at most, between -10 and 54.
 * A plus handicap is written "+2.1" and stored the way the app stores it, as -2.1.
 */
export function parseIndex(input) {
  const s = String(input ?? "").trim().replace(",", ".");
  if (!s) return { ok: false, error: "Enter your index." };
  const m = s.match(/^([+-]?)(\d{1,2})(?:\.(\d))?$/) || s.match(/^([+-]?)()\.(\d)$/);
  if (!m) {
    return /^[+-]?\d+\.\d{2,}$/.test(s)
      ? { ok: false, error: "One decimal place, like 9.8." }
      : { ok: false, error: "That isn't a handicap index — try something like 9.8." };
  }
  const [, sign, whole, dec] = m;
  let value = Number(`${whole || "0"}.${dec || "0"}`);
  if (sign === "+" || sign === "-") value = -value;
  value = Math.round(value * 10) / 10;
  if (Object.is(value, -0)) value = 0;
  if (value < INDEX_MIN || value > INDEX_MAX) {
    return { ok: false, error: `An index is between +10.0 and 54.0.` };
  }
  return { ok: true, value };
}

/** "9.8", or "+2.1" for a plus handicap. */
export function showIndex(v) {
  const n = Number(v);
  if (v == null || v === "" || !Number.isFinite(n)) return "—";
  return n < 0 ? `+${Math.abs(n).toFixed(1)}` : n.toFixed(1);
}

const roundIds = (event) => Object.keys(event?.rounds || {}).sort((a, b) => Number(a) - Number(b));

/** Which rounds a new index would still count for. */
export function indexWindow(event) {
  const ids = roundIds(event);
  const locked = ids.filter((id) => lockedIndexes(event, id));
  const open = ids.filter((id) => !lockedIndexes(event, id));
  return {
    locked,
    open,
    // Players ask before the trip; once a round has locked it's the organizer's call.
    playersCanAsk: locked.length === 0,
    // Nothing left to change once every round has its indexes.
    canApprove: ids.length === 0 || open.length > 0,
  };
}

/** Plain-English note on the lock, for both screens. Null when nothing is locked. */
export function lockNote(event) {
  const w = indexWindow(event);
  if (!w.locked.length) return null;
  const list = (ids) => (ids.length === 1 ? `round ${ids[0]}` : `rounds ${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}`);
  if (!w.open.length) return `Every round has locked its indexes, so a new index wouldn't change anything this weekend.`;
  return `${list(w.locked).replace(/^r/, "R")} ${w.locked.length === 1 ? "has" : "have"} locked ${w.locked.length === 1 ? "its" : "their"} indexes. A new index only counts from ${list(w.open)}.`;
}

const findPlayer = (event, id) => (event?.players || []).find((p) => String(p.id) === String(id)) || null;
const isRequest = (r) => !!r && typeof r === "object" && Number.isFinite(Number(r.value));

/** This player's waiting request, or null. */
export function requestFor(event, playerId) {
  const r = event?.indexRequests?.[String(playerId)];
  return isRequest(r) ? { value: Number(r.value), at: r.at ?? null } : null;
}

/**
 * A player's request, as the field to write — or an error to show.
 * Field-level, so two players asking at once can't undo each other.
 */
export function submitRequest(event, playerId, input, { now = Date.now } = {}) {
  const player = findPlayer(event, playerId);
  if (!player) return { error: "Pick your name first." };
  if (!indexWindow(event).playersCanAsk) return { error: "Indexes are locked for this weekend — ask an organizer." };
  const parsed = parseIndex(input);
  if (!parsed.ok) return { error: parsed.error };
  if (Number(player.hcpIndex) === parsed.value && player.hcpIndex != null && player.hcpIndex !== "") {
    return { error: `Your index is already ${showIndex(parsed.value)}.` };
  }
  return { fields: { [`indexRequests.${player.id}`]: { value: parsed.value, at: now() } } };
}

/** Take a request back. */
export function withdrawFields(playerId) {
  return { [`indexRequests.${playerId}`]: null };
}

/** Requests waiting for an organizer, oldest first. Requests from removed players are left out. */
export function pendingRequests(event) {
  const out = [];
  for (const [id, r] of Object.entries(event?.indexRequests || {})) {
    if (!isRequest(r)) continue;
    const player = findPlayer(event, id);
    if (!player) continue;
    const current = player.hcpIndex == null || player.hcpIndex === "" ? null : Number(player.hcpIndex);
    out.push({ player, value: Number(r.value), at: r.at ?? null, current, change: current == null ? null : Math.round((Number(r.value) - current) * 10) / 10 });
  }
  return out.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
}

/** Requests whose player has since been removed — worth clearing out. */
export function orphanRequests(event) {
  return Object.entries(event?.indexRequests || {})
    .filter(([id, r]) => isRequest(r) && !findPlayer(event, id))
    .map(([id]) => id);
}

/**
 * Approve: the player's new index and the cleared request, as one save.
 * The players list is written whole — that's how the Players screen saves it
 * too; there's no field-level path into an array.
 */
export function approveFields(event, playerId) {
  const req = requestFor(event, playerId);
  if (!req) return { error: "That request has already been handled." };
  if (!findPlayer(event, playerId)) return { error: "That player is no longer on the weekend." };
  if (!indexWindow(event).canApprove) return { error: lockNote(event) };
  const players = (event.players || []).map((p) => (String(p.id) === String(playerId) ? { ...p, hcpIndex: req.value } : p));
  return { fields: { players, [`indexRequests.${playerId}`]: null } };
}

/** Dismiss: clear the request, leave the index alone. */
export function dismissFields(playerId) {
  return { [`indexRequests.${playerId}`]: null };
}
