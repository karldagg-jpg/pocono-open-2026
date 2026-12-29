import { CARD, G, GOLD, FB } from "../constants/theme";

export const homeCard = { background: CARD, border: "1px solid #dfe5dd", borderRadius: "16px", padding: "14px 16px", marginBottom: "12px" };
export const cardTitle = { fontFamily: FB, fontSize: "13px", fontWeight: 700, color: GOLD, margin: "0 0 6px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
export const moreLine = {
  display: "flex", alignItems: "center", gap: "5px", width: "100%", minHeight: "44px", padding: 0, border: "none", background: "transparent",
  color: G, fontFamily: FB, fontSize: "15px", fontWeight: 600, textAlign: "left", whiteSpace: "nowrap", cursor: "pointer", touchAction: "manipulation",
};
