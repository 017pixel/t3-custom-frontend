// @effect-diagnostics nodeBuiltinImport:off -- Native Node APIs in the Vite middleware and CLI.
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import * as NodeStreamPromises from "node:stream/promises";
import type { Connect, Plugin } from "vite-plus";
import { BoardError, mediaType, openBoards } from "./boardStore.ts";
import { previewTitle } from "./boardPreview.ts";
import { apiPath as endpoint, formats, maxUpload } from "../src/components/whiteboards/model.ts";

export function boardHandler(): Connect.NextHandleFunction {
  let store: ReturnType<typeof openBoards> | undefined;
  return async (req, res, next) => {
    const url = URL.parse(req.url ?? "/", "http://localhost");
    if (!url) return next();
    if (!url.pathname.startsWith(endpoint + "/")) return next();
    res.setHeader("X-Content-Type-Options", "nosniff");
    const origin = req.headers.origin;
    const desktopOrigin = origin === "t3code://app" || origin === "t3code-dev://app";
    // Electron may remove the synthetic origin on its way to HTTPS.
    res.setHeader("Access-Control-Allow-Origin", desktopOrigin ? origin : "t3code://app");
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "content-type,x-whiteboard,if-match,if-none-match,range",
    );
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }
    res.setHeader("Cross-Origin-Resource-Policy", desktopOrigin ? "cross-origin" : "same-origin");
    res.setHeader("Cache-Control", "private, no-store");
    const send = (value: unknown) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(value));
    };
    try {
      const path = url.pathname.slice(endpoint.length + 1);
      const method = req.method;
      const asset = path.startsWith("assets/") ? path.slice(7) : "";
      const type = mediaType(asset);
      const site = req.headers["sec-fetch-site"];
      if (
        (!desktopOrigin && site && site !== "same-origin" && site !== "none") ||
        (!type && req.headers["x-whiteboard"] !== "1")
      )
        throw new BoardError(403, "Zugriff verweigert");
      const db = (store ??= openBoards());
      if (type && method === "GET") {
        const file = NodePath.join(db.assets, asset);
        const info = await NodeFSP.stat(file).catch(() => null);
        if (!info) throw new BoardError(404, "Datei fehlt");
        const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
        const start = Number(match?.[1] ?? 0),
          end = Math.min(Number(match?.[2] || info.size - 1), info.size - 1);
        if (start > end) throw new BoardError(416, "Ungültiger Bereich");
        res.setHeader("Content-Type", type);
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Length", end - start + 1);
        if (match) {
          res.statusCode = 206;
          res.setHeader("Content-Range", `bytes ${start}-${end}/${info.size}`);
        }
        await NodeStreamPromises.pipeline(NodeFS.createReadStream(file, { start, end }), res);
        return;
      }
      if (path === "assets" && method === "POST") {
        const mime = req.headers["content-type"] ?? "";
        if (!Object.hasOwn(formats, mime))
          throw new BoardError(415, "Dateiformat nicht unterstützt");
        const size = Number(req.headers["content-length"]);
        if (!(size > 0 && size <= maxUpload)) throw new BoardError(413, "Datei zu groß oder leer");
        const name = NodeCrypto.randomUUID() + "." + formats[mime];
        const file = NodePath.join(db.assets, name);
        try {
          await NodeStreamPromises.pipeline(
            req,
            NodeFS.createWriteStream(file, { flags: "wx", mode: 0o600 }),
          );
        } catch (error) {
          await NodeFSP.unlink(file).catch(() => {});
          throw error;
        }
        return send({ asset: name });
      }
      if (method === "GET" && path === "") return send(db.list(url.searchParams.get("q") ?? ""));
      const key = /^[a-f0-9-]{36}$/.test(path) ? path : null;
      if (key && method === "GET") {
        const known = req.headers["if-none-match"];
        if (known && Number(known) === db.revision(key)) {
          res.statusCode = 304;
          res.end();
          return;
        }
        return send(db.read(key));
      }
      const rev = Number(req.headers["if-match"]);
      if (key && method === "DELETE" && Number.isSafeInteger(rev) && rev > 0) {
        db.remove(key, rev);
        return send({ ok: true });
      }
      if (
        (method === "POST" && (path === "" || path === "preview")) ||
        (key && method === "PUT" && Number.isSafeInteger(rev) && rev > 0)
      ) {
        const chunks: Buffer[] = [];
        let total = 0;
        for await (const chunk of req) {
          total += chunk.length;
          if (total > 8 * 1024 * 1024) throw new BoardError(413, "Whiteboard zu groß");
          chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString());
        if (path === "preview")
          return send({ title: await previewTitle(String(body.url)).catch(() => "") });
        return send(key ? db.save(body, key, rev) : db.save(body));
      }
      throw new BoardError(400, "Ungültige Anfrage");
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      res.statusCode =
        error instanceof BoardError ? error.status : error instanceof SyntaxError ? 400 : 500;
      send({
        error: error instanceof BoardError ? error.message : "Whiteboard-Anfrage fehlgeschlagen",
      });
    }
  };
}
export function whiteboardsPlugin(): Plugin {
  const configure = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use(boardHandler());
  };
  return { name: "t3:whiteboards", configureServer: configure, configurePreviewServer: configure };
}
