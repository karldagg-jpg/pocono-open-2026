// ── Trip info ────────────────────────────────────────────────────────────────
// One block of plain text the organizer types once — where we're staying, tee
// times each day, addresses, dinner — and everyone sees on the Home screen.
//
// It is only ever shown as text. Links are picked out of it and made tappable,
// and lines that look like a street address get a "Map" link, but nothing the
// organizer types is ever treated as HTML.

import { isIsoDate } from "./weather.js";

export const TRIP_INFO_MAX = 5000;

// http(s) only — a "javascript:" or "data:" link can never come out of here.
const URL_RE = /https?:\/\/[^\s<>"']+/gi;
// Punctuation that ends a sentence rather than the link: "see https://x.com."
const TRAILING = /[.,;:!?)\]]+$/;

const STREET = "(?:st|street|rd|road|ave|avenue|dr|drive|ln|lane|blvd|boulevard|way|ct|court|cir|circle|pl|place|pkwy|parkway|hwy|highway|trl|trail|ter|terrace|sq|square|loop|run|pike|route|rte)";
// "1010 Midland Rd", "442 Tobacco Road, Sanford" — a house number, then a street word.
const STREET_RE = new RegExp(`\\b\\d{1,6}[a-z]?\\s+(?:[\\w.'&-]+\\s+){0,5}${STREET}\\b\\.?(?:[^\\n]*)$`, "i");
// "..., Southern Pines, NC 28387"
const ZIP_RE = /\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/;

/** Split one line into text and link pieces. */
export function linkify(line) {
  const parts = [];
  let last = 0;
  const s = String(line ?? "");
  for (const m of s.matchAll(URL_RE)) {
    let url = m[0];
    const trail = url.match(TRAILING);
    if (trail) url = url.slice(0, -trail[0].length);
    if (!url || url.length <= "https://".length) continue;
    if (m.index > last) parts.push({ type: "text", value: s.slice(last, m.index) });
    parts.push({ type: "link", value: url, href: url });
    last = m.index + url.length;
  }
  if (last < s.length) parts.push({ type: "text", value: s.slice(last) });
  return parts;
}

/**
 * The address on a line, or null. Only the address itself — a label in front
 * ("Lodging: 123 Main St") is left off so the map search finds the place.
 */
export function addressIn(line) {
  const s = String(line ?? "").trim();
  if (!s || /https?:\/\//i.test(s)) return null;
  const street = s.match(STREET_RE);
  if (street) return street[0].trim().replace(/[.;,]+$/, "");
  if (ZIP_RE.test(s)) {
    const afterLabel = s.includes(":") ? s.slice(s.indexOf(":") + 1) : s;
    return afterLabel.trim().replace(/[.;,]+$/, "") || null;
  }
  return null;
}

/** Apple Maps search link. On an iPhone it opens Maps; anywhere else, the web page. */
export function mapsUrl(address) {
  return `https://maps.apple.com/?q=${encodeURIComponent(String(address || "").trim())}`;
}

/** The trip info as lines ready to show: pieces, plus an address for the Map link. */
export function tripInfoLines(text) {
  const s = String(text ?? "").replace(/\r\n?/g, "\n");
  if (!s.trim()) return [];
  const lines = s.split("\n");
  // Drop leading/trailing blank lines; keep the ones in between as spacing.
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.map((line) => {
    if (!line.trim()) return { blank: true, parts: [], address: null };
    return { blank: false, parts: linkify(line), address: addressIn(line) };
  });
}

/** Tidy what was typed: normalised line breaks, no trailing spaces, capped length. */
export function cleanTripInfo(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n").map((l) => l.replace(/\s+$/, "")).join("\n")
    .trim()
    .slice(0, TRIP_INFO_MAX);
}

/** The one field to save. */
export function tripInfoFields(text) {
  return { tripInfo: cleanTripInfo(text) };
}

// ── The first round's date ───────────────────────────────────────────────────
// event.startDate is "YYYY-MM-DD", the day of round 1; round n is n-1 days on.


/** The field to save — blank clears it. Null if the date isn't a real date. */
export function startDateFields(value) {
  const v = String(value || "").trim();
  if (!v) return { startDate: null };
  return isIsoDate(v) ? { startDate: v } : null;
}
