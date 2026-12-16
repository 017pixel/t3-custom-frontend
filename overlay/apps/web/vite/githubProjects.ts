// @effect-diagnostics nodeBuiltinImport:off -- Vite runs this adapter on the host.
import * as NodeChildProcess from "node:child_process";
import * as NodeUtil from "node:util";
import { z } from "zod";
import type {
  Board,
  BoardInfo,
  Card,
  Choice,
  Field,
  Owner,
  ProjectsIndex,
} from "../src/components/github/projectsModel.ts";

const login = "example-github-user";
const run = NodeUtil.promisify(NodeChildProcess.execFile);
export function scopes(headers: string): ProjectsIndex["access"] {
  const list =
    headers
      .match(/^x-oauth-scopes:[ \t]*(.*)$/im)?.[1]
      ?.split(",")
      .map((s) => s.trim()) ?? [];
  return list.includes("project") ? "write" : list.includes("read:project") ? "read" : "none";
}
async function account() {
  const { stdout } = await run("gh", ["api", "--hostname", "github.com", "-i", "user"], {
    timeout: 12000,
  });
  const [head, ...body] = stdout.split(/\r?\n\r?\n/);
  if (JSON.parse(body.join("\n\n")).login !== login) throw new Error("account");
  return scopes(head!);
}
// Keep titles and draft bodies off the process command line. Never accept a query from the client.
async function query<T>(document: string, variables: Record<string, unknown> = {}): Promise<T> {
  const data = await new Promise<string>((resolve, reject) => {
    const child = NodeChildProcess.execFile(
      "gh",
      ["api", "--hostname", "github.com", "graphql", "--input", "-"],
      { timeout: 25000, maxBuffer: 16000000 },
      (error, stdout) => (error ? reject(new Error("GitHub")) : resolve(stdout)),
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(JSON.stringify({ query: document, variables }));
  });
  const value = JSON.parse(data);
  if (!value.data || value.errors) throw new Error("GitHub");
  return value.data;
}
type Page<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
async function pages<T>(load: (after: string | null) => Promise<Page<T>>) {
  const list: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await load(cursor);
    list.push(...page.nodes.filter(Boolean));
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);
  return list;
}
const paging = "pageInfo{hasNextPage endCursor}";
const summary = `id number title url shortDescription closed public updatedAt viewerCanUpdate viewerCanClose viewerCanReopen
 owner{... on User{id login} ... on Organization{id login}} items{totalCount} repositories(first:100){nodes{id nameWithOwner}}`;
