/**
 * relock-weekend.mjs — mark a weekend archived again, so nothing on it saves.
 *
 *   node scripts/relock-weekend.mjs pocono-2026            # dry run: shows what it would do
 *   node scripts/relock-weekend.mjs pocono-2026 --write    # sets it, then reads it back
 *
 * For after a weekend was unarchived to fix something (or by mistake) and
 * should be the record again. Writes exactly one field — weekends/_index
 * "<id>.archived" = true — so the rest of the weekend list (labels, dates,
 * other weekends) is never rewritten from this script's copy.
 *
 * Sign-in: anonymous while the database rules allow it; once organizer rules
 * are live, run with POCONO_EMAIL set (see signInAsOrganizer.mjs) — only an
 * organizer may change the weekend list.
 */
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc, FieldPath } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import { signInAsOrganizer } from "./signInAsOrganizer.mjs";

/** What the script would do with this index, in words — pure, for the tests. */
export function relockPlan(index, id) {
  const entry = index?.[id];
  if (!id || String(id).startsWith("_")) return { ok: false, reason: `"${id}" isn't a weekend.` };
  if (!entry) return { ok: false, reason: `${id} isn't in the weekend list (weekends/_index).` };
  if (entry.archived === true) return { ok: true, change: false, label: entry.label || id, message: `${entry.label || id} is already archived — nothing to do.` };
  return { ok: true, change: true, label: entry.label || id, message: `${entry.label || id} is not archived. --write would set ${id}.archived = true.` };
}

/** The one field written — as a FieldPath, so an id with odd characters can't split the path. */
export function relockField(id) {
  return [new FieldPath(String(id), "archived"), true];
}

/** Equal as data — Firestore doesn't keep key order, so compare with sorted keys. */
export function same(a, b) {
  const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
  return JSON.stringify(sortKeys(a ?? null)) === JSON.stringify(sortKeys(b ?? null));
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.find((a) => !a.startsWith("--"));
  const write = args.includes("--write");
  if (!id) {
    console.error("Usage: node scripts/relock-weekend.mjs <weekendId> [--write]");
    process.exit(1);
  }

  const app = initializeApp({ apiKey: "AIzaSyA0ubEbHoYbfCSjfNxHUkt_fr_6WMb3t5Y", projectId: "pvgc-league", authDomain: "pvgc-league.firebaseapp.com" });
  const db = getFirestore(app);
  const auth = getAuth(app);
  const idxRef = doc(db, "weekends", "_index");

  const index = (await getDoc(idxRef)).data() || {};
  const plan = relockPlan(index, id);
  if (!plan.ok) { console.error(`✗ ${plan.reason}`); process.exit(1); }
  console.log(plan.message);
  if (!plan.change) process.exit(0);
  if (!write) {
    console.log("\nDry run. Re-run with --write to set it.");
    process.exit(0);
  }

  if (process.env.POCONO_EMAIL) await signInAsOrganizer(auth);
  else await signInAnonymously(auth);

  await updateDoc(idxRef, ...relockField(id));

  // Read it back — and check nothing else in the list moved.
  const after = (await getDoc(idxRef)).data() || {};
  const others = Object.keys(index).filter((k) => k !== id);
  const othersSame = others.every((k) => same(after[k], index[k]));
  const labelSame = after[id]?.label === index[id]?.label;
  if (after[id]?.archived === true && othersSame && labelSame) {
    console.log(`✓ ${plan.label} is archived. Nothing else in the weekend list changed.`);
    process.exit(0);
  }
  console.error(after[id]?.archived === true
    ? "✗ Archived, but something else in the weekend list differs from before — check weekends/_index."
    : "✗ Read back: still not archived. Check you're signed in as an organizer.");
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error("✗", e.message); process.exit(1); });
