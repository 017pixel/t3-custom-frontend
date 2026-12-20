import { useStableCallback } from "~/hooks/useStableCallback";
import { mSource, msg, useMessages } from "gt-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import type { MessageResolver } from "~/i18n/messages";
import {
  backoffSeconds,
  findServerByHost,
  mergeHistory,
  pollDelaySeconds,
  readServerSwap,
} from "./serverDataLogic";
import type { ServerDataHistoryPoint, ServerDataPayload } from "./serverDataTypes";

export interface ServerDashboardState {
  readonly phase: "ready" | "error";
  readonly servers: readonly ServerDataPayload["servers"][number][];
  readonly history: Readonly<Record<string, readonly ServerDataHistoryPoint[]>>;
  readonly receivedAt: number;
  readonly cursor: number;
  readonly error: string | null;
  readonly refreshing: boolean;
}

let cached: ServerDashboardState | undefined;
let pending: Promise<ServerDashboardState> | undefined;

type SnapshotResult =
  | { readonly ok: true; readonly payload: ServerDataPayload }
  | { readonly ok: false; readonly error: string };

async function readSnapshot(
  signal: AbortSignal,
  m: MessageResolver,
  query: string,
): Promise<SnapshotResult> {
  try {
    const response = await fetch(`/server-data/snapshot?${query}`, {
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${String(response.status)}` };
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return { ok: false, error: m(msg("The data proxy is not reachable.")) };
    }
    const payload = (await response.json()) as ServerDataPayload;
    return { ok: true, payload };
  } catch {
    return { ok: false, error: m(msg("The data proxy is not reachable.")) };
  }
}

// The route, idle preload and foreground polling share one request and one history.
function fetchDashboard(m: MessageResolver): Promise<ServerDashboardState> {
  if (pending) return pending;
  const previous = cached;
  const cursor = previous?.cursor ?? 0;
  pending = readSnapshot(AbortSignal.timeout(6000), m, `since=${cursor}`)
    .then((result) => {
      if (!result.ok) {
        cached = {
          phase: previous?.servers.length ? "ready" : "error",
          servers: previous?.servers ?? [],
          history: previous?.history ?? {},
          cursor,
          receivedAt: previous?.receivedAt ?? 0,
          error: result.error,
          refreshing: false,
        };
      } else {
        cached = {
          phase: "ready",
          servers: result.payload.servers,
          history: mergeHistory(previous?.history ?? {}, result.payload, cursor),
          cursor: Date.parse(result.payload.fetchedAt) || 0,
          receivedAt: Date.now(),
          error: null,
          refreshing: false,
        };
      }
      return cached;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

export async function preloadServerDashboard() {
  if (!cached || cached.error) await fetchDashboard(mSource);
}

function subscribeVisibility(notify: () => void) {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
}

function isVisible() {
  return !document.hidden;
}

export function useServerDashboard() {
  const m = useStableCallback(useMessages());
  const visible = useSyncExternalStore(subscribeVisibility, isVisible);
  const [state, setState] = useState<ServerDashboardState>(() => {
    if (!cached) throw new Error("Missing server route data");
    return cached;
  });
  const [refreshNonce, setRefreshNonce] = useState(0);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the local read-only status proxy and reschedules itself
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let timer: number | undefined;
    let failures = 0;
    const tick = async () => {
      const next = await fetchDashboard(m);
      if (cancelled) return;
      setState(next);
      failures = next.error ? failures + 1 : 0;
      const delay = failures ? backoffSeconds(failures) : pollDelaySeconds(next.servers);
      timer = window.setTimeout(() => void tick(), delay * 1000);
    };

    const remaining =
      cached && !cached.error && !refreshNonce
        ? pollDelaySeconds(cached.servers) * 1000 - (Date.now() - cached.receivedAt)
        : 0;
    if (remaining > 0) timer = window.setTimeout(() => void tick(), remaining);
    else void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [refreshNonce, visible, m]);

  const refresh = () => {
    setState((previous) => ({ ...previous, refreshing: true }));
    setRefreshNonce((nonce) => nonce + 1);
  };

  return { ...state, refresh };
}

const SWAP_REFRESH_MS = 15_000;

export function useServerSwapFallback(host: string | null) {
  const m = useStableCallback(useMessages());
  const visible = useSyncExternalStore(subscribeVisibility, isVisible);
  const [reading, setReading] = useState<{
    readonly host: string;
    readonly swap: ReturnType<typeof readServerSwap>;
  } | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads Wrapt's host snapshot while a visible T3 server is missing swap telemetry
  useEffect(() => {
    if (host === null || !visible) return;
    const controller = new AbortController();
    let timer: number | undefined;

    const refresh = async () => {
      const result = await readSnapshot(controller.signal, m, "history=0");
      if (controller.signal.aborted) return;
      const servers = result.ok ? result.payload.servers : [];
      const server = findServerByHost(servers, host);
      setReading({ host, swap: readServerSwap(server, Date.now()) });
      if (!result.ok || server || servers.some((entry) => entry.snapshot === null)) {
        timer = window.setTimeout(() => void refresh(), SWAP_REFRESH_MS);
      }
    };

    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [host, visible, m]);

  return host !== null && reading?.host === host ? reading.swap : null;
}
