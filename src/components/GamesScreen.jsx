import { useState } from "react";
import { CREAM, G, GO, M, FB, FD } from "../constants/theme";
import { roundIds } from "../lib/rounds";
import { coursesFor } from "../lib/courses";
import { buyInStatus } from "../lib/buyIn";
import { formatDay, isIsoDate } from "../lib/weather";
import { roundTitle, roundShort } from "../lib/setupPage";
import { METHODS, methodOf, strokesPreview, shortCourse } from "../lib/hcpMethod";
import {
  POTS, moneyPlan, gapText, dollars, parseDollars, isOn, scatsByRound, scatsFields, bestBallByRound, bestBallFields, potFields, gameOnFields,
  splitEvenlyFields, birdiePool, birdiePoolFields, toggleOutFields, ctpHoleFields, ctpWinnerFields, buyInOpensOn,
} from "../lib/moneyPlan";
import { useSaver } from "../lib/useSaver";
import { SetupPage, SetupCard, Locked, Row, Fold, Toggle, SaveField } from "./setupUi";
import { button, input as field } from "./organizerStyles";

// The weekend's money: what comes in, where it goes, and how the games are
// played. Every change saves as it's made.
export default function GamesScreen({ event, saveEvent, library, onGo = null, archived = false, open = null }) {
  const saver = useSaver(event, saveEvent, { locked: archived });
  const { save } = saver;
  const players = event.players || [];
  const ids = roundIds(event);
  const courses = coursesFor(event, library);
  const plan = moneyPlan(event);
  const paid = buyInStatus(event);
  const scats = scatsByRound(event);
  const pool = birdiePool(event);
  const outs = event.optOuts || [];
  const poolOuts = event.birdieOptOuts || [];
  const opens = buyInOpensOn(event);
  const nameOf = (id) => players.find((p) => p.id === id)?.name;
  const inPool = players.filter((p) => !poolOuts.includes(p.id)).length;
  const onCount = POTS.filter((p) => isOn(event, p.id)).length;
  const holesOn = ids.reduce((t, r) => t + (event.games?.ctp?.holes?.[r] || []).length, 0);

  return (
    <SetupPage title="Pots and buy-in" sub={`${plan.players} player${plan.players === 1 ? "" : "s"} at ${dollars(plan.buyIn)}`} saver={saver}>
      <section style={{ background: "#17512f", color: "#fff", borderRadius: "14px", padding: "13px 16px", marginTop: "12px" }}>
        <div style={{ fontFamily: FD, fontSize: "42px", fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: "lining-nums tabular-nums" }}>{dollars(plan.collected)}</div>
        <div style={{ fontSize: "15px", color: "#d5e5da" }}>{gapText(plan)}</div>
      </section>

      <Locked off={archived}>
        {plan.gap > 0 && plan.collected > 0 && (
          <button type="button" onClick={() => save((e) => ({ tripExtras: moneyPlan(e).extras + moneyPlan(e).gap }), `${dollars(plan.gap)} put in trip extras`)}
            style={{ ...button("secondary"), color: G, width: "100%", minHeight: "46px", marginTop: "10px", fontSize: "15px" }}>
            Put {dollars(plan.gap)} in trip extras
          </button>
        )}

        <SetupCard title="Coming in">
          <MoneyRow first label="Buy-in" sub="Each player, for the weekend" value={plan.buyIn}
            onSave={(v) => save({ weekendBuyIn: v }, `Buy-in is ${dollars(v)}`)} />
          <label style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "56px", borderTop: "1px solid #e3e8e1" }}>
            <span style={{ flex: "0 0 auto", fontSize: "16px", fontWeight: 600, color: CREAM }}>Who holds it?</span>
            <select value={event.banker == null ? "" : String(event.banker)} aria-label="Who's holding the money"
              onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); save({ banker: v }, v == null ? "Nobody holds the money. Players pay each other" : `${nameOf(v)} is holding the money`); }}
              style={{ ...field, flex: 1, minWidth: 0, width: "auto" }}>
              <option value="">Nobody</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </SetupCard>

        <SetupCard title="Where it goes">
          {isOn(event, "scatts") && (
            <div style={{ paddingBottom: "8px" }}>
              <Row first label="Scats" right={dollars(plan.pots.scatts)} />
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(ids.length, 3)}, 1fr)`, gap: "8px" }}>
                {ids.map((r) => (
                  <div key={r}>
                    <div style={{ fontSize: "13px", color: M, marginBottom: "3px" }}>{roundShort(event, r)}</div>
                    <Dollars label={`Scats, ${roundTitle(event, r)}`} value={scats[r]} style={{ width: "100%" }}
                      onSave={(v) => save((e) => scatsFields(e, { [r]: v }), `${roundTitle(event, r)} scats: ${dollars(v)}`)} />
                  </div>
                ))}
              </div>
            </div>
          )}
          {isOn(event, "bestBall") && (
            <div style={{ paddingBottom: "8px" }}>
              <Row label="Team best ball" sub="Each group is a team. $0 means it isn't played that day" right={dollars(plan.pots.bestBall)} />
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(ids.length, 3)}, 1fr)`, gap: "8px" }}>
                {ids.map((r) => (
                  <div key={r}>
                    <div style={{ fontSize: "13px", color: M, marginBottom: "3px" }}>{roundShort(event, r)}</div>
                    <Dollars label={`Team best ball, ${roundTitle(event, r)}`} value={bestBallByRound(event)[r]} style={{ width: "100%" }}
                      onSave={(v) => save((e) => bestBallFields(e, { [r]: v }), `${roundTitle(event, r)} best ball: ${dollars(v)}`)} />
                  </div>
                ))}
              </div>
            </div>
          )}
          {POTS.filter((p) => p.id !== "scatts" && p.id !== "bestBall" && isOn(event, p.id)).map((p) => (
            <MoneyRow key={p.id} label={p.label} value={plan.pots[p.id]} onSave={(v) => save((e) => potFields(e, p.id, v), `${p.label}: ${dollars(v)}`)} />
          ))}
          <MoneyRow label="Trip extras" sub={plan.extras && plan.players ? `About ${dollars(plan.extras / plan.players)} a player` : "Part of the buy-in, not a pot"} value={plan.extras}
            onSave={(v) => save({ tripExtras: v }, `Trip extras: ${dollars(v)}`)} />
        </SetupCard>
      </Locked>

      <SetupCard title="What players see">
        <Row first label="Pots" right={dollars(plan.pots.total)} />
        {plan.extras > 0 && <Row label="Trip extras" right={dollars(plan.extras)} />}
        <Locked off={archived}>
          <div style={{ borderTop: "1px solid #e3e8e1", padding: "9px 0 6px", display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: "16px", fontWeight: 600, color: CREAM }}>Buy-in appears</span>
              <span style={{ display: "block", fontSize: "13px", color: M }}>
                {opens ? `${formatDay(opens)}${event.buyInOpens ? "" : ", two weeks before"}` : "Now, until there's a first-round date"}
              </span>
            </span>
            <SaveField type="date" label="Day players first see the buy-in" value={opens} style={{ width: "158px" }}
              parse={(v) => (!v ? { ok: true, value: null } : isIsoDate(v) ? { ok: true, value: v } : { ok: false, error: "That isn't a real date." })}
              onSave={(v) => save({ buyInOpens: v }, v ? `Players see the buy-in from ${formatDay(v)}` : "Players see the buy-in two weeks before")} />
          </div>
        </Locked>
        {onGo && <Row label="Who has paid" right={`${paid.paidCount} of ${paid.potCount} ›`} onClick={() => onGo("buyins")} />}
      </SetupCard>

      <Locked off={archived}>
        <Fold title="Handicaps" open={open === "handicaps"} sub={METHODS.find((m) => m.id === methodOf(event.games?.useIndexHcp))?.label}>
          <HcpMethodPicker method={methodOf(event.games?.useIndexHcp)} players={players}
            onChange={(m) => save({ "games.useIndexHcp": m !== "course" }, `Playing off ${m === "course" ? "course handicap" : "handicap index"}`)}
            rounds={ids.map((r) => ({ id: r, course: courses[event.rounds?.[r]?.courseId] || null }))} />
        </Fold>

        <Fold title="Games" sub={`${onCount} of ${POTS.length} on`}>
          {POTS.map((p, i) => (
            <Toggle key={p.id} first={i === 0} label={p.label} on={isOn(event, p.id)}
              onChange={() => { const on = !isOn(event, p.id); save((e) => gameOnFields(e, p.id, on), `${p.label} ${on ? "on" : "off"}${!on && plan.pots[p.id] ? `. Its ${dollars(plan.pots[p.id])} has no place now` : ""}`); }} />
          ))}
          <button type="button" onClick={() => save(splitEvenlyFields, "Pots split evenly")} disabled={!onCount || plan.collected - plan.extras <= 0}
            style={{ ...button("secondary", !onCount || plan.collected - plan.extras <= 0), marginTop: "8px" }}>Split the pots evenly</button>
        </Fold>

        {isOn(event, "lowNet") && (
          <Fold title="Low net split" sub={(event.games?.lowNet?.payoutPcts || [50, 30, 20]).map((n) => `${n}%`).join(" / ")}>
            <PayoutSplit key={JSON.stringify(event.games?.lowNet?.payoutPcts || null)} pcts={event.games?.lowNet?.payoutPcts || [50, 30, 20]} pot={plan.pots.lowNet}
              onSave={(v) => save({ "games.lowNet.payoutPcts": v }, `Low net pays ${v.map((n) => `${n}%`).join(", ")}`)} />
          </Fold>
        )}

        {isOn(event, "ctp") && (
          <Fold title="Closest to the pin" sub={holesOn ? `${holesOn} hole${holesOn === 1 ? "" : "s"}` : "No holes picked"}>
            <CtpHoles event={event} courses={courses} ids={ids} save={save} nameOf={nameOf} />
          </Fold>
        )}

        <Fold title="Birdie pool" sub={pool.on ? `On, ${inPool} of ${players.length} in` : "Off"}>
          <Toggle first label="Birdie pool" sub="Settled between the players. Gross scores only" on={pool.on}
            onChange={() => save((e) => birdiePoolFields(!pool.on, birdiePool(e).rounds), `Birdie pool ${pool.on ? "off" : "on"}`)} />
          {pool.on && (
            <>
              <p style={small}>From each other player: birdie $1, eagle $5, hole in one $10.</p>
              {ids.map((r) => (
                <Toggle key={r} label={roundTitle(event, r)} on={pool.rounds[r]}
                  onChange={() => save((e) => birdiePoolFields(true, { ...birdiePool(e).rounds, [r]: !pool.rounds[r] }), `Birdie pool ${pool.rounds[r] ? "off" : "on"} for ${roundTitle(event, r)}`)} />
              ))}
              <p style={{ ...small, fontWeight: 700, color: CREAM }}>Who's in</p>
              {players.map((p) => (
                <Toggle key={p.id} label={p.name} on={!poolOuts.includes(p.id)}
                  onChange={() => save((e) => toggleOutFields(e, "birdieOptOuts", p.id), `${p.name} ${poolOuts.includes(p.id) ? "in" : "out of"} the birdie pool`)} />
              ))}
            </>
          )}
        </Fold>

        {players.length > 0 && (
          <Fold title="Who's in the games" sub={`${plan.players} of ${players.length}`}>
            <p style={small}>Anyone switched off pays no buy-in and can't win a pot. They can still play.</p>
            {players.map((p, i) => (
              <Toggle key={p.id} first={i === 0} label={p.name} on={!outs.includes(p.id)}
                onChange={() => save((e) => toggleOutFields(e, "optOuts", p.id), `${p.name} ${outs.includes(p.id) ? "in" : "out of"} the games`)} />
            ))}
          </Fold>
        )}
      </Locked>
    </SetupPage>
  );
}

