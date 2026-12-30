import { useState } from "react";
import { CREAM, G, M, FB } from "../constants/theme";
import { groupsByScore, nameList, tieText } from "../lib/finalGroups";
import {
  groupList, toPairingsObject, addToGroup, removeFromGroups, unassignedPlayers, groupsNeeded, DEFAULT_GROUP_SIZE,
  fairGroups, keptPairs, sharedGroups, repeatCount, swapPlayers, groupAverage,
} from "../lib/pairings";
import { roundIds } from "../lib/rounds";
import { coursesFor, roundStarted } from "../lib/courses";
import { playersWithoutIndex } from "../lib/weekendSetup";
import { roundTitle, byStandings, standingsWait } from "../lib/setupPage";
import { useSaver } from "../lib/useSaver";
import { SetupPage, SetupCard, Locked } from "./setupUi";
import { button } from "./organizerStyles";

// Who plays with whom, one day at a time. Tap two names to trade their places.
export default function PairingsScreen({ event, saveEvent, library = {}, round = null, archived = false }) {
  const saver = useSaver(event, saveEvent, { locked: archived });
  const ids = roundIds(event);
  const [active, setActive] = useState(ids.includes(Number(round)) ? Number(round) : ids[0]);
  const [picked, setPicked] = useState(null);
  const [okayed, setOkayed] = useState(null);      // round whose scores we've already asked about

  const players = event.players || [];
  const name = (id) => players.find((p) => String(p.id) === String(id))?.name;
  const day = roundTitle(event, active);
  const saved = groupList(event.pairings, active);
  const any = saved.some((g) => g.length);
  const groups = Array.from({ length: Math.max(groupsNeeded(players.length), saved.length, 1) }, (_, i) => saved[i] || []);
  const waiting = unassignedPlayers(players, event.pairings, active);
  const started = roundStarted(event, active);

  // The final round goes by the standings, so there's nothing to make until there are some.
  const final = byStandings(event, active);
  const byScore = final ? groupsByScore({ ...event, courses: coursesFor(event, library) }) : null;
  const split = (gs) => gs.map((g) => g.map(String).sort().join()).join("/");
  const matches = !!byScore && split(saved) === split(groupList({ 1: byScore.groups }, 1));

  const keep = keptPairs(event);
  const otherDays = ids.filter((r) => r !== active && !byStandings(event, r));
  const seen = sharedGroups(event.pairings, otherDays);
  const repeats = any && !final ? repeatCount(groups, seen, keep) : 0;
  const noIndex = playersWithoutIndex(event);

  function write(next, label) {
    setPicked(null);
    saver.save({ [`pairings.${active}`]: Array.isArray(next) ? toPairingsObject(next) : next }, label);
  }
  // Scores belong to players, not groups, so they're safe — but a card that's
  // been signed was signed by the group as it was.
  function okToChange(what) {
    if (!started || okayed === active) return true;
    const ok = window.confirm(`${day} already has scores. The scores stay with each player, but any signed card in a group that changes will need signing again. ${what}?`);
    if (ok) setOkayed(active);
    return ok;
  }
  function make() {
    if (any && started && !window.confirm(`${day} already has groups and scores. Replace the groups? Scores stay with each player.`)) return;
    if (final) {
      if (byScore.short.length && !window.confirm(`${nameList(byScore.short.map((p) => p.name))} ${byScore.short.length === 1 ? "doesn't" : "don't"} have every round in yet, so they'd go last. Group by score anyway?`)) return;
      write(byScore.groups, `${day} grouped by score`);
    }
    else write(fairGroups(players, { keep, seen, avoid: any ? saved : null }), any ? `${day} mixed up again` : `${day} groups made`);
  }
  function tap(id) {
    if (picked === null) { setPicked(id); return; }
    if (picked === id) { setPicked(null); return; }
    const next = swapPlayers(groups, picked, id);
    if (next === groups) { setPicked(id); return; }
    if (okToChange("Trade places")) write(next, `${name(picked)} and ${name(id)} traded places`);
  }
  const waits = final && !any && !byScore;
  const pickedIn = picked !== null && groups.some((g) => g.includes(picked));
  const chip = (id) => (
    <Chip key={id} on={picked === id} onClick={() => tap(id)}>{name(id) || "Not playing now"}</Chip>
  );

  return (
    <SetupPage title={`${day} groups`} saver={saver}
      sub={waits ? null : "Tap two names to swap them"}>
      {ids.length > 1 && (
        <div role="tablist" aria-label="Day" style={{ display: "flex", gap: "6px", overflowX: "auto", scrollbarWidth: "none", marginTop: "10px" }}>
          {ids.map((r) => (
            <button key={r} type="button" role="tab" aria-selected={r === active} onClick={() => { setActive(r); setPicked(null); }}
              style={{ flex: "1 0 auto", minHeight: "44px", padding: "0 12px", borderRadius: "999px", cursor: "pointer", fontFamily: FB, fontSize: "14px", fontWeight: 600, whiteSpace: "nowrap",
                border: `1px solid ${r === active ? G : "#c8d0c8"}`, background: r === active ? G : "#fff", color: r === active ? "#fff" : CREAM }}>
              {roundTitle(event, r)}
            </button>
          ))}
        </div>
      )}

      {waits ? (
        <SetupCard>
          <div style={{ fontSize: "16px", fontWeight: 600, color: CREAM, padding: "6px 0 2px" }}>{standingsWait(event)}</div>
          <div style={{ fontSize: "14px", color: M, lineHeight: 1.45, paddingBottom: "4px" }}>Leaders play together. {TIES} The button works once there are full rounds in.</div>
          <button type="button" disabled style={{ ...button("primary"), width: "100%", minHeight: "48px", margin: "10px 0 4px", fontSize: "16px", opacity: 0.45, cursor: "default" }}>Group by score</button>
        </SetupCard>
      ) : (
        <Locked off={archived}>
          {groups.map((g, i) => {
            const avg = groupAverage(g, players);
            return (
              <SetupCard key={i} title={`Group ${i + 1}`} right={avg == null ? null : `Average ${avg.toFixed(1)}`}>
                <div style={chips}>
                  {g.map(chip)}
                  {picked !== null && !g.includes(picked) && g.length < DEFAULT_GROUP_SIZE && (
                    <Chip ghost onClick={() => { if (okToChange("Move them")) write(addToGroup(groups, i, picked), `${name(picked)} moved to group ${i + 1}`); }}>+ Put here</Chip>
                  )}
                  {!g.length && picked === null && <span style={{ fontSize: "14px", color: M, padding: "9px 0" }}>Nobody yet</span>}
                </div>
              </SetupCard>
            );
          })}
          {(waiting.length > 0 || pickedIn) && (
            <SetupCard title="Not in a group" right={waiting.length ? String(waiting.length) : null}>
              <div style={chips}>
                {waiting.map((p) => chip(p.id))}
                {pickedIn && <Chip ghost onClick={() => { if (okToChange("Take them out")) write(removeFromGroups(groups, picked), `${name(picked)} taken out of the groups`); }}>+ Put here</Chip>}
              </div>
            </SetupCard>
          )}

          {picked !== null && <p style={fine}>{name(picked)} is picked. Tap anyone to trade places.</p>}
          {players.length > 1 && (
            <button type="button" onClick={make} disabled={final && !byScore}
              style={{ ...button(any ? "secondary" : "primary"), width: "100%", minHeight: "48px", marginTop: "12px", fontSize: "16px", ...(any ? { color: G } : {}) }}>
              {final ? (any ? "Group by score again" : "Group by score") : any ? "Mix them up again" : "Make groups"}
            </button>
          )}
          <p style={fine}>
            {final ? `Leaders play together, in the first group. ${TIES} Anyone missing a round goes last.`
              : "One player from each quarter of the field in every group, with the averages kept close and few repeat partners."}
            {repeats > 0 && ` ${repeats} pair${repeats === 1 ? "" : "s"} also play${repeats === 1 ? "s" : ""} together another day.`}
            {!final && noIndex.length > 0 && ` No index for ${noIndex.map((p) => p.name).join(", ")}, so they count as the middle of the field.`}
          </p>
          {final && byScore && (!any || matches) && byScore.ties.map((t) => <p key={t.group} style={fine}>{tieText(t)}</p>)}
          {final && any && byScore && !matches && !started && !archived && <p style={fine}>These groups don't match the scores now. Someone was moved, or a score changed.</p>}
          {!final && <KeepTogether event={event} saver={saver} name={name} />}
        </Locked>
      )}
    </SetupPage>
  );
}

const TIES = "Ties go to the better net score the day before, then the better finish.";
const chips = { display: "flex", flexWrap: "wrap", gap: "7px", margin: "6px 0 3px" };
const fine = { fontSize: "13px", color: M, lineHeight: 1.45, margin: "10px 2px 0" };

function Chip({ on = false, ghost = false, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ghost ? undefined : on}
      style={{ minHeight: "44px", padding: "0 13px", borderRadius: "10px", cursor: "pointer", fontFamily: FB, fontSize: "15px", fontWeight: 600, whiteSpace: "nowrap", touchAction: "manipulation",
        maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis",
        border: ghost ? `1px dashed ${G}` : "1px solid transparent", background: on ? G : ghost ? "transparent" : "#eef1ec", color: on ? "#fff" : ghost ? G : CREAM }}>
      {children}
    </button>
  );
}

