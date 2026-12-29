import { CREAM, M } from "../constants/theme";
import { calcLowNet, calcCTP, calcHIOBonus, calcBirdiePool, birdiePoolPlayers } from "../lib/golfLogic";
import { roundIds } from "../lib/rounds";
import { roundScats, roundName, dollars, count, birdiePoolOn } from "../lib/moneyView";
import { bestBallRound, bestBallRounds, teamName } from "../lib/bestBall";
import { toParText } from "../lib/myTrip";
import { Card, Row, Fine } from "./moneyUi";

const TYPE = { hio: "ace", eagle: "eagle", birdie: "birdie" };

// How each pot was won, for anyone who wants to check it.
export default function PotDetails({ event }) {
  const ids = roundIds(event);
  const players = event.players || [];
  const nameOf = (id) => players.find((p) => String(p.id) === String(id))?.name || "?";
  const g = event.games || {};
  const ln = calcLowNet(event);
  const ctp = calcCTP(event);
  const hio = g.hio?.enabled && g.hio?.pot ? calcHIOBonus(event) : null;

  const pool = birdiePoolPlayers(event);
  const birdies = birdiePoolOn(event) ? ids
    .filter((r) => g.birdiePool === true || g.birdiePool?.[r] !== false)
    .map((r) => ({ r, course: event.courses?.[event.rounds?.[r]?.courseId] }))
    .filter((x) => x.course)
    .map(({ r, course }) => ({ r, ...calcBirdiePool(event.rounds[r].scores || {}, course, pool) })) : [];
  const balance = pool
    .map((p) => ({ p, n: birdies.reduce((t, b) => t + (b.netBalance[p.id] || 0), 0) }))
    .sort((a, b) => b.n - a.n);

  const scats = ids.map((r) => roundScats(event, r)).filter(Boolean);
  const balls = bestBallRounds(event).map((r) => bestBallRound(event, r));
  return (
    <>
      {scats.length > 0 && (
        <Card title="Scats">
          {scats.map((r, i) => (
            <Row key={r.roundId} first={!i} name={roundName(event, r.roundId)}
              sub={Object.entries(r.holeWinners).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${nameOf(id)} ${n}`).join(" · ") || "No holes won"}
              value={r.totalScatts ? `${count(r.totalScatts, "scat")}, $${Math.round(r.scattValue)} each` : null} plain />
          ))}
        </Card>
      )}

      {ln.positions.length > 0 && (
        <Card title="Low net">
          {ln.positions.map((group, i) => ({ group, place: 1 + ln.positions.slice(0, i).flat().length }))
            .filter(({ group }) => ln.payouts[group[0].player.id] > 0)
            .map(({ group, place }, i) => group.map((r, j) => (
              <Row key={r.player.id} first={!i && !j} name={`${group.length > 1 ? "T" : ""}${place} ${r.player.name}`}
                sub={`${r.total} net`} value={dollars(ln.payouts[r.player.id])} />
            )))}
        </Card>
      )}

      {balls.length > 0 && (
        <Card title="Team best ball">
          {balls.flatMap((b, i) => (b.winners.length ? b.winners.map((t, j) => (
            <Row key={`${b.roundId}-${t.index}`} first={!i && !j} name={`${roundName(event, b.roundId)} ${toParText(t.toPar)}`} sub={teamName(t)} value={`${dollars(b.share[t.players[0].id])} each`} />
          )) : [<Row key={b.roundId} first={!i} name={roundName(event, b.roundId)} sub="No team finished" />]))}
        </Card>
      )}

      {ctp.pot > 0 && (
        <Card title="Closest to the pin">
          {ids.flatMap((r) => (g.ctp?.holes?.[r] || []).map((h) => {
            const id = ctp.ctpResults?.[r]?.[h];
            const feet = g.ctp?.distances?.[r]?.[h];
            return <Row key={`${r}-${h}`} name={`${roundName(event, r)}, hole ${h + 1}`} sub={id ? `${nameOf(id)}${feet ? `, ${feet} ft` : ""}` : "Not recorded"} value={id ? dollars(ctp.perWin) : null} />;
          }))}
        </Card>
      )}

      {hio && (
        <Card title="Hole in one">
          {hio.hioWinners.length === 0 ? <Fine>No aces this time.</Fine> : hio.hioWinners.map((w, i) => (
            <Row key={i} first={!i} name={w.player.name} sub={`${roundName(event, w.round)}, hole ${w.hole}`} value={dollars(hio.perWinner)} />
          ))}
        </Card>
      )}

      {birdies.length > 0 && (
        <Card title="Birdie pool">
          {birdies.map((b, i) => (
            <Row key={b.r} first={!i} name={roundName(event, b.r)}
              sub={b.holesDetail.flatMap((h) => h.events.map((e) => `${e.scorerName} ${TYPE[e.type]} on ${h.hole}`)).join(" · ") || "No birdies"} />
          ))}
          <div style={{ marginTop: "8px", fontSize: "13px", fontWeight: 600, color: CREAM }}>Net balance</div>
          {balance.map(({ p, n }) => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "3px 0", color: M }}>
              <span>{p.name}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{n > 0 ? `+$${n}` : n < 0 ? `−$${-n}` : "$0"}</span>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
