// @effect-diagnostics nodeBuiltinImport:off -- Vite's Connect middleware and its signing key run outside the Effect runtime.
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import type * as NodeHttp from "node:http";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeUtil from "node:util";
import * as NodeZlib from "node:zlib";
import type { Manifest, Plugin, ViteDevServer } from "vite-plus";

import {
  DESKTOP_FRONTEND_HEADER,
  DESKTOP_FRONTEND_HEARTBEAT_MS,
  DESKTOP_FRONTEND_KEY,
  DESKTOP_FRONTEND_KEY_TYPE,
  DESKTOP_FRONTEND_MAX_BYTES,
  DESKTOP_FRONTEND_PROOF,
  DESKTOP_FRONTEND_WATCH_PATH,
  frontendFingerprint,
  frontendProof,
  isDevProxiedPath,
} from "@t3tools/shared/devProxy";

// Keep the private key outside Vite's served workspace. A new checkout at a reused path
// must not inherit the trust granted to the previous one.
function worktreeKey(root: string, directory: string) {
  const { dev, ino, birthtimeMs } = NodeFS.statSync(root);
  const id = NodeCrypto.createHash("sha256")
    .update(JSON.stringify([root, dev, ino, birthtimeMs]))
    .digest("hex");
  const file = NodePath.join(directory, id + ".pem");
  NodeFS.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!NodeFS.existsSync(file)) {
    const { privateKey } = NodeCrypto.generateKeyPairSync(DESKTOP_FRONTEND_KEY_TYPE);
    NodeFS.writeFileSync(file, privateKey.export({ format: "pem", type: "pkcs8" }), {
      flag: "wx",
      mode: 0o600,
    });
  }
  const key = NodeCrypto.createPrivateKey(NodeFS.readFileSync(file));
  const publicKey = NodeCrypto.createPublicKey(key)
    .export({ format: "der", type: "spki" })
    .toString("base64url");
  const fingerprint = frontendFingerprint(
    NodeCrypto.createHash("sha256").update(publicKey).digest("hex"),
  );
  return { key, publicKey, fingerprint };
}

// Only prepare public, content-addressed startup files from the active release.
// Keep signatures request-specific. No HTML, API data or user-supplied paths enter this map.
const startupFile = /^assets\/[\w.-]+-[\w-]{8}\.(?:js|css)$/;
const gzip = NodeUtil.promisify(NodeZlib.gzip);
const brotli = NodeUtil.promisify(NodeZlib.brotliCompress);
type PreparedAsset = { digest: string; type: string; gzip: Buffer; br?: Buffer };

export function startupFiles(manifest: Manifest) {
  const files = new Set<string>();
  function visit(key: string) {
    const entry = manifest[key];
    if (!entry || files.has(entry.file)) return;
    files.add(entry.file);
    entry.css?.forEach((file) => files.add(file));
    entry.imports?.forEach(visit);
  }
  visit("src/main.tsx");
  visit("src/routes/_chat.tsx?tsr-split=component");
  visit("src/i18n/translations/de.json");
  return [...files].filter((file) => startupFile.test(file));
}

async function prepareStartupAssets(directory: string, assets: Map<string, PreparedAsset>) {
  const manifest = JSON.parse(
    await NodeFS.promises.readFile(NodePath.join(directory, ".vite/manifest.json"), "utf8"),
  ) as Manifest;
  let remaining = 16 * 1024 * 1024;
  for (const name of startupFiles(manifest)) {
    const path = NodePath.join(directory, name);
    const stat = await NodeFS.promises.lstat(path);
    if (!stat.isFile() || stat.size > remaining || stat.size < 16384) continue;
    remaining -= stat.size;
    const body = await NodeFS.promises.readFile(path);
    const asset: PreparedAsset = {
      type: name.endsWith(".css") ? "text/css" : "text/javascript",
      digest: NodeCrypto.createHash("sha256").update(body).digest("hex"),
      gzip: await gzip(body, { level: 6 }),
    };
    assets.set("/" + name, asset);
    asset.br = await brotli(body, { params: { [NodeZlib.constants.BROTLI_PARAM_QUALITY]: 8 } });
  }
}

