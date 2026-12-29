import { useState } from "react";
import { G, M, R, FB } from "../constants/theme";
import { submitRequest, withdrawFields, requestFor, indexWindow, showIndex } from "../lib/indexRequests";
import { applyFields } from "../lib/fieldPatch";
import { OpenLine } from "./homeUi";
import { button, input } from "./organizerStyles";

// A player sends in their new index; an organizer approves it. One line at the
// foot of "Your strokes" on Home, before the trip: tap it and the form opens
// underneath. Home already knows who's holding the phone, so it never asks.
// Renders nothing once rounds have locked their indexes, on an archived
// weekend, or for someone who isn't in the field.
export default function MyIndexCard({ event, playerId = null, saveEvent, archived = false, startOpen = false }) {
  const [open, setOpen] = useState(startOpen);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const player = (event?.players || []).find((p) => playerId != null && String(p.id) === String(playerId)) || null;

  if (archived || !player || !indexWindow(event).playersCanAsk) return null;
  const waiting = requestFor(event, player.id);

  async function send() {
    setError("");
    const r = submitRequest(event, String(player.id), value);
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
    <div style={{ borderTop: "1px solid #e8ece6", fontFamily: FB }}>
      <OpenLine open={open} onClick={() => setOpen((o) => !o)}>
        Your index: {showIndex(player.hcpIndex)} · {waiting ? `${showIndex(waiting.value)} waiting for approval` : "Update"}
      </OpenLine>
      {open && (
        <div style={{ padding: "2px 0 6px" }}>
          {waiting ? (
            <div role="status" style={{ fontSize: "14px", color: M, lineHeight: 1.5 }}>
              {sent ? "Sent. " : ""}Waiting for an organizer to approve <strong style={{ color: G }}>{showIndex(waiting.value)}</strong>.{" "}
              <button onClick={withdraw} style={{ border: "none", background: "none", color: M, textDecoration: "underline", padding: "6px 0", fontFamily: FB, fontSize: "14px", cursor: "pointer" }}>Take it back</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: "8px" }}>
              <input aria-label="Your new index" inputMode="decimal" placeholder="New index, e.g. 9.8" value={value}
                onChange={(e) => { setValue(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && send()}
                style={{ ...input, flex: 1, minWidth: 0 }} />
              <button onClick={send} disabled={!value.trim()} style={button("primary", !value.trim())}>Send</button>
            </div>
          )}
          {error && <div role="alert" style={{ color: R, fontSize: "13px", marginTop: "8px" }}>{error}</div>}
          <div style={{ fontSize: "13px", color: M, marginTop: "8px", lineHeight: 1.45 }}>Send it in before the first round. Indexes lock when a round starts.</div>
        </div>
      )}
    </div>
  );
}
