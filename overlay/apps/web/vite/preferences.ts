// @effect-diagnostics nodeBuiltinImport:off -- Local storage for the custom frontend's Vite service.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";
import * as NodeCrypto from "node:crypto";
import type { Connect, Plugin } from "vite-plus";
import {
  allowedKey,
  desktopHost,
  isMedia,
  route,
  type Preferences,
} from "../src/lib/preferenceProtocol.ts";

export function preferenceHandler(directory: string): Connect.NextHandleFunction {
  let db: NodeSqlite.DatabaseSync | undefined;
  const open = () => {
    if (db) return db;
    NodeFS.mkdirSync(directory, { recursive: true, mode: 0o700 });
    db = new NodeSqlite.DatabaseSync(NodePath.join(directory, "preferences.sqlite"));
    db.exec(`PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS prefs(owner TEXT, name TEXT, value TEXT, revision INTEGER, PRIMARY KEY(owner,name));
      CREATE TABLE IF NOT EXISTS media(owner TEXT, name TEXT, bytes BLOB, PRIMARY KEY(owner,name));`);
    return db;
  };
  return async (req, res, next) => {
    const url = URL.parse(req.url ?? "/", "http://localhost");
    if (url?.pathname !== route) return next();
    const origin = req.headers.origin;
    const desktop = origin === "t3code://app" || origin === "t3code-dev://app";
    const host = req.headers.host ?? "";
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    const end = (status: number) => {
      res.statusCode = status;
      res.end();
    };
    if (!local && host !== new URL(desktopHost).host) return end(403);
    if (origin && !desktop && origin !== desktopHost && !(local && origin === "http://" + host))
      return end(403);
    if (!desktop && req.headers["sec-fetch-site"] === "cross-site") return end(403);
    // The production desktop removes its synthetic Origin and Sec-Fetch-* on
    // outbound requests, including preflights. Chromium still checks the reply.
    if (desktop || !origin) res.setHeader("Access-Control-Allow-Origin", origin ?? "t3code://app");
    res.setHeader("Vary", "Origin");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Access-Control-Allow-Headers", "content-type,x-t3-preferences");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (req.method === "OPTIONS") return end(204);
    if (req.headers["x-t3-preferences"] !== "1") return end(403);
    // Serve supplies this identity after Tailscale authentication. Loopback
    // tests have an isolated namespace and cannot read a Tailnet user's data.
    const login = local ? "local" : req.headers["tailscale-user-login"];
    if (!login || typeof login !== "string") return end(403);
    const owner = NodeCrypto.createHash("sha256").update(login).digest("hex");
    try {
      const store = open();
      const revision = () =>
        Number(
          store
            .prepare("SELECT coalesce(max(revision),0) AS rev FROM prefs WHERE owner=?")
            .get(owner)?.rev,
        );
      const send = (value: unknown) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(value));
      };
      if (req.method === "GET") {
        const name = url.searchParams.get("media");
        if (name) {
          const bytes = store
            .prepare("SELECT bytes FROM media WHERE owner=? AND name=?")
            .get(owner, name)?.bytes;
          if (!(bytes instanceof Uint8Array)) return end(404);
          res.setHeader("Content-Type", "application/octet-stream");
          res.end(bytes);
          return;
        }
        const rev = revision();
        if (url.searchParams.get("since") === String(rev)) return end(204);
        const rows = store.prepare("SELECT name,value FROM prefs WHERE owner=?").all(owner);
        return send({
          revision: rev,
          values: Object.fromEntries(rows.map((row) => [row.name, row.value])),
        });
      }
      if (req.method !== "POST") return end(405);
      const size = Number(req.headers["content-length"]);
      if (!(size > 0 && size <= 40 * 1024 * 1024)) return end(413);
      const chunks: Buffer[] = [];
      for await (const part of req) chunks.push(part);
      const form = await new Response(Buffer.concat(chunks), {
        headers: { "content-type": req.headers["content-type"] ?? "" },
      }).formData();
      const revisionSent = Number(form.get("revision"));
      const input = JSON.parse(String(form.get("patch"))) as Preferences;
      if (!input || typeof input !== "object" || Array.isArray(input)) return end(400);
      for (const [name, value] of Object.entries(input)) {
        if (!allowedKey(name) || (value !== null && typeof value !== "string")) return end(400);
        if (isMedia(name) && value !== null && !(form.get(name) instanceof Blob)) return end(400);
      }
      const media = new Map<string, Uint8Array>();
      for (const [name, file] of form.entries())
        if (file instanceof Blob && isMedia(name) && input[name])
          media.set(name, new Uint8Array(await file.arrayBuffer()));
      store.exec("BEGIN IMMEDIATE");
      try {
        const rev = revision();
        if (rev !== revisionSent) {
          store.exec("ROLLBACK");
          return end(409);
        }
        const write = store.prepare("INSERT OR REPLACE INTO prefs VALUES (?,?,?,?)");
        for (const [name, value] of Object.entries(input)) {
          write.run(owner, name, value, rev + 1);
          if (isMedia(name)) {
            if (value === null)
              store.prepare("DELETE FROM media WHERE owner=? AND name=?").run(owner, name);
            else
              store
                .prepare("INSERT OR REPLACE INTO media VALUES (?,?,?)")
                .run(owner, name, media.get(name)!);
          }
        }
        store.exec("COMMIT");
        return send({ revision: rev + 1 });
      } catch (error) {
        store.exec("ROLLBACK");
        throw error;
      }
    } catch {
      end(400);
    }
  };
}

export function preferencesPlugin(): Plugin {
  const configure = (server: { middlewares: Connect.Server }) => {
    const dir =
      process.env.T3_PREFERENCES_DIR ??
      (process.env.T3CODE_STATIC_FRONTEND_DIR
        ? NodePath.join(NodeOS.homedir(), ".local/share/t3-custom-frontend")
        : undefined);
    if (dir) server.middlewares.use(preferenceHandler(dir));
  };
  return { name: "t3:preferences", configureServer: configure, configurePreviewServer: configure };
}
