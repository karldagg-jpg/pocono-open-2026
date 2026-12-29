/**
 * The handicap method, in words people use: play off the course handicap
 * (index × slope ÷ 113 + rating − par, per set of tees) or straight off the
 * rounded index. Stored as games.useIndexHcp; missing means index, as it
 * always has.
 */
import { getEffectiveHcp } from "./golfLogic.js";

export const METHODS = [
  { id: "course", label: "Course handicap", sub: "Uses each course's slope and rating — harder tees give more strokes" },
  { id: "index", label: "Handicap index", sub: "Everyone gets their index, rounded, on every course" },
];

export const methodOf = (useIndexHcp) => (useIndexHcp === false ? "course" : "index");
export const useIndexFor = (method) => method !== "course";

const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * A few players to show what the switch does: lowest, middle and highest
 * index, each with their strokes per round under the chosen method.
 * rounds: [{ id, course }] in play order; a round without a course shows null.
 */
export function strokesPreview(players, rounds, method, count = 3) {
  const rated = (players || []).filter((p) => num(p.hcpIndex) !== null)
    .sort((a, b) => num(a.hcpIndex) - num(b.hcpIndex));
  if (!rated.length) return [];
  const pick = rated.length <= count ? rated
    : [...new Set([0, Math.floor((rated.length - 1) / 2), rated.length - 1])].map((i) => rated[i]);
  const useIndex = useIndexFor(method);
  return pick.map((p) => ({
    id: p.id,
    name: p.name,
    index: num(p.hcpIndex),
    strokes: rounds.map((r) => (r.course || useIndex)
      ? getEffectiveHcp({ ...p, hcpIndex: num(p.hcpIndex) }, r.course, useIndex)
      : null),
  }));
}

/** "Mid Pines Inn & Golf Club" → "Mid Pines", for a narrow column header. */
export function shortCourse(c) {
  const name = String(c?.course || c?.name || "").split(" · ")[0];
  return name.replace(/\b(Inn|Golf|Country|Club|Course|Links|Resort|GC|CC)\b|&/g, "").replace(/\s+/g, " ").trim() || "—";
}
