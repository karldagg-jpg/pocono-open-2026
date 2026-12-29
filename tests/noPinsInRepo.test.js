import { describe, it, expect } from "vitest";
import fs from "fs";
import { withoutPins } from "../scripts/withoutPins.mjs";

const holdsPin = (o) => !!o && typeof o === "object" && Object.entries(o)
  .some(([k, v]) => (["adminPin", "scorePin"].includes(k) && !!v) || holdsPin(v));

describe("no PIN in this public repo", () => {
  it("every archive is free of PINs", () => {
    for (const f of fs.readdirSync("archives").filter((x) => x.endsWith(".json"))) {
      expect(holdsPin(JSON.parse(fs.readFileSync(`archives/${f}`, "utf8"))), f).toBe(false);
    }
  });
  it("withoutPins drops both and keeps the rest", () => {
    expect(withoutPins({ name: "x", adminPin: "1", scorePin: "2" })).toEqual({ name: "x" });
  });
});