const shared = "id title assignees(first:20){nodes{login}}";
const tracked = shared + " number url repository{nameWithOwner} labels(first:20){nodes{name}}";
const field = "field{... on ProjectV2FieldCommon{id}}";
export const queries = {
  owners: `query($after:String){viewer{id login organizations(first:100,after:$after){${paging} nodes{id login}}}}`,
  list: `query($id:ID!,$after:String){node(id:$id){... on ProjectV2Owner{projectsV2(first:50,after:$after,orderBy:{field:UPDATED_AT,direction:DESC}){${paging} nodes{${summary}}}}}}`,
  metadata: `query($id:ID!){node(id:$id){... on ProjectV2{${summary} readme views(first:100){nodes{name number layout}}
 fields(first:100){nodes{
 ... on ProjectV2FieldCommon{id name dataType}
 ... on ProjectV2SingleSelectField{options{id name color}}
 ... on ProjectV2MultiSelectField{multiSelectOptions{id name color}}
 ... on ProjectV2IterationField{configuration{iterations{id title} completedIterations{id title}}}
 }}}}}`,
  items: `query($id:ID!,$after:String){node(id:$id){... on ProjectV2{items(first:50,after:$after,archivedStates:[ARCHIVED,NOT_ARCHIVED]){${paging} nodes{
 id type updatedAt isArchived content{... on DraftIssue{${shared} body} ... on Issue{${tracked} state} ... on PullRequest{${tracked} pullState:state}}
 fieldValues(first:100){nodes{
 ... on ProjectV2ItemFieldTextValue{${field} text}
 ... on ProjectV2ItemFieldDateValue{${field} date}
 ... on ProjectV2ItemFieldNumberValue{${field} number}
 ... on ProjectV2ItemFieldSingleSelectValue{${field} optionId}
 ... on ProjectV2ItemFieldMultiSelectValue{${field} options{id}}
 ... on ProjectV2ItemFieldIterationValue{${field} iterationId}
 }}}}}}}`,
  repo: `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){id}}`,
  issue: `query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){issueOrPullRequest(number:$number){... on Node{id}}}}`,
};
export async function projectsIndex(): Promise<ProjectsIndex> {
  const access = await account();
  if (access === "none") return { access, boards: [], owners: [], partial: false };
  const owners: Owner[] = [];
  const orgs = await pages<Owner>(async (after) => {
    const { viewer } = await query<{ viewer: Owner & { organizations: Page<Owner> } }>(
      queries.owners,
      { after },
    );
    if (viewer.login !== login) throw new Error("account");
    if (!after) owners.push({ id: viewer.id, login: viewer.login });
    return viewer.organizations;
  });
  owners.push(...orgs);
  const boards: BoardInfo[] = [];
  let partial = false;
  for (const owner of owners) {
    try {
      const list = await pages<BoardInfo>(
        async (after) =>
          (
            await query<{ node: { projectsV2: Page<BoardInfo> } }>(queries.list, {
              id: owner.id,
              after,
            })
          ).node.projectsV2,
      );
      boards.push(...list);
    } catch (error) {
      if (owner.login === login) throw error;
      partial = true;
    }
  }
  return {
    access,
    owners,
    boards: boards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    partial,
  };
}
type Iteration = { id: string; title: string };
type RawField = Field & {
  multiSelectOptions?: Choice[];
  configuration?: { iterations: Iteration[]; completedIterations: Iteration[] };
};
type RawValue = {
  field?: { id: string };
  text?: string;
  number?: number;
  date?: string;
  optionId?: string;
  iterationId?: string;
  options?: { id: string }[];
};
type RawItem = Omit<Card, "values"> & { fieldValues: { nodes: RawValue[] } };
export function flattenItem({ fieldValues, ...item }: RawItem): Card {
  const values: Record<string, string> = {};
  for (const value of fieldValues.nodes) {
    if (!value?.field) continue;
    values[value.field.id] = String(
      value.optionId ??
        value.text ??
        value.number ??
        value.date ??
        value.iterationId ??
        value.options?.map((o) => o.id).join(",") ??
        "",
    );
  }
  return { ...item, values };
}
export async function boardDetails(id: string): Promise<Board> {
  const { node } = await query<{
    node: BoardInfo & {
      readme: string | null;
      fields: { nodes: RawField[] };
      views: { nodes: Board["views"] };
    };
  }>(queries.metadata, { id });
  const { fields, readme, views, ...info } = node;
  const rows = await pages<RawItem>(
    async (after) =>
      (await query<{ node: { items: Page<RawItem> } }>(queries.items, { id, after })).node.items,
  );
  return {
    info,
    readme,
    views: views.nodes,
    items: rows.map(flattenItem),
    fields: fields.nodes
      .filter((f) =>
        ["SINGLE_SELECT", "MULTI_SELECT", "ITERATION", "TEXT", "NUMBER", "DATE"].includes(
          f.dataType,
        ),
      )
      .map((f) => ({
        id: f.id,
        name: f.name,
        dataType: f.dataType,
        options:
          f.options ??
          f.multiSelectOptions ??
          (f.configuration
            ? [...f.configuration.iterations, ...f.configuration.completedIterations].map((i) => ({
                id: i.id,
                name: i.title,
              }))
            : []),
      })),
  };
}
const id = z.string().regex(/^[A-Za-z0-9_=-]{1,180}$/);
const title = z.string().trim().min(1).max(256);
const body = z.string().max(60000);
const repo = z.string().regex(/^[\w.-]{1,100}\/[\w.-]{1,100}$/);
const itemId = id;
const action = z.union([
  z.object({ kind: z.literal("create"), ownerId: id, title, seedRepo: repo.optional() }),
  z.object({ kind: z.enum(["close", "reopen", "copy", "delete"]), title }),
  z.object({ kind: z.literal("rename"), title, description: z.string().max(256), readme: body }),
  z.object({ kind: z.enum(["link", "unlink"]), repo }),
  z.object({ kind: z.literal("draft"), title, body }),
  z.object({ kind: z.literal("edit"), title, body, itemId }),
  z.object({
    kind: z.literal("add"),
    url: z
      .string()
      .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(issues|pull)\/[1-9]\d{0,8}\/?$/),
  }),
  z.object({ kind: z.enum(["archive", "restore", "remove"]), itemId }),
  z.object({ kind: z.literal("convert"), itemId, repo }),
  z.object({ kind: z.literal("value"), itemId, fieldId: id, value: z.string().max(10000) }),
  z.object({
    kind: z.literal("field"),
    title,
    type: z.enum(["SINGLE_SELECT", "MULTI_SELECT", "TEXT", "NUMBER", "DATE"]),
    options: z.array(title).max(50),
  }),
]);
export const command = z.object({
  project: id.optional(),
  action,
  revision: z.string().optional(),
});
export const mutations = {
  create: "createProjectV2",
  copy: "copyProjectV2",
  delete: "deleteProjectV2",
  rename: "updateProjectV2",
  close: "updateProjectV2",
  reopen: "updateProjectV2",
  link: "linkProjectV2ToRepository",
  unlink: "unlinkProjectV2FromRepository",
  add: "addProjectV2ItemById",
  draft: "addProjectV2DraftIssue",
  edit: "updateProjectV2DraftIssue",
  convert: "convertProjectV2DraftIssueItemToIssue",
  archive: "archiveProjectV2Item",
  restore: "unarchiveProjectV2Item",
  remove: "deleteProjectV2Item",
  value: "updateProjectV2ItemFieldValue",
  clear: "clearProjectV2ItemFieldValue",
  field: "createProjectV2Field",
} as const;
export function mutationDocument(kind: keyof typeof mutations) {
  const name = mutations[kind];
  const input = name.charAt(0).toUpperCase() + name.slice(1) + "Input!";
  return `mutation($input:${input}){result:${name}(input:$input){clientMutationId ${kind === "create" || kind === "copy" ? "projectV2{id}" : ""}}}`;
}
function mutate(kind: keyof typeof mutations, input: Record<string, unknown>) {
  return query<{ result: { projectV2?: { id: string } } }>(mutationDocument(kind), { input });
}
export function fieldValue(f: Field, value: string) {
  const options = new Set(f.options.map((o) => o.id));
  if (f.dataType === "TEXT") return { text: value };
  if (
    f.dataType === "DATE" &&
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    new Date(value).toISOString().startsWith(value)
  )
    return { date: value };
  if (f.dataType === "NUMBER" && value.trim() && Number.isFinite(Number(value)))
    return { number: Number(value) };
  if (f.dataType === "SINGLE_SELECT" && options.has(value)) return { singleSelectOptionId: value };
  if (f.dataType === "ITERATION" && options.has(value)) return { iterationId: value };
  if (f.dataType === "MULTI_SELECT" && value.split(",").every((v) => options.has(v)))
    return { multiSelectOptionIds: value.split(",") };
  throw new Error("field");
}
async function repository(nameWithOwner: string) {
  const [owner, name] = nameWithOwner.split("/");
  return (await query<{ repository: { id: string } }>(queries.repo, { owner, name })).repository.id;
}
export async function changeProject(
  input: z.infer<typeof command>,
  index: ProjectsIndex,
  board?: Board,
) {
  const a = input.action;
  if (index.access !== "write" || (await account()) !== "write") throw new Error("access");
  if (a.kind === "create") {
    if (!index.owners.some((o) => o.id === a.ownerId)) throw new Error("owner");
    return mutate("create", { title: a.title, ownerId: a.ownerId });
  }
  if (!board || !board.info.viewerCanUpdate || board.info.id !== input.project)
    throw new Error("board");
  const projectId = board.info.id;
  const item = "itemId" in a ? board.items.find((i) => i.id === a.itemId) : undefined;
  if ("itemId" in a && !item) throw new Error("item");
  if (input.revision !== (item?.updatedAt ?? board.info.updatedAt)) throw new Error("revision");
  switch (a.kind) {
    case "copy":
      return mutate(a.kind, {
        projectId,
        title: a.title,
        ownerId: board.info.owner.id,
        includeDraftIssues: true,
      });
    case "delete":
      if (a.title !== board.info.title) throw new Error("confirmation");
      return mutate(a.kind, { projectId });
    case "close":
    case "reopen":
      return mutate(a.kind, { projectId, closed: a.kind === "close" });
    case "rename":
      return mutate(a.kind, {
        projectId,
        title: a.title,
        shortDescription: a.description,
        readme: a.readme,
      });
    case "link":
    case "unlink":
      return mutate(a.kind, { projectId, repositoryId: await repository(a.repo) });
    case "draft":
      return mutate(a.kind, { projectId, title: a.title, body: a.body });
    case "add": {
      const [, , , owner, name, , number] = a.url.split("/");
      const { repository: r } = await query<{ repository: { issueOrPullRequest: { id: string } } }>(
        queries.issue,
        { owner, name, number: Number(number) },
      );
      return mutate(a.kind, { projectId, contentId: r.issueOrPullRequest.id });
    }
    case "edit":
    case "convert": {
      if (!item?.content || item.type !== "DRAFT_ISSUE") throw new Error("draft");
      return a.kind === "edit"
        ? mutate("edit", { draftIssueId: item.content.id, title: a.title, body: a.body })
        : mutate("convert", { itemId: a.itemId, repositoryId: await repository(a.repo) });
    }
    case "remove":
    case "archive":
    case "restore":
      return mutate(a.kind, { projectId, itemId: a.itemId });
    case "field": {
      const key =
        a.type === "SINGLE_SELECT"
          ? "singleSelectOptions"
          : a.type === "MULTI_SELECT"
            ? "multiSelectOptions"
            : null;
      if (key && !a.options.length) throw new Error("options");
      return mutate("field", {
        projectId,
        name: a.title,
        dataType: a.type,
        ...(key
          ? { [key]: a.options.map((name) => ({ name, description: "", color: "GRAY" })) }
          : {}),
      });
    }
    case "value": {
      const f = board.fields.find((v) => v.id === a.fieldId);
      if (!f) throw new Error("field");
      const target = { projectId, itemId: a.itemId, fieldId: a.fieldId };
      return a.value
        ? mutate("value", { ...target, value: fieldValue(f, a.value) })
        : mutate("clear", target);
    }
  }
}
const repoCard = `id updatedAt title url number state repository{nameWithOwner} assignees(first:20){nodes{login}} labels(first:20){nodes{name}}`;
export const repoQuery = `query($owner:String!,$name:String!,$i:String,$p:String,$issues:Boolean!,$pulls:Boolean!){
 viewer{login} repository(owner:$owner,name:$name){
 id nameWithOwner url updatedAt description isPrivate
 issues(first:100,after:$i,orderBy:{field:UPDATED_AT,direction:DESC}) @include(if:$issues){${paging} nodes{${repoCard}}}
 pullRequests(first:100,after:$p,orderBy:{field:UPDATED_AT,direction:DESC}) @include(if:$pulls){${paging} nodes{${repoCard} isDraft reviewDecision}}
 } }`;
