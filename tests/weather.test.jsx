// The forecast card, tested against a saved Open-Meteo answer — no network.
// tests/fixtures/open-meteo-sample.json is a real response for Southern Pines
// GC, fetched 2026-12-29 (16 days: Dec 29 – Jan 13).
import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import {
  COURSE_COORDS, coordsForCourse, addDays, roundDate, todayIso, forecastFrom, forecastState, formatDay,
  roundDays, forecastUrl, parseForecast, describeWeather, forecastLine, weatherRows, placesToFetch, coordKey, fetchForecast,
} from "../src/lib/weather.js";
import WeatherCard, { WeatherView } from "../src/components/WeatherCard.jsx";
import { buildWeekend, ROUND_COURSES } from "../scripts/create-pinehurst-2027.mjs";
import { ENTRIES } from "../scripts/add-pinehurst-courses.mjs";

const SAMPLE = JSON.parse(fs.readFileSync(path.join(process.cwd(), "tests/fixtures/open-meteo-sample.json"), "utf8"));
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const LIB = Object.fromEntries(ENTRIES.map((e) => [`c_ph27_${slug(e.course)}_${slug(e.tees)}`, e]));
const PINEHURST = { ...buildWeekend(archive.event), startDate: "2027-05-21" };
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

beforeEach(() => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});

describe("where the courses are", () => {
  it("knows all three Pinehurst courses, by the library's names", () => {
    for (const cid of Object.values(ROUND_COURSES)) {
      const c = coordsForCourse(LIB[cid]);
      expect(c, cid).toBeTruthy();
      // The Sandhills: all within ~30 miles of Southern Pines.
      expect(c.lat).toBeGreaterThan(35.1); expect(c.lat).toBeLessThan(35.5);
      expect(c.lon).toBeGreaterThan(-79.5); expect(c.lon).toBeLessThan(-79.1);
    }
    expect(coordsForCourse(LIB[ROUND_COURSES[3]]).place).toBe("Sanford, NC");
  });
  it("matches by name too, 'and' for '&', any capitals", () => {
    expect(coordsForCourse({ name: "MID PINES INN AND GOLF CLUB (Ross)" })).toBe(COURSE_COORDS["mid pines inn & golf club"]);
    expect(coordsForCourse({ name: "Buck Hill Golf Club" })).toBeNull();
    expect(coordsForCourse(null)).toBeNull();
    expect(coordsForCourse({ name: "x", lat: 1, lon: 2 })).toEqual({ lat: 1, lon: 2, place: null });
  });
});

describe("dates", () => {
  it("round n is startDate + n-1 days, across month ends", () => {
    expect(roundDate(PINEHURST, "1")).toBe("2027-05-21");
    expect(roundDate(PINEHURST, "3")).toBe("2027-05-23");
    expect(roundDate({ startDate: "2027-05-31" }, 2)).toBe("2027-06-01");
    expect(roundDate({ startDate: "2028-02-28" }, 2)).toBe("2028-02-29");
    expect(roundDate({}, 1)).toBeNull();
    expect(roundDate({ startDate: "2027-02-30" }, 1)).toBeNull();
    expect(roundDate({ startDate: "2027-05-21" }, "x")).toBeNull();
  });
  it("knows when a forecast exists", () => {
    expect(forecastFrom("2027-05-21")).toBe("2027-05-06");
    expect(forecastState("2027-05-21", "2027-05-05")).toBe("soon");
    expect(forecastState("2027-05-21", "2027-05-06")).toBe("ready");
    expect(forecastState("2027-05-21", "2027-05-21")).toBe("ready");
    expect(forecastState("2027-05-21", "2027-05-22")).toBe("past");
    expect(forecastState(null, "2027-05-22")).toBe("unknown");
  });
  it("formats days", () => {
    expect(formatDay("2027-05-21")).toBe("Fri May 21");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(todayIso(new Date(2027, 4, 6, 23, 30))).toBe("2027-05-06");
  });
});

