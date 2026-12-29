import { useState } from "react";
import { G, GO, R, M, CREAM, GOLD, FD, FB } from "../constants/theme";
import { roundIds } from "../lib/rounds";
import {
  tripPhase, datesText, shortDate, weekday, countdownText, myRounds, myStanding, myMoney,
  previousRound, roundRecap, thePots, toParText, ordinal, moneyText, loadMe, saveMe, rememberScoringCard,
} from "../lib/myTrip";

// Built around the person holding the phone. Before the trip: how long to go,
// what they get on each course, what's in the pots. On a golf day: today's
// round, their group and one big button to score it, then where they stand and
// what they've won. Afterwards: how they finished.
//
// Slots for cards built elsewhere:
//   tripInfo — <TripInfoCard /> (src/components/TripInfoCard.jsx)
//   weather  — <WeatherCard />  (src/components/WeatherCard.jsx)
// Pass the rendered element; nothing is shown when they're left out.
export default function HomeScreen({
  event, library = {}, weekendId, weekendLabel = "", archived = false, today = new Date(),
  onGo = () => {}, tripInfo = null, weather = null, myIndex = null, store,
}) {
  const players = event?.players || [];
  const [, bump] = useState(0);
  const [changing, setChanging] = useState(false);
  const meId = loadMe(weekendId, players, store);
  const me = players.find((p) => p.id === meId) || null;
  const name = event?.name || weekendLabel || "This weekend";

  if (!players.length) {
    return (
      <Page>
        <h1 style={h1}>{name}</h1>
        <section style={card}>
          <div style={{ fontSize: "15px", color: M, lineHeight: 1.45 }}>No players on this weekend yet. The organizer adds them under More › Players.</div>
        </section>
        {tripInfo}
      </Page>
    );
  }

  if (!me || changing) {
    return (
      <WhoAreYou players={players} current={meId} name={name}
        onPick={(id) => { saveMe(weekendId, id, store); setChanging(false); bump((n) => n + 1); }}
        onCancel={me ? () => setChanging(false) : null} />
    );
  }

  const phase = tripPhase(event, library, { today, archived });
  const dates = datesText(event);
  const first = (me.name || "").split(" ")[0];

  return (
    <Page>
      <h1 style={{ ...h1, ...one }}>Hi, {first}</h1>
      <div style={{ display: "flex", gap: "10px", alignItems: "baseline", margin: "2px 0 16px", minWidth: 0 }}>
        <span style={{ ...one, fontSize: "15px", color: M, minWidth: 0 }}>{name}{dates ? ` · ${dates}` : ""}</span>
        <button onClick={() => setChanging(true)} style={linkBtn}>Not {first}?</button>
      </div>

      {phase.phase === "before" && <Before event={event} library={library} me={me} phase={phase} dates={dates} tripInfo={tripInfo} weather={weather} myIndex={myIndex} />}
      {phase.phase === "during" && <During event={event} library={library} me={me} phase={phase} onGo={onGo} tripInfo={tripInfo} weather={weather} />}
      {phase.phase === "after" && <After event={event} library={library} me={me} onGo={onGo} />}
    </Page>
  );
}

