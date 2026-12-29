import { useState } from "react";
import { CREAM, M, FD } from "../constants/theme";
import { settleWeekend, settlementTransfers } from "../lib/settlement";
import { withCourses } from "../lib/myTrip";
import { moneyPhase, roundFinished } from "../lib/moneyPhase";
import {
  potList, potStates, stillToPlay, wonSoFar, soFarText, wonFrom, winners, yourSettlement,
  buyInsMarked, theBooks, progressText, dollars, count, birdiePoolOn, roundName,
} from "../lib/moneyView";
import { roundIds } from "../lib/rounds";
import { bankerPlan } from "../lib/banker";
import { paymentPlan } from "../lib/payments";
import { weekendSignOff } from "../lib/signOff";
import { applyFields } from "../lib/fieldPatch";
import { Card, Hero, Row, More, Fine } from "./moneyUi";
import BuyInCard from "./BuyInCard";
import SettleUp from "./SettleUp";
import BankSettle from "./BankSettle";
import PotDetails from "./PotDetails";
import ShareRecap from "./ShareRecap";

const signed = (n) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${dollars(n)}`;

// The Money screen. What it shows depends on where the trip is: the pots
// beforehand, winnings while it's on, and the settle-up once it's over.
//
//   meId       the player this phone belongs to, or null
//   canAct     may tick payments off
//   canManage  the organizer: sees the reconciliation and roster notes
export default function WinningsScreen({
  event, library, archived = false, saveEvent = null, weekendLabel = "",
  canAct = true, canManage = false, meId = null, today = new Date(),
}) {
  const ev = withCourses(event, library);
  const phase = moneyPhase(event, library, { today, archived });
  const props = { event, ev, library, archived, meId, today, canManage, weekendLabel };
  return (
    <div style={{ maxWidth: "640px", margin: "0 auto", padding: "22px 14px" }}>
      <h1 style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM, margin: 0 }}>Money</h1>
      {phase === "during" ? <During {...props} />
        : phase === "after" ? <After {...props} saveEvent={saveEvent} canAct={canAct} />
          : <Before {...props} />}
    </div>
  );
}

function Sub({ children }) {
  return <div style={{ color: M, fontSize: "14px", margin: "2px 0 14px" }}>{children}</div>;
}

function Before({ event, ev, meId, today }) {
  const pots = potList(ev);
  const rows = [
    ...pots.rows.map((r, i) => <Row key={r.key} first={!i} name={r.name} sub={r.how} value={dollars(r.pot)} />),
    pots.birdiePool && <Row key="birdie" name="Birdie pool" sub="Settled among the players in it" value="Extra" />,
    pots.extras > 0 && <ExtrasRow key="extras" amount={pots.extras} />,
  ].filter(Boolean);
  return (
    <>
      <Sub>What we’re playing for</Sub>
      <BuyInCard event={event} me={meId} today={today} />
      {pots.total > 0 && <Hero amount={dollars(pots.total)}>in the pots across {pots.over}</Hero>}
      <Card title={rows.length ? "How you win it" : null}>
        {rows.length ? rows : <Fine>The pots aren’t set yet.</Fine>}
      </Card>
    </>
  );
}

function ExtrasRow({ amount, first = false }) {
  return <Row first={first} name="Trip extras" sub="Part of your buy-in, not a pot" value={dollars(amount)} />;
}

function During({ event, ev, library, meId, today, canManage, weekendLabel }) {
  const list = wonSoFar(ev, { today });
  const ahead = list.filter((r) => r.won > 0);
  const rest = list.filter((r) => !(r.won > 0));
  const me = list.find((r) => String(r.player.id) === String(meId));
  const open = stillToPlay(potStates(ev, { today }));
  const left = open.reduce((t, s) => t + s.pot, 0);
  const extras = potList(ev).extras;
  const [showRest, setShowRest] = useState(false);
  const someDone = roundIds(ev).some((r) => roundFinished(ev, r, { today }));

  return (
    <>
      <Sub>{progressText(ev, { today })}</Sub>
      {me ? (
        <Hero title="You’ve won" amount={dollars(me.won)}>
          {me.won > 0 ? soFarText(ev, me) : left > 0 ? `${dollars(left)} still to play for` : null}
        </Hero>
      ) : left > 0 && <Hero title="Still to play for" amount={dollars(left)} />}

      <Card title="Won so far">
        {ahead.map((r, i) => (
          <Row key={r.player.id} first={!i} name={r.player.name} you={r === me} value={dollars(r.won)}
            sub={[r.scats.length > 0 && count(r.scats.reduce((t, s) => t + s.n, 0), "scat"), r.bestBall > 0 && `Best ball ${dollars(r.bestBall)}`].filter(Boolean).join(" · ")} />
        ))}
        {ahead.length === 0 && <Fine>{someDone ? "Nothing won yet." : "Each day pays out when its round finishes."}</Fine>}
        {rest.length > 0 && (
          <>
            <More open={showRest} onClick={() => setShowRest(!showRest)}>
              {ahead.length ? `${count(rest.length, "other")} still in the hunt` : `All ${rest.length} still in the hunt`}
            </More>
            {showRest && <Fine>{rest.map((r) => r.player.name).join(", ")}</Fine>}
          </>
        )}
      </Card>

      {open.length > 0 && (
        <Card title="Still to play for">
          {open.map((s, i) => (
            <Row key={`${s.key}${s.roundId || ""}`} first={!i} name={s.label} sub={s.soFar && `So far: ${s.soFar}`} value={dollars(s.pot)} />
          ))}
        </Card>
      )}

      {birdiePoolOn(ev) && (
        <Card title="Birdie pool"><Fine>Still in play. Settles after {roundName(ev, roundIds(ev).at(-1))}.</Fine></Card>
      )}
      {extras > 0 && <Card><ExtrasRow first amount={extras} /></Card>}
      <ShareRecap event={event} library={library} label={weekendLabel || event.name} />
      {canManage && <OrganizerNotes ev={ev} today={today} showNoCard={someDone} />}
    </>
  );
}

function After({ event, ev, library, archived, meId, today, canAct, canManage, saveEvent, weekendLabel }) {
  const settlement = settleWeekend(ev);
  const transfers = settlementTransfers(settlement.rows);
  const signOff = weekendSignOff(event);
  const paid = event.paid || {};
  const plan = paymentPlan(transfers, { paid });
  const bank = event.banker != null ? bankerPlan(settlement.rows, event.banker, { paid }) : null;
  const ranked = winners(settlement.rows);
  const me = ranked.find((r) => String(r.player.id) === String(meId)) || null;
  const mine = me && yourSettlement(event, { meId, rows: settlement.rows, bank, transfers });
  const marked = buyInsMarked(event);
  const extras = potList(ev).extras;
  const [details, setDetails] = useState(false);
  const unfinished = roundIds(ev).some((r) => !roundFinished(ev, r, { today }));

  // One field per payment, so two people ticking at once don't undo each other.
  function togglePaid(p, on) {
    const f = { [`paid.${p.key}`]: on ? { at: Date.now() } : null };
    saveEvent(applyFields(event, f), f);
  }
  const onToggle = saveEvent && canAct ? togglePaid : null;

  // With nobody named as holding the money, the list has everyone paying the
  // buy-in now. Once some are already in, that isn't what people pay.
  const listIsOff = !bank?.banker && !marked.none;
  const status = archived ? "Final"
    : signOff.required && !signOff.settled ? "Not final yet. Some cards still need signing"
      : unfinished ? "Not final. Some cards were never finished"
        : signOff.required ? "Final · all cards signed" : "Final";

  return (
    <>
      <Sub>{status}</Sub>
      {me && (
        <Hero title="You won" amount={dollars(me.total)}>{wonFrom(me) || (me.playing || me.inBirdiePool ? "Next time." : "You weren’t in the games.")}</Hero>
      )}

      <Card title="To settle up">
        {mine && (
          <Row first
            name={mine.kind === "collect" ? "You collect" : mine.kind === "pay" ? "You pay" : mine.kind === "bank" ? "You pay out" : "You’re all square"}
            sub={mine.why} value={mine.kind === "square" ? null : dollars(mine.amount)} />
        )}
        {listIsOff && (
          <Fine>
            {canManage
              ? `${marked.of === marked.marked ? "Every buy-in is" : `${marked.marked} of ${marked.of} buy-ins are`} marked paid, but this list has everyone paying theirs now. Choose who’s holding the money in Setup and it changes to what they pay each player.`
              : "The organizer pays this out from the buy-ins already collected."}
          </Fine>
        )}
        {bank?.banker ? (
          <BankSettle plan={bank} signOff={signOff} archived={archived} startOpen={!archived && (!mine || mine.kind === "bank" || canManage)}
            marked={marked} extras={extras} onToggle={onToggle} />
        ) : (!listIsOff || canManage) && (
          <SettleUp plan={plan} signOff={signOff} archived={archived} startOpen={!archived && (!mine || canManage)} onTogglePaid={onToggle} />
        )}
      </Card>

      <WhoWonWhat rows={ranked} meId={meId} buyIn={settlement.buyIn} />

      {extras > 0 && <Card><ExtrasRow first amount={extras} /></Card>}
      <ShareRecap event={event} library={library} label={weekendLabel || event.name} />

      <More open={details} onClick={() => setDetails(!details)} line={false}>How each pot was won</More>
      {details && <PotDetails event={ev} />}

      {canManage && <OrganizerNotes ev={ev} today={today} over archived={archived} showNoCard />}
    </>
  );
}

/** The winners, everyone on a tap, and net after the buy-in on another. */
export function WhoWonWhat({ rows, meId = null, buyIn = 0, startOpen = false, startNet = false }) {
  const [open, setOpen] = useState(startOpen);
  const [net, setNet] = useState(startNet);
  const isMe = (r) => String(r.player.id) === String(meId);
  const field = rows.filter((r) => r.playing || r.inBirdiePool);
  const top = field.filter((r) => r.total > 0).slice(0, 3);
  const mine = field.find(isMe);
  const shown = open ? field : mine && !top.includes(mine) ? [...top, mine] : top;
  return (
    <Card title="Who won what">
      {shown.map((r, i) => (
        <Row key={r.player.id} first={!i} you={isMe(r)} name={r.player.name} plain={net}
          sub={net ? null : wonFrom(r)} value={net ? signed(r.net) : dollars(r.total)} />
      ))}
      {!shown.length && <Fine>Nobody won a pot.</Fine>}
      {net && <Fine>{buyIn > 0 ? `After the ${dollars(buyIn)} buy-in and the birdie pool.` : "After the birdie pool."}</Fine>}
      {field.length > top.length && <More open={open} onClick={() => setOpen(!open)}>{open ? "Show fewer" : "See everyone"}</More>}
      <button onClick={() => setNet(!net)} aria-pressed={net}
        style={{ display: "block", minHeight: "36px", border: "none", background: "transparent", padding: "4px 0", color: M, font: "inherit", fontSize: "13px", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: "3px" }}>
        {net ? "Show what they won" : "Show net after the buy-in"}
      </button>
    </Card>
  );
}

// For the organizer only: whether the money adds up, and who to ask about.
function OrganizerNotes({ ev, today, over = false, archived = false, showNoCard = false }) {
  const s = settleWeekend(ev);
  const b = theBooks(ev, { today, over });
  const ghosts = showNoCard ? s.stakedWithoutCard.map((p) => s.rows.find((r) => r.player.id === p.id)).filter(Boolean) : [];
  const cost = ghosts.reduce((t, r) => t - r.net, 0);
  const one = ghosts.length === 1;
  return (
    <Card title="For the organizer">
      <Fine>
        {dollars(b.buyIns)} in buy-ins: {dollars(b.pots)} in the pots{b.extras > 0 && `, ${dollars(b.extras)} in trip extras`}.
        {b.unaccounted > 0 && ` ${dollars(b.unaccounted)} isn’t in a pot or trip extras.`}
        {b.unaccounted < 0 && ` That’s ${dollars(b.unaccounted)} more than the buy-ins.`}
      </Fine>
      <Fine>
        {dollars(b.paid)} {over ? "paid out" : "won so far"}.
        {b.stillToPlay > 0 && ` ${dollars(b.stillToPlay)} still to play for.`}
        {b.unwon > 0 && ` ${dollars(b.unwon)} that nobody won.`}
        {b.rounding !== 0 && ` Rounding to whole dollars pays ${dollars(b.rounding)} ${b.rounding > 0 ? "more" : "less"} than the pots.`}
        {b.mismatch !== 0 && ` ${dollars(b.mismatch)} doesn’t match a round’s pot. Check the pot amounts in Setup.`}
      </Fine>
      {ghosts.length > 0 && (
        <Fine>
          <strong style={{ color: CREAM }}>{one ? "A player with no card" : `${ghosts.length} players with no card`}:</strong> {ghosts.map((r) => r.player.name).join(", ")}.
          {over
            ? ` ${one ? "Counts" : "They count"} for ${dollars(cost)} of the settlement.${archived ? " Left as it was played." : ` If ${one ? "they weren’t" : "any weren’t"} in, opt them out or remove them in Setup.`}`
            : ` In the money games, with no scores in any round yet.`}
        </Fine>
      )}
      {s.staleOptOuts.length > 0 && (
        <Fine>{count(s.staleOptOuts.length, "opt-out")} left over from a player no longer on the roster. Harmless.</Fine>
      )}
    </Card>
  );
}
