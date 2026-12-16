// @effect-diagnostics nodeBuiltinImport:off -- Local SQLite storage in the Vite server.
import * as NodeSqlite from "node:sqlite";
import * as NodePath from "node:path";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import { fieldValue, resolveTicket } from "./githubProjects.ts";
import type {
  Board,
  BoardAction,
  BoardInfo,
  Card,
} from "../src/components/github/projectsModel.ts";

export function projectStore(
  root = process.env.T3_PROJECTS_DIR ||
    NodePath.join(NodeOS.homedir(), ".local/share/t3-custom-frontend/projects"),
) {
  NodeFS.mkdirSync(root, { recursive: true, mode: 0o700 });
  const db = new NodeSqlite.DatabaseSync(NodePath.join(root, "projects.sqlite"));
  db.exec(
    "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, updated TEXT NOT NULL, data TEXT NOT NULL)",
  );
  function get(id: string): Board {
    const row = db.prepare("SELECT data FROM projects WHERE id=?").get(id);
    if (!row) throw new Error("missing");
    return JSON.parse(String(row.data));
  }
  function list(): BoardInfo[] {
    return db
      .prepare("SELECT json_extract(data,'$.info') AS info FROM projects ORDER BY updated DESC")
      .all()
      .map((row) => JSON.parse(String(row.info)));
  }
  function insert(board: Board) {
    board.info.id = "local-" + NodeCrypto.randomUUID();
    board.info.updatedAt = new Date().toISOString();
    db.prepare("INSERT INTO projects VALUES(?,?,?)").run(
      board.info.id,
      board.info.updatedAt,
      JSON.stringify(board),
    );
    return board.info.id;
  }
  async function apply(a: BoardAction, project?: string, revision?: string, seed?: Board) {
    if (a.kind === "create") {
      if (a.ownerId !== "local") throw new Error("owner");
      const imported = seed?.items.map((c) => ({ ...c, content: null })) ?? [];
      return insert({
        info: {
          id: "",
          title: a.title,
          owner: { login: "T3", id: "local" },
          url: "",
          number: 0,
          public: false,
          closed: false,
          updatedAt: "",
          viewerCanUpdate: true,
          viewerCanClose: true,
          viewerCanReopen: true,
          items: { totalCount: imported.length },
          repositories: seed?.info.repositories ?? { nodes: [] },
          shortDescription: null,
        },
        readme: null,
        views: [],
        items: imported,
        fields: [
          {
            id: "status",
            name: "Status",
            dataType: "SINGLE_SELECT",
            options: (seed
              ? ["todo", "active", "review", "approved", "done"]
              : ["todo", "active", "review", "done"]
            ).map((id) => ({ id, name: id })),
          },
          { id: "due", name: "Due", dataType: "DATE", options: [] },
        ],
      });
    }
    const board = get(project!);
    const { info, items } = board;
    const item = "itemId" in a ? items.find((row) => row.id === a.itemId) : undefined;
    if ("itemId" in a && !item) throw new Error("item");
    if ((item?.updatedAt ?? info.updatedAt) !== revision) throw new Error("revision");
    const prior = info.updatedAt;
    const now = new Date(Math.max(Date.now(), Date.parse(prior) + 1)).toISOString();
    switch (a.kind) {
      case "delete":
        if (a.title !== info.title) throw new Error("confirmation");
        db.prepare("DELETE FROM projects WHERE id=? AND updated=?").run(info.id, prior);
        return null;
      case "copy":
        info.title = a.title;
        info.closed = false;
        return insert(board);
      case "close":
      case "reopen":
        info.closed = a.kind === "close";
        break;
      case "rename":
        info.title = a.title;
        info.shortDescription = a.description;
        board.readme = a.readme;
        break;
      case "field": {
        const multi = a.type.endsWith("_SELECT");
        if (multi && !a.options.length) throw new Error("options");
        board.fields.push({
          id: NodeCrypto.randomUUID(),
          name: a.title,
          dataType: a.type,
          options: multi ? a.options.map((name) => ({ id: NodeCrypto.randomUUID(), name })) : [],
        });
        break;
      }
      case "add":
      case "draft": {
        const id = a.kind === "draft" ? NodeCrypto.randomUUID() : await resolveTicket(a.url);
        if (items.some((c) => c.id === id)) throw new Error("duplicate");
        const content: Card["content"] =
          a.kind === "draft"
            ? { id, title: a.title, body: a.body, assignees: { nodes: [] } }
            : null;
        items.unshift({
          id,
          content,
          type:
            a.kind === "draft"
              ? "DRAFT_ISSUE"
              : a.url.includes("/pull/")
                ? "PULL_REQUEST"
                : "ISSUE",
          values: { status: "todo" },
          isArchived: false,
          updatedAt: now,
        });
        break;
      }
      case "edit":
        if (item?.type !== "DRAFT_ISSUE" || !item.content) throw new Error("draft");
        item.content.title = a.title;
        item.content.body = a.body;
        break;
      case "archive":
      case "restore":
        item!.isArchived = a.kind === "archive";
        break;
      case "remove":
        board.items = items.filter((c) => c.id !== a.itemId);
        break;
      case "value": {
        const field = board.fields.find((f) => f.id === a.fieldId);
        if (!field) throw new Error("field");
        if (a.value) fieldValue(field, a.value);
        item!.values[a.fieldId] = a.value;
        break;
      }
      case "link":
      case "unlink":
        info.repositories.nodes = info.repositories.nodes.filter((r) => r.nameWithOwner !== a.repo);
        if (a.kind === "link") info.repositories.nodes.push({ id: a.repo, nameWithOwner: a.repo });
        break;
      default:
        throw new Error("unsupported");
    }
    if (item) item.updatedAt = now;
    info.updatedAt = now;
    info.items.totalCount = board.items.filter((c) => !c.isArchived).length;
    if (
      !db
        .prepare("UPDATE projects SET updated=?,data=? WHERE id=? AND updated=?")
        .run(now, JSON.stringify(board), info.id, prior).changes
    )
      throw new Error("revision");
    return info.id;
  }
  return { get, list, apply, close: () => db.close() };
}
