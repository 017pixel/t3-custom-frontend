import type {
  ServerDataHistoryPoint,
  ServerDataSnapshot,
  ServerDataStorage,
} from "./serverDataTypes";

export interface SeriesSummary {
  readonly min: number;
  readonly average: number;
  readonly max: number;
  readonly current: number;
  readonly samples: number;
}

export function summarizeSeries(values: readonly (number | null)[]): SeriesSummary | null {
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length === 0) return null;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  for (const value of numbers) {
    if (value < min) min = value;
    if (value > max) max = value;
    sum += value;
  }
  return {
    min,
    average: sum / numbers.length,
    max,
    current: numbers[numbers.length - 1] ?? 0,
    samples: numbers.length,
  };
}

export function loadPerCore(
  loadAverage: ServerDataHistoryPoint["loadAverage"],
  logicalCores: number | null,
): readonly [number, number, number] | null {
  if (loadAverage === null) return null;
  const cores = logicalCores === null || logicalCores <= 0 ? 1 : logicalCores;
  return [loadAverage[0] / cores, loadAverage[1] / cores, loadAverage[2] / cores];
}

export function memoryUsedPercent(snapshot: ServerDataSnapshot | null): number | null {
  const memory = snapshot?.memory;
  if (
    memory?.usedBytes === null ||
    memory?.usedBytes === undefined ||
    memory.totalBytes === null ||
    memory.totalBytes <= 0
  ) {
    return null;
  }
  return Math.min(100, Math.max(0, (memory.usedBytes / memory.totalBytes) * 100));
}

export function swapUsedPercent(snapshot: ServerDataSnapshot | null): number | null {
  const memory = snapshot?.memory;
  if (
    memory?.swapUsedBytes === null ||
    memory?.swapUsedBytes === undefined ||
    memory.swapTotalBytes === null ||
    memory.swapTotalBytes <= 0
  ) {
    return null;
  }
  return Math.min(100, Math.max(0, (memory.swapUsedBytes / memory.swapTotalBytes) * 100));
}

export function fullestStorage(storage: readonly ServerDataStorage[]): ServerDataStorage | null {
  return storage.reduce<ServerDataStorage | null>((fullest, entry) => {
    if (entry.usedPercent === null) return fullest;
    if (fullest === null || fullest.usedPercent === null) return entry;
    return entry.usedPercent > fullest.usedPercent ? entry : fullest;
  }, null);
}