const small = { fontSize: "13.5px", color: M, lineHeight: 1.45, margin: "4px 0 6px" };

function Dollars({ label, value, onSave, style }) {
  return (
    <div style={{ position: "relative" }}>
      <span aria-hidden="true" style={{ position: "absolute", left: "11px", top: "12px", fontSize: "15px", color: M }}>$</span>
      <SaveField label={`${label}, dollars`} value={Number(value) || 0} parse={parseDollars} onSave={onSave} inputMode="numeric" autoComplete="off"
        onFocus={(e) => e.target.select()} style={{ paddingLeft: "22px", textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums", ...style }} />
    </div>
  );
}

function MoneyRow({ label, sub, value, onSave, first = false }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "56px", padding: "5px 0", boxSizing: "border-box", borderTop: first ? "none" : "1px solid #e3e8e1" }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: "16px", fontWeight: 600, color: CREAM }}>{label}</span>
        {sub && <span style={{ display: "block", fontSize: "13px", color: M }}>{sub}</span>}
      </span>
      <Dollars label={label} value={value} onSave={onSave} style={{ width: "96px" }} />
    </div>
  );
}

// First, second and third. Held here until they add up to 100, so the payouts
// never run on a half-changed split.
function PayoutSplit({ pcts, pot, onSave }) {
  const [draft, setDraft] = useState(pcts.map(String));
  const nums = draft.map((d) => Number(d) || 0);
  const sum = nums.reduce((a, b) => a + b, 0);
  const changed = JSON.stringify(nums) !== JSON.stringify(pcts.map(Number));
  const done = () => { if (sum === 100 && changed) onSave(nums); };
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
        {["1st", "2nd", "3rd"].map((place, i) => (
          <label key={place} style={{ fontSize: "13px", color: M }}>{place}, %
            <input value={draft[i] ?? ""} aria-label={`${place} place percent`} inputMode="numeric" autoComplete="off" onFocus={(e) => e.target.select()}
              onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 3); setDraft((d) => ["", "", ""].map((_, j) => (j === i ? v : d[j] ?? "0"))); }}
              onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} style={{ ...field, marginTop: "3px", textAlign: "center", fontWeight: 700 }} />
            <span style={{ display: "block", textAlign: "center", marginTop: "3px" }}>{dollars((pot * (nums[i] || 0)) / 100)}</span>
          </label>
        ))}
      </div>
      <div role="status" style={{ fontSize: "13.5px", color: sum === 100 ? M : GO, fontWeight: 600, marginTop: "6px" }}>
        {sum === 100 ? "Adds up to 100%" : `Adds up to ${sum}%. It saves when it reaches 100%`}
      </div>
    </>
  );
}

