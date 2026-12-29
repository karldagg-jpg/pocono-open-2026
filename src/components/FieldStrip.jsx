import { useState } from "react";
import { G, M, CREAM, GOLD, GO, FB } from "../constants/theme";
import { fieldForRound, placeLabel, toParLabel, thruLabel, asItStands, asItStandsText } from "../lib/theField";

const HIDE_KEY = "pocono:fieldStrip";
const ME_KEY = "pocono:meId";

function readMe() {
  try { const v = localStorage.getItem(ME_KEY); return v ? Number(v) : null; } catch { return null; }
}

// Where everyone stands in this round, under your scores on course. Your row
// first, then the field best-first; swipe sideways for the rest. Below it, what
// you'd take if the round stopped now. Hideable, and it stays hidden.
// ask: whether to ask who you are here, when the screen isn't already asking.
export default function FieldStrip({ event, library, roundId, groupIds = [], meId: meIdProp = null, onPickMe = null, ask = true }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDE_KEY) === "0"; } catch { return false; } });
  const [pickedMe, setPickedMe] = useState(readMe);
  const players = event?.players || [];
  const meId = meIdProp ?? (players.some((p) => String(p.id) === String(pickedMe)) ? pickedMe : null);

  function toggle() {
    const next = !hidden;
    try { localStorage.setItem(HIDE_KEY, next ? "0" : "1"); } catch {}
    setHidden(next);
  }
  function pickMe(v) {
    if (onPickMe) { onPickMe(v); return; }
    const id = v ? Number(v) : null;
    try { id ? localStorage.setItem(ME_KEY, String(id)) : localStorage.removeItem(ME_KEY); } catch {}
    setPickedMe(id);
  }

  const field = fieldForRound(event, library, roundId, { meId, groupIds });
  if (!field.length) return null;

  const head = (
    <div style={{ display: "flex", alignItems: "baseline", gap: "8px", padding: "0 2px 6px", fontFamily: FB }}>
      <span style={{ fontSize: "11px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD }}>
        The field · Round {roundId}
      </span>
      {!hidden && <span style={{ fontSize: "12px", color: M, fontWeight: 600 }}>swipe →</span>}
      <button onClick={toggle} aria-expanded={!hidden}
        style={{ marginLeft: "auto", border: "none", background: "transparent", padding: "4px 0", color: G, fontFamily: FB, fontSize: "12px", fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}>
        {hidden ? "Show" : "Hide"}
      </button>
    </div>
  );
  if (hidden) return <section aria-label="The field" style={{ marginBottom: "14px" }}>{head}</section>;

  const standing = meId != null ? asItStandsText(asItStands(event, library, roundId, meId)) : null;

  const chip = (r) => {
    const lead = r.you || (meId == null && r.inGroup);
    return (
      <span key={r.player.id} className="field-chip" style={{
        flexShrink: 0, display: "inline-flex", alignItems: "baseline", gap: "5px",
        padding: "7px 11px", borderRadius: "999px", whiteSpace: "nowrap", fontFamily: FB, fontSize: "13px",
        border: `1px solid ${lead ? G : GOLD + "33"}`, background: r.you ? G : lead ? G + "14" : "#fff",
        color: r.you ? "#fff" : CREAM, opacity: r.started ? 1 : 0.55,
      }}>
        <b style={{ color: r.you ? "#d9f0e0" : GOLD }}>{placeLabel(r)}</b>
        <span style={{ fontWeight: 600 }}>{r.you ? "You" : r.player.name.split(" ")[0]}</span>
        {r.started && <b>{toParLabel(r.netToPar)}</b>}
        <span style={{ fontSize: "12px", color: r.you ? "#d9f0e0" : M }}>· {thruLabel(r)}</span>
      </span>
    );
  };

  return (
    <section aria-label="The field" style={{ marginBottom: "16px" }}>
      {head}
      <div style={{ display: "flex", gap: "6px", overflowX: "auto", scrollbarWidth: "none", paddingBottom: "2px", WebkitOverflowScrolling: "touch" }}>
        {field.map(chip)}
      </div>
      {standing && (
        <div role="status" style={{ marginTop: "8px", background: "#fff", border: `1px solid ${GO}33`, borderRadius: "10px", padding: "9px 12px", fontFamily: FB, fontSize: "14px", lineHeight: 1.4, color: CREAM }}>
          {standing}
          <div style={{ fontSize: "12px", color: M, marginTop: "2px" }}>Groups are on different holes, so it will move.</div>
        </div>
      )}
      {ask && meId == null && players.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px", fontFamily: FB }}>
          <label htmlFor="fs-me" style={{ fontSize: "13px", color: M, flex: 1 }}>Pick your name to see where you stand</label>
          <select id="fs-me" value="" onChange={(e) => pickMe(e.target.value)}
            style={{ padding: "7px 9px", borderRadius: "8px", border: "1px solid #c8d0c8", background: "#fff", fontFamily: FB, fontSize: "14px", color: CREAM }}>
            <option value="">Who are you?</option>
            {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
    </section>
  );
}
