// ── The weekend on one card ──────────────────────────────────────────────────
// Something to drop in the group text when it's over: who won, the podium, the
// shots people will still be talking about, and who took the money. Only the
// winners' money is shown — the card gets passed around, and nobody needs
// their losses on it.
import { calcLeaderboard, calcCTP } from "./golfLogic.js";
import { liveRound } from "./liveBoard.js";
import { roundScatts } from "./theField.js";
import { settleWeekend } from "./settlement.js";
import { roundMoments } from "./boardRecap.js";
import { coursesFor } from "./courses.js";
import { roundIds, roundCount } from "./rounds.js";

const first = (name) => String(name || "").split(" ")[0];

// The course, not the tees: "Buck Hill Golf Club White/blue (White tees)"
// reads as "Buck Hill Golf Club White/blue" on a card with no room to spare.
const courseName = (c) => (c?.course || c?.name || "").replace(/\s*\([^)]*\)\s*$/, "").trim();

/** Up to three places from rows sorted best-first, ties sharing a place. */
function podiumOf(board, key) {
  const podium = [];
  let pos = 1;
  for (let i = 0; i < board.length && pos <= 3; ) {
    const total = board[i][key];
    const tied = board.filter((r) => r[key] === total);
    podium.push({ pos, names: tied.map((r) => r.player.name), total });
    pos += tied.length;
    i += tied.length;
  }
  return podium;
}

export function recapData(event, { label = "", library = {} } = {}) {
  const ev = { ...(event || {}), courses: coursesFor(event, library) };
  const ids = roundIds(ev);
  const n = roundCount(ev);

  // Podium: lowest net over every round, ties sharing a place. Three places,
  // not three lines: two tied for second fill second and third.
  const board = calcLeaderboard(ev).filter((r) => r.roundsPlayed === n && r.total != null);
  const podium = podiumOf(board, "total");

  // Moments: every eagle and ace, then the most birdies of the weekend.
  const all = ids.flatMap((rid) => roundMoments(ev, rid).map((m) => ({ ...m, roundId: rid })));
  const big = all.filter((m) => m.kind !== "birdie").map((m) =>
    m.kind === "hio"
      ? `${first(m.player.name)} — hole in one, round ${m.roundId} #${m.hole}`
      : `${first(m.player.name)} — eagle, round ${m.roundId} #${m.hole}`);
  const birdies = new Map();
  for (const m of all.filter((x) => x.kind === "birdie")) birdies.set(m.player.name, (birdies.get(m.player.name) || 0) + 1);
  const most = Math.max(0, ...birdies.values());
  const moments = [...big];
  if (most > 0) {
    const who = [...birdies].filter(([, c]) => c === most).map(([name]) => first(name));
    moments.push(`Most birdies — ${who.join(" & ")} (${most})`);
  }
  moments.push(`${all.filter((m) => m.kind === "birdie").length} birdies in all`);

  // Money: the top three up on the weekend.
  const money = settleWeekend(ev).rows.filter((r) => r.net > 0).slice(0, 3).map((r) => ({ name: r.player.name, net: r.net }));

  const courses = [...new Set(ids.map((rid) => courseName(ev.courses?.[ev.rounds?.[rid]?.courseId])).filter(Boolean))];

  return {
    title: label || ev.name || "Golf weekend",
    subtitle: courses.join(" · "),
    rounds: n,
    finished: board.length > 0,
    podium,
    moments: moments.slice(0, 5),
    money,
  };
}

// ── One round on one card ────────────────────────────────────────────────────
// The same card for a single day: the day's low net and podium, aces, eagles
// and closest to the pins, the birdies, and who won scats. Ready once every
// card in the round is in, so it can go out on the Friday night.

/** A CTP distance as written on the scoring screen — 4'02" — or "". */
const dist = (d) => (typeof d === "string" ? d : "");

