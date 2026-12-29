// ── Who has paid their buy-in ────────────────────────────────────────────────
// The organizer collects every buy-in before the weekend. This only records
// who has paid and how — the app never asks for or moves money.
//
// Stored as event.buyInPaid = { [playerId]: { at, how } }. Not event.paid:
// that already holds the settle-up ticks (keys like "12_34_2500" and
// "bank_12_2500") on the Winnings screen, and mixing the two would make each
// list harder to reason about.
//
// Who owes a buy-in is the same as who the settlement counts as staked: every
// player not opted out of the games. So "collected" here and "collected" on the
// Winnings screen are the same number once everyone has paid.
import { gamblingPlayers } from "./golfLogic.js";

// What's offered now, and everything an older record might say.
export const PAY_CHOICES = ["cash", "zelle", "other"];
export const PAY_METHODS = ["cash", "venmo", "zelle", "other"];
export const PAY_LABELS = { cash: "Cash", venmo: "Venmo", zelle: "Zelle", other: "Other" };

/** The weekend's buy-in in dollars. */
export function buyInAmount(event) {
  return Number(event?.weekendBuyIn ?? event?.buyIn ?? 0) || 0;
}

/** A real payment record (a cleared one is stored as null). */
const isPaid = (rec) => !!rec && typeof rec === "object";

/**
 * Where the buy-ins stand.
 *   rows      — every player, in the weekend's order: { player, inPot, paid, at, how }
 *   expected  — players in the pot × the buy-in
 *   collected — paid players in the pot × the buy-in
 *   owed      — players in the pot who haven't paid
 *   strays    — ids marked paid who are no longer on the weekend (shown, never counted)
 */
export function buyInStatus(event) {
  const amount = buyInAmount(event);
  const players = event?.players || [];
  const paid = event?.buyInPaid || {};
  const inPot = new Set(gamblingPlayers({ players, optOuts: event?.optOuts || [] }).map((p) => String(p.id)));

  const rows = players.map((p) => {
    const rec = paid[String(p.id)];
    return {
      player: p,
      inPot: inPot.has(String(p.id)),
      paid: isPaid(rec),
      at: isPaid(rec) ? rec.at ?? null : null,
      how: isPaid(rec) && PAY_METHODS.includes(rec.how) ? rec.how : null,
    };
  });
  const potRows = rows.filter((r) => r.inPot);
  const paidCount = potRows.filter((r) => r.paid).length;
  const ids = new Set(players.map((p) => String(p.id)));
  const strays = Object.entries(paid).filter(([id, rec]) => isPaid(rec) && !ids.has(id)).map(([id]) => id);

  return {
    amount,
    rows,
    paidCount,
    potCount: potRows.length,
    expected: potRows.length * amount,
    collected: paidCount * amount,
    outstanding: (potRows.length - paidCount) * amount,
    owed: potRows.filter((r) => !r.paid).map((r) => r.player),
    allPaid: potRows.length > 0 && paidCount === potRows.length,
    strays,
  };
}

/** The one field to write to mark a player paid. */
export function markPaidFields(playerId, { how = null, now = Date.now } = {}) {
  const rec = { at: now() };
  if (how && PAY_METHODS.includes(how)) rec.how = how;
  return { [`buyInPaid.${playerId}`]: rec };
}

/** The one field to write to take it back. Null reads as unpaid everywhere. */
export function unmarkPaidFields(playerId) {
  return { [`buyInPaid.${playerId}`]: null };
}
