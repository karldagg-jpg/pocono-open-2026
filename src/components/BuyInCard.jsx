import { G, M } from "../constants/theme";
import { buyInStatus } from "../lib/buyIn";
import { moneyPhase } from "../lib/moneyPhase";
import { startDate } from "../lib/myTrip";
import { longDay } from "../lib/moneyView";
import { Card, Row } from "./moneyUi";

// This player's buy-in: how much, when it's due, and whether it's in. Shows
// from the day the buy-in opens until the trip is over, for whoever is playing
// in the games. `me` is a player or a player id.
export default function BuyInCard({ event, me, today = new Date(), archived = false }) {
  const id = me && typeof me === "object" ? me.id : me;
  if (id == null) return null;
  const phase = moneyPhase(event, null, { today, archived });
  if (phase === "before" || phase === "after") return null;

  const { amount, rows } = buyInStatus(event);
  const mine = rows.find((r) => String(r.player.id) === String(id));
  if (!mine || !mine.inPot || !(amount > 0)) return null;

  const due = startDate(event);
  const holder = (event.players || []).find((p) => event.banker != null && String(p.id) === String(event.banker));
  const chip = (text, ok) => (
    <span style={{ background: ok ? "#dcefe2" : "#eef1ec", color: ok ? G : M, borderRadius: "9px", padding: "4px 9px", fontSize: "13px", fontWeight: 700 }}>{text}</span>
  );
  return (
    <Card>
      <Row first name={`Buy-in $${amount.toLocaleString("en-US")}`}
        sub={mine.paid ? "Thanks, you’re all set" : due ? `Due ${longDay(due)}` : null}
        value={mine.paid ? chip("Paid ✓", true) : holder && holder.id !== mine.player.id ? chip(`Pay ${holder.name}`) : null} />
    </Card>
  );
}