export function roundRecapData(event, roundId, { label = "", library = {} } = {}) {
  const ev = { ...(event || {}), courses: coursesFor(event, library) };
  const ids = roundIds(ev);
  const rid = Number(roundId);
  const idx = ids.indexOf(rid);
  const course = ev.courses?.[ev.rounds?.[rid]?.courseId];

  // Finished once someone has a full card and nobody is part way round.
  const live = liveRound(ev, rid);
  const finished = idx >= 0 && !!live && live.playersComplete > 0 && !live.anyInProgress;

  // Low net of the day, from the same net the weekend board adds up.
  const day = calcLeaderboard(ev)
    .map((r) => ({ player: r.player, net: r.roundNets[idx], gross: r.roundGross[idx] }))
    .filter((r) => r.net != null)
    .sort((a, b) => a.net - b.net);
  const podium = podiumOf(day, "net");

  const all = roundMoments(ev, rid);
  const big = all.filter((m) => m.kind !== "birdie").map((m) =>
    `${first(m.player.name)} — ${m.kind === "hio" ? "hole in one" : "eagle"} on ${m.hole}`);

  // Closest to the pin: each hole's winner and distance, in hole order.
  const ctpRes = ev.games?.ctp?.results?.[rid] || {};
  const ctpDist = ev.games?.ctp?.distances?.[rid] || {};
  const ctp = Object.keys(ctpRes).map(Number).sort((a, b) => a - b).flatMap((h) => {
    const p = (ev.players || []).find((x) => String(x.id) === String(ctpRes[h]));
    if (!p) return [];
    return [{ hole: h + 1, name: p.name, distance: dist(ctpDist[h]) }];
  });
  const ctpLines = ctp.map((c) => `Closest on ${c.hole} — ${first(c.name)}${c.distance ? ` ${c.distance}` : ""}`);

  const birdieCount = new Map();
  for (const m of all.filter((x) => x.kind === "birdie")) birdieCount.set(m.player.name, (birdieCount.get(m.player.name) || 0) + 1);
  const birdies = [...birdieCount.values()].reduce((a, b) => a + b, 0);
  const most = Math.max(0, ...birdieCount.values());
  const mostWho = [...birdieCount].filter(([, c]) => c === most).map(([name]) => first(name));
  const birdieLine = birdies
    ? `${birdies} birdie${birdies === 1 ? "" : "s"} — most, ${mostWho.join(" & ")} (${most})`
    : "No birdies";

  // Low gross gets a line of its own: the winner is on net.
  const lowGross = day.length ? Math.min(...day.map((r) => r.gross)) : null;
  const lowGrossLine = lowGross != null
    ? `Low gross — ${day.filter((r) => r.gross === lowGross).map((r) => first(r.player.name)).join(" & ")} ${lowGross}`
    : null;

  // Four lines fit. The birdies always make it; aces, eagles and CTPs first.
  const moments = [...big, ...ctpLines, lowGrossLine].filter(Boolean).slice(0, 3);
  moments.push(birdieLine);

  const sc = roundScatts(ev, {}, rid);

  return {
    kind: "round",
    roundId: rid,
    kicker: `ROUND ${rid}`,
    title: label || ev.name || "Golf weekend",
    subtitle: courseName(course) || `Round ${rid}`,
    rounds: 1,
    finished,
    winnerLabel: "LOW NET",
    podium,
    lowNet: podium[0] || null,
    lowGross: lowGross != null ? { names: day.filter((r) => r.gross === lowGross).map((r) => r.player.name), total: lowGross } : null,
    birdies: { count: birdies, most, who: mostWho },
    ctp,
    ctpPerWin: ctp.length ? calcCTP(ev).perWin || 0 : 0,
    scats: sc,
    moments,
    moneyTitle: sc.totalScatts ? `SCATS · ${sc.totalScatts} WON` : "SCATS",
    money: sc.byPlayer.slice(0, 3).map((r) => ({ name: r.player.name, net: r.amount, note: `${r.count} scat${r.count === 1 ? "" : "s"}` })),
  };
}

/** The rounds that have a card ready: every one finished, in order. */
export function recapChoices(event, { library = {} } = {}) {
  const rounds = roundIds(event).filter((r) => roundRecapData(event, r, { library }).finished);
  const weekend = recapData(event, { library }).finished;
  return { rounds, weekend };
}

// ── Drawing it ──────────────────────────────────────────────────────────────
// Plain canvas calls, so it works on any phone with no library. 1080 × 1350 is
// the shape a group text shows without cropping.
export const CARD_W = 1080;
export const CARD_H = 1350;
const C = { ground: "#0f2a1c", band: "#163826", ink: "#f4f1e8", dim: "#9fb8a8", gold: "#d9b45a", green: "#5fd493" };

