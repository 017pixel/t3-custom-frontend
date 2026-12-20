/** Wire shape of the fork's read-only `/server-data/snapshot` endpoint. Tokens never cross it. */
export type ServerDataState = "online" | "degraded" | "offline";

export interface ServerDataStorage {
  readonly mount: string;
  readonly filesystem: string | null;
  readonly type: string | null;
  readonly totalBytes: number | null;
  readonly usedBytes: number | null;
  readonly availableBytes: number | null;
  readonly usedPercent: number | null;
}

export interface ServerDataService {
  readonly id: string;
  readonly name: string;
  readonly type: string | null;
  readonly state: "active" | "inactive" | "error" | "unknown";
  readonly message: string | null;
  readonly checkedAt: string | null;
}

/** Optional room-sensor extension data, separate from the Wrapt host snapshot. */
export interface ServerDataSensorReading {
  readonly id: string;
  readonly name: string;
  readonly kind: string | null;
  readonly location: string | null;
  readonly bus: string | null;
  readonly address: string | null;
  readonly temperatureCelsius: number | null;
  readonly humidityPercent: number | null;
  readonly pressureHpa: number | null;
  readonly sampledAt: string | null;
}

export interface ServerDataSensors {
  readonly generatedAt: string | null;
  readonly readings: readonly ServerDataSensorReading[];
  readonly warnings: readonly string[];
  readonly error: { readonly code: string; readonly message: string } | null;
}

export interface ServerDataSnapshot {
  readonly schemaVersion: number;
  readonly status: "online" | "degraded";
  readonly server: {
    readonly id: string;
    readonly name: string;
    readonly hostname: string | null;
    readonly platform: string | null;
    readonly distro: string | null;
    readonly release: string | null;
    readonly kernel: string | null;
    readonly architecture: string | null;
    readonly uptimeSeconds: number | null;
  };
  readonly gpu?: {
    readonly name: string;
    readonly usagePercent: number | null;
    readonly usedBytes: number | null;
    readonly totalBytes: number | null;
    readonly temperatureCelsius: number | null;
  } | null;
  readonly cpu: {
    readonly brand: string | null;
    readonly physicalCores: number | null;
    readonly logicalCores: number | null;
    readonly usagePercent: number | null;
    readonly loadAverage: readonly [number, number, number];
    readonly temperatureCelsius: number | null;
    readonly sampledAt: string | null;
  } | null;
  readonly memory: {
    readonly totalBytes: number | null;
    readonly usedBytes: number | null;
    readonly availableBytes: number | null;
    readonly swapTotalBytes: number | null;
    readonly swapUsedBytes: number | null;
    readonly sampledAt: string | null;
  } | null;
  readonly storage: readonly ServerDataStorage[];
  readonly services: readonly ServerDataService[];
  readonly generatedAt: string | null;
  readonly refreshSeconds: number;
  readonly staleAfterSeconds: number;
  readonly warnings: readonly string[];
}

export interface ServerDataEntry {
  readonly id: string;
  readonly name: string;
  readonly state: ServerDataState;
  readonly snapshot: ServerDataSnapshot | null;
  readonly sensors?: ServerDataSensors | null;
  readonly offlineSince?: string | null;
  readonly lastSuccessAt: string | null;
  readonly error: { readonly code: string; readonly message: string } | null;
  readonly refreshSeconds: number;
  readonly staleAfterSeconds: number;
}

/**
 * One point of the proxy's in-memory measurement history. The sampler stores only the values
 * the dashboard charts, so a page reload does not lose the visible trend.
 */
export interface ServerDataHistoryPoint {
  /** Epoch milliseconds. */
  readonly at: number;
  readonly gpuTemperatureCelsius?: number | null;
  readonly gpuPercent?: number | null;
  readonly vramPercent?: number | null;
  readonly cpuPercent: number | null;
  readonly memoryPercent: number | null;
  readonly swapPercent: number | null;
  readonly diskPercent: number | null;
  readonly temperatureCelsius: number | null;
  readonly loadAverage: readonly [number, number, number] | null;
  readonly sensorTemperatureCelsius?: number | null;
  readonly sensorPressureHpa?: number | null;
}

export interface ServerDataPayload {
  readonly fetchedAt: string;
  readonly servers: readonly ServerDataEntry[];
  /** Keyed by server id. Missing entry means no samples yet. */
  readonly history: Readonly<Record<string, readonly ServerDataHistoryPoint[]>>;
}
