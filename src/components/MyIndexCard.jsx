import { useState } from "react";
import { CREAM, G, M, R, FB } from "../constants/theme";
import { submitRequest, withdrawFields, requestFor, indexWindow, showIndex } from "../lib/indexRequests";
import { applyFields } from "../lib/fieldPatch";
import { Card } from "./organizerUi";
import { button, input } from "./organizerStyles";

// A player sends in their new index; an organizer approves it. Shown on Home
// before the trip. Renders nothing once rounds have locked their indexes, on
// an archived weekend, or when there's nobody to pick.
export default function MyIndexCard({ event, playerId = null, saveEvent, archived = false }) {
  const [picked, setPicked] = useState(playerId == null ? "" : String(playerId));
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const players = event?.players || [];
  const who = playerId != null ? String(playerId) : picked;
  const player = players.find((p) => String(p.id) === who) || null;

  if (archived || !players.length || !indexWindow(event).playersCanAsk) return null;
  if (playerId != null && !player) return null;
  const waiting = player ? requestFor(event, player.id) : null;

  async function send() {
    setError("");
    const r = submitRequest(event, who, value);
    if (r.error) { setError(r.error); return; }
    try {
      await saveEvent(applyFields(event, r.fields), r.fields);
      setValue("");
      setSent(true);
    } catch {
      setError("Couldn't send. Check your signal and try again.");
    }
  }

  async function withdraw() {
    const f = withdrawFields(player.id);
    try { await saveEvent(applyFields(event, f), f); setSent(false); } catch { setError("Couldn't save. Try again."); }
  }

  return (
    <Card title="Your handicap index">
      {playerId == null && (
        <select aria-label="Who are you?" value={picked} onChange={(e) => { setPicked(e.target.value); setError(""); setSent(false); }}
          style={{ ...input, marginBottom: "10px" }}>
          <option value="">Who are you?</option>
          {players.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
        </select>
      )}

      {player && (
        <>
          <div style={{ fontSize: "14px", color: CREAM, marginBottom: "10px", fontFamily: FB }}>
            {player.name}, the weekend has you at <strong>{showIndex(player.hcpIndex)}</strong>.
          </div>
          {waiting ? (
            <div role="status" style={{ fontSize: "13.5px", color: M, lineHeight: 1.5 }}>
              {sent ? "Sent. " : ""}Waiting for an organizer to approve <strong style={{ color: G }}>{showIndex(waiting.value)}</strong>.{" "}
              <button onClick={withdraw} style={{ border: "none", background: "none", color: M, textDecoration: "underline", padding: 0, fontFamily: FB, fontSize: "13px", cursor: "pointer" }}>Take it back</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: "8px" }}>
              <input aria-label="Your new index" inputMode="decimal" placeholder="New index, e.g. 9.8" value={value}
                onChange={(e) => { setValue(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && send()}
                style={{ ...input, flex: 1 }} />
              <button onClick={send} disabled={!value.trim()} style={button("primary", !value.trim())}>Send</button>
            </div>
          )}
          {error && <div role="alert" style={{ color: R, fontSize: "13px", marginTop: "8px" }}>{error}</div>}
          <div style={{ fontSize: "11.5px", color: M, marginTop: "8px" }}>Changed since you signed up? Send it in before the first round — indexes lock when a round starts.</div>
        </>
      )}
    </Card>
  );
}
