import type { ServerDataSensorReading, ServerDataSensors } from "./serverDataTypes";

export interface NormalizedSensorPayload {
  readonly generatedAt: string | null;
  readonly refreshSeconds: number;
  readonly readings: readonly ServerDataSensorReading[];
  readonly warnings: readonly string[];
}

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

function asReadings(value: unknown): readonly ServerDataSensorReading[] {
  return asArray(value).flatMap((entry) => {
    const record = asRecord(entry);
    const id = asString(record?.id);
    const name = asString(record?.name);
    if (!record || !id || !name) return [];
    return [
      {
        id,
        name,
        kind: asString(record.kind),
        location: asString(record.location),
        bus: asString(record.bus),
        address: asString(record.address),
        temperatureCelsius: asNumber(record.temperatureCelsius),
        humidityPercent: asNumber(record.humidityPercent),
        pressureHpa: asNumber(record.pressureHpa),
        sampledAt: asString(record.sampledAt),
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

export function normalizeSensorsPayload(payload: unknown): NormalizedSensorPayload {
  const root = asRecord(payload);
  if (!root) throw new Error("Sensorantwort ist kein JSON-Objekt.");
  const refreshSeconds = asNumber(root.refreshSeconds) ?? 5;
  return {
    generatedAt: asString(root.generatedAt),
    refreshSeconds: refreshSeconds > 0 ? refreshSeconds : 5,
    readings: asReadings(root.sensors),
    warnings: asWarnings(root.warnings),
  };
}

export function emptySensorsWithError(error: ServerDataSensors["error"]): ServerDataSensors {
  return {
    generatedAt: null,
    readings: [],
    warnings: [],
    error,
  };
}
