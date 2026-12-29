import { useState } from "react";
import { CREAM, G, M, FB } from "../constants/theme";
import { buyInStatus, markPaidFields, unmarkPaidFields, PAY_CHOICES, PAY_LABELS } from "../lib/buyIn";
import { useSaver } from "../lib/useSaver";
import { Screen, Card, Note } from "./organizerUi";
import { UndoBar } from "./setupUi";
import { readOnlyReason } from "./organizerStyles";

const money = (n) => `$${Number(n || 0).toLocaleString()}`;

// Who has paid the buy-in. A record only — no payment links, no buttons that
// move money. Each tap saves just that player's line.
export default function BuyInScreen({ event, saveEvent, canManage = false, archived = false }) {
  const [how, setHow] = useState("cash");
  const s = buyInStatus(event);
  const locked = readOnlyReason({ canManage, archived });

  const saver = useSaver(event, saveEvent, { locked: !!locked });

  function toggle(row) {
    if (!row.inPot) return;
    saver.save(row.paid ? unmarkPaidFields(row.player.id) : markPaidFields(row.player.id, { how }),
      `${row.player.name} ${row.paid ? "not paid yet" : "paid"}`);
  }

  return (
    <Screen title="Buy-ins" sub={s.amount ? `${money(s.amount)} a player. Tap a name when they've paid.` : "Set the buy-in on the Money page first."}>
      {locked && <Note>{locked}</Note>}

      <Card>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: "26px", fontWeight: 800, color: s.allPaid ? G : CREAM, fontVariantNumeric: "tabular-nums" }}>
              {money(s.collected)} <span style={{ fontSize: "15px", color: M, fontWeight: 600 }}>of {money(s.expected)}</span>
            </div>
            <div style={{ fontSize: "13px", color: M, marginTop: "2px" }}>
              {s.paidCount} of {s.potCount} paid{s.allPaid ? " — everyone's in" : ` · ${money(s.outstanding)} still to come`}
            </div>
          </div>
        </div>
        {s.owed.length > 0 && (
          <div style={{ marginTop: "10px", fontSize: "13.5px", color: CREAM, lineHeight: 1.5 }}>
            <span style={{ color: M }}>Still to come from</span> {s.owed.map((p) => p.name).join(", ")}
          </div>
        )}
      </Card>

      {!locked && (
        <div style={{ display: "flex", gap: "6px", alignItems: "center", marginBottom: "12px", flexWrap: "wrap" }} role="radiogroup" aria-label="How they paid">
          <span style={{ fontSize: "12px", color: M, marginRight: "4px" }}>Paid by</span>
          {PAY_CHOICES.map((m) => (
            <button key={m} role="radio" aria-checked={how === m} onClick={() => setHow(m)}
              style={{ padding: "5px 11px", borderRadius: "999px", border: `1px solid ${how === m ? G : "#c8d0c8"}`, background: how === m ? G + "18" : "#fff", color: how === m ? G : M, fontFamily: FB, fontSize: "12.5px", fontWeight: how === m ? 700 : 500, cursor: "pointer" }}>
              {PAY_LABELS[m]}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gap: "8px" }}>
        {s.rows.map((r) => (
          <button key={r.player.id} onClick={() => toggle(r)} disabled={!!locked || !r.inPot}
            aria-pressed={r.paid}
            aria-label={`${r.player.name}: ${!r.inPot ? "not in the games" : r.paid ? "paid" : "not paid"}`}
            style={{
              display: "flex", alignItems: "center", gap: "12px", width: "100%", textAlign: "left",
              padding: "12px 14px", borderRadius: "12px", fontFamily: FB,
              border: `1px solid ${r.paid ? G + "55" : "#d8ddd8"}`,
              background: r.paid ? "rgba(26,107,58,.07)" : "#fff",
              cursor: locked || !r.inPot ? "default" : "pointer",
              opacity: r.inPot ? 1 : 0.55,
            }}>
            <span aria-hidden style={{
              width: "24px", height: "24px", borderRadius: "50%", flexShrink: 0,
              border: `2px solid ${r.paid ? G : "#c8d0c8"}`, background: r.paid ? G : "transparent",
              color: "#fff", fontSize: "14px", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
            }}>{r.paid ? "✓" : ""}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: "15px", fontWeight: 600, color: CREAM }}>{r.player.name}</span>
              <span style={{ display: "block", fontSize: "12px", color: M }}>
                {!r.inPot ? "Not in the games — no buy-in" : r.paid ? `Paid${r.how ? ` · ${PAY_LABELS[r.how]}` : ""}${r.at ? ` · ${new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}` : "Not paid yet"}
              </span>
            </span>
            {r.inPot && <span style={{ fontWeight: 800, fontSize: "15px", color: r.paid ? G : M, fontVariantNumeric: "tabular-nums" }}>{money(s.amount)}</span>}
          </button>
        ))}
        {!s.rows.length && <div style={{ color: M, fontSize: "14px" }}>No players yet.</div>}
      </div>

      {s.strays.length > 0 && (
        <div style={{ fontSize: "12px", color: M, marginTop: "12px" }}>
          {s.strays.length} payment{s.strays.length === 1 ? "" : "s"} recorded for players no longer on the weekend — not counted above.
        </div>
      )}
      <UndoBar saver={saver} />
    </Screen>
  );
}
