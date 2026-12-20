import { expect, it } from "vite-plus/test";
import { chartVertices } from "./serverMotion";

it("keeps every measured vertex in order while matching different history lengths", () => {
  for (const count of [2, 60, 61, 359, 360]) {
    const points = Array.from({ length: count }, (_, i) => String(i));
    const result = chartVertices(points);
    expect(result).toHaveLength(360);
    expect(result.filter((point, index) => point !== result[index - 1])).toEqual(points);
  }
});

it("does not invent a trend for an empty or single sample", () => {
  expect(chartVertices([])).toEqual([]);
  expect(chartVertices(["1,2"])).toEqual(["1,2"]);
});
