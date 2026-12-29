// Small shared pieces for the organizer screens and Home cards.
import { CARD, CREAM, G, GO, M, R, FD } from "../constants/theme";

export function Screen({ title, sub, children }) {
  return (
    <div style={{ maxWidth: "600px", margin: "0 auto", padding: "22px 14px 40px" }}>
      <div style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM, marginBottom: "4px" }}>{title}</div>
      {sub && <div style={{ color: M, fontSize: "14px", marginBottom: "18px", lineHeight: 1.45 }}>{sub}</div>}
      {children}
    </div>
  );
}

export function Card({ title, children, style }) {
  return (
    <div style={{ background: CARD, border: "1px solid #d8ddd8", borderRadius: "14px", padding: "14px 16px", marginBottom: "14px", ...style }}>
      {title && (
        <div style={{ fontSize: "11px", color: M, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, marginBottom: "10px" }}>{title}</div>
      )}
      {children}
    </div>
  );
}

/** Why this screen can't be changed right now. */
export function Note({ tone = "gold", children }) {
  const c = tone === "red" ? R : tone === "green" ? G : GO;
  return (
    <div role="status" style={{ background: c + "12", border: `1px solid ${c}44`, borderRadius: "12px", padding: "10px 13px", marginBottom: "14px", fontSize: "13.5px", color: CREAM, lineHeight: 1.45 }}>
      {children}
    </div>
  );
}
