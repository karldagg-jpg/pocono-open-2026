// Shared styles and wording for the organizer screens and Home cards.
import { CREAM, G, R, FB } from "../constants/theme";

export function readOnlyReason({ canManage, archived }) {
  if (archived) return "This weekend is archived — nothing here can be changed. Unarchive it from the header first.";
  if (!canManage) return "Only an organizer can change this.";
  return null;
}

export const button = (kind = "primary", disabled = false) => ({
  padding: "10px 16px", borderRadius: "10px", fontFamily: FB, fontSize: "14px", fontWeight: 700,
  cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
  border: kind === "primary" ? "none" : `1px solid ${kind === "danger" ? R + "66" : "#c8d0c8"}`,
  background: kind === "primary" ? G : "#fff",
  color: kind === "primary" ? "#fff" : kind === "danger" ? R : CREAM,
});

export const input = {
  width: "100%", padding: "11px 12px", borderRadius: "10px", border: "1px solid #c8d0c8", background: "#fff",
  fontFamily: FB, fontSize: "16px", color: CREAM, boxSizing: "border-box",
};
