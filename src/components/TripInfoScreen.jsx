import { M } from "../constants/theme";
import { tripInfoFields, startDateFields, cleanTripInfo, TRIP_INFO_MAX } from "../lib/tripInfo";
import { roundDate, formatDay } from "../lib/weather";
import { pendingRequests } from "../lib/indexRequests";
import { useSaver } from "../lib/useSaver";
import { useDraft } from "../lib/useDraft";
import TripInfoCard from "./TripInfoCard";
import { Screen, Card, Note } from "./organizerUi";
import { SaveField, SetupCard, Row, UndoBar } from "./setupUi";
import { readOnlyReason, input } from "./organizerStyles";

const PLACEHOLDER = `Lodging: Pine Needles Lodge, 1005 Midland Rd, Southern Pines, NC 28387
Check-in 4pm Thursday

Fri: Southern Pines GC, first tee 9:10
Sat: Mid Pines, first tee 8:30
Sun: Tobacco Road, first tee 10:00

Dinner Saturday 7pm — https://example.com/menu`;

// The organizer types the trip notes once; everyone sees them on Home.
export default function TripInfoScreen({ event, saveEvent, canManage = false, archived = false, onGo = null }) {
  const saved = typeof event?.tripInfo === "string" ? event.tripInfo : "";
  const locked = readOnlyReason({ canManage, archived });
  const saver = useSaver(event, saveEvent, { locked: !!locked });
  const notes = useDraft({
    value: saved, parse: (t) => ({ ok: true, value: cleanTripInfo(t) }),
    onSave: (t) => saver.save(tripInfoFields(t), "Trip info saved. Everyone sees it on Home"),
  });
  const waiting = pendingRequests(event).length;
  const date = event?.startDate || "";
  const rounds = Object.keys(event?.rounds || {}).sort((a, b) => Number(a) - Number(b));

  return (
    <Screen title="Trip info" sub="Lodging, tee times, addresses, dinner — type it once and it shows on everyone's Home screen. Links become tappable, and addresses get a Map link.">
      {locked && <Note>{locked}</Note>}

      <Card title="Notes for everyone">
        <textarea
          aria-label="Trip info"
          {...notes.bind}
          readOnly={!!locked}
          maxLength={TRIP_INFO_MAX}
          rows={12}
          placeholder={PLACEHOLDER}
          style={{ ...input, fontSize: "15px", lineHeight: 1.5, resize: "vertical", minHeight: "220px", background: locked ? "#f6f7f5" : "#fff" }}
        />
        <div style={{ fontSize: "11px", color: M, marginTop: "4px", textAlign: "right" }}>{locked ? "" : "Saves when you tap away · "}{notes.shown.length} / {TRIP_INFO_MAX}</div>
      </Card>

      <Card title="First round">
        <label htmlFor="trip-start" style={{ display: "block", fontSize: "13px", color: M, marginBottom: "6px" }}>
          The day of round 1 — each later round is the next day. Used for the weather forecast.
        </label>
        <SaveField id="trip-start" type="date" label="First round" value={event?.startDate || null} disabled={!!locked}
          parse={(v) => { const f = startDateFields(v); return f ? { ok: true, value: f.startDate } : { ok: false, error: "That isn't a real date." }; }}
          onSave={(v) => saver.save({ startDate: v }, v ? `Round 1 is ${formatDay(v)}` : "First round date cleared")} style={{ maxWidth: "220px" }} />
        {date && rounds.length > 0 && (
          <div style={{ fontSize: "13px", color: M, marginTop: "8px", lineHeight: 1.5 }}>
            {rounds.map((r) => `Round ${r}: ${formatDay(roundDate({ startDate: date }, r))}`).join(" · ")}
          </div>
        )}
      </Card>

      {onGo && (
        <SetupCard style={{ margin: "0 0 14px", padding: "3px 16px" }}>
          <Row first label="Index updates" sub={waiting ? `${waiting} waiting for you` : "None waiting"} right="›" onClick={() => onGo("indexreq")} />
        </SetupCard>
      )}

      {cleanTripInfo(notes.shown) && (
        <>
          <div style={{ fontSize: "11px", color: M, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, margin: "4px 0 8px" }}>How it looks on Home</div>
          <TripInfoCard event={{ tripInfo: notes.shown }} />
        </>
      )}
      <UndoBar saver={saver} />
    </Screen>
  );
}
