import { describe, expect, it } from "vitest";
import { filterSlash } from "./slash";

describe("slash filter", () => {
  it("returns everything for an empty query", () => {
    expect(filterSlash("").length).toBeGreaterThan(20);
  });
  it("ranks label prefixes first and matches keywords", () => {
    expect(filterSlash("tab")[0].id).toBe("table");
    expect(filterSlash("h1")[0].id).toBe("heading1");
    expect(filterSlash("todo")[0].id).toBe("checklist");
    expect(filterSlash("youtube")[0].id).toBe("embed");
    expect(filterSlash("math").map((c) => c.id)).toEqual(
      expect.arrayContaining(["blockEquation", "inlineEquation"]),
    );
  });
  it("returns nothing for gibberish", () => {
    expect(filterSlash("zzqx")).toEqual([]);
  });
});
