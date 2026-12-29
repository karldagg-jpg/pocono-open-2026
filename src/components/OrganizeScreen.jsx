import { roundIds } from "../lib/rounds";
import { coursesFor, roundCourseState } from "../lib/courses";
import { weekendReadiness } from "../lib/weekendSetup";
import { courseLines, groupsLine, roundTitle, byStandings } from "../lib/setupPage";
import { moneyPlan, gapText, dollars } from "../lib/moneyPlan";
import { pendingRequests } from "../lib/indexRequests";
import { datesText } from "../lib/myTrip";
import { autoPairRound3 } from "../lib/golfLogic";
import { METHODS, methodOf } from "../lib/hcpMethod";
import { SetupPage, SetupCard, Row } from "./setupUi";

// Everything to get a weekend ready, on one page: each day with its course and
// groups, then the people, the money and the notes. It only shows and links;
// each thing is changed on its own screen.
//   onGo(screen, { round, open }) opens one, at a day or a section of it.
export default function OrganizeScreen({ event, library = {}, onGo, weekendLabel = "" }) {
  const courses = coursesFor(event, library);
  const checks = Object.fromEntries(weekendReadiness(event, courses, { expectedPlayers: Number(event?.expectedPlayers) || null }).items.map((i) => [i.id, i]));
  const players = event?.players || [];
  const target = Number(event?.expectedPlayers) || 0;
  const plan = moneyPlan(event);
  const waiting = pendingRequests(event).length;
  const standingsReady = !!autoPairRound3({ ...event, courses });

  return (
    <SetupPage title="Setup" sub={[event?.name || weekendLabel, datesText(event)].filter(Boolean).join(" · ")}>
      {roundIds(event).map((r) => {
        const st = roundCourseState(event, library, r);
        const course = courseLines(st.course);
        const groups = groupsLine(event, r);
        const waits = byStandings(event, r) && !groups.set && !standingsReady;
        const day = roundTitle(event, r);
        return (
          <SetupCard key={r} title={day} right={st.locked ? "Handicaps locked" : st.started ? "Has scores" : null}>
            <Row first label={course.name} sub={course.detail || (st.course ? null : "Nothing scores without one")} action={st.course ? "Change" : "Choose"}
              onClick={() => onGo("courses", { round: r })} aria-label={`${day} course: ${course.name}`} />
            <Row label="Groups" sub={groups.text} action={waits ? null : groups.set ? "Edit" : "Set"}
              onClick={waits ? undefined : () => onGo("pairings", { round: r })} />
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
