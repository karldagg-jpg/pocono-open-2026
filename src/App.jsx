import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { onSnapshot, setDoc, updateDoc, deleteField } from "firebase/firestore";
import { onAuth, isSignInLink, completeOrganizerSignIn, signOutOrganizer, SIGNIN_EMAIL_KEY, weekendDoc, setActiveWeekendId, getActiveWeekendId, getSavedWeekendId, fetchIndex, fetchWeekends, subscribeIndex, saveIndexEntry, saveIndexField, createWeekend, subscribeLibrary } from "./firebase/client";
import { BG, CREAM, GOLD, M, R, FB, FD } from "./constants/theme";
import ScoringScreen from "./components/ScoringScreen";
import ScattsScreen from "./components/ScattsScreen";
import BestBallScreen from "./components/BestBallScreen";
import { bestBallRounds } from "./lib/bestBall";
import WinningsScreen from "./components/WinningsScreen";
import ThursdayScreen from "./components/ThursdayScreen";
import LiveScreen from "./components/LiveScreen";
import { cloneWeekend, blankRounds } from "./lib/newWeekend";
import SyncMarker from "./components/SyncMarker";
import UpdateBanner from "./components/UpdateBanner";
import { ArchivedNote } from "./components/ScoringScreen";
import { pendingWrites } from "./lib/pendingWrites";
import { coursesFor } from "./lib/courses";
import { roundsWithoutCourse } from "./lib/weekendSetup";
import { lazyScreen } from "./lib/lazyScreen";
import OrganizerSignIn from "./components/OrganizerSignIn";
import { isOrganizer, signInRequired } from "./lib/organizers";
import HomeScreen from "./components/HomeScreen";
import TripInfoCard from "./components/TripInfoCard";
import WeatherCard from "./components/WeatherCard";
import BuyInCard from "./components/BuyInCard";
import MyIndexCard from "./components/MyIndexCard";
import TripInfoScreen from "./components/TripInfoScreen";
import BuyInScreen from "./components/BuyInScreen";
import IndexRequestsScreen from "./components/IndexRequestsScreen";
import { loadMe, saveMe } from "./lib/myTrip";
import { openingChoices, nextTrip } from "./lib/openingWeekend";
import { BottomNav, SectionTabs, SaveStatus, MoreMenu, BackLink } from "./components/AppNav";
import { ORGANIZER_SCREENS, UNLOCK_SCREEN, isFullScreen, currentScreen } from "./lib/navigation";
import { withDeletes } from "./lib/undo";
import { loadPins, rememberPin, pinLevel, access, pinNeeded, setPinFields, SCORE_SCREENS } from "./lib/pins";

// Screens nobody opens on the course load the first time they're opened,
// which keeps the app itself small for the first tee.
const OrganizeScreen = lazyScreen(() => import("./components/OrganizeScreen"));
const AdvancedScreen = lazyScreen(() => import("./components/AdvancedScreen"));
const SetupScreen = lazyScreen(() => import("./components/SetupScreen"));
const CourseScreen = lazyScreen(() => import("./components/CourseScreen"));
const PairingsScreen = lazyScreen(() => import("./components/PairingsScreen"));
const RecordScreen = lazyScreen(() => import("./components/RecordScreen"));
const GamesScreen = lazyScreen(() => import("./components/GamesScreen"));
const ReplayScreen = lazyScreen(() => import("./components/ReplayScreen"));
const SixiesScreen = lazyScreen(() => import("./components/SixiesScreen"));
const CasualScreen = lazyScreen(() => import("./components/CasualScreen"));
const NewWeekendScreen = lazyScreen(() => import("./components/NewWeekendScreen"));


// Every screen the app routes. Where each one sits — the bottom bar, the tabs
// across the top of a section, the More menu — is in src/lib/navigation.js;
// tests/nav.test.js checks every screen here can be reached from it.
const SCREENS = [
  "home", "more",
  "live", "scoring", "scatts", "bestball", "winnings", "replay",
  "organize", "advanced", "games", "pairings", "courses", "setup",
  "thursday", "sixies", "casual", "record",
  "tripinfo", "buyins", "indexreq",
];