export function accepts(header: string | undefined, encoding: string) {
  return header?.split(",").some((entry) => {
    const [coding, quality] = entry.trim().toLowerCase().split(";");
    return (
      coding?.trim() === encoding &&
      (quality === undefined || /^q\s*=\s*(?:1(?:\.0*)?|0\.\d*[1-9]\d*)$/.test(quality.trim()))
    );
  });
}

export function desktopFrontendPlugin(
  keyDirectory = NodePath.join(NodeOS.homedir(), ".t3", "frontend-keys"),
): Plugin {
  const configureServer = (
    server: Pick<ViteDevServer, "config" | "httpServer" | "middlewares">,
    preview = false,
  ) => {
    let identity: ReturnType<typeof worktreeKey> | undefined;
    const instance = NodeCrypto.randomUUID();
    const prepared = new Map<string, PreparedAsset>();
    if (preview && process.env.T3CODE_STATIC_FRONTEND_DIR) {
      const directory = NodePath.resolve(server.config.root, server.config.build.outDir);
      // The standard Vite path remains available while warming up or on failure.
      void prepareStartupAssets(directory, prepared).catch(() => {
        server.config.logger.warn("Could not warm frontend assets. Using on-demand compression.");
      });
    }
    const compressedAssets = new Map<string, Buffer>();
    let compressedAssetBytes = 0;
    const maxCompressedAssetBytes = 12 * 1024 * 1024;
    server.middlewares.use((req, res, next) => {
      const challenge = req.headers[DESKTOP_FRONTEND_HEADER];
      const url = req.url ?? "/";
      const signed = typeof challenge === "string" && /^[a-f0-9]{32}$/.test(challenge);
      const encodings = req.headers["accept-encoding"];
      const acceptsGzip = preview && accepts(encodings, "gzip");
      if (!signed && preview && /^\/assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2)$/.test(url)) {
        res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
      }
      const asset = prepared.get(url);
      if (asset && req.method === "GET" && !req.headers.range) {
        const encoding = asset.br && accepts(encodings, "br") ? "br" : acceptsGzip ? "gzip" : null;
        if (encoding) {
          const compressed = asset[encoding]!;
          if (signed) {
            const { key } = (identity ??= worktreeKey(server.config.root, keyDirectory));
            const proof = frontendProof(challenge, instance, url, 200, asset.type, asset.digest);
            res.setHeader("Cache-Control", "no-store, no-transform");
            res.setHeader(DESKTOP_FRONTEND_HEADER, instance);
            res.setHeader(
              DESKTOP_FRONTEND_PROOF,
              NodeCrypto.sign(null, proof, key).toString("base64url"),
            );
          }
          res.setHeader("Content-Type", asset.type);
          res.setHeader("Content-Length", compressed.length);
          res.setHeader("Content-Encoding", encoding);
          res.setHeader("Vary", "Accept-Encoding");
          res.end(compressed);
          return;
        }
      }
      if (!signed) return next();
      if (req.method !== "GET" || isDevProxiedPath(url.split("?")[0]!)) {
        res.writeHead(404).end();
        return;
      }
      const { key, publicKey, fingerprint } = (identity ??= worktreeKey(
        server.config.root,
        keyDirectory,
      ));
      res.setHeader("Cache-Control", "no-store, no-transform");
      res.setHeader(DESKTOP_FRONTEND_HEADER, instance);
      if (url === DESKTOP_FRONTEND_WATCH_PATH) {
        server.config.logger.info(`[T3 Code] Frontend fingerprint ${fingerprint}`);
        res.setHeader(DESKTOP_FRONTEND_KEY, publicKey);
        res.setHeader(
          DESKTOP_FRONTEND_PROOF,
          NodeCrypto.sign(null, frontendProof(challenge, instance), key).toString("base64url"),
        );
        // The desktop returns to its bundle as soon as this Vite process goes away.
        res.setHeader("Content-Type", "text/event-stream");
        res.write(": connected\n\n");
        const heartbeat = setInterval(() => res.write(": ping\n\n"), DESKTOP_FRONTEND_HEARTBEAT_MS);
        res.on("close", () => clearInterval(heartbeat));
        return;
      }

      // Vite's compressor would run before signing. Keep its input uncompressed,
      // then compress the already signed bytes for Electron's HTTP decoder.
      if (preview) req.headers["accept-encoding"] = "identity";

      // Sign the uncompressed Vite response. Modules usually arrive in end(), but
      // static assets can be streamed. Electron checks the bytes before serving them.
      const chunks: Buffer[] = [];
      let size = 0;
      const end = res.end.bind(res);
      const writeHead = res.writeHead;
      // Vite's static file middleware calls writeHead before piping the file.
      res.writeHead = (
        status: number,
        reason?: string | NodeHttp.OutgoingHttpHeaders | NodeHttp.OutgoingHttpHeader[],
        supplied?: NodeHttp.OutgoingHttpHeaders | NodeHttp.OutgoingHttpHeader[],
      ) => {
        res.statusCode = status;
        const headers = typeof reason === "string" ? supplied : reason;
        if (Array.isArray(headers)) {
          for (let i = 0; i < headers.length; i += 2)
            res.setHeader(String(headers[i]), headers[i + 1]!);
        } else if (headers) {
          for (const [name, value] of Object.entries(headers)) {
            if (value !== undefined) res.setHeader(name, value);
          }
        }
        return res;
      };
      res.write = (
        chunk: string | Uint8Array,
        encoding?: BufferEncoding | ((error?: Error | null) => void),
        callback?: (error?: Error | null) => void,
      ) => {
        const buffer =
          typeof chunk === "string"
            ? Buffer.from(chunk, typeof encoding === "string" ? encoding : undefined)
            : Buffer.from(chunk);
        size += buffer.length;
        if (size <= DESKTOP_FRONTEND_MAX_BYTES) chunks.push(buffer);
        if (typeof encoding === "function") encoding();
        else callback?.();
        return true;
      };
      res.end = (
        chunk?: string | Uint8Array | (() => void),
        encoding?: BufferEncoding | (() => void),
        callback?: () => void,
      ) => {
        if (chunk != null && typeof chunk !== "function")
          res.write(chunk, typeof encoding === "string" ? encoding : "utf8");
        res.writeHead = writeHead;
        if (size > DESKTOP_FRONTEND_MAX_BYTES) {
          chunks.length = 0;
          res.statusCode = 502;
          res.removeHeader("Content-Length");
        }
        const body = chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks);
        const type = String(res.getHeader("Content-Type") ?? "");
        const digest = NodeCrypto.createHash("sha256").update(body).digest("hex");
        const proof = frontendProof(challenge, instance, url, res.statusCode, type, digest);
        res.setHeader(
          DESKTOP_FRONTEND_PROOF,
          NodeCrypto.sign(null, proof, key).toString("base64url"),
        );
        const onEnd =
          typeof chunk === "function"
            ? chunk
            : typeof encoding === "function"
              ? encoding
              : callback;
        const json = type.startsWith("application/json");
        if (
          preview &&
          res.statusCode === 200 &&
          body.length >= 1024 &&
          (json ||
            /^(?:application\/(?:java|ecma)script|text\/(?:javascript|css|html))\b/.test(type))
        ) {
          res.setHeader("Vary", "Accept-Encoding");
          if (acceptsGzip) {
            const sendCompressed = (compressed: Buffer) => {
              res.setHeader("Content-Encoding", "gzip");
              res.setHeader("Content-Length", compressed.length);
              return end(compressed, onEnd);
            };
            const cached = !json && compressedAssets.get(digest);
            if (cached) return sendCompressed(cached);
            NodeZlib.gzip(body, { level: NodeZlib.constants.Z_BEST_SPEED }, (error, compressed) => {
              if (res.destroyed) return;
              if (!error && compressed.length < body.length) {
                if (
                  !json &&
                  !compressedAssets.has(digest) &&
                  compressed.length <= maxCompressedAssetBytes
                ) {
                  for (const [hash, old] of compressedAssets) {
                    if (compressedAssetBytes + compressed.length <= maxCompressedAssetBytes) break;
                    compressedAssets.delete(hash);
                    compressedAssetBytes -= old.length;
                  }
                  compressedAssets.set(digest, compressed);
                  compressedAssetBytes += compressed.length;
                }
                sendCompressed(compressed);
                return;
              }
              end(body, onEnd);
            });
            return res;
          }
        }
        return end(body, onEnd);
      };
      next();
    });
  };

  return {
    name: "t3code:desktop-frontend",
    apply: "serve",
    configureServer,
    configurePreviewServer(server) {
      configureServer(server, true);
    },
  };
}
