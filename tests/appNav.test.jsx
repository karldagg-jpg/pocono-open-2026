import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { BottomNav, SectionTabs, MoreMenu, TopBar, BackToMore } from "../src/components/AppNav.jsx";

const noop = () => {};
const text = (el) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("bottom bar", () => {
  const h = (screen) => renderToStaticMarkup(<BottomNav screen={screen} onGo={noop} />);

  it("has Home · Score · Board · Money · More", () => {
    expect(text(<BottomNav screen="home" onGo={noop} />)).toBe("Home Score Board Money More");
    expect(h("home").match(/<button/g)).toHaveLength(5);
    expect(h("home").match(/<svg/g)).toHaveLength(5);
  });

  it("marks the section you're in", () => {
    expect(h("leaderboard")).toMatch(/aria-current="page"[^>]*>.*?Board<\/button>/);
    expect(h("record")).toMatch(/aria-current="page"[^>]*>.*?Money<\/button>/);
    expect(h("pairings")).toMatch(/aria-current="page"[^>]*>.*?More<\/button>/);
    expect(h("home").match(/aria-current/g)).toHaveLength(1);
  });

  it("never wraps a label, and sits above the iPhone home bar", () => {
    const s = h("home");
    expect(s.match(/white-space:nowrap/g)).toHaveLength(5);
    expect(s).toMatch(/padding-bottom:env\(safe-area-inset-bottom\)/);
    expect(s).toMatch(/position:fixed/);
  });

  it("starts shown (it hides on scroll down in the browser)", () => {
    expect(h("home")).toMatch(/data-hidden="false"/);
    expect(h("home")).toMatch(/transition:transform/);
  });

  it("can put a dot on More", () => {
    expect(renderToStaticMarkup(<BottomNav screen="home" onGo={noop} badge={{ more: true }} />)).toMatch(/needs attention/);
    expect(h("home")).not.toMatch(/needs attention/);
  });
});

describe("section tabs", () => {
  it("shows Live · Leaderboard · Scats in Board", () => {
    const s = renderToStaticMarkup(<SectionTabs screen="scatts" onGo={noop} />);
    expect(text(<SectionTabs screen="scatts" onGo={noop} />)).toBe("Live Leaderboard Scats");
    expect(s).toMatch(/aria-selected="true"[^>]*>Scats</);
  });

  it("shows Winnings · Record in Money", () => {
    expect(text(<SectionTabs screen="winnings" onGo={noop} />)).toBe("Winnings Record");
  });

  it("shows nothing where there's one screen, or in More", () => {
    for (const s of ["home", "scoring", "more", "thursday", "setup"]) {
      expect(renderToStaticMarkup(<SectionTabs screen={s} onGo={noop} />), s).toBe("");
    }
  });
});

describe("More menu", () => {
  it("for a player: the games and the look back, and a way to unlock", () => {
    const t = text(<MoreMenu onGo={noop} organizerTools={false} onUnlock={noop} />);
    expect(t).toMatch(/Weekend games Thursday › Sixies › Casual ›/);
    expect(t).toMatch(/Look back Replay ›/);
    expect(t).toMatch(/Organizer Unlock organizer tools/);
    // The unlock row's own description names them; nothing else may.
    const rest = t.replace("Players, courses, games, pairings", "");
    for (const s of ["Players", "Courses", "Games ›", "Pairings", "New weekend", "Archive", "Sign out"]) expect(rest, s).not.toContain(s);
  });

  it("for an organizer: every setup screen plus the weekend actions", () => {
    const t = text(<MoreMenu onGo={noop} organizerTools canManage onUnlock={noop} onNewWeekend={noop} onToggleArchive={noop}
      organizerEmail="karl@example.com" onSignOut={noop} syncText="synced just now" />);
    expect(t).toMatch(/Organizer Players › Courses › Games › Pairings › Trip info › Buy-ins › Index updates › \+ New weekend › Archive this weekend/);
    expect(t).toMatch(/Sign out Signed in as karl@example.com/);
    expect(t).toMatch(/synced just now/);
    expect(t).not.toMatch(/Unlock organizer tools/);
  });

  it("offers Unarchive on an archived weekend", () => {
    const t = text(<MoreMenu onGo={noop} organizerTools canManage archived onNewWeekend={noop} onToggleArchive={noop} />);
    expect(t).toMatch(/Unarchive this weekend/);
  });

  it("shows the setup screens without the actions when they're open to all but nobody's signed in", () => {
    // No PIN and no organizers: the setup screens were always open, but + New
    // and Archive needed the PIN. Same now.
    const t = text(<MoreMenu onGo={noop} organizerTools canManage={false} />);
    expect(t).toMatch(/Players › Courses › Games › Pairings ›/);
    expect(t).not.toMatch(/New weekend|Archive/);
  });
});

