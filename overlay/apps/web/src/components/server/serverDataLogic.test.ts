import { describe, expect, it } from "vite-plus/test";

import { findServerByHost, readServerSwap } from "./serverDataLogic";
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
