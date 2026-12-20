import { describe, expect, it } from "vite-plus/test";
import { computeSnap, type SnapBox, type SnapGuide } from "./snapping";

function box(id: string, x: number, y: number, width = 100, height = 100): SnapBox {
  return { id, x, y, width, height };
}

describe("whiteboard smart snapping", () => {
  it("snaps edges and centers to another card", () => {
    const edge = computeSnap([box("moving", 104, 300)], [box("other", 100, 0)], 8);
    expect(edge.dx).toBeCloseTo(-4);
    expect(edge.dy).toBe(0);
    expect(edge.guides).toContainEqual({
      kind: "line-x",
      x: 100,
      y1: -8,
      y2: 408,
    });

    const centered = computeSnap([box("moving", 151, 400)], [box("other", 100, 0, 200, 100)], 8);
    expect(centered.dx).toBeCloseTo(-1);
    expect(centered.guides).toContainEqual({
      kind: "line-x",
      x: 200,
      y1: -8,
      y2: 508,
    });
  });

  it("snaps a card centered between two aligned neighbors", () => {
    const result = computeSnap(
      [box("moving", 146, 100)],
      [box("left", 0, 100), box("right", 300, 100)],
      8,
    );
    expect(result.dx).toBeCloseTo(4);
    const gaps = result.guides.filter(
      (guide): guide is Extract<SnapGuide, { kind: "gap-x" }> => guide.kind === "gap-x",
    );
    expect(gaps.map(({ x1, x2, y }) => ({ x1, x2, y }))).toEqual([
      { x1: 100, x2: 150, y: 150 },
      { x1: 250, x2: 300, y: 150 },
    ]);
  });

  it("repeats the gap of an existing row", () => {
    const result = computeSnap(
      [box("moving", 278, 100)],
      [box("a", 0, 100), box("b", 140, 100)],
      8,
    );
    expect(result.dx).toBeCloseTo(2);
    const gaps = result.guides.filter(
      (guide): guide is Extract<SnapGuide, { kind: "gap-x" }> => guide.kind === "gap-x",
    );
    expect(gaps).toContainEqual({ kind: "gap-x", x1: 240, x2: 280, y: 150 });
    expect(gaps).toContainEqual({
      kind: "gap-x",
      x1: 100,
      x2: 140,
      y: 150,
      reference: true,
    });
  });

  it("repeats vertical gaps and aligns columns", () => {
    const result = computeSnap(
      [box("moving", 200, 278)],
      [box("a", 200, 0), box("b", 200, 140)],
      8,
    );
    expect(result.dy).toBeCloseTo(2);
    const gaps = result.guides.filter(
      (guide): guide is Extract<SnapGuide, { kind: "gap-y" }> => guide.kind === "gap-y",
    );
    expect(gaps).toContainEqual({ kind: "gap-y", y1: 240, y2: 280, x: 250 });
    expect(gaps).toContainEqual({
      kind: "gap-y",
      y1: 100,
      y2: 140,
      x: 250,
      reference: true,
    });
  });

  it("snaps a multiple selection as its bounding box", () => {
    const result = computeSnap(
      [box("one", 102, 0, 50, 50), box("two", 200, 50, 50, 50)],
      [box("other", 100, 300, 300, 50)],
      8,
    );
    expect(result.dx).toBeCloseTo(-2);
  });

  it("leaves positions alone outside the threshold", () => {
    const result = computeSnap([box("moving", 130, 300)], [box("other", 0, 0)], 8);
    expect(result).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});