/** Up to `lines` lines that fit `max`, the last shortened if it must be. */
function wrap(ctx, text, max, lines = 2) {
  const words = String(text).split(" ");
  const out = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= max || !cur) cur = next;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length <= lines) return out;
  return [...out.slice(0, lines - 1), fit(ctx, out.slice(lines - 1).join(" "), max)];
}

function fit(ctx, text, max) {
  let t = String(text);
  if (ctx.measureText(t).width <= max) return t;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

export function drawRecap(ctx, d, { display = "Georgia, serif", body = "Helvetica, Arial, sans-serif" } = {}) {
  const pad = 84;
  const max = CARD_W - pad * 2;
  ctx.fillStyle = C.ground; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = C.band; ctx.fillRect(0, 0, CARD_W, 300);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  ctx.fillStyle = C.gold; ctx.font = `700 30px ${body}`;
  ctx.fillText(d.kicker || "FINAL", pad, 110);
  ctx.fillStyle = C.ink; ctx.font = `700 82px ${display}`;
  ctx.fillText(fit(ctx, d.title, max), pad, 200);
  ctx.fillStyle = C.dim; ctx.font = `400 28px ${body}`;
  wrap(ctx, d.subtitle || `${d.rounds} rounds`, max).forEach((line, i) => ctx.fillText(line, pad, 250 + i * 36));

  let y = 400;
  const win = d.podium[0];
  ctx.fillStyle = C.gold; ctx.font = `700 28px ${body}`;
  ctx.fillText(d.winnerLabel || "WINNER", pad, y);
  ctx.fillStyle = C.ink; ctx.font = `700 76px ${display}`;
  ctx.fillText(fit(ctx, win ? win.names.join(" & ") : "Still being played", max - 220), pad, y + 82);
  if (win) {
    ctx.textAlign = "right"; ctx.fillStyle = C.gold; ctx.font = `800 64px ${body}`;
    ctx.fillText(`${win.total}`, CARD_W - pad, y + 80);
    ctx.font = `400 26px ${body}`; ctx.fillStyle = C.dim;
    ctx.fillText("net", CARD_W - pad, y + 116);
    ctx.textAlign = "left";
  }

  y += 170;
  for (const p of d.podium.slice(1)) {
    ctx.fillStyle = C.dim; ctx.font = `700 34px ${body}`;
    ctx.fillText(`${p.pos}`, pad, y);
    ctx.fillStyle = C.ink; ctx.font = `600 40px ${body}`;
    ctx.fillText(fit(ctx, p.names.join(" & "), max - 200), pad + 70, y);
    ctx.textAlign = "right"; ctx.fillStyle = C.ink;
    ctx.fillText(`${p.total}`, CARD_W - pad, y);
    ctx.textAlign = "left";
    y += 62;
  }

  y += 40;
  ctx.fillStyle = C.gold; ctx.font = `700 28px ${body}`;
  ctx.fillText("MOMENTS", pad, y);
  y += 54;
  ctx.font = `400 36px ${body}`; ctx.fillStyle = C.ink;
  for (const m of d.moments.slice(0, 4)) { ctx.fillText(fit(ctx, m, max), pad, y); y += 52; }

  if (d.money.length) {
    y += 34;
    ctx.fillStyle = C.gold; ctx.font = `700 28px ${body}`;
    ctx.fillText(d.moneyTitle || "TOOK THE MONEY", pad, y);
    y += 56;
    for (const m of d.money) {
      ctx.fillStyle = C.ink; ctx.font = `600 40px ${body}`;
      const name = fit(ctx, m.name, max - (m.note ? 420 : 220));
      ctx.fillText(name, pad, y);
      if (m.note) {
        const w = ctx.measureText(name).width;
        ctx.fillStyle = C.dim; ctx.font = `400 30px ${body}`;
        ctx.fillText(m.note, pad + w + 18, y);
      }
      ctx.textAlign = "right"; ctx.fillStyle = C.green; ctx.font = `800 40px ${body}`;
      ctx.fillText(`+$${m.net}`, CARD_W - pad, y);
      ctx.textAlign = "left";
      y += 58;
    }
  }
}

/** A file-friendly name: "pocono-open-2026-recap.png", "…-round-2-recap.png". */
export function recapFileName(title, roundId = null) {
  const slug = String(title || "weekend").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug || "weekend"}${roundId != null ? `-round-${roundId}` : ""}-recap.png`;
}
