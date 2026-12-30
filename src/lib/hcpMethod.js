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
 * Everyone's strokes per round under the chosen method, lowest index first.
 * rounds: [{ id, course }] in play order; a round without a course shows null.
 * Players with no index yet come last, with nothing worked out.
 */
export function strokesPreview(players, rounds, method) {
  const useIndex = useIndexFor(method);
  const order = (index) => index ?? 999;
  return (players || [])
    .map((p) => ({ p, index: num(p.hcpIndex) }))
    .sort((a, b) => order(a.index) - order(b.index) || String(a.p.name).localeCompare(String(b.p.name)))
    .map(({ p, index }) => ({
      id: p.id,
      name: p.name,
      index,
      strokes: rounds.map((r) => (index !== null && (r.course || useIndex)
        ? getEffectiveHcp({ ...p, hcpIndex: index }, r.course, useIndex)
        : null)),
    }));
}

/** "Mid Pines Inn & Golf Club" → "Mid Pines", for a narrow column header. */
export function shortCourse(c) {
  const name = String(c?.course || c?.name || "").split(" · ")[0];
  return name.replace(/\b(Inn|Golf|Country|Club|Course|Links|Resort|GC|CC)\b|&/g, "").replace(/\s+/g, " ").trim() || "—";
}
