// ── The forecast for each round ──────────────────────────────────────────────
// Open-Meteo: free, no key, and it answers a web page directly (CORS). It
// forecasts 16 days ahead (today plus 15), so before that the card just says
// when the forecast will appear.
//
// Everything here is pure except fetchForecast, so it can be tested without
// the network.

// Where each course is. Keyed by the club's name as the course library has it
// (course.course, or the start of course.name). Coordinates from OpenStreetMap
// (Nominatim search, checked Dec 2026) — the middle of each course's mapped
// outline, which is plenty for a forecast.
export const COURSE_COORDS = {
  "southern pines golf club": { lat: 35.1593, lon: -79.3973, place: "Southern Pines, NC" },
  "mid pines inn & golf club": { lat: 35.1918, lon: -79.3966, place: "Southern Pines, NC" },
  "tobacco road golf club": { lat: 35.3986, lon: -79.2124, place: "Sanford, NC" },
};

export const FORECAST_DAYS = 16;
export const TIMEZONE = "America/New_York";

const norm = (s) => String(s || "").toLowerCase().replace(/\band\b/g, "&").replace(/\s+/g, " ").trim();

/** Where a course is, or null if it isn't in the table. */
export function coordsForCourse(course, table = COURSE_COORDS) {
  if (!course) return null;
  if (Number.isFinite(course.lat) && Number.isFinite(course.lon)) return { lat: course.lat, lon: course.lon, place: course.place || null };
  const names = [course.course, course.name].map(norm).filter(Boolean);
  for (const n of names) {
    for (const [key, c] of Object.entries(table)) {
      if (n === key || n.startsWith(key)) return c;
    }
  }
  return null;
}

// ── Dates ────────────────────────────────────────────────────────────────────
// Plain "YYYY-MM-DD" strings, done in UTC so no time zone can shift a day.

/** A real calendar date written "YYYY-MM-DD" (so not "2027-02-30"). */
export function isIsoDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const isIso = isIsoDate;