describe("top bar", () => {
  const opts = [{ id: "ph", label: "Pinehurst Invitational", archived: false }, { id: "pocono-2026", label: "Pocono Open 2026", archived: true }];

  it("has the weekend picker and the online dot, and nothing else by default", () => {
    const s = renderToStaticMarkup(<TopBar weekendId="ph" options={opts} onSwitch={noop} online />);
    expect(s).toMatch(/<select[^>]*aria-label="Weekend"/);
    expect(s).toMatch(/Pocono Open 2026 \(archived\)/);
    expect(s).toMatch(/aria-label="Online"/);
    expect(s).not.toMatch(/\+ New|Archive<|Sign out/);
    expect(s).toMatch(/text-overflow:ellipsis/);
  });

  it("goes amber offline", () => {
    expect(renderToStaticMarkup(<TopBar weekendId="ph" options={opts} onSwitch={noop} online={false} />)).toMatch(/aria-label="Offline"/);
  });

  it("has a way back to More", () => {
    expect(text(<BackToMore onGo={noop} />)).toBe("‹ More");
  });
});

describe("App wiring", () => {
  const APP = fs.readFileSync(path.join(process.cwd(), "src/App.jsx"), "utf8");

  it("hides both bars on course, from one flag", () => {
    expect(APP).toMatch(/const fullScreen = isFullScreen\(screen, \{ onCourse, newWeekendOpen \}\);/);
    expect(APP).toMatch(/\{!fullScreen && \(\s*<TopBar/);
    expect(APP).toMatch(/\{!fullScreen && <BottomNav/);
    expect(APP).toMatch(/!fullScreen && !newWeekendOpen && <SectionTabs/);
  });

  it("moved + New, Archive and sign-out off the header into More", () => {
    const top = APP.slice(APP.indexOf("<TopBar"), APP.indexOf("/>", APP.indexOf("<TopBar")));
    expect(top).not.toMatch(/toggleArchive|setNewWeekendOpen|signOutOrganizer/);
    expect(APP).toMatch(/<MoreMenu[\s\S]*onNewWeekend=\{\(\) => setNewWeekendOpen\(true\)\}[\s\S]*onToggleArchive=\{toggleArchive\}/);
  });

  it("only offers the weekend actions to whoever could use them before", () => {
    expect(APP).toMatch(/canManage=\{canManage\}/);
    expect(APP).toMatch(/const organizerTools = canManage \|\| \(!gated && !eventPin\);/);
    expect(APP).toMatch(/onUnlock=\{\(\) => go\(UNLOCK_SCREEN\)\}/);
  });

  it("keeps the offline banner and archived guards", () => {
    expect(APP).toMatch(/Offline — scores saved locally/);
    expect(APP).toMatch(/const save = readOnly \? IGNORE_SAVE : saveEvent;/);
    expect(APP).toMatch(/READ_ONLY_SCREENS = \["home", "more"/);
  });

  it("leaves room for the bottom bar under every page", () => {
    expect(APP).toMatch(/paddingBottom: fullScreen \? 0 : "calc\(76px \+ env\(safe-area-inset-bottom\)\)"/);
  });
});
