import { useState } from "react";
import { M, R, FB } from "../constants/theme";
import { tripInfoFields, startDateFields, cleanTripInfo, TRIP_INFO_MAX } from "../lib/tripInfo";
import { roundDate, formatDay } from "../lib/weather";
import { applyFields } from "../lib/fieldPatch";
import TripInfoCard from "./TripInfoCard";
import { Screen, Card, Note } from "./organizerUi";
import { readOnlyReason, button, input } from "./organizerStyles";

const PLACEHOLDER = `Lodging: Pine Needles Lodge, 1005 Midland Rd, Southern Pines, NC 28387
Check-in 4pm Thursday

Fri: Southern Pines GC, first tee 9:10
Sat: Mid Pines, first tee 8:30
Sun: Tobacco Road, first tee 10:00

Dinner Saturday 7pm — https://example.com/menu`;

// The organizer types the trip notes once; everyone sees them on Home.
export default function TripInfoScreen({ event, saveEvent, canManage = false, archived = false }) {
  const saved = typeof event?.tripInfo === "string" ? event.tripInfo : "";
  const [draft, setDraft] = useState(saved);
  const [date, setDate] = useState(event?.startDate || "");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const locked = readOnlyReason({ canManage, archived });
  const dirty = cleanTripInfo(draft) !== cleanTripInfo(saved) || (date || "") !== (event?.startDate || "");
  const rounds = Object.keys(event?.rounds || {}).sort((a, b) => Number(a) - Number(b));

  async function save() {
    setMsg(""); setError("");
    const dateFields = startDateFields(date);
    if (!dateFields) { setError("That date isn't a real date."); return; }
    const fields = { ...tripInfoFields(draft) };
    if ((date || null) !== (event?.startDate || null)) Object.assign(fields, dateFields);
    try {
      await saveEvent(applyFields(event, fields), fields);
      setDraft(fields.tripInfo);
      setMsg("Saved — everyone sees it on Home.");
    } catch {
      setError("Couldn't save. Check your signal and try again.");
    }
  }

  return (
    <Screen title="Trip info" sub="Lodging, tee times, addresses, dinner — type it once and it shows on everyone's Home screen. Links become tappable, and addresses get a Map link.">
      {locked && <Note>{locked}</Note>}

      <Card title="Notes for everyone">
        <textarea
          aria-label="Trip info"
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setMsg(""); }}
          readOnly={!!locked}
          maxLength={TRIP_INFO_MAX}
          rows={12}
          placeholder={PLACEHOLDER}
          style={{ ...input, fontSize: "15px", lineHeight: 1.5, resize: "vertical", minHeight: "220px", background: locked ? "#f6f7f5" : "#fff" }}
        />
        <div style={{ fontSize: "11px", color: M, marginTop: "4px", textAlign: "right" }}>{draft.length} / {TRIP_INFO_MAX}</div>
      </Card>

      <Card title="First round">
        <label htmlFor="trip-start" style={{ display: "block", fontSize: "13px", color: M, marginBottom: "6px" }}>
          The day of round 1 — each later round is the next day. Used for the weather forecast.
        </label>
        <input id="trip-start" type="date" value={date} readOnly={!!locked} disabled={!!locked}
          onChange={(e) => { setDate(e.target.value); setMsg(""); }} style={{ ...input, maxWidth: "220px" }} />
        {date && rounds.length > 0 && (
          <div style={{ fontSize: "13px", color: M, marginTop: "8px", lineHeight: 1.5 }}>
            {rounds.map((r) => `Round ${r}: ${formatDay(roundDate({ startDate: date }, r))}`).join(" · ")}
          </div>
        )}
      </Card>

      {!locked && (
        <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "18px" }}>
          <button onClick={save} disabled={!dirty} style={button("primary", !dirty)}>Save</button>
          {msg && <span role="status" style={{ fontSize: "13px", color: M, fontFamily: FB }}>{msg}</span>}
          {error && <span role="alert" style={{ fontSize: "13px", color: R, fontFamily: FB }}>{error}</span>}
        </div>
      )}

      {cleanTripInfo(draft) && (
        <>
          <div style={{ fontSize: "11px", color: M, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, margin: "4px 0 8px" }}>How it looks on Home</div>
          <TripInfoCard event={{ tripInfo: draft }} />
        </>
      )}
    </Screen>
  );
}
