import { useEffect, useMemo, useState } from "react";
import { CREAM, M, FB } from "../constants/theme";
import { roundDays, weatherRows, placesToFetch, fetchForecast, todayIso } from "../lib/weather";
import { HomeCard } from "./homeUi";

// The forecast for each round, at that round's course. Quiet when there's
// nothing to say: no start date, every round more than 16 days away, no course
// it can look up, or the trip is over, and it renders nothing. No signal, and
// it says so in one line. It never throws.
export default function WeatherCard({ event, library = {}, fetchImpl, today: todayProp }) {
  const today = todayProp || todayIso();
  const days = useMemo(() => roundDays(event, library), [event, library]);
  const places = useMemo(() => placesToFetch(days, today), [days, today]);
  const placeKeys = places.map((p) => p.key).join("|");
  const [forecasts, setForecasts] = useState({});
  const [failed, setFailed] = useState({});

  useEffect(() => {
    let live = true;
    for (const { key, coords } of places) {
      fetchForecast(coords, fetchImpl ? { fetchImpl } : undefined)
        .then((data) => { if (live) setForecasts((f) => ({ ...f, [key]: data })); })
        .catch(() => { if (live) setFailed((f) => ({ ...f, [key]: true })); });
    }
    return () => { live = false; };
    // placeKeys stands for places: refetch only when the places change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeKeys]);

  return <WeatherView rows={weatherRows(days, { today, forecasts, failed })} />;
}

/** The card itself, from rows already worked out — what the tests render. */
export function WeatherView({ rows }) {
  const shown = (rows || []).filter((r) => r.kind !== "past");
  // Only once some round can actually have a forecast.
  if (!shown.some((r) => ["ready", "loading", "failed"].includes(r.kind))) return null;
  const allFailed = shown.every((r) => r.kind === "failed");

  return (
    <HomeCard title="Forecast">
      {allFailed ? (
        <Quiet>Forecast unavailable right now.</Quiet>
      ) : (
        <div style={{ display: "grid", gap: "10px" }}>
          {shown.map((r) => (
            <div key={r.roundId} style={{ display: "flex", gap: "12px", alignItems: "baseline", fontFamily: FB }}>
              <div style={{ width: "80px", flexShrink: 0 }}>
                <div style={{ fontSize: "13.5px", fontWeight: 700, color: CREAM }}>{r.day}</div>
                <div style={{ fontSize: "11.5px", color: M }}>Round {r.roundId}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {r.courseName && <div style={{ fontSize: "12px", color: M, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.courseName}</div>}
                <RowBody r={r} />
              </div>
            </div>
          ))}
        </div>
      )}
    </HomeCard>
  );
}

function RowBody({ r }) {
  switch (r.kind) {
    case "ready":
      return (
        <div style={{ fontSize: "13.5px", color: CREAM }}>
          {r.forecast.summary && <strong style={{ display: "block" }}>{r.forecast.summary}</strong>}
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{r.line}</span>
        </div>
      );
    case "soon": return <Quiet>Forecast from {r.fromLabel}</Quiet>;
    case "loading": return <Quiet>Getting the forecast…</Quiet>;
    case "nocourse": return <Quiet>No course set yet</Quiet>;
    case "noplace": return <Quiet>No forecast for this course</Quiet>;
    default: return <Quiet>Forecast unavailable</Quiet>;
  }
}

function Quiet({ children }) {
  return <div style={{ fontSize: "13px", color: M }}>{children}</div>;
}
