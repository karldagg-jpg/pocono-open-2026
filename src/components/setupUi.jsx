// Shared pieces for the Setup screens: one page shell, one card, one row, and
// fields that save when you've finished with them.
import { useEffect, useRef } from "react";
import { CARD, CREAM, G, GOLD, M, R, FB, FD } from "../constants/theme";
import { useDraft } from "../lib/useDraft";
import { input as field } from "./organizerStyles";

const LINE = "1px solid #e3e8e1";
const oneLine = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

/** A Setup screen. `saver` (from useSaver) puts the Undo bar along the bottom. */
export function SetupPage({ title, sub, saver, children }) {
  return (
    <div style={{ maxWidth: "600px", margin: "0 auto", padding: "14px 14px 84px", fontFamily: FB }}>
      <h1 style={{ fontFamily: FD, fontSize: "30px", fontWeight: 700, lineHeight: 1.15, color: CREAM, margin: 0 }}>{title}</h1>
      {sub && <div style={{ color: M, fontSize: "14px", lineHeight: 1.45, marginTop: "2px" }}>{sub}</div>}
      {children}
      {saver && <UndoBar saver={saver} />}
    </div>
  );
}

/** Everything inside can be read but not used while `off`. Leave links outside it. */
export function Locked({ off, children }) {
  return <fieldset disabled={!!off} style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>{children}</fieldset>;
}

export function SetupCard({ title, right, children, style }) {
  return (
    <section style={{ background: CARD, border: "1px solid #dfe5dd", borderRadius: "14px", padding: "11px 14px", marginTop: "12px", overflow: "hidden", ...style }}>
      {title && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
          <h2 style={{ fontSize: "13px", fontWeight: 700, color: GOLD, margin: "0 0 2px", fontFamily: FB }}>{title}</h2>
          {right && <span style={{ fontSize: "12.5px", color: M, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{right}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

const rowStyle = { display: "flex", alignItems: "center", gap: "12px", width: "100%", minHeight: "48px", padding: "7px 0", boxSizing: "border-box", textAlign: "left", fontFamily: FB };

/** A name, a line under it, and something on the right. The whole row is the button when it has an onClick. */
export function Row({ label, sub, right, action, onClick, first = false, tone = CREAM, ...rest }) {
  const body = (
    <>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: "16px", fontWeight: 600, color: tone, ...oneLine }}>{label}</span>
        {sub && <span style={{ display: "block", fontSize: "13px", color: M, lineHeight: 1.4 }}>{sub}</span>}
      </span>
      {right != null && <span style={{ fontSize: "16px", fontWeight: 700, color: CREAM, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{right}</span>}
      {action && <span style={{ fontSize: "15px", fontWeight: 700, color: G, whiteSpace: "nowrap" }}>{action}</span>}
    </>
  );
  const style = { ...rowStyle, borderTop: first ? "none" : LINE };
  if (!onClick) return <div style={style} {...rest}>{body}</div>;
  return (
    <button type="button" onClick={onClick} {...rest}
      style={{ ...style, borderLeft: "none", borderRight: "none", borderBottom: "none", background: "transparent", cursor: "pointer", color: CREAM }}>
      {body}
    </button>
  );
}

/** A section folded shut until it's wanted. */
export function Fold({ title, sub, open = false, children }) {
  // Opened from a link straight to this section: bring it into view.
  const ref = useRef(null);
  useEffect(() => { if (open) ref.current?.scrollIntoView?.({ block: "center" }); }, [open]);
  return (
    <details ref={ref} open={open} style={{ background: CARD, border: "1px solid #dfe5dd", borderRadius: "14px", marginTop: "12px", overflow: "hidden" }}>
      <summary style={{ padding: "13px 14px", cursor: "pointer", minHeight: "22px" }}>
        <span style={{ fontSize: "16px", fontWeight: 600, color: CREAM }}>{title}</span>
        {sub && <span style={{ fontSize: "13px", color: M }}> · {sub}</span>}
      </summary>
      <div style={{ padding: "0 14px 12px" }}>{children}</div>
    </details>
  );
}

/** An on/off switch with its label. */
export function Toggle({ on, onChange, label, sub, first = false }) {
  return (
    <label style={{ ...rowStyle, borderTop: first ? "none" : LINE, cursor: "pointer" }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: "15px", color: CREAM, fontWeight: 500, ...oneLine }}>{label}</span>
        {sub && <span style={{ display: "block", fontSize: "13px", color: M, lineHeight: 1.4 }}>{sub}</span>}
      </span>
      <input type="checkbox" checked={!!on} onChange={onChange} style={{ width: "22px", height: "22px", accentColor: G, flexShrink: 0 }} />
    </label>
  );
}

export function FieldError({ children }) {
  return children ? <div role="alert" style={{ fontSize: "13px", color: R, marginTop: "4px" }}>{children}</div> : null;
}

/** A text box that saves when you leave it. */
export function SaveField({ value, format, parse, onSave, label, style, as: As = "input", ...rest }) {
  const d = useDraft({ value, format, parse, onSave });
  return (
    <div>
      <As aria-label={label} aria-invalid={d.error ? true : undefined} {...rest} {...d.bind} style={{ ...field, ...style }} />
      <FieldError>{d.error}</FieldError>
    </div>
  );
}

/** Saved · what changed, with Undo beside it. Sits just above the bottom bar. */
export function UndoBar({ saver }) {
  const { last, message, undo, clear } = saver;
  if (!last && !message) return null;
  return (
    <div role="status" style={{ position: "fixed", left: 0, right: 0, bottom: "calc(66px + env(safe-area-inset-bottom))", zIndex: 105, pointerEvents: "none", padding: "0 12px" }}>
      <div style={{ maxWidth: "576px", margin: "0 auto", display: "flex", alignItems: "center", gap: "6px", background: "#1f2b22", color: "#fff", borderRadius: "12px", padding: "3px 4px 3px 14px", pointerEvents: "auto", boxShadow: "0 4px 16px rgba(0,0,0,.22)" }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: "14px", lineHeight: 1.35, padding: "8px 0" }}>{message || last.label}</span>
        {last && <button type="button" onClick={undo} style={{ ...barBtn, color: "#9fe0b8", fontWeight: 700, fontSize: "15px" }}>Undo</button>}
        <button type="button" onClick={clear} aria-label="Hide" style={{ ...barBtn, color: "#cbd6cd", fontSize: "18px", padding: "0 12px" }}>×</button>
      </div>
    </div>
  );
}
const barBtn = { border: "none", background: "transparent", minHeight: "44px", padding: "0 10px", cursor: "pointer", fontFamily: FB };
