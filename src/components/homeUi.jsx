// The look every card on Home shares, whoever builds it.
import { CARD, CREAM, G, M, FB } from "../constants/theme";
import { homeCard, cardTitle, moreLine } from "./homeStyles";

export function HomeCard({ title, children, style, ...rest }) {
  return (
    <section style={{ ...homeCard, ...style }} {...rest}>
      {title && <h2 style={cardTitle}>{title}</h2>}
      {children}
    </section>
  );
}

/** A line you tap to open something in place: "16 players · see who's coming ›". */
export function OpenLine({ open = false, onClick, children, style }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} style={{ ...moreLine, ...style }}>
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{children}</span>
      <span aria-hidden="true" style={{ flexShrink: 0, transform: open ? "rotate(90deg)" : "none" }}>›</span>
    </button>
  );
}

/** Names as chips, "you" filled in. A name never breaks across lines; the row does. */
export function NameChips({ players, meId }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
      {players.map((p) => {
        const you = p.id === meId;
        return (
          <span key={p.id} style={{
            maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "6px 11px", borderRadius: "9px",
            fontFamily: FB, fontSize: "15px", fontWeight: 600, background: you ? G : "#eef0eb", color: you ? CARD : CREAM,
          }}>{p.name}</span>
        );
      })}
    </div>
  );
}

export const DayLabel = ({ children }) => (
  <div style={{ fontFamily: FB, fontSize: "13px", fontWeight: 700, color: M, whiteSpace: "nowrap", margin: "0 0 5px" }}>{children}</div>
);
