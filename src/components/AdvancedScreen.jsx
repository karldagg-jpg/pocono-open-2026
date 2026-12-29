import { useState } from "react";
import { CREAM, M } from "../constants/theme";
import { buildTestEvent } from "../lib/testData";
import { resetEvent } from "../firebase/client";
import { nameTyped, clearedEvent, isBackup, backupName } from "../lib/backup";
import { SetupPage, SetupCard, Locked, Row, FieldError } from "./setupUi";
import { button, input as field } from "./organizerStyles";

function exportBackup(event) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(event, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = backupName(event);
  a.click();
  URL.revokeObjectURL(url);
}

// PINs, backups, and the three things that replace a whole weekend. Those can't
// be undone, so they stay shut until the weekend's name has been typed.
export default function AdvancedScreen({ event, weekendLabel = "", archived = false, onGo, changePin, signIn = false }) {
  const name = event.name || weekendLabel || "this weekend";
  const [typed, setTyped] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = !archived && !busy && nameTyped(typed, name);

  async function replace(make, done) {
    if (!ready) return;
    setBusy(true); setMsg("");
    try { await resetEvent(await make()); setMsg(done); setTyped(""); }
    catch (e) { setMsg(e.message || "That didn't work. Nothing was changed."); }
    finally { setBusy(false); }
  }
  const pins = Object.fromEntries(["adminPin", "scorePin"].filter((k) => event[k] != null).map((k) => [k, event[k]]));

  return (
    <SetupPage title="Advanced" sub="Things you'll rarely need">
      <Locked off={archived}>
        {signIn ? (
          <SetupCard title="PINs"><div style={text}>Organizers sign in by email, so PINs aren't used.</div></SetupCard>
        ) : (
          <SetupCard title="PINs">
            <PinRow first label="Organizer PIN" isSet={!!event.adminPin} onChange={(v) => changePin("admin", v)}
              about={event.adminPin ? "Opens setup and everything else." : "Not set, so anyone with the link can change anything."}
              clearNote={event.scorePin ? "Without it anyone can change anything. The scoring PIN goes too." : "Without it anyone can change anything."} />
            <PinRow label="Scoring PIN" isSet={!!event.scorePin} onChange={(v) => changePin("score", v)} off={!event.adminPin}
              about={event.scorePin ? "Opens score entry and nothing else. Share this one." : event.adminPin ? "Not set, so anyone with the link can keep score." : "Set the organizer PIN first."}
              clearNote="Anyone with the link will be able to keep score." />
          </SetupCard>
        )}
      </Locked>

      <SetupCard>
        <Row first label="Course library" sub="Add or fix courses and tees" right="›" onClick={() => onGo("courses")} />
        <Row label="Save a backup" sub="Downloads this weekend as a file" action="Export" onClick={() => exportBackup(event)} />
      </SetupCard>

      <SetupCard title="Replace this weekend">
        <div style={text}>
          {archived ? "This weekend is archived, so it can't be replaced."
            : "Each of these replaces everything in this weekend, scores included, and can't be undone. Save a backup first."}
        </div>
        <Locked off={archived}>
          <label style={{ ...text, display: "block", marginTop: "10px", color: CREAM }}>
            Type <b>{name}</b> to unlock them
            <input value={typed} onChange={(e) => { setTyped(e.target.value); setMsg(""); }} autoComplete="off" autoCorrect="off" aria-label="Type the weekend's name" style={{ ...field, marginTop: "5px" }} />
          </label>
          <div style={{ display: "grid", gap: "8px", margin: "10px 0 4px" }}>
            <label style={{ ...button("danger", !ready), textAlign: "center", position: "relative" }}>
              Restore a backup
              <input type="file" accept=".json,application/json" disabled={!ready} aria-label="Restore a backup" style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", cursor: "inherit" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) replace(async () => {
                    let data = null;
                    try { data = JSON.parse(await file.text()); } catch { /* not JSON */ }
                    if (!isBackup(data)) throw new Error("That file isn't a weekend backup. Nothing was changed.");
                    return data;
                  }, "Backup restored.");
                }} />
            </label>
            <button type="button" disabled={!ready} style={button("danger", !ready)} onClick={() => replace(() => clearedEvent(event), "Everything cleared.")}>Clear all data</button>
            <button type="button" disabled={!ready} style={button("danger", !ready)} onClick={() => replace(() => ({ ...buildTestEvent(), ...pins }), "Test data loaded.")}>Load test data</button>
          </div>
        </Locked>
        {msg && <div role="status" style={{ ...text, color: CREAM, fontWeight: 600 }}>{msg}</div>}
      </SetupCard>
    </SetupPage>
  );
}

const text = { fontSize: "14px", color: M, lineHeight: 1.45 };

function PinRow({ label, about, isSet, onChange, clearNote, first = false, off = false }) {
  const [mode, setMode] = useState(null);      // null, "set" or "clear"
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  async function apply(value) {
    const r = await onChange(value);
    if (!r.ok) { setError(r.error); return; }
    setMode(null); setPin(""); setError("");
  }
  return (
    <div style={{ borderTop: first ? "none" : "1px solid #e3e8e1", padding: "8px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: "16px", fontWeight: 600, color: CREAM }}>{label}</div>
          <div style={{ fontSize: "13px", color: M, lineHeight: 1.4 }}>{mode === "clear" ? clearNote : about}</div>
        </div>
        {!mode && !off && <button type="button" style={{ ...button("secondary"), padding: "0 14px", minHeight: "44px" }} onClick={() => setMode("set")}>{isSet ? "Change" : "Set"}</button>}
        {!mode && isSet && <button type="button" aria-label={`Clear the ${label.toLowerCase()}`} style={{ ...button("secondary"), padding: "0 14px", minHeight: "44px" }} onClick={() => setMode("clear")}>Clear</button>}
      </div>
      {mode === "set" && (
        <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
          <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\s/g, "")); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter" && pin) apply(pin); }}
            autoFocus inputMode="numeric" autoComplete="off" aria-label={`New ${label.toLowerCase()}`} placeholder="New PIN" style={{ ...field, flex: 1, minWidth: 0 }} />
          <button type="button" disabled={!pin} style={button("primary", !pin)} onClick={() => apply(pin)}>Save</button>
          <button type="button" style={button("secondary")} onClick={() => { setMode(null); setPin(""); setError(""); }}>Cancel</button>
        </div>
      )}
      {mode === "clear" && (
        <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
          <button type="button" style={button("danger")} onClick={() => apply("")}>Clear it</button>
          <button type="button" style={button("secondary")} onClick={() => setMode(null)}>Keep</button>
        </div>
      )}
      <FieldError>{error}</FieldError>
    </div>
  );
}
