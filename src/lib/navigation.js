// ── Getting around the app ───────────────────────────────────────────────────
// Fourteen screens used to sit across the top: six play tabs wrapping onto two
// rows on a phone, and eight more inside a "Setup ▼" dropdown. Now there are
// five buttons along the bottom, where a thumb already is. Screens that belong
// together share a section and switch with a row of tabs across the top of it;
// More is a menu for everything else.
//
// Every screen the app can show must be in exactly one section, or it can be
// routed but never opened — which happened to Live and Casual once.
// tests/navigation.test.js and tests/nav.test.js check it.

export const SECTIONS = [
  { id: "home",  label: "Home",  screens: ["home"] },
  { id: "score", label: "Score", screens: ["scoring"] },
  { id: "board", label: "Board", screens: ["live", "scatts", "bestball"] },
  // Settle up lives inside Winnings.
  { id: "money", label: "Money", screens: ["winnings"] },
  // More is a menu rather than a row of tabs: it collects everything else.
  { id: "more",  label: "More",  screens: ["more", "thursday", "sixies", "casual", "replay", "record", "organize", "setup", "courses", "games", "pairings", "tripinfo", "buyins", "indexreq", "advanced"] },
];

// Getting the weekend ready. These sit behind organizer sign-in (or the PIN)
// exactly as they did under the old Setup menu.
// One page, Setup ("organize"), leads to all the others.
export const ORGANIZER_SCREENS = ["organize", "setup", "courses", "games", "pairings", "tripinfo", "buyins", "indexreq", "advanced"];

/** The screens opened from the Setup page, which is also the way back from them. */
export const SETUP_SCREENS = ORGANIZER_SCREENS.filter((s) => s !== "organize");

// The More menu, in order. Organizer tools come last, in their own group.
export const MORE_GROUPS = [
  { id: "games",     title: "Weekend games", screens: ["thursday", "sixies", "casual"] },
  { id: "lookback",  title: "Look back",     screens: ["replay", "record"] },
  { id: "organizer", title: "Organizer",     screens: ["organize"] },
];

export const LABELS = {
  home: "Home", more: "More",
  scoring: "Scoring",
  live: "Board", scatts: "Scats", bestball: "Best ball",
  winnings: "Money", record: "Record",
  thursday: "Thursday", sixies: "Sixies", casual: "Casual", replay: "Replay",
  organize: "Setup", setup: "Players", courses: "Courses", games: "Pots and buy-in", pairings: "Groups",
  tripinfo: "Trip info", buyins: "Buy-ins", indexreq: "Index updates", advanced: "Advanced",
};

/** Can this viewer see a screen in the menus? Organizer tools need unlocking. */
export function visible(screen, { organizerTools = false } = {}) {
  if (ORGANIZER_SCREENS.includes(screen)) return !!organizerTools;
  return true;
}

// Screens that were folded into another. Their old names still open it.
const MOVED = { leaderboard: "live" };

/** The screen a name opens today: itself, or what replaced it. */
export function currentScreen(screen) {
  return MOVED[screen] || screen;
}

/** The section a screen belongs to. Unknown screens land on Home. */
export function sectionOf(name) {
  const screen = currentScreen(name);
  return (SECTIONS.find((s) => s.screens.includes(screen)) || SECTIONS[0]).id;
}

/** The tabs across the top of a section (none for More, which is a menu). `hide` leaves out games not being played. */
export function sectionTabs(sectionId, opts = {}) {
  const s = SECTIONS.find((x) => x.id === sectionId);
  if (!s || s.id === "more") return [];
  return s.screens.filter((sc) => visible(sc, opts) && !opts.hide?.includes(sc));
}

/** What tapping a section in the bottom bar opens. */
export function sectionHome(sectionId) {
  return (SECTIONS.find((x) => x.id === sectionId) || SECTIONS[0]).screens[0];
}

/**
 * The More menu for this viewer, as groups of screens. Locked, the organizer
 * group is replaced by a single "unlock" entry (locked: true) — the way in to
 * the existing sign-in or PIN.
 */
export function moreMenu({ organizerTools = false } = {}) {
  return MORE_GROUPS.map((g) => {
    if (g.id === "organizer" && !organizerTools) return { ...g, screens: [], locked: true };
    return { ...g, screens: g.screens.filter((sc) => visible(sc, { organizerTools })), locked: false };
  });
}

/**
 * Where "Unlock organizer tools" goes. Opening an organizer screen while locked
 * shows the sign-in (or PIN) screen, so this is the existing unlock flow.
 */
export const UNLOCK_SCREEN = "organize";

/** Where "‹ Back" goes from a screen under More, or null for one with no way back to show. */
export function backTo(screen) {
  if (SETUP_SCREENS.includes(screen)) return "organize";
  return sectionOf(screen) === "more" && screen !== "more" ? "more" : null;
}

/**
 * Screens that fill the whole phone: no top bar, no bottom bar. Only Scoring
 * on course. The Board keeps the bars: full screen there'd hide the Scats tab.
 */
export function isFullScreen(screen, { onCourse = false, newWeekendOpen = false } = {}) {
  return !newWeekendOpen && screen === "scoring" && !!onCourse;
}
