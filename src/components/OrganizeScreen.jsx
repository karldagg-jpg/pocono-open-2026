import { roundIds } from "../lib/rounds";
import { coursesFor, roundCourseState } from "../lib/courses";
import { weekendReadiness } from "../lib/weekendSetup";
import { courseLines, groupsLine, roundTitle, byStandings } from "../lib/setupPage";
import { moneyPlan, gapText, dollars } from "../lib/moneyPlan";
import { pendingRequests } from "../lib/indexRequests";
import { datesText } from "../lib/myTrip";
import { autoPairRound3 } from "../lib/golfLogic";
import { METHODS, methodOf } from "../lib/hcpMethod";
import { lockStatus, driftText, lockRoundFields, unlockFields } from "../lib/handicapLock";
import { useSaver } from "../lib/useSaver";
import { SetupPage, SetupCard, Row } from "./setupUi";

// Everything to get a weekend ready, on one page: each day with its course and
// groups, then the people, the money and the notes. Each thing is changed on
// its own screen, except locking a day's handicaps, which is one tap here.
//   onGo(screen, { round, open }) opens one, at a day or a section of it.
export default function OrganizeScreen({ event, library = {}, saveEvent, archived = false, onGo, weekendLabel = "" }) {
  const saver = useSaver(event, saveEvent, { locked: archived });
  const courses = coursesFor(event, library);
  const checks = Object.fromEntries(weekendReadiness(event, courses, { expectedPlayers: Number(event?.expectedPlayers) || null }).items.map((i) => [i.id, i]));
  const players = event?.players || [];
  const target = Number(event?.expectedPlayers) || 0;
  const plan = moneyPlan(event);
  const waiting = pendingRequests(event).length;
  const standingsReady = !!autoPairRound3({ ...event, courses });

  return (
    <SetupPage title="Setup" sub={[event?.name || weekendLabel, datesText(event)].filter(Boolean).join(" · ")} saver={saver}>
      {roundIds(event).map((r) => {
        const st = roundCourseState(event, library, r);
        const course = courseLines(st.course);
        const groups = groupsLine(event, r);
        const waits = byStandings(event, r) && !groups.set && !standingsReady;
        const day = roundTitle(event, r);
        return (
          <SetupCard key={r} title={day} right={st.started ? "Has scores" : null}>
            <Row first label={course.name} sub={course.detail || (st.course ? null : "Nothing scores without one")} action={st.course ? "Change" : "Choose"}
              onClick={() => onGo("courses", { round: r })} aria-label={`${day} course: ${course.name}`} />
            <Row label="Groups" sub={groups.text} action={waits ? null : groups.set ? "Edit" : "Set"}
              onClick={waits ? undefined : () => onGo("pairings", { round: r })} />
            <LockRow event={event} library={library} round={r} day={day} saver={saver} />
          </SetupCard>
        );
      })}
      <SetupCard>
        <Row first label="Players" right={players.length < target ? `${players.length} of ${target} ›` : `${players.length} ›`} onClick={() => onGo("setup")}
          sub={[waiting && `${waiting} index update${waiting === 1 ? "" : "s"} waiting`, checks.indexes && `No index yet: ${checks.indexes.detail.replace(" would play off scratch.", "")}`].filter(Boolean).join(" · ") || null} />
        <Row label="Pots and buy-in" sub={plan.collected && !plan.gap ? null : gapText(plan)} right={`${dollars(plan.collected)} ›`} onClick={() => onGo("games")} />
        <Row label="Handicaps" sub={METHODS.find((m) => m.id === methodOf(event?.games?.useIndexHcp))?.label} right="›" onClick={() => onGo("games", { open: "handicaps" })} />
        <Row label="Trip info" right="›" onClick={() => onGo("tripinfo")} />
        <Row label="Advanced" sub="PINs, course library, backup" right="›" onClick={() => onGo("advanced")} />
      </SetupCard>
    </SetupPage>
  );
}

// Locking keeps the day on the indexes it was played off, whatever changes later.
function LockRow({ event, library, round, day, saver }) {
  const lock = lockStatus(event, round);
  const sub = !lock.locked ? (event?.requireSignOff ? "Lock when every card is signed" : "Not locked")
    : lock.drifted.length ? `Locked · ${driftText(lock)}` : "Locked";
  function toggle() {
    if (!lock.locked) { saver.save((e) => lockRoundFields(e, library, round), `${day} handicaps locked`); return; }
    if (!window.confirm(`Unlock ${day}? It will go back to today's indexes, which can change net scores and the money.`)) return;
    saver.save(unlockFields(round), `${day} handicaps unlocked`);
  }
  const action = saver.locked ? null : lock.locked ? "Unlock" : "Lock";
  return <Row label="Handicap lock" sub={sub} action={action} onClick={action ? toggle : undefined} aria-label={action ? `${action} ${day} handicaps` : undefined} />;
}
