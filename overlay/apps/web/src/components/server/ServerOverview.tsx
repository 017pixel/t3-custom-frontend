import type { HostPressure } from "@t3tools/contracts";
import { ChevronRightIcon } from "lucide-react";
import { T, useLocale } from "gt-react";
import { cn } from "../../lib/utils";
import { PressureComparison, TemperatureComparison } from "./SensorComparison";
import { ServerSparkline } from "./ServerSparkline";
import type { ServerDataEntry, ServerDataHistoryPoint, ServerDataState } from "./serverDataTypes";
import { formatBytes, formatDecimal, formatPercent, formatSampleStamp } from "./serverFormat";
import { fullestStorage, memoryUsedPercent } from "./serverMetrics";
import { ServerPressureSummary } from "./ServerPressurePanel";

export function ServerStatus({ state }: { readonly state: ServerDataState }) {
  return (
    <span className="flex items-center gap-1.5 font-normal text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          state === "online"
            ? "bg-success"
            : state === "degraded"
              ? "bg-warning"
              : "bg-destructive",
        )}
      />
      {state === "online" ? <T>Online</T> : state === "degraded" ? <T>Degraded</T> : <T>Offline</T>}
    </span>
  );
}

export function measurementTime(server: ServerDataEntry, locale: string) {
  const stamp = server.snapshot?.generatedAt ?? server.lastSuccessAt;
  return stamp && Number.isFinite(Date.parse(stamp))
    ? formatSampleStamp(Date.parse(stamp), locale)
    : "–";
}

export function ServerOverview({
  server,
  history,
  pressure = null,
  onSelect,
}: {
  server: ServerDataEntry;
  history: readonly ServerDataHistoryPoint[];
  pressure?: HostPressure | null;
  onSelect: () => void;
}) {
  const locale = useLocale();
  const snapshot = server.snapshot;
  const gpu = snapshot?.gpu;
  const vramPercent =
    gpu && gpu.usedBytes !== null && gpu.totalBytes !== null && gpu.totalBytes > 0
      ? (gpu.usedBytes / gpu.totalBytes) * 100
      : null;
  const disk = fullestStorage(snapshot?.storage ?? []);
  const sensor = server.sensors?.readings[0] ?? null;
  const hasSensorValues =
    sensor !== null &&
    (sensor.temperatureCelsius !== null ||
      sensor.humidityPercent !== null ||
      sensor.pressureHpa !== null);
  const recent = history.slice(-90);
  const metrics = [
    {
      key: "cpuPercent",
      label: <T>CPU</T>,
      value: snapshot?.cpu?.usagePercent ?? null,
      tone: "text-primary",
      bytes: null,
    },
    {
      key: "memoryPercent",
      label: <T>Memory</T>,
      value: memoryUsedPercent(snapshot),
      tone: "text-success",
      bytes: snapshot?.memory?.usedBytes ?? null,
    },
    {
      key: "diskPercent",
      label: <T>Disk</T>,
      value: disk?.usedPercent ?? null,
      tone: "text-info",
      bytes: disk?.usedBytes ?? null,
    },
  ] as const;
  return (
    <button
      type="button"
      onClick={onSelect}
      className="min-w-0 rounded-lg border border-border/70 bg-card text-start hover:border-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <span className="flex items-center gap-2 sm:gap-3 border-b border-border/60 px-4 py-3 text-xs sm:px-5">
        <span className="truncate text-base font-medium">{server.id}</span>
        <ServerStatus state={server.state} />
        {gpu ? (
          <span
            aria-label={gpu.name}
            className="ms-auto flex gap-2 whitespace-nowrap text-2xs tabular-nums text-muted-foreground sm:gap-4 sm:text-xs"
          >
            <span>
              GPU{" "}
              <span className="text-foreground">
                {formatPercent(gpu.usagePercent, locale) ?? "–"}
              </span>
            </span>
            <span>
              VRAM{" "}
              <span className="text-foreground">{formatPercent(vramPercent, locale) ?? "–"}</span>
            </span>
          </span>
        ) : null}
        <ChevronRightIcon
          className={cn("size-4 shrink-0 text-muted-foreground", !gpu && "ms-auto")}
          aria-hidden="true"
        />
      </span>
      <ServerPressureSummary pressure={pressure} />
      <span className="grid grid-cols-3 gap-3 px-4 py-4 sm:gap-5 sm:px-5">
        {metrics.map(({ key, label, value, tone, bytes }) => (
          <span key={key} className="flex min-w-0 flex-col gap-1">
            <span className="truncate text-xs text-muted-foreground">{label}</span>
            <span className="flex flex-col items-baseline gap-x-2 tabular-nums lg:flex-row">
              <span className="whitespace-nowrap text-xl font-medium">
                {formatPercent(value, locale) ?? "–"}
              </span>
              <span className="min-h-4 whitespace-nowrap text-2xs text-muted-foreground">
                {formatBytes(bytes, locale)}
              </span>
            </span>
            <ServerSparkline
              compact
              className={cn("mt-auto h-10", tone)}
              values={recent.map((point) => point[key])}
            />
          </span>
        ))}
      </span>
      {hasSensorValues && sensor !== null ? (
        <span className="flex flex-col gap-1.5 border-t border-border/60 px-4 py-3 text-2xs sm:px-5">
          <span className="flex items-baseline justify-between gap-3 text-muted-foreground">
            <span>
              <T>Room climate</T>
            </span>
            <span className="flex gap-3 whitespace-nowrap tabular-nums text-foreground">
              {sensor.temperatureCelsius === null ? null : (
                <span>{formatDecimal(sensor.temperatureCelsius, locale, 1)} °C</span>
              )}
              {sensor.humidityPercent === null ? null : (
                <span>{formatDecimal(sensor.humidityPercent, locale, 1)} %</span>
              )}
              {sensor.pressureHpa === null ? null : (
                <span>{formatDecimal(sensor.pressureHpa, locale, 1)} hPa</span>
              )}
            </span>
          </span>
          <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-pretty text-muted-foreground">
            {sensor.temperatureCelsius === null ? null : (
              <span>
                <TemperatureComparison celsius={sensor.temperatureCelsius} compact />
              </span>
            )}
            {sensor.pressureHpa === null ? null : (
              <span>
                <PressureComparison hPa={sensor.pressureHpa} compact />
              </span>
            )}
          </span>
        </span>
      ) : null}
      <span className="flex items-center justify-between gap-2 px-4 pb-4 text-2xs text-muted-foreground sm:px-5">
        <T>Last measurement</T>
        <span className="tabular-nums">{measurementTime(server, locale)}</span>
      </span>
    </button>
  );
}
