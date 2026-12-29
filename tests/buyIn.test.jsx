import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { buyInStatus, buyInAmount, markPaidFields, unmarkPaidFields } from "../src/lib/buyIn.js";
import { settleWeekend } from "../src/lib/settlement.js";
import { paymentPlan } from "../src/lib/payments.js";
import { applyFields } from "../src/lib/fieldPatch.js";
import BuyInScreen from "../src/components/BuyInScreen.jsx";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));
const EV = archive.event;
const noop = () => {};
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const P = EV.players;
const paidBy = (...ids) => ({ ...EV, buyInPaid: Object.fromEntries(ids.map((id) => [String(id), { at: 1, how: "cash" }])) });

describe("buyInStatus on the 2026 weekend", () => {
  it("expects the buy-in from every player in the games — the same total the settlement collects", () => {
    const s = buyInStatus(EV);
    expect(s.amount).toBe(100);
    expect(s.potCount).toBe(P.filter((p) => !(EV.optOuts || []).includes(p.id)).length);
    expect(s.expected).toBe(s.potCount * 100);
    expect(s.expected).toBe(settleWeekend(EV).totals.collected);
    expect(s.collected).toBe(0);
    expect(s.owed).toHaveLength(s.potCount);
  });

  it("counts who has paid and lists who still owes", () => {
    const s = buyInStatus(paidBy(P[0].id, P[1].id));
    expect(s.paidCount).toBe(2);
    expect(s.collected).toBe(200);
    expect(s.outstanding).toBe(s.expected - 200);
    expect(s.owed.map((p) => p.id)).not.toContain(P[0].id);
    expect(s.rows[0]).toMatchObject({ paid: true, how: "cash", at: 1 });
    expect(s.allPaid).toBe(false);
    expect(buyInStatus(paidBy(...P.map((p) => p.id))).allPaid).toBe(true);
  });

  it("ignores a player removed after paying — shown as a stray, never counted", () => {
    const ev = { ...paidBy(P[0].id, P[1].id), players: P.slice(1) };
    const s = buyInStatus(ev);
    expect(s.paidCount).toBe(1);
    expect(s.collected).toBe(100);
    expect(s.strays).toEqual([String(P[0].id)]);
    expect(s.rows).toHaveLength(P.length - 1);
  });

  it("treats a cleared payment (null) as unpaid, and an unknown method as none", () => {
    const ev = { ...EV, buyInPaid: { [P[0].id]: null, [P[1].id]: { at: 5, how: "bitcoin" } } };
    const s = buyInStatus(ev);
    expect(s.rows[0].paid).toBe(false);
    expect(s.rows[1]).toMatchObject({ paid: true, how: null });
    expect(s.strays).toEqual([]);
  });

  it("doesn't owe a buy-in for an opted-out player", () => {
    const ev = { ...EV, optOuts: [P[2].id] };
    const s = buyInStatus(ev);
    expect(s.rows[2].inPot).toBe(false);
    expect(s.owed.map((p) => p.id)).not.toContain(P[2].id);
    expect(s.expected).toBe((P.length - 1) * 100);
  });

  it("copes with an empty weekend and a missing buy-in", () => {
    const s = buyInStatus({});
    expect(s).toMatchObject({ amount: 0, expected: 0, collected: 0, owed: [], allPaid: false, strays: [] });
    expect(buyInAmount({ buyIn: 50 })).toBe(50);
    expect(buyInAmount({ weekendBuyIn: "120" })).toBe(120);
  });
});

describe("saving a payment", () => {
  it("writes only that player's field", () => {
    expect(markPaidFields(12, { how: "zelle", now: () => 99 })).toEqual({ "buyInPaid.12": { at: 99, how: "zelle" } });
    expect(markPaidFields(12, { how: "paypal-link", now: () => 99 })).toEqual({ "buyInPaid.12": { at: 99 } });
    expect(unmarkPaidFields(12)).toEqual({ "buyInPaid.12": null });
  });
  it("round-trips through applyFields", () => {
    const id = P[3].id;
    const after = applyFields(EV, markPaidFields(id, { how: "cash", now: () => 7 }));
    expect(buyInStatus(after).paidCount).toBe(1);
    expect(buyInStatus(applyFields(after, unmarkPaidFields(id))).paidCount).toBe(0);
  });
  it("never touches the settle-up ticks in event.paid", () => {
    const ev = { ...EV, paid: { "1_2_2500": { at: 1 } } };
    const after = applyFields(ev, markPaidFields(P[0].id, { now: () => 1 }));
    expect(after.paid).toEqual(ev.paid);
    expect(paymentPlan([{ fromId: 1, toId: 2, amount: 25 }], { paid: after.paid })[0].paid).toBe(true);
  });
});

describe("BuyInScreen", () => {
  it("shows the total and who owes", () => {
    const t = text(<BuyInScreen event={paidBy(P[0].id)} saveEvent={noop} canManage />);
    expect(t).toContain(`$100 of $${(buyInStatus(EV).expected).toLocaleString()}`);
    expect(t).toContain("Still to come from");
    expect(t).not.toMatch(/owe/i);
    expect(t).toContain(P[1].name);
    expect(t).toContain("Paid · Cash");
  });
  it("has no payment links or Venmo buttons", () => {
    const out = renderToStaticMarkup(<BuyInScreen event={EV} saveEvent={noop} canManage />);
    expect(out).not.toMatch(/<a\s/);
    expect(out).not.toMatch(/venmo/i);
  });
  it("is read-only when archived or for a golfer", () => {
    for (const props of [{ canManage: true, archived: true }, { canManage: false }]) {
      const out = renderToStaticMarkup(<BuyInScreen event={EV} saveEvent={noop} {...props} />);
      const buttons = out.match(/<button[^>]*>/g) || [];
      expect(buttons.length).toBeGreaterThan(0);
      expect(buttons.every((b) => b.includes("disabled"))).toBe(true);
    }
  });
  it("renders an empty weekend", () => {
    expect(text(<BuyInScreen event={{}} saveEvent={noop} canManage />)).toContain("No players yet");
  });
});
