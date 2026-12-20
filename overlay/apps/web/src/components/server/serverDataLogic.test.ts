import { describe, expect, it } from "vite-plus/test";

import { findServerByHost, mergeHistory, orderedServers, readServerSwap } from "./serverDataLogic";
import { normalizeStatusPayload } from "./serverDataNormalize";
import type { ServerDataEntry } from "./serverDataTypes";

const now = Date.parse("2026-12-11T09:00:00Z");

function server(id: string, swapUsedBytes: number): ServerDataEntry {
  const sampledAt = new Date(now).toISOString();
  return {
    id,
    name: id,
    state: "online",
    error: null,
    refreshSeconds: 5,
    staleAfterSeconds: 30,
    lastSuccessAt: sampledAt,
    snapshot: normalizeStatusPayload({
      server: { id, name: id, hostname: `homeserver${id}` },
      memory: { sampledAt, swapUsedBytes, swapTotalBytes: 8192 },
    }),
  };
}

describe("sidebar swap fallback", () => {
  it("matches the thread host and preserves a real zero reading", () => {
    const servers = [server("3070", 4096), server("3060", 0)];
    expect(readServerSwap(findServerByHost(servers, " homeserver3060 "), now)).toEqual({
      usedBytes: 0,
      totalBytes: 8192,
    });
    expect(readServerSwap(findServerByHost(servers, "other-host"), now)).toBeNull();
  });

  it("does not display stale, offline or inconsistent readings", () => {
    const reading = server("3070", 4096);
    expect(readServerSwap(reading, now + 31_000)).toBeNull();
    expect(readServerSwap({ ...reading, state: "offline" }, now)).toBeNull();
    expect(readServerSwap(server("3060", 16_384), now)).toBeNull();
  });
});

it("places offline servers last even when a previous measurement exists", () => {
  const offline = { ...server("main", 1), state: "offline" as const };
  const degraded = { ...server("research", 1), state: "degraded" as const };
  const entries = [
    offline,
    degraded,
    server("3070", 1),
    { ...offline, id: "3060", snapshot: null },
  ];
  expect(orderedServers(entries).map((s) => s.id)).toEqual(["research", "3070", "main", "3060"]);
  expect(entries[0]).toBe(offline);
});

it("merges history once at the cursor and expires old samples during an outage", () => {
  const point = (at: number) => ({
    at,
    cpuPercent: 10,
    memoryPercent: null,
    swapPercent: null,
    diskPercent: null,
    temperatureCelsius: null,
    loadAverage: null,
  });
  const previous = { main: [point(0), point(now - 5), point(now)] };
  const payload = {
    fetchedAt: new Date(now + 5).toISOString(),
    history: { main: [point(now), point(now + 1)] },
  };
  expect(mergeHistory(previous, payload, now).main?.map((p) => p.at)).toEqual([
    now - 5,
    now,
    now + 1,
  ]);
  expect(mergeHistory(previous, { ...payload, history: { main: [] } }, now).main).toEqual([
    point(now - 5),
  ]);
  expect(mergeHistory(previous, payload, 0)).toEqual(payload.history);
});

it("keeps GPU readings optional and preserves zero utilization", () => {
  const server = { id: "test", name: "Test" };
  expect(normalizeStatusPayload({ server }).gpu).toBeNull();
  const gpu = {
    name: "Tesla T4",
    usagePercent: 0,
    usedBytes: 1024,
    totalBytes: 2048,
    temperatureCelsius: 43,
  };
  expect(normalizeStatusPayload({ server, gpu }).gpu).toEqual(gpu);
});
