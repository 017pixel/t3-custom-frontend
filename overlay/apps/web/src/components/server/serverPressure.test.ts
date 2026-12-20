import { describe, expect, it } from "vite-plus/test";

import type { EnvironmentId, HostPressure } from "@t3tools/contracts";

import { activePressureKinds, matchServerPressure, worstPressureLevel } from "./serverPressure";
import type { ServerDataEntry } from "./serverDataTypes";

const environmentId = (id: string) => id as EnvironmentId;

function pressure(overrides: Partial<HostPressure> = {}): HostPressure {
  return {
    memory: "none",
    cpu: "none",
    io: "none",
    disk: "none",
    diskFreeBytes: null,
    heaviestAgents: [],
    ...overrides,
  };
}

function server(overrides: Partial<ServerDataEntry> = {}): ServerDataEntry {
  return {
    id: "3060",
    name: "Heimserver 3060",
    state: "online",
    snapshot: null,
    lastSuccessAt: null,
    error: null,
    refreshSeconds: 5,
    staleAfterSeconds: 30,
    ...overrides,
  };
}

describe("server pressure matching", () => {
  it("matches the Wrapt server to the T3 environment by hostname", () => {
    const id = environmentId("env-3060");
    const matched = matchServerPressure(
      server({
        snapshot: {
          schemaVersion: 1,
          status: "online",
          server: {
            id: "heimserver-3060",
            name: "Heimserver 3060",
            hostname: "benjaminshomeserver3060",
            platform: null,
            distro: null,
            release: null,
            kernel: null,
            architecture: null,
            uptimeSeconds: null,
          },
          cpu: null,
          gpu: null,
          memory: null,
          storage: [],
          services: [],
          generatedAt: null,
          refreshSeconds: 5,
          staleAfterSeconds: 30,
          warnings: [],
        },
      }),
      new Map([[id, { environment: { label: "benjaminshomeserver3060" } }]]),
      new Map([[id, pressure({ io: "severe" })]]),
    );
    expect(matched?.environmentId).toBe(id);
    expect(matched?.pressure.io).toBe("severe");
  });

  it("does not attach a pressure sample from another machine", () => {
    const id = environmentId("env-3070");
    const matched = matchServerPressure(
      server({ id: "3060", name: "Heimserver 3060" }),
      new Map([[id, { environment: { label: "benjaminshomeserver3070" } }]]),
      new Map([[id, pressure({ cpu: "elevated" })]]),
    );
    expect(matched).toBeNull();
  });

  it("lists active kinds in display order and picks the worst level", () => {
    const sample = pressure({ cpu: "elevated", io: "severe", memory: "elevated" });
    expect(activePressureKinds(sample).map(({ kind }) => kind)).toEqual(["cpu", "memory", "io"]);
    expect(worstPressureLevel(sample)).toBe("severe");
    expect(worstPressureLevel(pressure())).toBe("none");
  });
});