describe("the Open-Meteo answer", () => {
  it("asks for °F, mph, Eastern time and 16 days", () => {
    const u = new URL(forecastUrl({ lat: 35.1593, lon: -79.3973 }));
    expect(u.origin + u.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(u.searchParams.get("temperature_unit")).toBe("fahrenheit");
    expect(u.searchParams.get("wind_speed_unit")).toBe("mph");
    expect(u.searchParams.get("timezone")).toBe("America/New_York");
    expect(u.searchParams.get("forecast_days")).toBe("16");
    expect(u.searchParams.get("daily")).toContain("precipitation_probability_max");
  });
  it("parses the saved sample", () => {
    const f = parseForecast(SAMPLE);
    expect(Object.keys(f)).toHaveLength(16);
    const first = f[SAMPLE.daily.time[0]];
    expect(first.high).toBe(Math.round(SAMPLE.daily.temperature_2m_max[0]));
    expect(first.low).toBe(Math.round(SAMPLE.daily.temperature_2m_min[0]));
    expect(first.rain).toBe(SAMPLE.daily.precipitation_probability_max[0]);
    expect(first.wind).toBe(Math.round(SAMPLE.daily.wind_speed_10m_max[0]));
    expect(first.summary).toBe(describeWeather(SAMPLE.daily.weather_code[0]));
    expect(first.summary).not.toBe("");
  });
  it("throws on an error answer or junk", () => {
    expect(() => parseForecast({ error: true, reason: "Parameter 'start_date' is out of allowed range" })).toThrow(/out of allowed range/);
    expect(() => parseForecast(null)).toThrow();
    expect(() => parseForecast({ daily: {} })).toThrow();
  });
  it("keeps gaps as gaps", () => {
    const f = parseForecast({ daily: { time: ["2027-05-21"], weather_code: [null], temperature_2m_max: [null], temperature_2m_min: [60], precipitation_probability_max: [null], wind_speed_10m_max: [4.6] } });
    expect(f["2027-05-21"]).toEqual({ high: null, low: 60, rain: null, wind: 5, code: null, summary: "" });
    expect(forecastLine(f["2027-05-21"])).toBe("wind 5 mph");
  });
  it("describes weather codes in words, no emoji", () => {
    expect(describeWeather(0)).toBe("Clear");
    expect(describeWeather(3)).toBe("Overcast");
    expect(describeWeather(63)).toBe("Rain");
    expect(describeWeather(95)).toBe("Thunderstorms");
    expect(describeWeather(12345)).toBe("");
    for (const code of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) {
      expect(describeWeather(code), String(code)).toMatch(/^[A-Za-z ]+$/);
    }
  });
  it("one line: high/low, rain, wind", () => {
    expect(forecastLine({ high: 72, low: 55, rain: 20, wind: 9 })).toBe("72° / 55° · 20% rain · wind 9 mph");
  });
});

describe("what the card shows", () => {
  const days = roundDays(PINEHURST, LIB);

  it("finds each round's date and course", () => {
    expect(days.map((d) => [d.roundId, d.date, d.courseName])).toEqual([
      ["1", "2027-05-21", "Southern Pines Golf Club"],
      ["2", "2027-05-22", "Mid Pines Inn & Golf Club"],
      ["3", "2027-05-23", "Tobacco Road Golf Club"],
    ]);
  });

  it("too far out: fetches nothing and shows nothing", () => {
    expect(placesToFetch(days, "2026-12-29")).toEqual([]);
    const rows = weatherRows(days, { today: "2026-12-29" });
    expect(rows.map((r) => r.kind)).toEqual(["soon", "soon", "soon"]);
    expect(renderToStaticMarkup(<WeatherView rows={rows} />)).toBe("");
  });

  it("inside the window: one fetch per course, then the forecast", () => {
    const today = "2027-05-20";
    const places = placesToFetch(days, today);
    expect(places).toHaveLength(3);
    // Re-date the sample onto the trip so it can stand in for each course.
    const parsed = parseForecast({ ...SAMPLE, daily: { ...SAMPLE.daily, time: SAMPLE.daily.time.map((_, i) => addDays("2027-05-20", i)) } });
    const forecasts = Object.fromEntries(places.map((p) => [p.key, parsed]));
    const rows = weatherRows(days, { today, forecasts });
    expect(rows.map((r) => r.kind)).toEqual(["ready", "ready", "ready"]);
    const t = text(<WeatherView rows={rows} />);
    expect(t).toContain("Fri May 21");
    expect(t).toContain("Tobacco Road Golf Club");
    expect(t).toContain(rows[0].line);
    expect(t).toMatch(/\d+° \/ \d+° · \d+% rain · wind \d+ mph/);
  });

  it("offline or failed: a quiet line, never an error", () => {
    const today = "2027-05-20";
    const failed = Object.fromEntries(placesToFetch(days, today).map((p) => [p.key, true]));
    expect(text(<WeatherView rows={weatherRows(days, { today, failed })} />)).toBe("Forecast Forecast unavailable right now.");
    // Some failed, some loading
    const one = { [placesToFetch(days, today)[0].key]: true };
    const t = text(<WeatherView rows={weatherRows(days, { today, failed: one })} />);
    expect(t).toContain("Forecast unavailable");
    expect(t).toContain("Getting the forecast");
  });

  it("partway in: only some rounds forecast yet", () => {
    const rows = weatherRows(days, { today: "2027-05-07" });
    expect(rows.map((r) => r.kind)).toEqual(["loading", "loading", "soon"]);
    expect(text(<WeatherView rows={rows} />)).toContain("Forecast from May 8");
  });

  it("renders nothing without a start date, or once the trip is over", () => {
    expect(renderToStaticMarkup(<WeatherView rows={weatherRows(roundDays({ ...PINEHURST, startDate: undefined }, LIB), { today: "2027-05-20" })} />)).toBe("");
    expect(renderToStaticMarkup(<WeatherView rows={weatherRows(days, { today: "2027-06-01" })} />)).toBe("");
  });

  it("a course with no coordinates, or a round with no course, says so quietly", () => {
    const ev = { startDate: "2027-05-21", rounds: { 1: { courseId: "1" }, 2: {} }, courses: archive.event.courses };
    const rows = weatherRows(roundDays(ev, {}), { today: "2027-05-20" });
    expect(rows.map((r) => r.kind)).toEqual(["noplace", "nocourse"]);
    // Nothing to forecast anywhere: no card. Beside a round that has one, it says so.
    expect(renderToStaticMarkup(<WeatherView rows={rows} />)).toBe("");
    const mixed = weatherRows([...roundDays(PINEHURST, LIB).slice(0, 1), ...roundDays(ev, {})], { today: "2027-05-20" });
    expect(text(<WeatherView rows={mixed} />)).toContain("No forecast for this course");
    // Far off, a round without a course is just far off.
    expect(weatherRows(roundDays(ev, {}), { today: "2026-12-29" }).map((r) => r.kind)).toEqual(["soon", "soon"]);
  });

  it("the full card renders on the server (no fetch) and on the 2026 weekend", () => {
    expect(renderToStaticMarkup(<WeatherCard event={PINEHURST} library={LIB} today="2026-12-29" />)).toBe("");
    expect(renderToStaticMarkup(<WeatherCard event={archive.event} library={archive.library} />)).toBe("");
    expect(renderToStaticMarkup(<WeatherCard event={{}} />)).toBe("");
    expect(text(<WeatherCard event={PINEHURST} library={LIB} today="2027-05-20" />)).toContain("Getting the forecast");
  });
});

describe("fetchForecast", () => {
  const coords = COURSE_COORDS["southern pines golf club"];
  const okFetch = (calls) => async (url) => { calls.push(url); return { json: async () => SAMPLE }; };

  it("fetches, parses, and keeps it for an hour", async () => {
    const calls = [];
    let t = 1_000_000;
    const a = await fetchForecast(coords, { fetchImpl: okFetch(calls), now: () => t });
    expect(Object.keys(a)).toHaveLength(16);
    t += 30 * 60 * 1000;
    await fetchForecast(coords, { fetchImpl: okFetch(calls), now: () => t });
    expect(calls).toHaveLength(1);
    t += 31 * 60 * 1000;
    await fetchForecast(coords, { fetchImpl: okFetch(calls), now: () => t });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toBe(forecastUrl(coords));
  });

  it("falls back to a stale copy when there's no signal, and throws with none", async () => {
    const down = async () => { throw new TypeError("Failed to fetch"); };
    await expect(fetchForecast(coords, { fetchImpl: down, now: () => 0 })).rejects.toThrow();
    await fetchForecast(coords, { fetchImpl: okFetch([]), now: () => 0 });
    const stale = await fetchForecast(coords, { fetchImpl: down, now: () => 10 * 3600 * 1000 });
    expect(Object.keys(stale)).toHaveLength(16);
  });

  it("an error answer is a failure, not a forecast", async () => {
    const bad = async () => ({ json: async () => ({ error: true, reason: "nope" }) });
    await expect(fetchForecast(coords, { fetchImpl: bad, now: () => 0 })).rejects.toThrow("nope");
    expect(coordKey(coords)).toBe("35.1593,-79.3973");
  });
});
