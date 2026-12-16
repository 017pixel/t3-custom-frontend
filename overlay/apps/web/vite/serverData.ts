// @effect-diagnostics nodeBuiltinImport:off -- Vite's Connect middleware runs outside the Effect runtime.
import type * as NodeHttp from "node:http";
import type { Connect, Plugin, ViteDevServer } from "vite-plus";

import { backoffSeconds, refreshDelaySeconds } from "../src/components/server/serverDataLogic";
import { normalizeStatusPayload } from "../src/components/server/serverDataNormalize";
import type {
  ServerDataEntry,
  ServerDataHistoryPoint,
  ServerDataPayload,
  ServerDataSnapshot,
  ServerDataState,
} from "../src/components/server/serverDataTypes";

const SNAPSHOT_PATH = "/server-data/snapshot";
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_RESPONSE_BYTES = 256 * 1024;
/** The upstream refreshes every 2 s; samples closer than this are folded into the previous point. */
const HISTORY_MIN_GAP_MS = 2_000;
/** One hour at the upstream's 5 s polling floor. */
const HISTORY_MAX_POINTS = 720;
/** The chart shows the last 30 minutes, which is 360 points at the 5 s polling floor. */
const HISTORY_RESPONSE_POINTS = 360;
const HISTORY_WINDOW_MS = 30 * 60_000;

interface SourceConfig {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly tokenEnv: string;
}

interface SourceState {
  snapshot: ServerDataSnapshot | null;
  history: ServerDataHistoryPoint[];
  lastSuccessAt: number | null;
  state: ServerDataState;
  error: { code: string; message: string } | null;
  refreshSeconds: number;
  staleAfterSeconds: number;
  failures: number;
  nextAttemptAt: number;
  inFlight: Promise<void> | null;
}

function configuredSources(): readonly SourceConfig[] {
  return Object.keys(process.env).sort().flatMap((key) => {
    const id = /^WRAPT_SERVER_DATA_([A-Z0-9]+)_URL$/.exec(key)?.[1];
    const url = process.env[key]?.trim();
    if (!id || !url) return [];
    const endpoint = new URL(url);
    if (endpoint.protocol !== "https:" &&
        !(endpoint.protocol === "http:" && endpoint.hostname === "127.0.0.1")) {
      throw new Error("Use HTTPS or loopback for " + key);
    }
    return [{ id, url, name: process.env[`WRAPT_SERVER_DATA_${id}_NAME`] || id,
      tokenEnv: `WRAPT_SERVER_DATA_TOKEN_${id}` }];
  });
}

