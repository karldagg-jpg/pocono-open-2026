import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { BottomNav, SectionTabs, MoreMenu, SaveStatus, BackLink } from "../src/components/AppNav.jsx";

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
    expect(h("winnings")).toMatch(/aria-current="page"[^>]*>.*?Money<\/button>/);
    expect(h("record")).toMatch(/aria-current="page"[^>]*>.*?More<\/button>/);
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
  it("shows Board · Scats in Board, with Best ball when it's played", () => {
    const s = renderToStaticMarkup(<SectionTabs screen="scatts" onGo={noop} />);
    expect(text(<SectionTabs screen="scatts" onGo={noop} />)).toBe("Board Scats Best ball");
    expect(text(<SectionTabs screen="scatts" onGo={noop} hide={["bestball"]} />)).toBe("Board Scats");
    expect(s).toMatch(/aria-selected="true"[^>]*>Scats</);
  });

  it("shows nothing where there's one screen, or in More", () => {
    for (const s of ["home", "scoring", "winnings", "more", "thursday", "setup"]) {
      expect(renderToStaticMarkup(<SectionTabs screen={s} onGo={noop} />), s).toBe("");
    }
  });
});

describe("More menu", () => {
  it("for a player: the games and the look back, and a way to unlock", () => {
    const t = text(<MoreMenu onGo={noop} organizerTools={false} onUnlock={noop} />);
    expect(t).toMatch(/Weekend games Thursday › Sixies › Casual ›/);
    expect(t).toMatch(/Look back Replay › Record ›/);
    expect(t).toMatch(/Organizer Unlock organizer tools/);
    // The unlock row's own description names them; nothing else may.
    const rest = t.replace("Players, courses, groups, money", "");
    for (const s of ["Setup", "Players", "Courses", "Money", "Groups", "New weekend", "Archive", "Sign out"]) expect(rest, s).not.toContain(s);
  });

  it("for an organizer: one Setup row plus the weekend actions", () => {
    const t = text(<MoreMenu onGo={noop} organizerTools canManage onUnlock={noop} onNewWeekend={noop} onToggleArchive={noop}
      organizerEmail="karl@example.com" onSignOut={noop} syncText="synced just now" />);
    expect(t).toMatch(/Organizer Setup › \+ New weekend › Archive this weekend/);
    expect(t).toMatch(/Sign out Signed in as karl@example.com/);
    expect(t).toMatch(/synced just now/);
    expect(t).not.toMatch(/Unlock organizer tools/);
  });

  it("offers Unarchive on an archived weekend", () => {
    const t = text(<MoreMenu onGo={noop} organizerTools canManage archived onNewWeekend={noop} onToggleArchive={noop} />);
    expect(t).toMatch(/Unarchive this weekend/);
  });

  it("shows Setup without the actions when they're open to all but nobody's signed in", () => {
    // No PIN and no organizers: the setup screens were always open, but + New
    // and Archive needed the PIN. Same now.
    const t = text(<MoreMenu onGo={noop} organizerTools canManage={false} />);
    expect(t).toMatch(/Organizer Setup ›/);
    expect(t).not.toMatch(/New weekend|Archive/);
  });
});

describe("weekend picker, now in More", () => {
  const opts = [{ id: "ph", label: "Pinehurst Invitational", archived: false }, { id: "pocono-2026", label: "Pocono Open 2026", archived: true }];
  const more = (props = {}) => renderToStaticMarkup(<MoreMenu onGo={noop} weekends={opts} weekendId="ph" onSwitchWeekend={noop} {...props} />);

  it("lists every weekend at the top of More, the current one ticked", () => {
    const t = text(<MoreMenu onGo={noop} weekends={opts} weekendId="ph" onSwitchWeekend={noop} />);
    expect(t.startsWith("More Weekend Pinehurst Invitational ✓ Pocono Open 2026 Archived · read-only ›")).toBe(true);
    expect(more()).toMatch(/aria-current="true"[^>]*>[\s\S]*?Pinehurst Invitational/);
    expect(more().match(/aria-current/g)).toHaveLength(1);
  });

  it("is a list of buttons, not a dropdown", () => {
    expect(more()).not.toMatch(/<select/);
  });

  it("isn't shown with only one weekend, or without a way to switch", () => {
    expect(text(<MoreMenu onGo={noop} weekends={[opts[0]]} weekendId="ph" onSwitchWeekend={noop} />)).not.toMatch(/Weekend Pinehurst/);
    expect(text(<MoreMenu onGo={noop} weekends={opts} weekendId="ph" />)).not.toMatch(/Weekend Pinehurst/);
  });

  it("switches, then goes Home, and does nothing for the current one", () => {
    const calls = [];
    const el = MoreMenu({ onGo: (s) => calls.push(["go", s]), weekends: opts, weekendId: "ph", onSwitchWeekend: (id) => calls.push(["switch", id]) });
    const buttons = [];
    const walk = (n) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach(walk);
      if (n.type === "button" && String(n.key || "").startsWith("wk-")) buttons.push(n); walk(n.props?.children); };
    walk(el);
    expect(buttons.map((b) => b.key)).toEqual(["wk-ph", "wk-pocono-2026"]);
    buttons[0].props.onClick();
    expect(calls).toEqual([]);
    buttons[1].props.onClick();
    expect(calls).toEqual([["switch", "pocono-2026"], ["go", "home"]]);
  });
});

describe("save status", () => {
  it("floats top-right and takes no room", () => {
    const s = renderToStaticMarkup(<SaveStatus><span>2 waiting</span></SaveStatus>);
    expect(s).toMatch(/position:fixed/);
    expect(s).toMatch(/pointer-events:none/);
    expect(s).toContain("2 waiting");
  });

  it("has a way back: to Setup from its screens, to More from the others", () => {
    expect(text(<BackLink screen="thursday" onGo={noop} />)).toBe("‹ More");
    expect(text(<BackLink screen="organize" onGo={noop} />)).toBe("‹ More");
    expect(text(<BackLink screen="pairings" onGo={noop} />)).toBe("‹ Setup");
    expect(text(<BackLink screen="home" onGo={noop} />)).toBe("");
  });
});

describe("App wiring", () => {
  const APP = fs.readFileSync(path.join(process.cwd(), "src/App.jsx"), "utf8");

  it("hides both bars on course, from one flag", () => {
    expect(APP).toMatch(/const fullScreen = isFullScreen\(screen, \{ onCourse, newWeekendOpen \}\);/);
    expect(APP).not.toMatch(/<TopBar/);
    expect(APP).toMatch(/\{!fullScreen && <SaveStatus><SyncMarker \/><\/SaveStatus>\}/);
    expect(APP).toMatch(/\{!fullScreen && <BottomNav/);
    expect(APP).toMatch(/!fullScreen && !newWeekendOpen && <SectionTabs/);
  });

  it("puts + New, Archive, sign-out and the weekend picker in More", () => {
    expect(APP).toMatch(/<MoreMenu[\s\S]*onNewWeekend=\{\(\) => setNewWeekendOpen\(true\)\}[\s\S]*onToggleArchive=\{toggleArchive\}/);
    expect(APP).toMatch(/<MoreMenu[\s\S]*weekends=\{weekendOptions\} weekendId=\{weekendId\} onSwitchWeekend=\{switchWeekend\}/);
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
