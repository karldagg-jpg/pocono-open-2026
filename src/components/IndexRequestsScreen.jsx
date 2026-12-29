import { useState } from "react";
import { CREAM, G, M, R } from "../constants/theme";
import { pendingRequests, orphanRequests, approveFields, dismissFields, indexWindow, lockNote, showIndex } from "../lib/indexRequests";
import { useSaver } from "../lib/useSaver";
import { Screen, Card, Note } from "./organizerUi";
import { readOnlyReason, button } from "./organizerStyles";
import { UndoBar } from "./setupUi";

// New indexes players have sent in. Approve changes the player's index;
// dismiss leaves it as it is. Either way the request is cleared.
export default function IndexRequestsScreen({ event, saveEvent, canManage = false, archived = false }) {
  const [error, setError] = useState("");
  const pending = pendingRequests(event);
  const orphans = orphanRequests(event);
  const win = indexWindow(event);
  const note = lockNote(event);
  const locked = readOnlyReason({ canManage, archived });

  const saver = useSaver(event, saveEvent, { locked: !!locked });

  function approve(r) {
    const res = approveFields(event, r.player.id);
    if (res.error) { setError(res.error); return; }
    setError("");
    saver.save(res.fields, `${r.player.name}: ${showIndex(r.current)} is now ${showIndex(r.value)}`);
  }
  const dismiss = (r) => saver.save(dismissFields(r.player.id), `${r.player.name}'s update dismissed`);

  function clearOrphans() {
    saver.save(Object.assign({}, ...orphans.map((id) => dismissFields(id))), "Old updates cleared");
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
                    <button onClick={() => dismiss(r)} style={button("secondary")}>Dismiss</button>
                    {win.canApprove && (
                      <button onClick={() => approve(r)} style={button("primary")}>Approve</button>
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
          {!locked && <button onClick={clearOrphans} style={{ ...button("secondary"), padding: "5px 10px", fontSize: "12px" }}>Clear</button>}
        </div>
      )}
      {error && <div role="alert" style={{ color: R, fontSize: "13px", marginTop: "12px" }}>{error}</div>}
      <UndoBar saver={saver} />
    </Screen>
  );
}