function CtpHoles({ event, courses, ids, save, nameOf }) {
  const [round, setRound] = useState(ids[0]);
  const course = courses[event.rounds?.[round]?.courseId];
  const par3s = (course?.par || []).map((p, i) => ({ i, p: Number(p) })).filter((h) => h.p === 3);
  const on = event.games?.ctp?.holes?.[round] || [];
  const day = roundTitle(event, round);
  return (
    <>
      <div className="round-tabs" style={{ marginBottom: "4px" }}>
        {ids.map((r) => (
          <button key={r} type="button" aria-pressed={r === round} onClick={() => setRound(r)} className={`round-tab${r === round ? " active" : ""}`} style={{ minHeight: "44px" }}>{roundShort(event, r)}</button>
        ))}
      </div>
      {!par3s.length && <p style={small}>{course ? "No par 3s on this course." : `Pick ${day}'s course first.`}</p>}
      {par3s.map(({ i }, n) => (
        <div key={i}>
          <Toggle first={n === 0} label={`Hole ${i + 1}`} on={on.includes(i)}
            onChange={() => save((e) => ctpHoleFields(e, round, i), `${day}, hole ${i + 1} ${on.includes(i) ? "off" : "on"}`)} />
          {on.includes(i) && (
            <select aria-label={`${day}, hole ${i + 1} winner`} value={event.games?.ctp?.results?.[round]?.[i] || ""} style={{ ...field, marginBottom: "8px" }}
              onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); save(ctpWinnerFields(round, i, v), v == null ? `${day}, hole ${i + 1}: no winner` : `${day}, hole ${i + 1}: ${nameOf(v)}`); }}>
              <option value="">No winner yet</option>
              {(event.players || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>
      ))}
    </>
  );
}

/** Course handicap or index — a two-way switch with what it does to a few players' strokes. */
export function HcpMethodPicker({ method, onChange, players, rounds }) {
  const rows = strokesPreview(players, rounds, method);
  const current = METHODS.find((m) => m.id === method);
  return (
    <div style={{ padding: "6px 0 4px" }}>
      <div role="radiogroup" aria-label="Handicap method"
        style={{ display: "flex", background: "rgba(0,0,0,0.05)", borderRadius: "10px", padding: "3px", gap: "3px" }}>
        {METHODS.map((m) => {
          const on = m.id === method;
          return (
            <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(m.id)}
              style={{ flex: 1, padding: "9px 6px", border: "none", borderRadius: "8px", cursor: "pointer",
                fontFamily: FB, fontSize: "14px", fontWeight: on ? 700 : 500,
                background: on ? "#fff" : "transparent", color: on ? G : M,
                boxShadow: on ? "0 1px 3px rgba(0,0,0,0.15)" : "none" }}>
              {m.label}
            </button>
          );
        })}
      </div>
      <div style={{ fontSize: "12.5px", color: M, margin: "8px 2px 0" }}>{current?.sub}</div>
      {rows.length > 0 && (
        <table style={{ width: "100%", marginTop: "12px", borderCollapse: "collapse", fontSize: "13px", fontVariantNumeric: "tabular-nums" }}>
          <thead>
            <tr style={{ color: M, fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              <th style={{ textAlign: "left", fontWeight: 600, padding: "3px 2px" }}>Strokes</th>
              <th style={{ textAlign: "right", fontWeight: 600, padding: "3px 4px" }}>Index</th>
              {rounds.map((r) => (
                <th key={r.id} style={{ textAlign: "right", fontWeight: 600, padding: "3px 2px", whiteSpace: "nowrap" }}>
                  {r.course ? shortCourse(r.course) : `R${r.id}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={{ borderTop: "1px solid #e3e8e1" }}>
                <td style={{ padding: "5px 2px", color: CREAM, whiteSpace: "nowrap" }}>{p.name}</td>
                <td style={{ padding: "5px 4px", textAlign: "right", color: M }}>{p.index == null ? "—" : p.index.toFixed(1)}</td>
                {p.strokes.map((s, i) => (
                  <td key={i} style={{ padding: "5px 2px", textAlign: "right", color: CREAM, fontWeight: 600 }}>{s ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div style={{ fontSize: "11.5px", color: M, marginTop: "8px" }}>Applies to every game and the board as soon as you switch.</div>
    </div>
  );
}
