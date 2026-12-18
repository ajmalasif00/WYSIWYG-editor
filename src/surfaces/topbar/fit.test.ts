import { describe, expect, it } from "vitest";
import { fitGroups } from "./fit";

const groups = [
  { id: "history", width: 70, overflow: 10 },
  { id: "blockType", width: 110, overflow: 13 },
  { id: "fontSize", width: 70, overflow: 7 },
  { id: "marks", width: 140, overflow: 14 },
  { id: "textColor", width: 100, overflow: 6 },
  { id: "highlight", width: 110, overflow: 5 },
  { id: "link", width: 70, overflow: 11 },
  { id: "moreText", width: 90, overflow: 4 },
  { id: "align", width: 80, overflow: 8 },
  { id: "lists", width: 80, overflow: 9 },
  { id: "spacing", width: 90, overflow: 2 },
  { id: "indent", width: 170, overflow: 3 },
  { id: "insert", width: 90, overflow: 12 },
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

  it("keeps one row at every width from 320 to 1280: what does not fit goes into More", () => {
    for (let w = 320; w <= 1280; w += 10) {
      const hidden = fitGroups(groups, w, 80);
      const visible = groups.filter((g) => !hidden.has(g.id)).reduce((s, g) => s + g.width, 0);
      expect(visible, `width ${w}`).toBeLessThanOrEqual(w - (hidden.size ? 80 : 0));
    }
  });

  it("keeps B I U S longest, then block type, insert and link", () => {
    expect([...fitGroups(groups, 240, 80)]).not.toContain("marks");
    const order = [...fitGroups(groups, 100, 80)].slice(-4);
    expect(order).toEqual(["link", "insert", "blockType", "marks"]);
  });
});