// Pairs who are always put in the same group — someone new with someone he knows.
function KeepTogether({ event, saver, name }) {
  const [picking, setPicking] = useState(null);    // null, or the ids tapped so far
  const pairs = keptPairs(event);
  const players = event.players || [];
  const has = (a, b) => pairs.some((p) => p.includes(a) && p.includes(b));

  function tap(id) {
    if (picking.includes(id)) { setPicking(picking.filter((x) => x !== id)); return; }
    if (!picking.length) { setPicking([id]); return; }
    const [a] = picking;
    setPicking(null);
    if (!has(a, id)) saver.save((e) => ({ keepTogether: [...(e.keepTogether || []), { ids: [a, id] }] }), `${name(a)} and ${name(id)} will be kept together`);
  }
  const drop = ([a, b]) => saver.save((e) => ({
    keepTogether: (e.keepTogether || []).filter((k) => !((k?.ids || []).map(String).includes(String(a)) && (k?.ids || []).map(String).includes(String(b)))),
  }), `${name(a)} and ${name(b)} can be split up`);

  return (
    <SetupCard title="Keep together">
      {pairs.map((p, i) => (
        <div key={p.join("-")} style={{ display: "flex", alignItems: "center", minHeight: "46px", borderTop: i ? "1px solid #e3e8e1" : "none" }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: "16px", fontWeight: 600, color: CREAM, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name(p[0])} and {name(p[1])}</span>
          <button type="button" onClick={() => drop(p)} aria-label={`Stop keeping ${name(p[0])} and ${name(p[1])} together`} style={plain}>Remove</button>
        </div>
      ))}
      {picking ? (
        <>
          <div style={{ fontSize: "14px", color: M, marginTop: "4px" }}>{picking.length ? `${name(picking[0])} and who else?` : "Tap two names"}</div>
          <div style={chips}>{players.map((p) => <Chip key={p.id} on={picking.includes(p.id)} onClick={() => tap(p.id)}>{p.name}</Chip>)}</div>
          <button type="button" onClick={() => setPicking(null)} style={plain}>Cancel</button>
        </>
      ) : (
        <>
          {!pairs.length && <div style={{ fontSize: "14px", color: M, lineHeight: 1.45 }}>Two people who should always share a group when groups are made.</div>}
          <button type="button" onClick={() => setPicking([])} style={plain}>Add a pair</button>
        </>
      )}
    </SetupCard>
  );
}
const plain = { border: "none", background: "transparent", minHeight: "44px", padding: "0 10px 0 0", color: G, fontFamily: FB, fontSize: "15px", fontWeight: 600, cursor: "pointer" };