/** "2027-05-21" + 2 → "2027-05-23". */
export function addDays(iso, n) {
  if (!isIso(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Round n is played n-1 days after event.startDate. Null without a start date. */
export function roundDate(event, roundId) {
  const n = Number(roundId);
  if (!isIso(event?.startDate) || !Number.isInteger(n) || n < 1) return null;
  return addDays(event.startDate, n - 1);
}

/** Today here, as "YYYY-MM-DD" (local, not UTC — it's the day on the phone). */
export function todayIso(now = new Date()) {
  const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, "0"), d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** The first day a forecast covers this date. */
export function forecastFrom(date) {
  return addDays(date, -(FORECAST_DAYS - 1));
}

/** "past", "soon" (not forecast yet) or "ready". */
export function forecastState(date, today) {
  if (!isIso(date) || !isIso(today)) return "unknown";
  if (date < today) return "past";
  if (date > addDays(today, FORECAST_DAYS - 1)) return "soon";
  return "ready";
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-05-21" → "Fri May 21". */
export function formatDay(iso) {
  if (!isIso(iso)) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "2027-05-06" → "May 6". */
export function formatShortDate(iso) {
  if (!isIso(iso)) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

// ── The rounds to forecast ───────────────────────────────────────────────────

/** Every round with its date, course and where it is. */
export function roundDays(event, library = {}) {
  const courses = { ...(library || {}), ...(event?.courses || {}) };
  return Object.keys(event?.rounds || {})
    .sort((a, b) => Number(a) - Number(b))
    .map((roundId) => {
      const course = courses[event.rounds[roundId]?.courseId] || null;
      return {
        roundId,
        date: roundDate(event, roundId),
        course,
        courseName: course?.course || course?.name || null,
        coords: coordsForCourse(course),
      };
    });
}

// ── Open-Meteo ───────────────────────────────────────────────────────────────

export function forecastUrl({ lat, lon }) {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    timezone: TIMEZONE,
    forecast_days: String(FORECAST_DAYS),
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * Open-Meteo's answer → { "YYYY-MM-DD": { high, low, rain, wind, code, summary } }.
 * Throws on an error answer or anything that isn't the expected shape.
 */
export function parseForecast(json) {
  if (!json || typeof json !== "object") throw new Error("No forecast");
  if (json.error) throw new Error(json.reason || "Forecast error");
  const d = json.daily;
  if (!d || !Array.isArray(d.time)) throw new Error("Unexpected forecast");
  const out = {};
  d.time.forEach((date, i) => {
    const code = num(d.weather_code?.[i]);
    const high = num(d.temperature_2m_max?.[i]);
    const low = num(d.temperature_2m_min?.[i]);
    out[date] = {
      high: high == null ? null : Math.round(high),
      low: low == null ? null : Math.round(low),
      rain: num(d.precipitation_probability_max?.[i]) == null ? null : Math.round(num(d.precipitation_probability_max[i])),
      wind: num(d.wind_speed_10m_max?.[i]) == null ? null : Math.round(num(d.wind_speed_10m_max[i])),
      code,
      summary: describeWeather(code),
    };
  });
  return out;
}

// WMO weather interpretation codes, as Open-Meteo documents them.
const WMO = [
  [[0], "Clear"],
  [[1], "Mostly clear"],
  [[2], "Partly cloudy"],
  [[3], "Overcast"],
  [[45, 48], "Fog"],
  [[51, 53, 55], "Drizzle"],
  [[56, 57], "Freezing drizzle"],
  [[61], "Light rain"],
  [[63], "Rain"],
  [[65], "Heavy rain"],
  [[66, 67], "Freezing rain"],
  [[71], "Light snow"],
  [[73], "Snow"],
  [[75], "Heavy snow"],
  [[77], "Snow grains"],
  [[80], "Light showers"],
  [[81], "Showers"],
  [[82], "Heavy showers"],
  [[85, 86], "Snow showers"],
  [[95], "Thunderstorms"],
  [[96, 99], "Thunderstorms with hail"],
];

/** A WMO code in words. */
export function describeWeather(code) {
  if (code == null) return "";
  const hit = WMO.find(([codes]) => codes.includes(Number(code)));
  return hit ? hit[1] : "";
}

/** "72° / 55° · 20% rain · wind 9 mph" */
export function forecastLine(f) {
  if (!f) return "";
  const bits = [];
  if (f.high != null && f.low != null) bits.push(`${f.high}° / ${f.low}°`);
  else if (f.high != null) bits.push(`${f.high}°`);
  if (f.rain != null) bits.push(`${f.rain}% rain`);
  if (f.wind != null) bits.push(`wind ${f.wind} mph`);
  return bits.join(" · ");
}

/**
 * What the card shows for each round — no network, just the forecasts already
 * fetched (keyed by "lat,lon").
 *   kind: "ready" | "soon" | "loading" | "failed" | "nocourse" | "noplace" | "past"
 */
export function weatherRows(days, { today, forecasts = {}, failed = {} } = {}) {
  return days.filter((d) => d.date).map((d) => {
    const base = { roundId: d.roundId, date: d.date, day: formatDay(d.date), courseName: d.courseName, place: d.coords?.place || null };
    const state = forecastState(d.date, today);
    if (state === "past") return { ...base, kind: "past" };
    if (state === "soon") return { ...base, kind: "soon", from: forecastFrom(d.date), fromLabel: formatShortDate(forecastFrom(d.date)) };
    if (!d.course) return { ...base, kind: "nocourse" };
    if (!d.coords) return { ...base, kind: "noplace" };
    const key = coordKey(d.coords);
    if (failed[key]) return { ...base, kind: "failed" };
    const f = forecasts[key]?.[d.date];
    if (!forecasts[key]) return { ...base, kind: "loading" };
    if (!f) return { ...base, kind: "failed" };
    return { ...base, kind: "ready", forecast: f, line: forecastLine(f) };
  });
}

export const coordKey = (c) => `${c.lat.toFixed(4)},${c.lon.toFixed(4)}`;

/** The places that need fetching now — only rounds inside the forecast window. */
export function placesToFetch(days, today) {
  const seen = new Map();
  for (const d of days) {
    if (!d.coords || forecastState(d.date, today) !== "ready") continue;
    seen.set(coordKey(d.coords), d.coords);
  }
  return [...seen.entries()].map(([key, coords]) => ({ key, coords }));
}

// ── Fetching (the only part that touches the network) ─────────────────────────
// Kept for an hour on the phone, so opening Home again doesn't refetch, and a
// stale copy is used if the fetch fails (no signal at the course).

const CACHE_PREFIX = "pocono:wx:";
const FRESH_MS = 60 * 60 * 1000;

function readCache(key) {
  try { return JSON.parse(globalThis.localStorage?.getItem(CACHE_PREFIX + key) || "null"); } catch { return null; }
}
function writeCache(key, data, at) {
  try { globalThis.localStorage?.setItem(CACHE_PREFIX + key, JSON.stringify({ at, data })); } catch { /* full or private mode */ }
}

export async function fetchForecast(coords, { fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 8000 } = {}) {
  const key = coordKey(coords);
  const cached = readCache(key);
  if (cached && now() - cached.at < FRESH_MS) return cached.data;
  try {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    let res;
    try { res = await fetchImpl(forecastUrl(coords), ctl ? { signal: ctl.signal } : undefined); } finally { if (timer) clearTimeout(timer); }
    const json = await res.json();
    const data = parseForecast(json);
    writeCache(key, data, now());
    return data;
  } catch (e) {
    if (cached) return cached.data;
    throw e;
  }
}
