export const STANDARD_PRESSURE_HPA = 1013;

export type TemperatureComparison = "coolSpring" | "coolSummer" | "mildEvening" | "hotSummer";

export interface PressureComparison {
  readonly relation: "low" | "normal" | "high";
  readonly deltaHpa: number;
  readonly altitudeMeters: number | null;
}

export interface SensorDomain {
  readonly min: number;
  readonly max: number;
  readonly digits: number;
}

const SENSOR_STEPS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50] as const;

function niceStep(value: number): number {
  for (const step of SENSOR_STEPS) {
    if (step >= value) return step;
  }
  return Math.ceil(value / 100) * 100;
}

function roundToStep(value: number, step: number): number {
  return Math.round(Math.round(value / step) * step * 1_000_000) / 1_000_000;
}

export function compareTemperature(celsius: number): TemperatureComparison {
  if (celsius < 15) return "coolSpring";
  if (celsius < 21) return "coolSummer";
  if (celsius < 25) return "mildEvening";
  return "hotSummer";
}

export function comparePressure(hPa: number): PressureComparison {
  const delta = hPa - STANDARD_PRESSURE_HPA;
  const magnitude = Math.abs(delta);
  if (magnitude <= 2) {
    return { relation: "normal", deltaHpa: Math.round(magnitude), altitudeMeters: null };
  }
  const altitude = delta < 0 ? Math.max(50, Math.round((magnitude * 8.3) / 50) * 50) : null;
  return {
    relation: delta < 0 ? "low" : "high",
    deltaHpa: Math.max(1, Math.round(magnitude)),
    altitudeMeters: altitude,
  };
}

/** A tidy y-axis domain around the measured values, with room for a line and readable ticks. */
export function sensorDomain(values: readonly (number | null)[], minSpan: number): SensorDomain {
  const numbers = values.filter(
    (value): value is number => value !== null && Number.isFinite(value),
  );
  if (numbers.length === 0) return { min: 0, max: minSpan, digits: 1 };
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  const step = niceStep(Math.max(high - low, minSpan) / 4);
  const min = roundToStep(Math.floor(low / step) * step, step);
  let max = min + step * 4;
  if (max < high) max = roundToStep(Math.ceil(high / step) * step, step);
  return {
    min,
    max,
    digits: step >= 1 ? 0 : step >= 0.1 ? 1 : 2,
  };
}
