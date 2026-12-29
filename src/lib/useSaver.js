import { useCallback, useEffect, useRef, useState } from "react";
import { applyFields } from "./fieldPatch";
import { snapshotFields, undoFields, sameValue } from "./undo";

/**
 * Save each change as it's made, with Undo.
 *   save(fields | (event) => fields, label) → true if there was anything to save
 *   undo() takes back the last one, then the one before it
 *   last: { label } while there's something to undo; message: what just happened
 */
export function useSaver(event, saveEvent, { locked = false } = {}) {
  // Two changes can land before the screen redraws; each builds on the last.
  const latest = useRef(event);
  useEffect(() => { latest.current = event; }, [event]);
  const [history, setHistory] = useState([]);
  const [message, setMessage] = useState("");

  const write = useCallback(async (fields) => {
    const next = applyFields(latest.current, fields);
    latest.current = next;
    try { await saveEvent(next, fields); }
    catch { setMessage("Couldn't save. Check your signal and try again."); }
  }, [saveEvent]);

  const save = useCallback((what, label = "Saved") => {
    if (locked) return false;
    const now = latest.current;
    const fields = typeof what === "function" ? what(now) : what;
    if (!fields || !Object.keys(fields).length) return false;
    const before = snapshotFields(now, fields);
    if (Object.keys(fields).every((p) => sameValue(before[p], fields[p]))) return false;
    setMessage("");
    setHistory((h) => [...h.slice(-19), { label, before, wrote: fields }]);
    write(fields);
    return true;
  }, [locked, write]);

  const last = history[history.length - 1] || null;
  const undo = useCallback(() => {
    if (locked || !last) return;
    const fields = undoFields(latest.current, last);
    setHistory((h) => h.slice(0, -1));
    if (!fields) { setMessage("That's been changed on another phone since, so it was left alone."); return; }
    setMessage(`Undone: ${last.label}`);
    write(fields);
  }, [locked, last, write]);

  const clear = useCallback(() => { setHistory([]); setMessage(""); }, []);
  return { save, undo, last, message, clear, locked };
}
