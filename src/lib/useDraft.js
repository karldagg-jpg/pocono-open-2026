import { useEffect, useRef, useState } from "react";
import { sameValue } from "./undo";

/**
 * A field that saves when you've finished with it — on leaving it or pressing
 * Enter, never on each keystroke. Anything typed and not yet saved also goes
 * when the screen closes or the app is put away, because a phone doesn't always
 * say the field was left.
 *
 *   parse(text) → { ok, value } or { ok: false, error }
 */
export function useDraft({ value, format = (v) => (v == null ? "" : String(v)), parse, onSave, delay = 800 }) {
  const [draft, setDraft] = useState(null);     // null = nothing typed
  const [error, setError] = useState("");
  const typed = useRef(null);
  const timer = useRef(null);
  const commitRef = useRef(() => {});

  function put(text) { typed.current = text; setDraft(text); setError(""); }
  function commit() {
    clearTimeout(timer.current);
    if (typed.current === null) return;
    const r = parse(typed.current);
    if (!r.ok) { setError(r.error || "That doesn't look right."); return; }
    typed.current = null;
    setDraft(null);
    setError("");
    if (!sameValue(r.value, value)) onSave(r.value);
  }
  function cancel() { clearTimeout(timer.current); typed.current = null; setDraft(null); setError(""); }
  /** For a + or − button: shows at once, saves when the tapping stops. */
  function putSoon(text) {
    put(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => commitRef.current(), delay);
  }

  useEffect(() => { commitRef.current = commit; });
  useEffect(() => {
    const away = () => { if (document.visibilityState === "hidden") commitRef.current(); };
    document.addEventListener("visibilitychange", away);
    return () => { document.removeEventListener("visibilitychange", away); commitRef.current(); };
  }, []);

  return {
    shown: draft ?? format(value), error, dirty: draft !== null, put, putSoon, commit, cancel,
    /** Spread onto an input or textarea. */
    bind: {
      value: draft ?? format(value),
      onChange: (e) => put(e.target.value),
      onBlur: commit,
      onKeyDown: (e) => {
        if (e.key === "Enter" && e.currentTarget.tagName !== "TEXTAREA") e.currentTarget.blur();
        if (e.key === "Escape") { cancel(); e.currentTarget.blur(); }
      },
    },
  };
}
