import { useEffect, useRef } from "react";

// ── Moments, scrolling on their own ──────────────────────────────────────────
// The way the PVGC board does it: the strip glides right to left on a loop, so
// you can glance at it from across the clubhouse without touching the phone.
// The list is drawn twice, back to back, and slid by half its width — the
// second copy lands exactly where the first began, so the loop has no jump.
// Speed is per pixel, not per item, so a long day doesn't race past.
// Holding a finger (or the mouse) on it pauses it. With reduced motion turned
// on, it's a plain strip you swipe instead.

export const PX_PER_SEC = 62;
export const MIN_SECONDS = 14;

/** Seconds for one full loop of a strip this wide (one copy, in px). */
export function loopSeconds(singleWidth) {
  return Math.max(MIN_SECONDS, (Number(singleWidth) || 0) / PX_PER_SEC);
}

const css = `
.po-ticker{display:flex;align-items:center;gap:10px;padding:8px 0 8px 14px;overflow:hidden}
.po-ticker .po-wrap{position:relative;overflow:hidden;flex:1;min-width:0;height:20px;-webkit-mask-image:linear-gradient(90deg,transparent,#000 18px,#000 calc(100% - 18px),transparent);mask-image:linear-gradient(90deg,transparent,#000 18px,#000 calc(100% - 18px),transparent)}
.po-ticker .po-track{position:absolute;left:0;top:0;display:flex;white-space:nowrap;height:100%;align-items:center;animation:poMarq 30s linear infinite;will-change:transform}
.po-ticker .po-wrap:hover .po-track,.po-ticker .po-wrap:active .po-track{animation-play-state:paused}
.po-ticker .po-m{padding:0 18px 0 0;font-size:13px}
@keyframes poMarq{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){
  .po-ticker .po-track{animation:none;position:static}
  .po-ticker .po-wrap{overflow-x:auto;scrollbar-width:none;-webkit-mask-image:none;mask-image:none}
  .po-ticker .po-dup{display:none}
}`;

export default function MomentsTicker({ moments = [], label = "MOMENTS", labelColor, colorFor = () => undefined, weightFor = () => undefined, prefix = () => "", background, border }) {
  const track = useRef(null);
  const key = moments.map((m) => m.text).join("|");

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    el.style.animationDuration = `${loopSeconds(el.scrollWidth / 2).toFixed(1)}s`;
  }, [key]);

  if (!moments.length) return null;
  const item = (m, i, dup) => (
    <span key={`${dup}-${i}`} className={`po-m${dup ? " po-dup" : ""}`} aria-hidden={dup ? "true" : undefined}
      style={{ color: colorFor(m), fontWeight: weightFor(m) }}>
      {prefix(m)}{m.text}
    </span>
  );

  return (
    <div className="po-ticker" role="marquee" aria-label="Moments" style={{ background, borderBottom: border }}>
      <style>{css}</style>
      <span style={{ fontSize: "10px", fontWeight: 800, letterSpacing: ".1em", color: labelColor, flexShrink: 0 }}>{label}</span>
      <div className="po-wrap">
        <div className="po-track" ref={track}>
          {moments.map((m, i) => item(m, i, false))}
          {moments.map((m, i) => item(m, i, true))}
        </div>
      </div>
    </div>
  );
}
