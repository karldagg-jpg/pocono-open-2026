import { CARD, CREAM, G, GOLD, M, FD, FB } from "../constants/theme";

// The pieces the money screens are built from: white cards, a green one for
// the headline number, and rows with the amount on the right.
const LINE = "1px solid #e8ece6";
const EDGE = "1px solid #d8ddd8";
const num = { fontVariantNumeric: "tabular-nums lining-nums" };

export function Card({ title, children }) {
  return (
    <section style={{ background: CARD, border: EDGE, borderRadius: "14px", padding: "13px 14px", marginBottom: "12px" }}>
      {title && <h2 style={{ margin: "0 0 4px", fontFamily: FB, fontSize: "13px", fontWeight: 700, color: GOLD }}>{title}</h2>}
      {children}
    </section>
  );
}

export function Hero({ title, amount, children }) {
  return (
    <section style={{ background: "#17512f", color: "#fff", borderRadius: "14px", padding: "15px 16px", marginBottom: "12px" }}>
      {title && <h2 style={{ margin: 0, fontFamily: FB, fontSize: "13px", fontWeight: 700, color: "#e8cf86" }}>{title}</h2>}
      <div style={{ fontFamily: FD, fontSize: "44px", fontWeight: 700, lineHeight: 1.15, ...num }}>{amount}</div>
      {children && <div style={{ fontSize: "14px", color: "#d5e5da", lineHeight: 1.4 }}>{children}</div>}
    </section>
  );
}

export function Row({ name, sub, value, you = false, first = false, plain = false }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "9px 0", borderTop: first ? "none" : LINE }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: "15px", fontWeight: 600, color: you ? G : CREAM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
        {sub && <div style={{ fontSize: "13px", color: M, lineHeight: 1.4, ...num }}>{sub}</div>}
      </div>
      {value != null && <div style={{ fontSize: "15px", fontWeight: plain ? 500 : 700, color: plain ? M : CREAM, whiteSpace: "nowrap", ...num }}>{value}</div>}
    </div>
  );
}

/** A text button that opens or closes what's under it. */
export function More({ open, onClick, children, line = true }) {
  return (
    <button onClick={onClick} aria-expanded={open}
      style={{ display: "block", width: "100%", minHeight: "44px", textAlign: "left", border: "none", borderTop: line ? LINE : "none", background: "transparent", padding: "10px 0 6px", color: G, fontFamily: FB, fontSize: "14px", fontWeight: 600, cursor: "pointer" }}>
      {children} <span aria-hidden>{open ? "⌃" : "›"}</span>
    </button>
  );
}

export function Fine({ children }) {
  return <p style={{ margin: "6px 0 0", fontSize: "13px", color: M, lineHeight: 1.5 }}>{children}</p>;
}
