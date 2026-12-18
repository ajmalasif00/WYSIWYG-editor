import { describe, expect, it } from "vitest";
import { fitGroups } from "./fit";

const groups = [
  { id: "history", width: 70, overflow: 10 },
  { id: "blockType", width: 110 },
  { id: "fontSize", width: 70, overflow: 7 },
  { id: "marks", width: 140 },
  { id: "textColor", width: 100, overflow: 6 },
  { id: "highlight", width: 110, overflow: 5 },
  { id: "link", width: 70 },
  { id: "moreText", width: 90, overflow: 4 },
  { id: "align", width: 80, overflow: 8 },
  { id: "lists", width: 80, overflow: 9 },
  { id: "spacing", width: 90, overflow: 2 },
  { id: "indent", width: 170, overflow: 3 },
  { id: "insert", width: 90 },
  { id: "document", width: 110, overflow: 1 },
];

describe("fitGroups", () => {
  it("hides nothing when everything fits", () => {
    expect(fitGroups(groups, 2000, 80).size).toBe(0);
  });

  it("moves groups to More in DESIGN.md order", () => {
    const total = groups.reduce((s, g) => s + g.width, 0);
    expect([...fitGroups(groups, total - 1, 80)]).toEqual(["document"]);
    expect([...fitGroups(groups, total - 200, 80)]).toEqual(["document", "spacing", "indent"]);
  });

  it("never hides block type, marks, link or insert, at any width from 320 to 1280", () => {
    for (let w = 320; w <= 1280; w += 10) {
      const hidden = fitGroups(groups, w, 80);
      for (const id of ["blockType", "marks", "link", "insert"]) expect(hidden.has(id)).toBe(false);
      const visible = groups.filter((g) => !hidden.has(g.id)).reduce((s, g) => s + g.width, 0);
      const essentials = 110 + 140 + 70 + 90;
      // Either the visible groups fit, or only the essentials remain (they wrap, never scroll).
      expect(visible <= w - (hidden.size ? 80 : 0) || visible === essentials).toBe(true);
    }
  });
});
