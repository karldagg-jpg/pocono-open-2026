// ── Changing who's playing ───────────────────────────────────────────────────
// A player's id ties them to their groups, scores and payments, so editing one
// never changes it. Taking someone out also takes them out of the places that
// list players; their scores are kept, just no longer shown.
import { groupList, removeFromGroups, toPairingsObject } from "./pairings.js";
import { roundTitle } from "./setupPage.js";
import { requestFor } from "./indexRequests.js";

const same = (a, b) => String(a) === String(b);
const holes = (card) => (card || []).filter((n) => Number(n) > 0).length;

/** Check a name. Two players with one name can't be told apart on any screen. */
export function parseName(event, input, exceptId = null) {
  const value = String(input ?? "").trim().replace(/\s+/g, " ");
  if (!value) return { ok: false, error: "Give them a name." };
  const taken = (event?.players || []).some((p) => !same(p.id, exceptId) && String(p.name).trim().toLowerCase() === value.toLowerCase());
  return taken ? { ok: false, error: `There's already a ${value}. Add an initial.` } : { ok: true, value };
}

export function editPlayerFields(event, id, changes) {
  return { players: (event?.players || []).map((p) => (same(p.id, id) ? { ...p, ...changes, id: p.id } : p)) };
}

export function addPlayerFields(event, { name, hcpIndex = null }, now = Date.now) {
  const players = event?.players || [];
  const id = Math.max(now(), ...players.map((p) => (Number(p.id) || 0) + 1));
  return { players: [...players, { id, name, hcpIndex }] };
}

/** Everything taking this player out also touches, in words. */
export function whatGoes(event, id) {
  const out = [];
  const groups = Object.keys(event?.pairings || {}).filter((r) => groupList(event.pairings, r).flat().some((x) => same(x, id)));
  if (groups.length) out.push(`Their place in the ${groups.map((r) => roundTitle(event, r)).join(", ")} group${groups.length > 1 ? "s" : ""}`);
  if ((event?.keepTogether || []).some((k) => (k?.ids || []).some((x) => same(x, id)))) out.push("Being kept together with someone");
  if (requestFor(event, id)) out.push("The new index they sent in");
  if (event?.banker != null && same(event.banker, id)) out.push("Holding the money: nobody will be");
  for (const [r, round] of Object.entries(event?.rounds || {})) {
    const n = holes(round?.scores?.[id]);
    if (n) out.push(`${roundTitle(event, r)}'s score (${n} hole${n === 1 ? "" : "s"}) stops counting`);
  }
  if (event?.buyInPaid?.[id]) out.push("Their buy-in, marked paid, stops counting");
  const ctp = Object.values(event?.games?.ctp?.results || {}).flatMap((x) => Object.values(x || {})).filter((x) => same(x, id)).length;
  if (ctp) out.push(`${ctp} closest-to-the-pin win${ctp === 1 ? "" : "s"} stop${ctp === 1 ? "s" : ""} counting`);
  return out;
}

/** The fields that take a player out — only lists they're actually on. */
export function removePlayerFields(event, id) {
  const f = { players: (event?.players || []).filter((p) => !same(p.id, id)) };
  for (const r of Object.keys(event?.pairings || {})) {
    const groups = groupList(event.pairings, r);
    const mine = groups.flat().find((x) => same(x, id));
    if (mine !== undefined) f[`pairings.${r}`] = toPairingsObject(removeFromGroups(groups, mine));
  }
  const kept = (event?.keepTogether || []).filter((k) => !(k?.ids || []).some((x) => same(x, id)));
  if (kept.length !== (event?.keepTogether || []).length) f.keepTogether = kept;
  for (const list of ["optOuts", "birdieOptOuts"]) {
    if ((event?.[list] || []).some((x) => same(x, id))) f[list] = event[list].filter((x) => !same(x, id));
  }
  if (event?.indexRequests?.[id]) f[`indexRequests.${id}`] = null;
  if (event?.banker != null && same(event.banker, id)) f.banker = null;
  return f;
}
