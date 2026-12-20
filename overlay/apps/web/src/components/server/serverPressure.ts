import { useAtomValue } from "@effect/atom-react";
import {
  type EnvironmentId,
  HOST_PRESSURE_KINDS,
  type HostPressure,
  type HostPressureKind,
  type HostPressureLevel,
} from "@t3tools/contracts";

import { useServerConfigs } from "../../state/entities";
import { environmentHostPressureAtom, environmentPresentations } from "../../state/presentation";
import type { ServerDataEntry } from "./serverDataTypes";

export interface MatchedServerPressure {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly pressure: HostPressure;
}

type PressureConfig = {
  readonly environment: {
    readonly label: string;
  };
};

/** Same order as the right-hand machine load card: compute first, storage last. */
export const PRESSURE_KINDS_IN_DISPLAY_ORDER: readonly HostPressureKind[] = [
  "cpu",
  "memory",
  "disk",
  "io",
];

function normalize(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

export function matchServerPressure(
  server: Pick<ServerDataEntry, "id" | "name" | "snapshot">,
  configs: ReadonlyMap<EnvironmentId, PressureConfig>,
  pressures: ReadonlyMap<EnvironmentId, HostPressure>,
): MatchedServerPressure | null {
  const snapshot = server.snapshot;
  const candidates = new Set(
    [snapshot?.server.hostname, server.id, server.name, snapshot?.server.id, snapshot?.server.name]
      .map(normalize)
      .filter((value) => value.length > 0),
  );
  for (const [environmentId, config] of configs) {
    const label = config.environment.label;
    if (!candidates.has(normalize(label))) continue;
    const pressure = pressures.get(environmentId);
    if (pressure !== undefined) return { environmentId, label, pressure };
  }
  return null;
}

export function activePressureKinds(
  pressure: HostPressure,
): ReadonlyArray<{ readonly kind: HostPressureKind; readonly level: HostPressureLevel }> {
  return PRESSURE_KINDS_IN_DISPLAY_ORDER.flatMap((kind) => {
    const level = pressure[kind];
    return level === "none" ? [] : [{ kind, level }];
  });
}

export function worstPressureLevel(pressure: HostPressure): HostPressureLevel {
  const levels = HOST_PRESSURE_KINDS.map((kind) => pressure[kind]);
  if (levels.includes("severe")) return "severe";
  return levels.includes("elevated") ? "elevated" : "none";
}

export function useServerPressures(
  servers: readonly ServerDataEntry[],
): ReadonlyMap<string, MatchedServerPressure> {
  const configs = useServerConfigs();
  const pressures = useAtomValue(environmentHostPressureAtom);
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const matched = new Map<string, MatchedServerPressure>();
  for (const server of servers) {
    const pressure = matchServerPressure(server, configs, pressures);
    if (
      pressure !== null &&
      presentations.get(pressure.environmentId)?.connection.phase === "connected"
    ) {
      matched.set(server.id, pressure);
    }
  }
  return matched;
}