// What an archived weekend gets instead of a save.
const IGNORE_SAVE = async () => {};

const DEFAULT_EVENT = {
  name: "Pocono Open 2026",
  buyIn: 100,
  players: [],
  courses: {},
  rounds: {},
  pairings: {},
};

// Screens anyone can open. The rest need a PIN — see src/lib/pins.js.
const READ_ONLY_SCREENS = ["home", "more", "live", "scatts", "bestball", "winnings", "casual", "record", "replay"];

export default function App() {
  const [screen, setScreenState] = useState("home");
  const [boardView, setBoardView] = useState("today");
  const [setupRound, setSetupRound] = useState(null);   // the day a Setup screen was opened for
  const [setupOpen, setSetupOpen] = useState(null);     // the section of it to show open
  // On course, Scoring takes the whole screen — no header, no tabs — the way
  // PVGC's play mode does. Remembered per phone.
  const [onCourse, setOnCourseState] = useState(() => {
    try { return localStorage.getItem("pocono:onCourse") === "1"; } catch { return false; }
  });
  const setOnCourse = (v) => {
    try { localStorage.setItem("pocono:onCourse", v ? "1" : "0"); } catch { /* ignore */ }
    setOnCourseState(v);
  };
  const [event, setEvent] = useState(DEFAULT_EVENT);
  const [online, setOnline] = useState(navigator.onLine);
  const [newWeekendOpen, setNewWeekendOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [pinInput, setPinInput] = useState("");
  const [pins, setPins] = useState(() => loadPins());   // the PINs this phone has been given
  const [pinError, setPinError] = useState("");
  const [weekendId, setWeekendId] = useState(() => getActiveWeekendId());
  const [weekendIndex, setWeekendIndex] = useState({});
  const [pickedMe, setPickedMe] = useState(null);   // { weekendId, id }, chosen on Scoring
  const [library, setLibrary] = useState({});
  const [loaded, setLoaded] = useState(false);   // the weekend's data has arrived
  // Who's signed in: an anonymous golfer, or an organizer by email.
  const [user, setUser] = useState(null);
  useEffect(() => onAuth(setUser), []);
  const organizer = isOrganizer(user);
  const gated = signInRequired();
  // Arriving from the emailed link: finish signing in, then tidy the address.
  useEffect(() => {
    const href = window.location.href;
    if (!isSignInLink(href)) return;
    let email = null;
    try { email = localStorage.getItem(SIGNIN_EMAIL_KEY); } catch { /* ignore */ }
    if (!email) return;   // opened on another device: the sign-in screen takes it from here
    completeOrganizerSignIn(email, href)
      .catch(() => {})
      .finally(() => window.history.replaceState({}, document.title, window.location.pathname));
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  // Weekend index (dropdown source)
  const [indexLoaded, setIndexLoaded] = useState(false);
  useEffect(() => subscribeIndex((idx, ok) => { setWeekendIndex(idx || {}); if (ok) setIndexLoaded(true); }), []);

  // Shared course library — single source of truth, independent of any one weekend/round.
  useEffect(() => subscribeLibrary((lib) => setLibrary(lib || {})), []);

  // Subscribe to the active weekend; re-subscribes when the weekend changes.
  useEffect(() => {
    setActiveWeekendId(weekendId);
    setEvent(DEFAULT_EVENT);
    setLoaded(false);
    const unsub = onSnapshot(weekendDoc(weekendId), (snap) => {
      setEvent(snap.exists() ? snap.data() : DEFAULT_EVENT);
      setLoaded(true);
      setLastSynced(new Date());
    }, (err) => console.warn("Firestore:", err));
    return unsub;
  }, [weekendId]);

  // Last time's weekend has been archived, or there wasn't one: open on the next
  // trip instead. Once, as the app opens, and never over a weekend picked here.
  const weekendPicked = useRef(false);
  useEffect(() => {
    let closed = false;
    (async () => {
      const choices = openingChoices(await fetchIndex(), getSavedWeekendId());
      if (!choices.length) return;
      const next = nextTrip(await fetchWeekends(choices));
      if (next && !closed && !weekendPicked.current) setWeekendId(next);
    })();
    return () => { closed = true; };
  }, []);

  // Nor under someone part way through setting up a new one.
  useEffect(() => { if (newWeekendOpen) weekendPicked.current = true; }, [newWeekendOpen]);

  // Seed the index with the active weekend if it isn't listed yet.
  // Only once both the list and this weekend have really loaded — before that
  // an empty list and the placeholder name look like a weekend to add.
  useEffect(() => {
    if (!indexLoaded || !loaded || !weekendId || weekendIndex[weekendId]) return;
    saveIndexEntry(weekendId, { label: event?.name || weekendId, archived: false }).catch(() => {});
  }, [indexLoaded, loaded, weekendId, weekendIndex, event?.name]);

  function switchWeekend(id) {
    weekendPicked.current = true;
    if (!id || id === weekendId) return;
    setActiveWeekendId(id);
    setWeekendId(id);
  }

  // A chain of window.prompt gave no way back and no sight of what you were
  // agreeing to. NewWeekendScreen shows the whole decision at once.
  async function createFromPlan({ label, roundCount, keepPlayers, keepGames, resetIndexes, expectedPlayers }) {
    const next = (event?.players || []).length
      ? cloneWeekend(event, { label, roundCount, keepPlayers, keepGames, resetIndexes })
      : { ...DEFAULT_EVENT, name: label, rounds: blankRounds(roundCount) };
    // Remembered so the readiness check knows what "the whole field" means.
    next.expectedPlayers = expectedPlayers;

    const id = `w_${Date.now().toString(36)}`;
    await createWeekend(id, next);
    await saveIndexEntry(id, { label, archived: false });
    setNewWeekendOpen(false);
    switchWeekend(id);
  }

  async function toggleArchive() {
    weekendPicked.current = true;
    const cur = weekendIndex[weekendId] || { label: event?.name || weekendId, archived: false };
    if (weekendIndex[weekendId]) await saveIndexField(weekendId, "archived", !cur.archived);
    else await saveIndexEntry(weekendId, { ...cur, archived: !cur.archived });
  }

  // Update "ago" display every 30s
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // saveEvent(localState, patch?)
  //   patch = true        → localOnly (ScoringScreen optimistic updates)
  //   patch = { ... }     → write only these fields to Firestore (safe against stale state)
  //   patch = undefined   → write full localState (legacy fallback, avoid for new screens)
  const saveEvent = useCallback(async (updated, patch) => {
    setEvent(updated);
    if (patch === true) return; // localOnly
    setSaving(true);
    // A field set to undefined is one Undo is taking away again.
    const firestoreData = (patch && typeof patch === "object") ? withDeletes(patch, deleteField) : updated;
    try {
      await pendingWrites.track(updateDoc(weekendDoc(), firestoreData), "change");
      setLastSynced(new Date());
    } catch (e) {
      if (e.code === "not-found") {
        // First-time doc creation
        await setDoc(weekendDoc(), updated);
        setLastSynced(new Date());
      } else {
        console.warn("Queued offline:", e.message);
      }
    } finally {
      setSaving(false);
    }
  }, []);

  // PIN logic — the rules are in src/lib/pins.js
  const eventPin = event.adminPin;
  const authed = access(event, pins) === "admin";
  // Once there are organizers, setting up the weekend needs an organizer
  // signed in — the database enforces it too. Scoring stays open to everyone.
  const needsOrganizer = gated && !organizer && (ORGANIZER_SCREENS.includes(screen) || newWeekendOpen);
  const needsPin = !gated && pinNeeded(event, pins, screen, READ_ONLY_SCREENS);
  const scoringPinWorks = !!event.scorePin && SCORE_SCREENS.includes(screen);
  const canManage = gated ? organizer : authed;
  // Who can score a group that isn't theirs. With no organizer PIN nobody is
  // known to be the organizer, so it's nobody: a phone let in by a PIN that has
  // since been taken off doesn't count.
  const scoresAnyGroup = gated ? organizer : authed && !!eventPin;
  // Whether More lists the setup screens. Same gate as opening them: signed-in
  // organizer, the PIN, or — with neither set up — open to everyone, as before.
  const organizerTools = canManage || (!gated && !eventPin);

  function checkPin() {
    const level = pinLevel(event, pinInput);
    if (level) setPins((known) => rememberPin(known, level, pinInput));
    setPinInput("");
    setPinError(!level ? "Wrong PIN" : level === "score" && !scoringPinWorks ? "That PIN is for scoring. This page needs the organizer PIN." : "");
  }

  // level "admin" or "score". Whoever sets a PIN stays signed in with it.
  async function changePin(level, value) {
    const r = setPinFields(event, level, value);
    if (!r.ok) return r;
    const admin = r.fields.adminPin || event.adminPin;
    if (admin) setPins((known) => rememberPin(known, "admin", admin));
    await save({ ...event, ...r.fields }, r.fields);
    return r;
  }

  // Still being set up: no field yet, or a round without a course. (This used
  // to ask whether the library had any courses at all, so with a full library
  // a brand-new weekend never counted as being set up.)
  const hasPlayers = (event.players || []).length > 0;
  const isSetupPhase = !hasPlayers || roundsWithoutCourse(event, coursesFor(event, library)).length > 0;
  // On course, Scoring takes the whole phone: no top bar, no bottom bar.
  const fullScreen = isFullScreen(screen, { onCourse, newWeekendOpen });
  // A dot on More while the weekend still needs players or courses — only once
  // it has loaded, since before that every weekend looks empty.
  const setupDot = loaded && isSetupPhase && organizerTools;

  function go(next, { round = null, open = null } = {}) {
    setNewWeekendOpen(false);
    setSetupRound(round);
    setSetupOpen(open);
    const to = currentScreen(next);
    setScreenState(SCREENS.includes(to) ? to : "home");
    // The old Leaderboard is the board's Weekend view.
    setBoardView(next === "leaderboard" ? "weekend" : "today");
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
  }

  function syncAgo() {
    if (!lastSynced) return null;
    const secs = Math.floor((Date.now() - lastSynced.getTime()) / 1000);
    if (secs < 10) return "just now";
    if (secs < 60) return `${secs}s ago`;
    const mins = Math.floor(secs / 60);
    return `${mins}m ago`;
  }

  const weekendOptions = (() => {
    const idx = { ...weekendIndex };
    if (!idx[weekendId]) idx[weekendId] = { label: event?.name || weekendId, archived: false };
    return Object.entries(idx)
      .map(([id, m]) => ({ id, label: m?.label || id, archived: !!m?.archived }))
      .sort((a, b) => (a.archived - b.archived) || a.label.localeCompare(b.label));
  })();
  const curArchived = !!weekendIndex[weekendId]?.archived;
  // An archived weekend is the record. Nothing on it saves — Pocono 2026
  // was edited five days after it was archived, which lost Karl's rounds.
  // Unarchive it from More to change it.
  const readOnly = curArchived;
  const save = readOnly ? IGNORE_SAVE : saveEvent;

  // Who this phone belongs to, as Home asks it. A pick made on Scoring is also
  // kept here, so a phone that can't save it (private mode) can still score.
  const players = event?.players || [];
  const meId = loadMe(weekendId, players)
    ?? players.find((p) => pickedMe?.weekendId === weekendId && String(p.id) === String(pickedMe.id))?.id ?? null;
  const pickMe = (id) => { saveMe(weekendId, id); setPickedMe({ weekendId, id }); };

  const weekendLabel = (weekendIndex[weekendId] || {}).label;

  return (
    <div className={fullScreen ? undefined : "has-bottom-nav"} style={{ minHeight: "100dvh", background: BG, color: CREAM, fontFamily: FB }}>
      {/* No top bar: the weekend is picked in More, Home names it, and save
          status floats top-right only while a save is waiting. On course,
          Scoring shows its own. */}
      {!fullScreen && <SaveStatus><SyncMarker /></SaveStatus>}

      <UpdateBanner />

      {readOnly && !fullScreen && screen !== "scoring" && !READ_ONLY_SCREENS.includes(screen) && (
        <div style={{ maxWidth: "900px", margin: "12px auto 0", padding: "0 14px" }}>
          <ArchivedNote>This weekend is archived — nothing here can be changed. Unarchive it from More first.</ArchivedNote>
        </div>
      )}

      {!online && (
        <div style={{ background: "#fff3cd", borderBottom: `1px solid #e6c84a`, padding: "7px 14px", textAlign: "center", fontSize: "12px", color: "#7a5500" }}>
          Offline — scores saved locally, will sync when signal returns
        </div>
      )}

      {!fullScreen && !newWeekendOpen && <SectionTabs screen={screen} onGo={go} hide={bestBallRounds(event).length ? [] : ["bestball"]} />}
      {!fullScreen && !newWeekendOpen && <BackLink screen={screen} onGo={go} />}

      <div style={{ paddingBottom: fullScreen ? 0 : "calc(76px + env(safe-area-inset-bottom))" }}>
      {/* Setup screens: organizer sign-in once there are organizers, else the PIN */}
      {needsOrganizer ? (
        <OrganizerSignIn />
      ) : needsPin ? (
        <div style={{ maxWidth: "360px", margin: "60px auto", padding: "30px 20px", textAlign: "center" }}>
          <div style={{ fontFamily: FD, fontSize: "24px", color: CREAM, marginBottom: "8px" }}>{scoringPinWorks ? "Scoring PIN" : "Organizer PIN"}</div>
          <div style={{ fontSize: "13px", color: M, marginBottom: "20px" }}>
            {scoringPinWorks ? "Enter it once and this phone can keep score." : event.scorePin || ORGANIZER_SCREENS.includes(screen) ? "Only whoever runs the weekend needs this page." : "It's needed to enter scores and change the setup."}
          </div>
          <input
            value={pinInput}
            onChange={(e) => { setPinInput(e.target.value); setPinError(""); }}
            onKeyDown={(e) => e.key === "Enter" && checkPin()}
            type="password"
            inputMode="numeric"
            placeholder="PIN"
            style={{
              width: "120px", padding: "12px", textAlign: "center", fontSize: "24px",
              letterSpacing: "0.3em", borderRadius: "10px",
              border: `2px solid ${pinError ? R : GOLD + "44"}`,
              background: "rgba(26,61,36,0.15)", color: CREAM,
              fontFamily: FB, outline: "none",
            }}
          />
          <div style={{ marginTop: "14px" }}>
            <button onClick={checkPin} className="btn" style={{ padding: "10px 30px" }}>Unlock</button>
          </div>
          {pinError && (
            <div style={{ color: R, fontSize: "12px", marginTop: "10px" }}>{pinError}</div>
          )}
          <div style={{ marginTop: "24px", fontSize: "12px", color: M }}>
            The board and the money are open to everyone.
          </div>
        </div>
      ) : (
        <div>
          <Suspense fallback={<div role="status" style={{ padding: "40px 16px", textAlign: "center", color: M, fontSize: "14px" }}>Loading…</div>}>
          {newWeekendOpen ? (
            <NewWeekendScreen
              source={event}
              sourceLabel={(weekendIndex[weekendId] || {}).label}
              onCreate={createFromPlan}
              onCancel={() => setNewWeekendOpen(false)}
            />
          ) : (<>
          {screen === "home"        && <HomeScreen       event={event} library={library} weekendId={weekendId} weekendLabel={weekendLabel} archived={curArchived} onGo={go}
            tripInfo={<TripInfoCard event={event} />} weather={<WeatherCard event={event} library={library} />}
            buyIn={(me) => <BuyInCard event={event} me={me} archived={curArchived} />}
            myIndex={(me) => <MyIndexCard event={event} playerId={me.id} saveEvent={save} archived={curArchived} />} />}
          {screen === "more"        && (
            <MoreMenu onGo={go} organizerTools={organizerTools} canManage={canManage} onUnlock={() => go(UNLOCK_SCREEN)}
              archived={curArchived} onNewWeekend={() => setNewWeekendOpen(true)} onToggleArchive={toggleArchive}
              organizerEmail={gated && organizer ? user?.email : null} onSignOut={gated && organizer ? () => signOutOrganizer() : null}
              syncText={saving ? "saving…" : lastSynced ? `synced ${syncAgo()}` : null}
              weekends={weekendOptions} weekendId={weekendId} onSwitchWeekend={switchWeekend} />
          )}
          {screen === "organize"    && <OrganizeScreen    event={event} library={library} saveEvent={save} archived={curArchived} onGo={go} weekendLabel={weekendLabel} />}
          {screen === "advanced"    && <AdvancedScreen    event={event} weekendLabel={weekendLabel} archived={readOnly} onGo={go} changePin={changePin} signIn={gated} />}
          {screen === "setup"       && <SetupScreen       event={event} saveEvent={save} onGo={go} archived={readOnly} />}
          {screen === "courses"     && <CourseScreen      event={event} saveEvent={save} library={library} weekendIndex={weekendIndex} weekendId={weekendId} round={setupRound} archived={readOnly} />}
          {screen === "pairings"    && <PairingsScreen    event={event} saveEvent={save} library={library} round={setupRound} archived={readOnly} />}
          {screen === "scoring"     && <ScoringScreen     event={event} saveEvent={save} library={library} onCourse={onCourse} setOnCourse={setOnCourse} readOnly={readOnly}
            meId={meId} onPickMe={pickMe} organizer={scoresAnyGroup} />}
          {screen === "bestball"    && <BestBallScreen    event={event} library={library} meId={loadMe(weekendId, event?.players || [])} />}
          {screen === "scatts"      && <ScattsScreen      event={event} library={library} />}
          {screen === "live"        && <LiveScreen        event={event} library={library} weekendId={weekendId} weekendLabel={weekendLabel} startView={boardView} />}
          {screen === "winnings"    && <WinningsScreen    event={event} library={library} archived={curArchived} saveEvent={save} weekendLabel={weekendLabel} canAct={!readOnly && (!gated || organizer)}
            canManage={canManage} meId={loadMe(weekendId, event?.players || [])} />}
          {screen === "games"       && <GamesScreen       event={event} saveEvent={save} library={library} onGo={go} archived={readOnly} open={setupOpen} />}
          {screen === "replay"      && <ReplayScreen      event={event} library={library} />}
          {screen === "thursday"    && <ThursdayScreen    event={event} saveEvent={save} />}
          {screen === "sixies"      && <SixiesScreen      event={event} saveEvent={save} library={library} />}
          {screen === "casual"      && <CasualScreen      library={library} />}
          {screen === "tripinfo"    && <TripInfoScreen    event={event} saveEvent={save} canManage={organizerTools} archived={curArchived} />}
          {screen === "buyins"      && <BuyInScreen       event={event} saveEvent={save} canManage={organizerTools} archived={curArchived} />}
          {screen === "indexreq"    && <IndexRequestsScreen event={event} saveEvent={save} canManage={organizerTools} archived={curArchived} />}
          {screen === "record"      && <RecordScreen      event={event} library={library} weekendIndex={weekendIndex} weekendId={weekendId} />}
          </>)}
          </Suspense>
        </div>
      )}
      </div>

      {!fullScreen && <BottomNav screen={screen} onGo={go} badge={{ more: setupDot }} />}
    </div>
  );
}

