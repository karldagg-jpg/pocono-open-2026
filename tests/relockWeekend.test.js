import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { FieldPath } from "firebase/firestore";
import { relockPlan, relockField, same } from "../scripts/relock-weekend.mjs";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/pocono-2026.json"), "utf8"));

describe("relock-weekend", () => {
  const index = { ...archive.index, "pocono-2026": { label: "Pocono Open 2026", archived: false }, w_new: { label: "Pinehurst", archived: false } };

  it("plans to set archived on a weekend that isn't", () => {
    expect(relockPlan(index, "pocono-2026")).toMatchObject({ ok: true, change: true, label: "Pocono Open 2026" });
    expect(relockPlan(index, "pocono-2026").message).toMatch(/--write would set pocono-2026\.archived = true/);
  });
  it("does nothing to one already archived", () => {
    expect(relockPlan({ x: { label: "X", archived: true } }, "x")).toMatchObject({ ok: true, change: false });
  });
  it("refuses an id that isn't a weekend", () => {
    expect(relockPlan(index, "nope").ok).toBe(false);
    expect(relockPlan(index, "_library").ok).toBe(false);
    expect(relockPlan(index, undefined).ok).toBe(false);
    expect(relockPlan(undefined, "x").ok).toBe(false);
  });
  it("writes exactly one field, as a path that can't be split", () => {
    const [fp, v] = relockField("pocono-2026");
    expect(fp).toBeInstanceOf(FieldPath);
    expect(fp.isEqual(new FieldPath("pocono-2026", "archived"))).toBe(true);
    expect(v).toBe(true);
    expect(relockField("a.b")[0].isEqual(new FieldPath("a.b", "archived"))).toBe(true);
  });
  it("compares read-backs whatever the key order", () => {
    expect(same({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(same({ a: 1 }, { a: 2 })).toBe(false);
    expect(same(undefined, null)).toBe(true);
  });
  it("dry-runs by default: --write is the only way it writes", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "scripts/relock-weekend.mjs"), "utf8");
    const writeAt = src.indexOf("await updateDoc(");
    const guardAt = src.indexOf("if (!write)");
    expect(guardAt).toBeGreaterThan(0);
    expect(writeAt).toBeGreaterThan(guardAt);
    expect(src.match(/updateDoc\(|setDoc\(|deleteDoc\(/g)).toHaveLength(1);
  });
});
