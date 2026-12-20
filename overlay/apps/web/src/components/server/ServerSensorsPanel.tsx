import { CircleAlertIcon, ChevronRightIcon } from "lucide-react";
import { T, useGT, useLocale } from "gt-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import { PressureComparison, TemperatureComparison } from "./SensorComparison";
import { ServerSparkline } from "./ServerSparkline";
import { formatDecimal, formatSampleStamp } from "./serverFormat";
import type {
  ServerDataHistoryPoint,
  ServerDataSensorReading,
  ServerDataSensors,
} from "./serverDataTypes";

const METRIC_CLASS = "flex min-w-0 flex-col gap-2.5";

function domainFor(
  values: readonly (number | null)[],
  minSpan: number,
): { readonly min: number; readonly max: number } {
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length === 0) return { min: 0, max: 1 };
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  const half = Math.max((high - low) / 2, minSpan / 2);
  const middle = (high + low) / 2;
  return { min: middle - half, max: middle + half };
}

function SensorMetric({
  label,
  value,
  unit,
  values,
  minSpan,
  tone,
  hint,
  onShowHistory,
  historyAriaLabel,
}: {
  readonly label: ReactNode;
  readonly value: number;
  readonly unit: string;
  readonly values: readonly (number | null)[];
  readonly minSpan: number;
  readonly tone: string;
  readonly hint?: ReactNode;
  readonly onShowHistory?: () => void;
  readonly historyAriaLabel?: string;
}) {
  const locale = useLocale();
  const domain = domainFor(values, minSpan);
  const content = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-2xs text-muted-foreground">{label}</span>
        {onShowHistory === undefined ? null : (
          <span className="flex items-center gap-0.5 text-2xs text-muted-foreground transition-colors group-hover:text-foreground">
            <T>History</T>
            <ChevronRightIcon
              aria-hidden="true"
              className="size-3.5 transition-transform group-hover:translate-x-0.5"
            />
          </span>
        )}
      </span>
      <span
        data-server-reading
        className="flex min-h-7 min-w-0 items-baseline gap-1 whitespace-nowrap xl:min-h-8"
      >
        <span className="text-2xl font-medium leading-none tabular-nums xl:text-3xl">
          {formatDecimal(value, locale, 1)}
        </span>
        <span className="text-sm text-muted-foreground">{unit}</span>
      </span>
      {hint === undefined ? null : (
        <span className="min-h-5 text-pretty text-xs leading-5 text-muted-foreground">{hint}</span>
      )}
      <ServerSparkline
        className={cn("mt-auto h-12", tone)}
        max={domain.max}
        min={domain.min}
        values={values}
      />
    </>
  );

  if (onShowHistory === undefined) {
    return <div className={METRIC_CLASS}>{content}</div>;
  }
  return (
    <button
      aria-label={historyAriaLabel}
      className={cn(
        METRIC_CLASS,
        "group -m-2 rounded-lg p-2 text-start outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
      )}
      onClick={onShowHistory}
      type="button"
    >
      {content}
    </button>
  );
}

function SensorReading({
  reading,
  points,
  onShowHistory,
}: {
  readonly reading: ServerDataSensorReading;
  readonly points: readonly ServerDataHistoryPoint[];
  readonly onShowHistory: (tab: "roomTemperature" | "airPressure") => void;
}) {
  const gt = useGT();
  const temperature = reading.temperatureCelsius;
  const humidity = reading.humidityPercent;
  const pressure = reading.pressureHpa;
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-3">
      {temperature !== null ? (
        <SensorMetric
          hint={<TemperatureComparison celsius={temperature} />}
          historyAriaLabel={gt`Show room temperature history`}
          label={<T>Room temperature</T>}
          minSpan={0.5}
          onShowHistory={() => onShowHistory("roomTemperature")}
          tone="text-warning"
          unit="°C"
          value={temperature}
          values={points.map((point) => point.sensorTemperatureCelsius ?? null)}
        />
      ) : null}
      {humidity !== null ? (
        <SensorMetric
          label={<T>Humidity</T>}
          minSpan={1}
          tone="text-info"
          unit="%"
          value={humidity}
          values={[]}
        />
      ) : null}
      {pressure !== null ? (
        <SensorMetric
          hint={<PressureComparison hPa={pressure} />}
          historyAriaLabel={gt`Show air pressure history`}
          label={<T>Air pressure</T>}
          minSpan={1}
          onShowHistory={() => onShowHistory("airPressure")}
          tone="text-primary"
          unit="hPa"
          value={pressure}
          values={points.map((point) => point.sensorPressureHpa ?? null)}
        />
      ) : null}
    </div>
  );
}

/** Optional extension: room sensors such as a BMP280 on the Pi weather station. */
export function ServerSensorsPanel({
  sensors,
  points,
  onShowHistory,
}: {
  readonly sensors: ServerDataSensors;
  readonly points: readonly ServerDataHistoryPoint[];
  readonly onShowHistory: (tab: "roomTemperature" | "airPressure") => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const readings = sensors.readings;
  const warnings = [
    ...(sensors.error === null ? [] : [sensors.error.message]),
    ...sensors.warnings,
  ];
  if (readings.length === 0 && warnings.length === 0) return null;

  const meta = readings
    .flatMap((reading) =>
      [reading.name, reading.location, reading.bus, reading.address].filter(
        (value): value is string => value !== null && value.length > 0,
      ),
    )
    .join(" · ");
  const lastSample = readings
    .map((reading) => reading.sampledAt)
    .filter((value): value is string => value !== null)
    .map((value) => Date.parse(value))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => b - a)[0];

  return (
    <section
      aria-label={gt`Room climate`}
      className="rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium">
          <T>Room climate</T>
        </h2>
        {meta === "" ? null : (
          <span className="min-w-0 truncate font-mono text-2xs text-muted-foreground">{meta}</span>
        )}
      </div>

      {readings.length === 0 ? null : (
        <div className="mt-4 flex flex-col gap-5">
          {readings.map((reading) => (
            <SensorReading
              key={reading.id}
              onShowHistory={onShowHistory}
              points={points}
              reading={reading}
            />
          ))}
        </div>
      )}

      {warnings.length > 0 ? (
        <ul className="mt-4 flex list-none flex-col gap-1 border-t border-border/60 pt-3 text-xs text-warning-foreground">
          {warnings.map((warning) => (
            <li className="flex items-start gap-2" key={warning}>
              <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 break-words">{warning}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {lastSample === undefined ? null : (
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3 text-2xs text-muted-foreground">
          <T>Last measurement</T>
          <span className="tabular-nums">{formatSampleStamp(lastSample, locale)}</span>
        </div>
      )}
    </section>
  );
}
