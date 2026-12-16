export type Owner = { id: string; login: string };
export type BoardInfo = {
  id: string;
  number: number;
  title: string;
  url: string;
  shortDescription: string | null;
  closed: boolean;
  public: boolean;
  updatedAt: string;
  viewerCanUpdate: boolean;
  viewerCanClose: boolean;
  viewerCanReopen: boolean;
  owner: Owner;
  items: { totalCount: number };
  repositories: { nodes: { id: string; nameWithOwner: string }[] };
};
export type ProjectsIndex = {
  access: "none" | "read" | "write";
  owners: Owner[];
  boards: BoardInfo[];
  partial: boolean;
};
export type Choice = { id: string; name: string; color?: string };
export type Field = { id: string; name: string; dataType: string; options: Choice[] };
export type Card = {
  id: string;
  updatedAt: string;
  isArchived: boolean;
  type: string;
  content: null | {
    id: string;
    title: string;
    body?: string;
    number?: number;
    url?: string;
    state?: string;
    pullState?: string;
    repository?: { nameWithOwner: string };
    assignees: { nodes: { login: string }[] };
    labels?: { nodes: { name: string }[] };
  };
  values: Record<string, string>;
};
export type Board = {
  info: BoardInfo;
  readme: string | null;
  fields: Field[];
  items: Card[];
  views: { name: string; number: number; layout: string }[];
};
export type BoardAction =
  | { kind: "create"; title: string; ownerId: string; seedRepo?: string | undefined }
  | { kind: "rename"; title: string; description: string; readme: string }
  | { kind: "close" | "reopen" | "copy" | "delete"; title: string }
  | { kind: "link" | "unlink"; repo: string }
  | { kind: "add"; url: string }
  | { kind: "draft"; title: string; body: string }
  | { kind: "edit"; itemId: string; title: string; body: string }
  | { kind: "remove" | "archive" | "restore"; itemId: string }
  | { kind: "convert"; itemId: string; repo: string }
  | { kind: "value"; itemId: string; fieldId: string; value: string }
  | { kind: "field"; title: string; type: string; options: string[] };
export function groupChoices(field: Field | undefined, items: Card[]) {
  const groups = new Map<string, Card[]>([["", []]]);
  for (const option of field?.options ?? []) groups.set(option.id, []);
  for (const item of items) {
    const value = field ? item.values[field.id] : "";
    (groups.get(value ?? "") ?? groups.get("")!).push(item);
  }
  return groups;
}
export function matchesCard(item: Card, query: string, repo: string, assignee: string) {
  const content = item.content;
  return (
    (!repo || content?.repository?.nameWithOwner === repo) &&
    (!assignee || content?.assignees.nodes.some((a) => a.login === assignee)) &&
    [
      content?.title,
      content?.number ? "#" + content.number : "",
      content?.repository?.nameWithOwner,
      content?.body,
      ...(content?.assignees.nodes.map((a) => a.login) ?? []),
      ...(content?.labels?.nodes.map((l) => l.name) ?? []),
      ...Object.values(item.values),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );
}
