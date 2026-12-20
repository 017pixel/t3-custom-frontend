import type { ServerDataService, ServerDataSnapshot, ServerDataStorage } from "./serverDataTypes";
import {
  DEFAULT_REFRESH_SECONDS,
  DEFAULT_STALE_SECONDS,
  MIN_STALE_SECONDS,
} from "./serverDataLogic";

/** Upstream fields are optional in practice; anything missing becomes null and renders as unknown. */
function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function asLoadAverage(value: unknown): readonly [number, number, number] {
  const list = asArray(value);
  return [asNumber(list[0]) ?? 0, asNumber(list[1]) ?? 0, asNumber(list[2]) ?? 0];
}

function asStorage(value: unknown): readonly ServerDataStorage[] {
  return asArray(value).flatMap((entry) => {
    const record = asRecord(entry);
    const mount = asString(record?.mount);
    if (!record || !mount) return [];
    return [
      {
        mount,
        filesystem: asString(record.filesystem),
        type: asString(record.type),
        totalBytes: asNumber(record.totalBytes),
        usedBytes: asNumber(record.usedBytes),
        availableBytes: asNumber(record.availableBytes),
        usedPercent: asNumber(record.usedPercent),
      },
    ];
  });
}

function asServiceState(value: unknown): ServerDataService["state"] {
  return value === "active" || value === "inactive" || value === "error" ? value : "unknown";
}

function asServices(value: unknown): readonly ServerDataService[] {
  return asArray(value).flatMap((entry) => {
    const record = asRecord(entry);
    const id = asString(record?.id);
    const name = asString(record?.name);
    if (!record || !id || !name) return [];
    return [
      {
        id,
        name,
        type: asString(record.type),
        state: asServiceState(record.state),
        message: asString(record.message),
        checkedAt: asString(record.checkedAt),
      },
    ];
  });
}

function asWarnings(value: unknown): readonly string[] {
  return asArray(value)
    .flatMap((warning) => {
      const text = asString(warning);
      return text ? [text] : [];
    })
    .slice(0, 20);
}

export function normalizeStatusPayload(payload: unknown): ServerDataSnapshot {
  const root = asRecord(payload);
  if (!root) throw new Error("Antwort ist kein JSON-Objekt.");

  const server = asRecord(root.server);
  const serverId = asString(server?.id);
  const serverName = asString(server?.name);
  if (!server || !serverId || !serverName) {
    throw new Error("Serveridentität fehlt.");
  }

  const gpu = asRecord(root.gpu);
  const gpuName = asString(gpu?.name);
  const cpu = asRecord(root.cpu);
  const memory = asRecord(root.memory);
  const refreshSeconds = asNumber(root.refreshSeconds) ?? DEFAULT_REFRESH_SECONDS;
  const staleAfterSeconds = asNumber(root.staleAfterSeconds) ?? DEFAULT_STALE_SECONDS;

  return {
    schemaVersion: asNumber(root.schemaVersion) ?? 1,
    status: root.status === "degraded" ? "degraded" : "online",
    server: {
      id: serverId,
      name: serverName,
      hostname: asString(server.hostname),
      platform: asString(server.platform),
      distro: asString(server.distro),
      release: asString(server.release),
      kernel: asString(server.kernel),
      architecture: asString(server.architecture),
      uptimeSeconds: asNumber(server.uptimeSeconds),
    },
    gpu:
      gpu && gpuName
        ? {
            name: gpuName,
            usagePercent: asNumber(gpu.usagePercent),
            usedBytes: asNumber(gpu.usedBytes),
            totalBytes: asNumber(gpu.totalBytes),
            temperatureCelsius: asNumber(gpu.temperatureCelsius),
          }
        : null,
    cpu: cpu
      ? {
          brand: asString(cpu.brand),
          physicalCores: asNumber(cpu.physicalCores),
          logicalCores: asNumber(cpu.logicalCores),
          usagePercent: asNumber(cpu.usagePercent),
          loadAverage: asLoadAverage(cpu.loadAverage),
          temperatureCelsius: asNumber(cpu.temperatureCelsius),
          sampledAt: asString(cpu.sampledAt),
        }
      : null,
    memory: memory
      ? {
          totalBytes: asNumber(memory.totalBytes),
          usedBytes: asNumber(memory.usedBytes),
          availableBytes: asNumber(memory.availableBytes),
          swapTotalBytes: asNumber(memory.swapTotalBytes),
          swapUsedBytes: asNumber(memory.swapUsedBytes),
          sampledAt: asString(memory.sampledAt),
        }
      : null,
    storage: asStorage(root.storage),
    services: asServices(root.services),
    generatedAt: asString(root.generatedAt),
    refreshSeconds: refreshSeconds > 0 ? refreshSeconds : DEFAULT_REFRESH_SECONDS,
    staleAfterSeconds: Math.max(MIN_STALE_SECONDS, staleAfterSeconds),
    warnings: asWarnings(root.warnings),
  };
}