function initialState(): SourceState {
  return {
    snapshot: null,
    history: [],
    lastSuccessAt: null,
    state: "offline",
    error: null,
    refreshSeconds: 2,
    staleAfterSeconds: 30,
    failures: 0,
    nextAttemptAt: 0,
    inFlight: null,
  };
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function percentOf(usedBytes: number | null, totalBytes: number | null): number | null {
  if (usedBytes === null || totalBytes === null || totalBytes <= 0) return null;
  return roundOneDecimal(Math.min(100, Math.max(0, (usedBytes / totalBytes) * 100)));
}

function historyPoint(snapshot: ServerDataSnapshot, at: number): ServerDataHistoryPoint {
  const memoryPercent = percentOf(
    snapshot.memory?.usedBytes ?? null,
    snapshot.memory?.totalBytes ?? null,
  );
  const swapPercent = percentOf(
    snapshot.memory?.swapUsedBytes ?? null,
    snapshot.memory?.swapTotalBytes ?? null,
  );
  const diskPercents = snapshot.storage.flatMap((entry) =>
    entry.usedPercent === null ? [] : [entry.usedPercent],
  );
  return {
    at,
    cpuPercent: snapshot.cpu?.usagePercent ?? null,
    memoryPercent,
    swapPercent,
    diskPercent: diskPercents.length > 0 ? Math.max(...diskPercents) : null,
    temperatureCelsius: snapshot.cpu?.temperatureCelsius ?? null,
    loadAverage: snapshot.cpu?.loadAverage ?? null,
  };
}

function appendHistory(state: SourceState, snapshot: ServerDataSnapshot, at: number): void {
  const previous = state.history.at(-1);
  if (previous !== undefined && at - previous.at < HISTORY_MIN_GAP_MS) return;
  state.history.push(historyPoint(snapshot, at));
  if (state.history.length > HISTORY_MAX_POINTS) {
    state.history.splice(0, state.history.length - HISTORY_MAX_POINTS);
  }
}

function failureForStatus(status: number): { code: string; message: string } {
  if (status === 401) return { code: "UNAUTHORIZED", message: "Token wurde abgelehnt." };
  if (status === 403) return { code: "FORBIDDEN", message: "Zugriff wurde verweigert." };
  if (status === 429) return { code: "RATE_LIMITED", message: "Zu viele Anfragen." };
  return { code: `HTTP_${String(status)}`, message: "Dienst antwortet mit einem Fehler." };
}

function applySuccess(state: SourceState, snapshot: ServerDataSnapshot): void {
  const now = Date.now();
  state.snapshot = snapshot;
  state.lastSuccessAt = now;
  state.state = snapshot.status;
  state.error = null;
  state.failures = 0;
  state.refreshSeconds = snapshot.refreshSeconds;
  state.staleAfterSeconds = snapshot.staleAfterSeconds;
  state.nextAttemptAt = now + refreshDelaySeconds(snapshot.refreshSeconds) * 1_000;
  appendHistory(state, snapshot, now);
}

function applyFailure(state: SourceState, error: { code: string; message: string }): void {
  state.state = "offline";
  state.error = error;
  state.failures += 1;
  state.nextAttemptAt = Date.now() + backoffSeconds(state.failures) * 1_000;
}

async function refreshSource(source: SourceConfig, state: SourceState): Promise<void> {
  const token = process.env[source.tokenEnv]?.trim();
  if (!token) {
    applyFailure(state, {
      code: "MISSING_TOKEN",
      message: `Kein Token für ${source.id} konfiguriert.`,
    });
    return;
  }

  let response: Response;
  try {
    response = await fetch(source.url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    applyFailure(
      state,
      timedOut
        ? { code: "TIMEOUT", message: "Zeitüberschreitung beim Abruf." }
        : { code: "UNREACHABLE", message: "Dienst nicht erreichbar." },
    );
    return;
  }

  if (!response.ok) {
    applyFailure(state, failureForStatus(response.status));
    return;
  }

  const text = await response.text().catch(() => "");
  if (text.length > MAX_RESPONSE_BYTES) {
    applyFailure(state, { code: "INVALID_RESPONSE", message: "Antwort ist zu groß." });
    return;
  }

  try {
    applySuccess(state, normalizeStatusPayload(JSON.parse(text)));
  } catch {
    applyFailure(state, { code: "INVALID_RESPONSE", message: "Ungültige Antwort vom Dienst." });
  }
}

function startRefresh(source: SourceConfig, state: SourceState): Promise<void> {
  if (state.inFlight) return state.inFlight;
  state.inFlight = refreshSource(source, state).finally(() => {
    state.inFlight = null;
  });
  return state.inFlight;
}

function entryFor(source: SourceConfig, state: SourceState): ServerDataEntry {
  return {
    id: source.id,
    name: state.snapshot?.server.name ?? source.name,
    state: state.state,
    snapshot: state.snapshot,
    lastSuccessAt: state.lastSuccessAt ? new Date(state.lastSuccessAt).toISOString() : null,
    error: state.error,
    refreshSeconds: state.refreshSeconds,
    staleAfterSeconds: state.staleAfterSeconds,
  };
}

export function serverDataPlugin(): Plugin {
  const sources = configuredSources();
  const states = new Map(sources.map((source) => [source.id, initialState()]));

  // The history is only useful while the service runs, so sample on a timer instead of waiting
  // for a visible dashboard tab. Browsers throttle hidden tabs, which would leave gaps.
  const sampleDueSources = () => {
    const now = Date.now();
    for (const source of sources) {
      const state = states.get(source.id);
      if (state !== undefined && now >= state.nextAttemptAt) {
        void startRefresh(source, state);
      }
    }
  };

  const respond = async (
    res: NodeHttp.ServerResponse,
    headOnly: boolean,
    includeHistory: boolean,
  ) => {
    const now = Date.now();
    const due = sources.filter((source) => now >= (states.get(source.id)?.nextAttemptAt ?? 0));
    const cold = due.filter((source) => states.get(source.id)?.snapshot === null);
    for (const source of due) startRefresh(source, states.get(source.id)!);
    if (cold.length > 0) {
      await Promise.allSettled(
        cold
          .map((source) => states.get(source.id)?.inFlight)
          .filter((promise): promise is Promise<void> => promise !== undefined),
      );
    }

    const payload: ServerDataPayload = {
      fetchedAt: new Date().toISOString(),
      servers: sources.map((source) => entryFor(source, states.get(source.id)!)),
      history: includeHistory
        ? Object.fromEntries(
            sources.map((source) => {
              const cutoff = Date.now() - HISTORY_WINDOW_MS;
              const history = (states.get(source.id)?.history ?? []).filter(
                (point) => point.at >= cutoff,
              );
              return [source.id, history.slice(-HISTORY_RESPONSE_POINTS)];
            }),
          )
        : {},
    };
    res.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(headOnly ? undefined : JSON.stringify(payload));
  };

  const configureServer = (
    server: Pick<ViteDevServer, "config" | "httpServer" | "middlewares">,
  ) => {
    const sampler = setInterval(sampleDueSources, 1_000);
    sampler.unref();
    server.httpServer?.once("close", () => clearInterval(sampler));
    sampleDueSources();

    const handle: Connect.NextHandleFunction = (req, res, next) => {
      const url = new URL(req.url ?? "/", "http://server-data.local");
      if (url.pathname !== SNAPSHOT_PATH) return next();
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { Allow: "GET, HEAD", "Cache-Control": "no-store" });
        res.end();
        return;
      }
      void respond(res, req.method === "HEAD", url.searchParams.get("history") !== "0").catch(
        (error: unknown) => {
          server.config.logger.error(
            `[server-data] snapshot failed: ${error instanceof Error ? error.message : "unknown"}`,
          );
          if (!res.headersSent) {
            res.writeHead(500, {
              "Cache-Control": "no-store",
              "Content-Type": "application/json; charset=utf-8",
            });
          }
          res.end(JSON.stringify({ error: { code: "INTERNAL", message: "Interner Fehler." } }));
        },
      );
    };
    server.middlewares.use(handle);
  };

  return {
    name: "t3code:server-data",
    apply: "serve",
    configResolved(config) {
      for (const source of sources) {
        const hasToken = Boolean(process.env[source.tokenEnv]?.trim());
        config.logger.info(
          `[server-data] ${source.id} -> ${source.url} (${source.tokenEnv}: ${hasToken ? "set" : "missing"})`,
        );
      }
    },
    configureServer,
    configurePreviewServer: configureServer,
  };
}
