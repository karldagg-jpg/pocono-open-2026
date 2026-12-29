import { useEffect, useRef, useState } from "react";
import { BG, CARD, CREAM, G, GO, M, FB, FD } from "../constants/theme";
import { cardWith, cardTotals, cardChanged, changedIds, blanks, nextHole, startHole } from "../lib/cardEntry";

// Type a paper card in: pick the player, tap the scores in order, check the
// totals against the paper, save. It has its own keys so the phone's keyboard
// never covers the card. Nothing is saved until Save.
//   onSave(edits) → true once it's saved; onClose() leaves
export default function CardEntry({ title, players, scores, par = [], meId = null, onSave, onClose }) {
  const [edits, setEdits] = useState({});
  const card = (id) => cardWith(scores[id], edits[id]);
  const [pid, setPid] = useState(() => (players.find((p) => String(p.id) === String(meId) && blanks(card(p.id)))
    || players.find((p) => blanks(card(p.id))) || players[0]).id);
  const [hole, setHole] = useState(() => startHole(card(pid)));
  const [high, setHigh] = useState(false);

  const player = players.find((p) => p.id === pid) || players[0];
  const now = card(player.id);
  const totals = cardTotals(now);
  const empty = blanks(now);
  const changed = changedIds(scores, edits);

  const put = (h, n) => setEdits((e) => ({ ...e, [player.id]: { ...e[player.id], [h]: n } }));
  function type(n) {
    if (hole == null) return;
    put(hole, n);
    setHole(nextHole(hole));
    setHigh(false);
  }
  function erase() {
    // Clears this hole, or steps back and clears the last one.
    const h = hole == null ? 17 : now[hole] ? hole : Math.max(0, hole - 1);
    put(h, 0); setHole(h); setHigh(false);
  }
  function choose(p) { setPid(p.id); setHole(startHole(card(p.id))); setHigh(false); }
  function close() {
    if (changed.length && !window.confirm("Leave without saving these scores?")) return;
    onClose();
  }

  // A computer's number keys work too.
  const keys = useRef(null);
  useEffect(() => {
    keys.current = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key)) type(Number(e.key));
      else if (e.key === "Backspace") erase();
      else if (e.key === "Escape") close();
      else return;
      e.preventDefault();
    };
  });
  useEffect(() => {
    const on = (e) => keys.current?.(e);
    globalThis.addEventListener("keydown", on);
    return () => globalThis.removeEventListener("keydown", on);
  }, []);

  const names = changed.map((id) => players.find((p) => String(p.id) === id)?.name).filter(Boolean);
  const nine = (from, label, sum) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(9, minmax(0, 1fr)) 40px", gap: "4px", marginTop: "10px" }}>
      {now.slice(from, from + 9).map((n, i) => {
        const h = from + i, on = h === hole;
        const edited = cardChanged(scores[player.id], { [h]: n });
        return (
          <button key={h} type="button" onClick={() => { setHole(h); setHigh(false); }} aria-pressed={on}
            aria-label={`Hole ${h + 1}, ${n || "blank"}`} style={{ ...bare, padding: 0 }}>
            <span style={{ display: "block", fontSize: "12px", fontWeight: 700, color: on ? G : M }}>{h + 1}</span>
            <span style={{
              display: "flex", alignItems: "center", justifyContent: "center", height: "42px", borderRadius: "8px", boxSizing: "border-box",
              background: on ? "#e8f4ed" : CARD, border: on ? `2px solid ${G}` : `1px solid ${edited ? GO : "#d0d8d0"}`,
              fontSize: "19px", fontWeight: 700, color: CREAM, fontVariantNumeric: "tabular-nums",
            }}>{n || ""}</span>
            <span style={{ display: "block", fontSize: "11px", color: M, marginTop: "2px" }}>{par[h] || ""}</span>
          </button>
        );
      })}
      <div style={{ textAlign: "center" }}>
        <span style={{ display: "block", fontSize: "12px", fontWeight: 700, color: M }}>{label}</span>
        <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "42px", fontSize: "19px", fontWeight: 800, color: CREAM, fontVariantNumeric: "tabular-nums" }}>{sum || "–"}</span>
        <span style={{ display: "block", fontSize: "11px", color: M, marginTop: "2px" }}>{par.slice(from, from + 9).reduce((t, n) => t + (Number(n) || 0), 0) || ""}</span>
      </div>
    </div>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="Enter a full card" style={{
      position: "fixed", inset: 0, zIndex: 120, background: BG, overflowY: "auto", fontFamily: FB, color: CREAM,
      padding: "calc(12px + env(safe-area-inset-top)) 14px calc(14px + env(safe-area-inset-bottom))",
    }}>
      <div style={{ maxWidth: "480px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontFamily: FD, fontSize: "26px", fontWeight: 700, lineHeight: 1.1, margin: 0 }}>Enter a full card</h1>
            <div style={{ fontSize: "13px", color: M, marginTop: "2px" }}>{title}</div>
          </div>
          <button type="button" onClick={close} style={{ ...bare, minHeight: "44px", padding: "0 6px", fontSize: "16px", fontWeight: 700, color: G }}>Close</button>
        </div>

        <div role="group" aria-label="Player" style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "12px" }}>
          {players.map((p) => {
            const on = p.id === player.id, c = card(p.id);
            return (
              <button key={p.id} type="button" onClick={() => choose(p)} aria-pressed={on} aria-label={p.name} style={{
                ...bare, minHeight: "42px", padding: "0 13px", borderRadius: "999px", whiteSpace: "nowrap", fontSize: "15px", fontWeight: 700,
                border: `1px solid ${on ? G : "#c8d0c8"}`, background: on ? G : CARD, color: on ? "#fff" : CREAM,
              }}>{p.name}{blanks(c) ? "" : ` · ${cardTotals(c).total}`}</button>
            );
          })}
        </div>

        {nine(0, "Out", totals.out)}
        {nine(9, "In", totals.in)}

        <div role="status" style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "12px 2px" }}>
          <span style={{ fontSize: "14px", color: M }}>{empty ? `${empty} hole${empty === 1 ? "" : "s"} blank` : "Check the totals against the card"}</span>
          <span style={{ fontSize: "20px", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>Total {totals.total || "–"}</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "7px" }}>
          {(high ? [10, 11, 12, 13, 14, 15] : [1, 2, 3, 4, 5, 6, 7, 8, 9]).map((n) => (
            <button key={n} type="button" onClick={() => type(n)} disabled={hole == null} aria-label={`Score ${n}`} style={{ ...key, opacity: hole == null ? 0.4 : 1 }}>{n}</button>
          ))}
          <button type="button" onClick={() => setHigh(!high)} disabled={hole == null} style={{ ...key, fontSize: "17px", opacity: hole == null ? 0.4 : 1 }}>{high ? "1–9" : "10+"}</button>
          <button type="button" onClick={erase} style={{ ...key, fontSize: "17px", gridColumn: "span 2" }}>Erase</button>
        </div>

        <button type="button" onClick={() => { if (onSave(edits)) onClose(); }} disabled={!changed.length} style={{
          ...bare, width: "100%", minHeight: "54px", marginTop: "12px", borderRadius: "12px", fontSize: "17px", fontWeight: 700,
          background: changed.length ? G : "#dfe5dd", color: changed.length ? "#fff" : M,
        }}>{!changed.length ? "Nothing to save yet" : names.length === 1 ? `Save ${names[0]}’s card` : `Save ${names.length} cards`}</button>
      </div>
    </div>
  );
}

const bare = { border: "none", background: "transparent", fontFamily: FB, color: CREAM, cursor: "pointer", touchAction: "manipulation" };
const key = { ...bare, minHeight: "50px", borderRadius: "10px", background: CARD, border: "1px solid #d0d8d0", fontSize: "22px", fontWeight: 700 };
