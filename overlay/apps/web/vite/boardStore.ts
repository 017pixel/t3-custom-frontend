// @effect-diagnostics extendsNativeError:off -- HTTP failures carry a status outside the Effect runtime.
// @effect-diagnostics nodeBuiltinImport:off -- Native Node APIs in the Vite middleware and CLI.
import * as NodeCrypto from "node:crypto";
import * as NodeSqlite from "node:sqlite";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeFS from "node:fs";
import { z } from "zod";
import {
  colors,
  formats,
  kinds,
  webUrl,
  type Board,
  type Summary,
} from "../src/components/whiteboards/model.ts";

export class BoardError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export const assetPattern = /^[a-f0-9-]{36}\.[a-z0-9]{2,5}$/;
export function mediaType(asset: string) {
  return assetPattern.test(asset)
    ? Object.keys(formats).find((key) => asset.endsWith("." + formats[key]))
    : undefined;
}
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const coord = z.number().min(-1e8).max(1e8);
const length = z.number().min(1).max(20000);
const handle = z.enum(["top", "bottom", "left", "right"]).nullish();
export const schema = z.object({
  title: z.string().trim().min(1).max(160),
  project: z.string().max(2048).default(""),
  nodes: z
    .array(
      z.object({
        id,
        type: z.literal("card").default("card"),
        position: z.object({ x: coord, y: coord }),
        width: length.default(260),
        height: length.default(160),
        data: z.object({
          kind: z.enum(kinds),
          text: z.string().max(200000).default(""),
          color: z.enum(colors).optional(),
          shape: z.enum(["rectangle", "ellipse", "diamond"]).optional(),
          size: z.number().min(10).max(96).optional(),
          asset: z.string().regex(assetPattern).optional(),
          url: z.string().max(8192).optional(),
          points: z
            .array(z.tuple([coord, coord]))
            .min(2)
            .max(30000)
            .optional(),
        }),
      }),
    )
    .max(5000)
    .default([]),
  edges: z
    .array(
      z.object({
        id,
        source: id,
        target: id,
        label: z.string().max(500).optional(),
        sourceHandle: handle,
        targetHandle: handle,
      }),
    )
    .max(10000)
    .default([]),
});
export const storeDir = () =>
  process.env.T3_WHITEBOARD_DIR || NodePath.join(NodeOS.homedir(), ".local/share/t3-whiteboards");
export function openBoards(root = storeDir()) {
  const assets = NodePath.join(root, "assets");
  NodeFS.mkdirSync(assets, { recursive: true, mode: 0o700 });
  const db = new NodeSqlite.DatabaseSync(NodePath.join(root, "boards.sqlite"));
  db.exec(`PRAGMA busy_timeout=5000;
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, rev INTEGER, updated INTEGER, doc TEXT, summary TEXT, search TEXT);`);
  function revision(key: string) {
    return db.prepare("SELECT rev FROM boards WHERE id=?").get(key)?.rev;
  }
  function read(key: string): Board {
    const row = db.prepare("SELECT doc FROM boards WHERE id=?").get(key);
    if (!row) throw new BoardError(404, "Whiteboard nicht gefunden");
    return JSON.parse(String(row.doc));
  }
  function list(query = ""): Summary[] {
    return db
      .prepare("SELECT summary FROM boards WHERE instr(search,?)>0 ORDER BY updated DESC")
      .all(query.trim().toLowerCase())
      .map((row) => JSON.parse(String(row.summary)));
  }
  function save(input: unknown, key = NodeCrypto.randomUUID() as string, revision = 0): Board {
    const parsed = schema.safeParse(input);
    if (!parsed.success)
      throw new BoardError(400, "Ungültige Eingabe bei " + parsed.error.issues[0]?.path.join("."));
    const { title, project, nodes, edges } = parsed.data;
    const ids = new Set(nodes.map((n) => n.id));
    if (
      ids.size !== nodes.length ||
      new Set(edges.map((e) => e.id)).size !== edges.length ||
      edges.some((e) => !ids.has(e.source) || !ids.has(e.target))
    )
      throw new BoardError(400, "Ungültige Verbindung oder doppelte ID");
    for (const { data } of nodes) {
      if (data.kind === "link" && !webUrl(data.url ?? ""))
        throw new BoardError(400, "Ungültiger Link");
      if (data.kind === "drawing" && !data.points)
        throw new BoardError(400, "Zeichenpunkte fehlen");
      if (data.kind === "image" || data.kind === "video") {
        if (
          !data.asset ||
          !mediaType(data.asset)?.startsWith(data.kind + "/") ||
          !NodeFS.existsSync(NodePath.join(assets, data.asset))
        )
          throw new BoardError(400, "Mediendatei fehlt");
      }
    }
    const meta = { id: key, revision: revision + 1, updated: Date.now(), title, project };
    const board = {
      ...meta,
      nodes,
      edges: edges.map((e) => ({
        ...e,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
      })),
    };
    const doc = JSON.stringify(board);
    if (Buffer.byteLength(doc) > 8 * 1024 * 1024)
      throw new BoardError(413, "Whiteboard über 8 MB, bitte aufteilen");
    const sample = nodes
      .slice(0, 12)
      .map((n) => ({
        ...n,
        data: {
          kind: n.data.kind,
          color: n.data.color,
          text: n.data.text.slice(0, 70),
          asset: n.data.asset,
        },
      }));
    const summary = JSON.stringify({ ...meta, count: nodes.length, sample });
    const search = [
      title,
      project,
      ...nodes.flatMap((n) => [n.data.text, n.data.url]),
      ...edges.map((e) => e.label),
    ]
      .join("\n")
      .toLowerCase();
    const args = [meta.revision, meta.updated, doc, summary, search, key];
    if (revision === 0)
      db.prepare("INSERT INTO boards(rev,updated,doc,summary,search,id) VALUES(?,?,?,?,?,?)").run(
        ...args,
      );
    else if (
      !db
        .prepare("UPDATE boards SET rev=?,updated=?,doc=?,summary=?,search=? WHERE id=? AND rev=?")
        .run(...args, revision).changes
    )
      throw conflict();
    return board;
  }
  function conflict() {
    return new BoardError(409, "Das Board wurde zwischenzeitlich geändert oder gelöscht.");
  }
  function remove(key: string, revision: number) {
    if (!db.prepare("DELETE FROM boards WHERE id=? AND rev=?").run(key, revision).changes)
      throw conflict();
  }
  return { read, list, save, remove, revision, assets, close: () => db.close() };
}
