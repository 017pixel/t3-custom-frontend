import { describe, it, expect } from "vite-plus/test";
import { mergeBoards } from "./merge";
import { type Card, type Content, content, webUrl } from "./model";
const a: Card = {
  id: "a",
  type: "card",
  position: { x: 1, y: 2 },
  width: 200,
  height: 100,
  data: { kind: "note", text: "A" },
};
const b = { ...a, id: "b" };
const base: Content = { title: "Plan", project: "", nodes: [a, b], edges: [] };
describe("Whiteboard sync", () => {
  it("preserves concurrent independent changes, including deletion", () => {
    const remote = { ...base, project: "/demo", nodes: [a, { ...b, width: 320 }] };
    expect(mergeBoards(base, { ...base, title: "Draft", nodes: [b] }, remote)).toEqual({
      ...remote,
      title: "Draft",
      nodes: [{ ...b, width: 320 }],
    });
  });
  it("never drops competing edits or leaves dangling edges", () => {
    expect(
      mergeBoards(base, { ...base, nodes: [b] }, { ...base, nodes: [{ ...a, height: 170 }, b] }),
    ).toBeNull();
    expect(
      mergeBoards(
        base,
        { ...base, nodes: [b] },
        { ...base, edges: [{ id: "edge", source: "a", target: "b" }] },
      ),
    ).toBeNull();
    expect(mergeBoards(base, { ...base, title: "B" }, { ...base, title: "C" })).toBeNull();
  });
  it("excludes client selection from persistence", () => {
    expect(content({ ...base, nodes: [{ ...a, selected: true }, b] })).toEqual(base);
  });
  it("rejects executable URLs and credentials", () => {
    expect(webUrl("javascript:alert(1)")).toBeNull();
    expect(webUrl("https://user@example.com")).toBeNull();
    expect(webUrl("https://example.com")?.hostname).toBe("example.com");
  });
});
