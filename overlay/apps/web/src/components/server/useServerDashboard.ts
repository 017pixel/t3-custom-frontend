import { useStableCallback } from "~/hooks/useStableCallback";
import { msg, useMessages } from "gt-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import type { MessageResolver } from "~/i18n/messages";
import {
  backoffSeconds,
  findServerByHost,
  pollDelaySeconds,
  readServerSwap,
} from "./serverDataLogic";
import type { ServerDataHistoryPoint, ServerDataPayload } from "./serverDataTypes";

export interface ServerDashboardState {
  readonly phase: "loading" | "ready" | "error";
  readonly servers: readonly ServerDataPayload["servers"][number][];
  readonly history: Readonly<Record<string, readonly ServerDataHistoryPoint[]>>;
  readonly receivedAt: number | null;
  readonly error: string | null;
  readonly refreshing: boolean;
}

const INITIAL_STATE: ServerDashboardState = {
  phase: "loading",
  servers: [],
  history: {},
  receivedAt: null,
  error: null,
  refreshing: true,
};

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
  const [state, setState] = useState<ServerDashboardState>(INITIAL_STATE);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the local read-only status proxy and reschedules itself
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let timer: number | undefined;
    let failures = 0;
    const controller = new AbortController();

    const tick = async () => {
      const result = await readSnapshot(controller.signal, m, `refresh=${String(refreshNonce)}`);
      if (cancelled || controller.signal.aborted) return;
      if (!result.ok) {
        failures += 1;
        setState((previous) => ({
          ...previous,
          phase: previous.servers.length > 0 ? "ready" : "error",
          error: result.error,
          refreshing: false,
        }));
        timer = window.setTimeout(() => void tick(), backoffSeconds(failures) * 1_000);
        return;
      }
      failures = 0;
      setState({
        phase: "ready",
        servers: result.payload.servers,
        history: result.payload.history ?? {},
        receivedAt: Date.now(),
        error: null,
        refreshing: false,
      });
      timer = window.setTimeout(
        () => void tick(),
        pollDelaySeconds(result.payload.servers) * 1_000,
      );
    };

    void tick();
    return () => {
      cancelled = true;
      controller.abort();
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
