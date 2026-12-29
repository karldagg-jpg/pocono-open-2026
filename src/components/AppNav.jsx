import { useEffect, useRef, useState } from "react";
import { G, GO, M, CREAM, GOLD, FB, FD } from "../constants/theme";
import { SECTIONS, LABELS, sectionOf, sectionTabs, sectionHome, moreMenu, backTo, ORGANIZER_SCREENS } from "../lib/navigation";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
const ICONS = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" {...S} />,
  // A pencil on a card.
  score: <><rect x="4" y="3" width="13" height="18" rx="2" {...S} /><path d="M8 8h5M8 12h5M8 16h3" {...S} /><path d="M20 8l-4 9" {...S} /></>,
  // Bars, highest in the middle.
  board: <path d="M5 20V12M12 20V5M19 20v-6" {...S} strokeWidth={2.4} />,
  money: <><rect x="2.5" y="6" width="19" height="12" rx="2" {...S} /><circle cx="12" cy="12" r="2.6" {...S} /></>,
  more: <><circle cx="5" cy="12" r="1.8" fill="currentColor" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><circle cx="19" cy="12" r="1.8" fill="currentColor" /></>,
};

// Five sections along the bottom, where a thumb already is. It slides away
// while you scroll down a long page and comes back when you scroll up, and
// sits above the iPhone's home bar.
export function BottomNav({ screen, onGo, badge = {} }) {
  const current = sectionOf(screen);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y > lastY.current + 8 && y > 80) setHidden(true);
      else if (y < lastY.current - 8 || y < 80) setHidden(false);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Back in view on every new screen (adjusted during render, not in an effect).
  const [shownFor, setShownFor] = useState(screen);
  if (shownFor !== screen) { setShownFor(screen); setHidden(false); }

  return (
    <nav aria-label="Sections" data-hidden={hidden ? "true" : "false"} style={{
      position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 90,
      transform: hidden ? "translateY(110%)" : "none", transition: "transform .2s ease",
      background: "#fff", borderTop: "1px solid #c8d0c8", boxShadow: "0 -2px 10px rgba(26,61,36,.08)",
      paddingBottom: "env(safe-area-inset-bottom)",
    }}>
      <div style={{ maxWidth: "640px", margin: "0 auto", display: "grid", gridTemplateColumns: `repeat(${SECTIONS.length}, 1fr)` }}>
        {SECTIONS.map((s) => {
          const on = s.id === current;
          return (
            <button key={s.id} onClick={() => onGo(sectionHome(s.id))} aria-current={on ? "page" : undefined}
              style={{
                position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: "3px",
                padding: "8px 2px 7px", minHeight: "56px", minWidth: 0,
                border: "none", background: "transparent", cursor: "pointer", touchAction: "manipulation",
                fontFamily: FB, fontSize: "11.5px", fontWeight: on ? 700 : 600, color: on ? G : "#5f7464",
                whiteSpace: "nowrap", letterSpacing: "-0.01em",
              }}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{ICONS[s.id]}</svg>
              {s.label}
              {badge[s.id] && <span aria-label="needs attention" style={{ position: "absolute", top: "7px", left: "calc(50% + 9px)", width: "7px", height: "7px", borderRadius: "50%", background: GO }} />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// The tabs inside a section, across the top. Scrolls sideways rather than
// wrapping onto more rows.
export function SectionTabs({ screen, onGo, hide = [] }) {
  const tabs = sectionTabs(sectionOf(screen), { hide });
  if (tabs.length < 2) return null;
  return (
    <div role="tablist" style={{ display: "flex", gap: "6px", overflowX: "auto", scrollbarWidth: "none", padding: "10px 14px 4px", maxWidth: "900px", margin: "0 auto" }}>
      {tabs.map((t) => {
        const on = t === screen;
        return (
          <button key={t} role="tab" aria-selected={on} onClick={() => onGo(t)}
            style={{
              flexShrink: 0, padding: "7px 14px", borderRadius: "999px", cursor: "pointer", fontFamily: FB,
              fontSize: "14px", fontWeight: on ? 700 : 600, whiteSpace: "nowrap",
              border: `1px solid ${on ? G : "#c8d0c8"}`, background: on ? G : "#fff", color: on ? "#fff" : CREAM,
            }}>
            {LABELS[t]}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Save status, floating top-right. It takes no room: SyncMarker draws
 * nothing until a save is stuck on this phone, then says so ("2 waiting"),
 * then "All sent ✓". The weekend picker that used to sit up here is in More.
 */
export function SaveStatus({ children }) {
  return (
    <div style={{ position: "fixed", top: "calc(env(safe-area-inset-top) + 8px)", right: "12px", zIndex: 150, pointerEvents: "none" }}>
      {children}
    </div>
  );
}

/**
 * More: a plain list. Organizer tools — the setup screens and the weekend
 * actions — show once unlocked; locked, one row leads to the sign-in or PIN.
 */
export function MoreMenu({
  onGo, organizerTools = false, canManage = false, onUnlock,
  archived = false, onNewWeekend, onToggleArchive,
  organizerEmail = null, onSignOut = null, syncText = null,
  weekends = [], weekendId = null, onSwitchWeekend = null,
}) {
  const groups = moreMenu({ organizerTools });
  const rowStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", width: "100%", padding: "14px 16px", minHeight: "50px", border: "none", borderTop: "1px solid #e3e8e1", background: "#fff", fontFamily: FB, fontSize: "16px", color: CREAM, cursor: "pointer", textAlign: "left" };
  const row = (key, label, onClick, { sub = null, tone = CREAM } = {}) => (
    <button key={key} onClick={onClick} style={{ ...rowStyle, color: tone }}>
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {label}
        {sub && <span style={{ display: "block", fontSize: "12.5px", color: M, marginTop: "1px", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</span>}
      </span>
      <span aria-hidden="true" style={{ color: M, flexShrink: 0 }}>›</span>
    </button>
  );
  const group = (title, rows) => rows.length > 0 && (
    <section key={title} style={{ marginBottom: "18px" }}>
      <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD, margin: "0 4px 6px" }}>{title}</div>
      <div style={{ borderRadius: "14px", overflow: "hidden", border: "1px solid #dfe5dd" }}>
        <div style={{ marginTop: "-1px" }}>{rows}</div>
      </div>
    </section>
  );

  return (
    <div style={{ maxWidth: "560px", margin: "0 auto", padding: "18px 16px 24px" }}>
      <h1 style={{ fontFamily: FD, fontSize: "28px", fontWeight: 700, color: CREAM, margin: "0 0 14px" }}>More</h1>
      {onSwitchWeekend && weekends.length > 1 && group("Weekend", weekends.map((w) => {
        const on = w.id === weekendId;
        return (
          <button key={`wk-${w.id}`} onClick={() => { if (!on) { onSwitchWeekend(w.id); onGo("home"); } }}
            aria-current={on ? "true" : undefined}
            style={{ ...rowStyle, cursor: on ? "default" : "pointer", fontWeight: on ? 700 : 400 }}>
            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {w.label}
              {w.archived && <span style={{ display: "block", fontSize: "12.5px", color: M, marginTop: "1px", fontWeight: 400 }}>Archived · read-only</span>}
            </span>
            <span aria-hidden="true" style={{ color: on ? G : M, flexShrink: 0, fontWeight: 700 }}>{on ? "✓" : "›"}</span>
          </button>
        );
      }))}
      {groups.map((g) => {
        if (g.locked) {
          return group(g.title, [row("unlock", "Unlock organizer tools", onUnlock, { sub: "Players, courses, groups, money", tone: G })]);
        }
        const rows = g.screens.map((sc) => row(sc, LABELS[sc], () => onGo(sc)));
        if (g.id === "organizer" && canManage) {
          rows.push(row("new", "+ New weekend", onNewWeekend));
          rows.push(row("archive", archived ? "Unarchive this weekend" : "Archive this weekend", onToggleArchive,
            { sub: archived ? "Lets it be changed again" : "Makes it read-only" }));
          if (onSignOut) rows.push(row("signout", "Sign out", onSignOut, { sub: organizerEmail ? `Signed in as ${organizerEmail}` : null }));
        }
        return group(g.title, rows);
      })}
      {syncText && <div className="synced" style={{ textAlign: "center", fontSize: "12px", color: M }}>{syncText}</div>}
    </div>
  );
}

// "‹ More" above a screen that lives in the More menu, or "‹ Setup" above one
// that's opened from the Setup page.
export function BackLink({ screen, onGo }) {
  const to = backTo(screen);
  if (!to) return null;
  return (
    <div style={{ maxWidth: ORGANIZER_SCREENS.includes(screen) ? "600px" : "900px", margin: "0 auto", padding: "10px 14px 0" }}>
      <button onClick={() => onGo(to)} style={{ border: "none", background: "transparent", padding: "10px 12px 10px 0", margin: "-4px 0 -10px", color: G, fontFamily: FB, fontSize: "15px", fontWeight: 600, cursor: "pointer" }}>‹ {LABELS[to]}</button>
    </div>
  );
}