type Ticket = NonNullable<Card["content"]> & {
  updatedAt: string;
  isDraft?: boolean;
  reviewDecision?: string;
};
type RepoPage = {
  id: string;
  nameWithOwner: string;
  url: string;
  updatedAt: string;
  description: string;
  isPrivate: boolean;
  issues?: Page<Ticket>;
  pullRequests?: Page<Ticket>;
};
export function ticketCard(ticket: Ticket, pull: boolean): Card {
  const status =
    ticket.state !== "OPEN"
      ? "done"
      : pull
        ? ticket.isDraft
          ? "active"
          : ticket.reviewDecision === "APPROVED"
            ? "approved"
            : "review"
        : ticket.assignees.nodes.length
          ? "active"
          : "todo";
  return {
    id: ticket.id,
    content: ticket,
    updatedAt: ticket.updatedAt,
    type: pull ? "PULL_REQUEST" : "ISSUE",
    values: { status },
    isArchived: false,
  };
}
export async function repoBoard(repo: string): Promise<Board> {
  const [owner, name] = repo.split("/");
  const items: Card[] = [];
  let i: string | null = null,
    p: string | null = null,
    first = true;
  let r: RepoPage;
  do {
    const result: { viewer: { login: string }; repository: RepoPage } = await query(repoQuery, {
      owner,
      name,
      i,
      p,
      issues: first || !!i,
      pulls: first || !!p,
    });
    if (result.viewer.login !== login) throw new Error("account");
    r = result.repository;
    for (const t of r.issues?.nodes ?? []) items.push(ticketCard(t, false));
    for (const t of r.pullRequests?.nodes ?? []) items.push(ticketCard(t, true));
    first = false;
    i = r.issues?.pageInfo.hasNextPage ? r.issues.pageInfo.endCursor : null;
    p = r.pullRequests?.pageInfo.hasNextPage ? r.pullRequests.pageInfo.endCursor : null;
  } while (i || p);
  return {
    info: {
      id: "repo:" + repo,
      title: repo,
      url: r.url,
      number: 0,
      owner: { login: owner!, id: r.id },
      public: !r.isPrivate,
      updatedAt: r.updatedAt,
      shortDescription: r.description,
      closed: false,
      viewerCanUpdate: false,
      viewerCanClose: false,
      viewerCanReopen: false,
      items: { totalCount: items.length },
      repositories: { nodes: [{ id: r.id, nameWithOwner: repo }] },
    },
    fields: [
      {
        id: "status",
        name: "Status",
        dataType: "SINGLE_SELECT",
        options: ["todo", "active", "review", "approved", "done"].map((id) => ({ id, name: id })),
      },
    ],
    items: items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    views: [],
    readme: null,
  };
}
export const contentQuery = `query($ids:[ID!]!){viewer{login} nodes(ids:$ids){... on Issue{${tracked} state} ... on PullRequest{${tracked} pullState:state}}}`;
// Keep linked issue data separate from local revisions. Moving a card should
// not fetch every linked issue again or consume another page of API quota.
export function linkedReader() {
  const cache = new Map<string, { content: Card["content"]; expires: number }>();
  return async function refreshLinked(board: Board) {
    const cards = board.items.filter((c) => {
      if (c.type === "DRAFT_ISSUE") return false;
      const hit = cache.get(c.id);
      if (!hit || hit.expires <= Date.now()) return true;
      c.content = hit.content;
      return false;
    });
    for (let start = 0; start < cards.length; start += 50) {
      const slice = cards.slice(start, start + 50);
      const data = await query<{ viewer: { login: string }; nodes: Card["content"][] }>(
        contentQuery,
        { ids: slice.map((c) => c.id) },
      );
      if (data.viewer.login !== login) throw new Error("account");
      slice.forEach((card, i) => {
        card.content = data.nodes[i] ?? null;
        if (cache.size >= 2000) cache.delete(cache.keys().next().value!);
        cache.set(card.id, { content: card.content, expires: Date.now() + 60000 });
      });
    }
    return board;
  };
}
export async function resolveTicket(url: string) {
  const [, , , owner, name, , number] = url.split("/");
  const data = await query<{ repository: { issueOrPullRequest: { id: string } } }>(queries.issue, {
    owner,
    name,
    number: Number(number),
  });
  return data.repository.issueOrPullRequest.id;
}
