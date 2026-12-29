import { useState } from "react";
import { CREAM, G, M, R } from "../constants/theme";
import { useSaver } from "../lib/useSaver";
import { useDraft } from "../lib/useDraft";
import { parseIndex, showIndex, lockNote, pendingRequests } from "../lib/indexRequests";
import { parseName, editPlayerFields, addPlayerFields, removePlayerFields, whatGoes } from "../lib/roster";
import { SetupPage, SetupCard, Locked, Row, SaveField, FieldError } from "./setupUi";
import { button, input as field } from "./organizerStyles";

// Blank is allowed: a new player's index often isn't known yet.
const parseBlankable = (s) => (String(s).trim() ? parseIndex(s) : { ok: true, value: null });
const typedIndex = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? "" : showIndex(v));

// Who's playing. Tap a name and change it where it is.
export default function SetupScreen({ event, saveEvent, onGo = null, archived = false }) {
  const waiting = pendingRequests(event).length;
  const saver = useSaver(event, saveEvent, { locked: archived });
  const players = [...(event.players || [])].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const target = Number(event.expectedPlayers) || 0;
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(players.length === 0);

  return (
    <SetupPage title="Players" saver={saver}
      sub={`${players.length}${players.length < target ? ` of ${target}` : ""} in${players.length ? " · tap a name to change it" : ""}`}>
      {onGo && (
        <SetupCard style={{ paddingTop: "3px", paddingBottom: "3px" }}>
          <Row first label="Index updates" sub={waiting ? `${waiting} waiting for you` : "None waiting"} right="›" onClick={() => onGo("indexreq")} />
        </SetupCard>
      )}
      <Locked off={archived}>
        {players.length > 0 && (
          <SetupCard style={{ paddingTop: "3px", paddingBottom: "3px" }}>
            {players.map((p, i) => (open === p.id ? (
              <PlayerEditor key={p.id} event={event} player={p} saver={saver} onClose={() => setOpen(null)} />
            ) : (
              <Row key={p.id} first={i === 0 || players[i - 1].id === open} label={p.name} right={showIndex(p.hcpIndex)} onClick={() => setOpen(p.id)}
                aria-label={`${p.name}, index ${showIndex(p.hcpIndex)}. Change`} />
            )))}
          </SetupCard>
        )}
        {adding ? (
          <AddPlayer event={event} saver={saver} onDone={() => setAdding(false)} />
        ) : (
          <button type="button" onClick={() => setAdding(true)} style={{ ...button(), width: "100%", minHeight: "48px", marginTop: "12px", fontSize: "16px" }}>Add a player</button>
        )}
      </Locked>
    </SetupPage>
  );
}

const step = { width: "46px", height: "46px", borderRadius: "12px", border: "1px solid #c8d0c8", background: "#fff", color: CREAM, fontSize: "23px", lineHeight: 1, cursor: "pointer", flexShrink: 0, touchAction: "manipulation" };
const link = { border: "none", background: "transparent", minHeight: "44px", padding: "0 12px 0 0", fontSize: "15px", fontWeight: 600, cursor: "pointer", color: G };

