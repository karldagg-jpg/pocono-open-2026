import { useState } from "react";
import { CREAM, G, M, R } from "../constants/theme";
import { pendingRequests, orphanRequests, approveFields, dismissFields, indexWindow, lockNote, showIndex } from "../lib/indexRequests";
import { applyFields } from "../lib/fieldPatch";
import { Screen, Card, Note } from "./organizerUi";
import { readOnlyReason, button } from "./organizerStyles";

// New indexes players have sent in. Approve changes the player's index;
// dismiss leaves it as it is. Either way the request is cleared.
export default function IndexRequestsScreen({ event, saveEvent, canManage = false, archived = false }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const pending = pendingRequests(event);
  const orphans = orphanRequests(event);
  const win = indexWindow(event);
  const note = lockNote(event);
  const locked = readOnlyReason({ canManage, archived });

  async function run(id, fields) {
    setError("");
    setBusy(id);
    try {
      await saveEvent(applyFields(event, fields), fields);
    } catch {
      setError("Couldn't save. Check your signal and try again.");
    } finally {
      setBusy(null);
    }
  }

  function approve(id) {
    const r = approveFields(event, id);
    if (r.error) { setError(r.error); return; }
    run(id, r.fields);
  }

  function clearOrphans() {
    const fields = Object.assign({}, ...orphans.map((id) => dismissFields(id)));
    run("orphans", fields);
  }

  return (
    <Screen title="Index updates" sub="Players can send in a new handicap index before the trip. Approving it changes their index on the weekend.">
      {locked && <Note>{locked}</Note>}
      {note && <Note tone={win.canApprove ? "gold" : "red"}>{note}{win.locked.length > 0 && " Players can no longer send updates from their phones."}</Note>}

      {pending.length === 0 ? (
        <Card><div style={{ color: M, fontSize: "14px" }}>No updates waiting.</div></Card>
      ) : (
        <div style={{ display: "grid", gap: "10px" }}>
          {pending.map((r) => (
            <Card key={r.player.id} style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "150px" }}>
                  <div style={{ fontSize: "16px", fontWeight: 700, color: CREAM }}>{r.player.name}</div>
                  <div style={{ fontSize: "14px", color: M, marginTop: "2px" }}>
                    {showIndex(r.current)} <span aria-label="to">→</span> <strong style={{ color: CREAM }}>{showIndex(r.value)}</strong>
                    {r.change != null && r.change !== 0 && <span style={{ color: r.change < 0 ? G : R }}> ({r.change > 0 ? "+" : "−"}{Math.abs(r.change).toFixed(1)})</span>}
                  </div>
                  {r.at && <div style={{ fontSize: "11.5px", color: M, marginTop: "2px" }}>Sent {new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</div>}
                </div>
                {!locked && (
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button onClick={() => run(r.player.id, dismissFields(r.player.id))} disabled={busy != null} style={button("secondary", busy != null)}>Dismiss</button>
                    {win.canApprove && (
                      <button onClick={() => approve(r.player.id)} disabled={busy != null} style={button("primary", busy != null)}>Approve</button>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {orphans.length > 0 && (
        <div style={{ fontSize: "12.5px", color: M, marginTop: "14px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <span>{orphans.length} update{orphans.length === 1 ? "" : "s"} from players no longer on the weekend.</span>
          {!locked && <button onClick={clearOrphans} disabled={busy != null} style={{ ...button("secondary", busy != null), padding: "5px 10px", fontSize: "12px" }}>Clear</button>}
        </div>
      )}
      {error && <div role="alert" style={{ color: R, fontSize: "13px", marginTop: "12px" }}>{error}</div>}
    </Screen>
  );
}