// myIndex: (me) => <MyIndexCard …/> — lets a player send a new index before the trip.
function Before({ event, library, me, phase, dates, tripInfo, weather, myIndex }) {
  const rounds = myRounds(event, library, me.id);
  const pots = thePots(event);
  const n = (event.players || []).length;
  return (
    <>
      <section style={card} data-home="countdown">
        <div style={eyebrow}>The trip</div>
        {phase.daysToGo != null ? (
          <div style={{ fontFamily: FD, fontSize: "34px", fontWeight: 700, color: CREAM, lineHeight: 1.1, margin: "6px 0 2px" }}>{countdownText(phase.daysToGo)}</div>
        ) : (
          <div style={{ fontSize: "18px", fontWeight: 700, color: CREAM, margin: "6px 0 2px" }}>Getting ready</div>
        )}
        <div style={{ fontSize: "15px", color: M }}>
          {[dates, `${n} player${n === 1 ? "" : "s"}`, `${rounds.length} round${rounds.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
        </div>
      </section>

      {tripInfo}
      {weather}
      {typeof myIndex === "function" ? myIndex(me) : null}

      <section style={card} data-home="strokes">
        <div style={eyebrow}>Your strokes</div>
        <div style={{ display: "grid", marginTop: "6px" }}>
          {rounds.map((r, i) => (
            <div key={r.roundId} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 0", borderTop: i ? "1px solid #e8ece6" : "none" }}>
              <div style={{ width: "44px", flexShrink: 0 }}>
                <div style={{ fontSize: "13px", fontWeight: 700, color: GOLD, whiteSpace: "nowrap" }}>{r.date ? weekday(r.date) : `R${r.roundId}`}</div>
                {r.date && <div style={{ fontSize: "11px", color: M, whiteSpace: "nowrap" }}>R{r.roundId}</div>}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ ...one, fontSize: "15px", fontWeight: 600, color: CREAM }}>{r.courseName || "Course to come"}</div>
                <div style={{ ...one, fontSize: "13px", color: M }}>{r.tees ? `${r.tees} tees` : r.course ? "" : "Not picked yet"}</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: "11px", color: M, whiteSpace: "nowrap" }}>you get</div>
                <div style={{ fontSize: "22px", fontWeight: 700, color: CREAM, fontVariantNumeric: "tabular-nums" }}>{r.strokes ?? "–"}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Pots pots={pots} />
    </>
  );
}

function Pots({ pots }) {
  const lines = [
    ...pots.scatsByRound.map((x) => [`Scats · Round ${x.roundId}`, x.pot]),
    ...(!pots.scatsByRound.length && pots.scats ? [["Scats", pots.scats]] : []),
    ["Low net", pots.lowNet],
    ["Closest to the pin", pots.ctp],
    ["Hole in one", pots.hio],
  ].filter(([, v]) => v > 0);
  if (!pots.buyIn && !lines.length) return null;
  return (
    <section style={card} data-home="pots">
      <div style={eyebrow}>The pots</div>
      {pots.buyIn > 0 && (
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "6px 0 4px" }}>
          <span style={{ fontSize: "15px", fontWeight: 600, color: CREAM }}>Buy-in</span>
          <span style={{ fontSize: "22px", fontWeight: 700, color: CREAM }}>{moneyText(pots.buyIn)}</span>
        </div>
      )}
      {lines.map(([label, v]) => (
        <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: "10px", fontSize: "14px", color: M, padding: "3px 0" }}>
          <span style={one}>{label}</span><span style={{ fontVariantNumeric: "tabular-nums", color: CREAM }}>{moneyText(v)}</span>
        </div>
      ))}
    </section>
  );
}

function During({ event, library, me, phase, onGo, tripInfo, weather }) {
  const rounds = myRounds(event, library, me.id);
  const r = rounds.find((x) => x.roundId === phase.roundId) || null;
  const standing = myStanding(event, library, me.id);
  const money = myMoney(event, library, me.id);
  const prev = previousRound(event, library, phase.roundId);
  const recap = roundRecap(event, library, prev, me.id);
  const score = () => { rememberScoringCard(r?.roundId, r?.group?.index); onGo("scoring"); };

  return (
    <>
      {r ? (
        <section style={card} data-home="today">
          <div style={eyebrow}>{phase.golfDay ? "Today" : "Up next"} · Round {r.roundId} of {roundIds(event).length}</div>
          {r.date && <div style={{ fontSize: "14px", color: M, fontWeight: 600, marginTop: "2px" }}>{shortDate(r.date)}</div>}
          <div style={{ ...one, fontSize: "clamp(18px, 5.6vw, 22px)", fontWeight: 700, color: CREAM, lineHeight: 1.2, margin: "8px 0 2px" }}>{r.courseName || "Course to come"}</div>
          {r.tees && <div style={{ ...one, fontSize: "14px", color: M }}>{r.tees} tees</div>}
          <div style={{ display: "flex", gap: "22px", margin: "14px 0" }}>
            <Stat label="You get" value={r.strokes ?? "–"} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={statLabel}>Your group</div>
              <div style={{ ...one, fontSize: "16px", fontWeight: 600, color: CREAM, marginTop: "4px" }}>
                {r.group ? (r.group.others.length ? r.group.others.map((p) => p.name).join(", ") : "Just you") : "Not paired yet"}
              </div>
            </div>
          </div>
          <button onClick={score} style={cta}>Score my round</button>
        </section>
      ) : (
        <section style={card}>
          <div style={eyebrow}>No golf today</div>
          <div style={{ fontSize: "15px", color: M, marginTop: "4px" }}>Nothing on the schedule for today.</div>
        </section>
      )}

      {weather}
      {tripInfo}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "12px" }}>
        <button onClick={() => onGo("leaderboard")} style={tile} data-home="standing">
          <span style={statLabel}>Where you stand</span>
          {standing ? (
            <>
              <span style={tileValue}>{standing.tied ? "T" : ""}{ordinal(standing.position)}</span>
              <span style={tileSub}>of {standing.of} · {toParText(standing.netToPar)} net</span>
            </>
          ) : (
            <><span style={tileValue}>–</span><span style={tileSub}>Not on the board yet</span></>
          )}
        </button>
        <button onClick={() => onGo("winnings")} style={tile} data-home="money">
          <span style={statLabel}>Won so far</span>
          <span style={tileValue}>{money ? moneyText(money.won) : "–"}</span>
          <span style={tileSub}>{money && money.staked ? `${money.net >= 0 ? "up" : "down"} ${moneyText(Math.abs(money.net))} on the buy-in` : "Not in the games"}</span>
        </button>
      </div>

      {recap && <Recap recap={recap} onGo={onGo} />}
    </>
  );
}

function After({ event, library, me, onGo }) {
  const standing = myStanding(event, library, me.id);
  const money = myMoney(event, library, me.id);
  const last = previousRound(event, library, null);
  const recap = roundRecap(event, library, last, me.id);
  return (
    <>
      <section style={card} data-home="final">
        <div style={eyebrow}>How you finished</div>
        {standing ? (
          <>
            <div style={{ fontFamily: FD, fontSize: "36px", fontWeight: 700, color: CREAM, lineHeight: 1.1, margin: "6px 0 0" }}>
              {standing.tied ? "T" : ""}{ordinal(standing.position)} <span style={{ fontSize: "20px", color: M, fontWeight: 600 }}>of {standing.of}</span>
            </div>
            <div style={{ fontSize: "15px", color: M }}>{toParText(standing.netToPar)} net for the weekend</div>
          </>
        ) : (
          <div style={{ fontSize: "15px", color: M, marginTop: "6px" }}>No scores for you this weekend.</div>
        )}
        {money && (
          <div style={{ display: "flex", gap: "22px", margin: "14px 0 0" }}>
            <Stat label="Won" value={moneyText(money.won)} />
            {money.staked > 0 && <Stat label={money.net >= 0 ? "Up" : "Down"} value={moneyText(Math.abs(money.net))} tone={money.net >= 0 ? G : R} />}
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "14px" }}>
          <button onClick={() => onGo("leaderboard")} style={ghost}>Final board</button>
          <button onClick={() => onGo("winnings")} style={ghost}>Settle up</button>
        </div>
      </section>
      {recap && <Recap recap={recap} onGo={onGo} />}
    </>
  );
}

function Recap({ recap, onGo }) {
  return (
    <button onClick={() => onGo("replay")} style={{ ...tile, width: "100%", marginBottom: "12px" }} data-home="recap">
      <span style={statLabel}>Round {recap.roundId} · {recap.courseName}</span>
      {recap.mine ? (
        <span style={{ ...one, fontSize: "16px", fontWeight: 700, color: CREAM }}>
          You shot {recap.mine.gross}{recap.mine.complete ? "" : ` thru ${recap.mine.thru}`} · {toParText(recap.mine.netToPar)} net
          {recap.mine.position ? ` · ${recap.mine.tied ? "T" : ""}${ordinal(recap.mine.position)}` : ""}
        </span>
      ) : (
        <span style={{ fontSize: "15px", color: M }}>You didn't play this one</span>
      )}
      {recap.lowNet && (
        <span style={{ ...tileSub, ...one }}>Low net: {recap.lowNet.player.name} {toParText(recap.lowNet.netToPar)}</span>
      )}
    </button>
  );
}

function WhoAreYou({ players, current, name, onPick, onCancel }) {
  const sorted = [...players].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return (
    <Page>
      <h1 style={{ ...h1, margin: "0 0 4px" }}>Who are you?</h1>
      <p style={{ fontSize: "15px", color: M, margin: "0 0 14px", lineHeight: 1.45 }}>
        Pick your name and Home shows your strokes, your group and your money for {name}. This phone remembers it.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px" }}>
        {sorted.map((p) => (
          <button key={p.id} onClick={() => onPick(p.id)} aria-pressed={p.id === current}
            style={{ ...tile, minHeight: "52px", justifyContent: "center", borderColor: p.id === current ? G : "#dfe5dd" }}>
            <span style={{ ...one, fontSize: "16px", fontWeight: 700, color: CREAM }}>{p.name}</span>
          </button>
        ))}
      </div>
      {onCancel && <button onClick={onCancel} style={{ ...linkBtn, marginTop: "14px" }}>Cancel</button>}
    </Page>
  );
}

function Page({ children }) {
  return <div style={{ maxWidth: "560px", margin: "0 auto", padding: "18px 16px 24px" }}>{children}</div>;
}

function Stat({ label, value, tone = CREAM }) {
  return (
    <div style={{ flexShrink: 0 }}>
      <div style={statLabel}>{label}</div>
      <div style={{ fontSize: "24px", fontWeight: 700, color: tone, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

const one = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const h1 = { fontFamily: FD, fontSize: "30px", fontWeight: 700, color: CREAM, margin: 0 };
const card = { background: "#fff", border: "1px solid #dfe5dd", borderRadius: "16px", padding: "16px", marginBottom: "12px" };
const eyebrow = { fontSize: "12px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const statLabel = { display: "block", fontSize: "11px", fontWeight: 600, letterSpacing: ".07em", textTransform: "uppercase", color: M, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const cta = { display: "block", width: "100%", padding: "15px", border: "none", borderRadius: "12px", background: G, color: "#fff", fontFamily: FB, fontSize: "17px", fontWeight: 700, cursor: "pointer", touchAction: "manipulation" };
const ghost = { padding: "11px", borderRadius: "10px", border: `1px solid ${G}55`, background: "#fff", color: G, fontFamily: FB, fontSize: "15px", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" };
const tile = { background: "#fff", border: "1px solid #dfe5dd", borderRadius: "14px", padding: "12px 14px", textAlign: "left", cursor: "pointer", fontFamily: FB, display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 };
const tileValue = { fontSize: "24px", fontWeight: 700, color: CREAM, whiteSpace: "nowrap" };
const tileSub = { fontSize: "13px", color: M, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const linkBtn = { border: "none", background: "transparent", padding: 0, color: GO, fontFamily: FB, fontSize: "13px", fontWeight: 600, cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap", flexShrink: 0 };