export function PlayerEditor({ event, player, saver, onClose, startRemoving = false }) {
  const [removing, setRemoving] = useState(startRemoving);
  const { id, name } = player;
  const index = useDraft({
    value: player.hcpIndex ?? null, format: typedIndex, parse: parseBlankable,
    onSave: (v) => saver.save((e) => editPlayerFields(e, id, { hcpIndex: v }), `${name}: ${showIndex(player.hcpIndex)} is now ${showIndex(v)}`),
  });
  const now = parseBlankable(index.shown);
  const canStep = now.ok && now.value != null;
  const bump = (by) => {
    const next = parseIndex(showIndex(Math.round((now.value + by) * 10) / 10));
    if (next.ok) index.putSoon(showIndex(next.value));
  };
  const locked = lockNote(event);
  const goes = removing ? whatGoes(event, id) : [];

  return (
    <div style={{ background: "#eef4ef", margin: "0 -14px", padding: "12px 14px 6px", borderTop: "1px solid #dfe5dd", borderBottom: "1px solid #dfe5dd" }}>
      <div style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
        <div style={{ flex: 1 }}>
          <SaveField label={`${name}'s name`} value={name} parse={(s) => parseName(event, s, id)} autoComplete="off" style={{ fontWeight: 600 }}
            onSave={(v) => saver.save((e) => editPlayerFields(e, id, { name: v }), `${name} is now ${v}`)} />
        </div>
        <button type="button" onClick={onClose} style={{ ...link, padding: "0 4px 0 8px" }}>Done</button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "10px" }}>
        <button type="button" aria-label="Lower the index by 0.1" disabled={!canStep} onClick={() => bump(-0.1)} style={{ ...step, opacity: canStep ? 1 : 0.4 }}>−</button>
        <input {...index.bind} aria-label={`${name}'s handicap index`} inputMode="decimal" placeholder="Index" autoComplete="off" onFocus={(e) => e.target.select()}
          style={{ ...field, width: "96px", height: "46px", textAlign: "center", fontSize: "22px", fontWeight: 700, padding: "0 6px", fontVariantNumeric: "tabular-nums" }} />
        <button type="button" aria-label="Raise the index by 0.1" disabled={!canStep} onClick={() => bump(0.1)} style={{ ...step, opacity: canStep ? 1 : 0.4 }}>+</button>
        <span style={{ fontSize: "13px", color: M }}>index</span>
      </div>
      <FieldError>{index.error}</FieldError>
      {locked && <div style={{ fontSize: "13px", color: M, marginTop: "8px", lineHeight: 1.45 }}>{locked}</div>}
      {removing ? (
        <div role="alertdialog" aria-label={`Remove ${name}`} style={{ margin: "10px 0 8px", padding: "11px 13px", borderRadius: "12px", background: "#fff", border: "1px solid #dfe5dd" }}>
          <div style={{ fontSize: "15px", fontWeight: 700, color: CREAM }}>Remove {name} from this weekend?</div>
          {goes.length > 0 && (
            <>
              <div style={{ fontSize: "13.5px", color: M, marginTop: "4px" }}>This goes too:</div>
              <ul style={{ margin: "2px 0 0", paddingLeft: "18px", fontSize: "13.5px", color: CREAM, lineHeight: 1.5 }}>{goes.map((g) => <li key={g}>{g}</li>)}</ul>
            </>
          )}
          <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
            <button type="button" style={button("secondary")} onClick={() => setRemoving(false)}>Keep</button>
            <button type="button" style={button("danger")} onClick={() => { index.cancel(); saver.save((e) => removePlayerFields(e, id), `${name} removed`); onClose(); }}>Remove</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setRemoving(true)} style={{ ...link, color: R }}>Remove from this weekend</button>
      )}
    </div>
  );
}

function AddPlayer({ event, saver, onDone }) {
  const [name, setName] = useState("");
  const [index, setIndex] = useState("");
  const [error, setError] = useState("");
  function add() {
    const n = parseName(event, name), i = parseBlankable(index);
    if (!n.ok || !i.ok) { setError(n.error || i.error); return; }
    saver.save((e) => addPlayerFields(e, { name: n.value, hcpIndex: i.value }), `${n.value} added`);
    setName(""); setIndex(""); setError("");
  }
  const onKeyDown = (e) => { if (e.key === "Enter") add(); };
  return (
    <SetupCard title="Add a player">
      <div style={{ display: "flex", gap: "8px", marginTop: "6px" }}>
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} placeholder="Player name" aria-label="Player name" autoComplete="off" style={{ ...field, flex: 1, minWidth: 0 }} />
        <input value={index} onChange={(e) => setIndex(e.target.value)} onKeyDown={onKeyDown} placeholder="Index" aria-label="Handicap index" inputMode="decimal" autoComplete="off" style={{ ...field, width: "88px" }} />
      </div>
      <FieldError>{error}</FieldError>
      <div style={{ display: "flex", gap: "8px", margin: "10px 0 4px" }}>
        <button type="button" onClick={add} style={{ ...button("primary", !name.trim()), flex: 1 }} disabled={!name.trim()}>Add</button>
        <button type="button" onClick={onDone} style={button("secondary")}>Done</button>
      </div>
    </SetupCard>
  );
}
