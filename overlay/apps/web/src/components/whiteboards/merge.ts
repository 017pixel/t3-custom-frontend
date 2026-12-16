import { content, type Content } from "./model";

// Schema validation can reorder object keys, including URL and color.
function canonical(value: unknown) {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
}

// Resolve independent edits at card granularity. A move concurrent with an edit
// of the same card is intentionally a conflict, as is deleting a new edge's end.
function combine<T extends { id: string }>(base: T[], local: T[], remote: T[]) {
  const before = new Map(base.map((n) => [n.id, n]));
  const here = new Map(local.map((n) => [n.id, n]));
  const there = new Map(remote.map((n) => [n.id, n]));
  const result: T[] = [];
  for (const id of new Set([...here.keys(), ...there.keys()])) {
    const a = before.get(id),
      b = here.get(id),
      c = there.get(id);
    const old = canonical(a),
      mine = canonical(b),
      theirs = canonical(c);
    if (mine !== old && theirs !== old && mine !== theirs) return null;
    const value = mine === old ? c : b;
    if (value) result.push(value);
  }
  return result;
}
export function mergeBoards(base: Content, local: Content, remote: Content): Content | null {
  const a = content(base),
    b = content(local),
    c = content(remote);
  const title = b.title === a.title ? c.title : b.title;
  const project = b.project === a.project ? c.project : b.project;
  if (
    (c.title !== a.title && c.title !== title) ||
    (c.project !== a.project && c.project !== project)
  )
    return null;
  const nodes = combine(a.nodes, b.nodes, c.nodes);
  const edges = combine(a.edges, b.edges, c.edges);
  if (!nodes || !edges) return null;
  const ids = new Set(nodes.map((n) => n.id));
  if (edges.some((e) => !ids.has(e.source) || !ids.has(e.target))) return null;
  return { title, project, nodes, edges };
}
