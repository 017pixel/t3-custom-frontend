import { T, useGT } from "gt-react";

import { comparePressure, compareTemperature } from "./serverSensorHints";

export function TemperatureComparison({
  celsius,
  compact = false,
}: {
  readonly celsius: number;
  readonly compact?: boolean;
}) {
  const comparison = compareTemperature(celsius);
  if (compact) {
    switch (comparison) {
      case "coolSpring":
        return <T>cool like a spring morning</T>;
      case "coolSummer":
        return <T>cool like a summer day</T>;
      case "mildEvening":
        return <T>mild like a summer evening</T>;
      case "hotSummer":
        return <T>hot like a summer day</T>;
    }
  }
  switch (comparison) {
    case "coolSpring":
      return <T>Feels like a cool spring morning outside.</T>;
    case "coolSummer":
      return <T>Feels like a cool summer day outside.</T>;
    case "mildEvening":
      return <T>Feels like a mild summer evening outside.</T>;
    case "hotSummer":
      return <T>Feels like a hot summer day outside.</T>;
  }
}

export function PressureComparison({
  hPa,
  compact = false,
}: {
  readonly hPa: number;
  readonly compact?: boolean;
}) {
  const gt = useGT();
  const comparison = comparePressure(hPa);
  if (compact) {
    if (comparison.relation === "normal") return <T>almost normal pressure</T>;
    if (comparison.relation === "high") return <T>above normal pressure</T>;
    return gt`${{ delta: comparison.deltaHpa }} hPa below normal pressure, like around ${{ altitude: comparison.altitudeMeters ?? 0 }} m altitude`;
  }
  if (comparison.relation === "normal") {
    return <T>Almost at normal pressure (1013 hPa).</T>;
  }
  if (comparison.relation === "high") {
    return gt`About ${{ delta: comparison.deltaHpa }} hPa above normal pressure of 1013 hPa, as in a high-pressure area.`;
  }
  return gt`About ${{ delta: comparison.deltaHpa }} hPa below normal pressure of 1013 hPa, similar to around ${{ altitude: comparison.altitudeMeters ?? 0 }} m altitude.`;
}
