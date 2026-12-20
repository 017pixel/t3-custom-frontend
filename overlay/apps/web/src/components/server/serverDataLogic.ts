import type { ServerDataEntry, ServerDataPayload } from "./serverDataTypes";

/** The upstream service refreshes CPU/RAM every 2 s by default; the dashboard never polls faster than 5 s. */
const MIN_REFRESH_SECONDS = 5;
export const MIN_STALE_SECONDS = 5;
export const DEFAULT_REFRESH_SECONDS = 2;
export const DEFAULT_STALE_SECONDS = 30;

const BACKOFF_SECONDS = [5, 10, 20, 40, 60] as const;

export function refreshDelaySeconds(refreshSeconds: number): number {
  return Math.max(MIN_REFRESH_SECONDS, Math.ceil(refreshSeconds));
}

export function pollDelaySeconds(
  servers: readonly Pick<ServerDataEntry, "refreshSeconds">[],
): number {
  return Math.max(
    MIN_REFRESH_SECONDS,
    ...servers.map((server) => refreshDelaySeconds(server.refreshSeconds)),
  );
}

export function backoffSeconds(failureCount: number): number {
  const index = Math.min(Math.max(Math.trunc(failureCount), 1) - 1, BACKOFF_SECONDS.length - 1);
  return BACKOFF_SECONDS[index] ?? BACKOFF_SECONDS[0];
}

function ageSeconds(isoTimestamp: string | null, now: number): number | null {
  if (!isoTimestamp) return null;
  const timestamp = Date.parse(isoTimestamp);
  if (Number.isNaN(timestamp)) return null;
  return Math.max(0, Math.round((now - timestamp) / 1000));
}

export function isOlderThan(
  ioTimestamp: string | null,
  thresholdSeconds: number,
  now: number,
): boolean {
  const age = ageSeconds(ioTimestamp, now);
  return age !== null && age > thresholdSeconds;
}

export function findServerByHost(servers: readonly ServerDataEntry[], host: string | undefined) {
  const hostKey = host?.trim().toLowerCase();
  if (!hostKey) return undefined;
  return servers.find((server) =>
    [server.id, server.name, server.snapshot?.server.hostname, server.snapshot?.server.name].some(
      (value) => value?.trim().toLowerCase() === hostKey,
    ),
  );
}

export function readServerSwap(server: ServerDataEntry | undefined, now: number) {
  if (!server?.snapshot || server.state === "offline") return null;
  const memory = server.snapshot.memory;
  if (
    !memory ||
    isOlderThan(server.lastSuccessAt, server.staleAfterSeconds, now) ||
    isOlderThan(memory.sampledAt, server.staleAfterSeconds, now)
  ) {
    return null;
  }
  const { swapUsedBytes: usedBytes, swapTotalBytes: totalBytes } = memory;
  if (usedBytes === null || totalBytes === null || usedBytes < 0 || usedBytes > totalBytes) {
    return null;
  }
  return { usedBytes, totalBytes };
}

export function orderedServers(servers: readonly ServerDataEntry[]) {
  return servers.toSorted((a, b) => Number(a.state === "offline") - Number(b.state === "offline"));
}

export function mergeHistory(
  previous: ServerDataPayload["history"],
  payload: Pick<ServerDataPayload, "history" | "fetchedAt">,
  since: number,
): ServerDataPayload["history"] {
  if (!since) return payload.history;
  const cutoff = Date.parse(payload.fetchedAt) - 30 * 60_000;
  return Object.fromEntries(
    Object.entries(payload.history).map(([id, incoming]) => {
      const retained = (previous[id] ?? []).filter(
        (point) => point.at >= cutoff && point.at < since,
      );
      return [id, [...retained, ...incoming].slice(-360)];
    }),
  );
}
