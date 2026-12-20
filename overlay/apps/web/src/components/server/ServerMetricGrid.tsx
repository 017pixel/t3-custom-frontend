import type { HostPressure, HostPressureLevel } from "@t3tools/contracts";
import { T, useGT, useLocale } from "gt-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { PressureStateLabel } from "./ServerPressurePanel";
import { ServerSparkline } from "./ServerSparkline";
import { fullestStorage, loadPerCore, memoryUsedPercent, swapUsedPercent } from "./serverMetrics";
import { formatBytes, formatDecimal } from "./serverFormat";
import type { ServerDataEntry, ServerDataHistoryPoint } from "./serverDataTypes";

interface MetricCellProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly unit?: string | undefined;
  readonly detail: ReactNode;
  readonly values: readonly (number | null)[];
  readonly sparklineMax?: number;
  readonly tone: string;
  readonly tooltip?: ReactNode;
}

const CELL_CLASS = "flex min-w-0 flex-col gap-2.5";

function MetricCell({
  label,
  value,
  unit,
  detail,
  values,
  sparklineMax = 100,
  tone,
  tooltip,
}: MetricCellProps) {
  const content = (
    <>
      <span className="text-2xs text-muted-foreground">{label}</span>
      <span
        data-server-reading
        className="flex min-h-7 min-w-0 items-baseline gap-1 whitespace-nowrap xl:min-h-8"
      >
        <span className="font-medium text-2xl xl:text-3xl leading-none tabular-nums">{value}</span>
        {value === "–" || unit === undefined ? null : (
          <span className="text-sm text-muted-foreground">{unit}</span>
        )}
      </span>
      <span className="min-h-4 text-pretty text-2xs leading-4 text-muted-foreground">
        {value === "–" ? "\u00a0" : detail}
      </span>
      <ServerSparkline className={cn("mt-auto", tone)} max={sparklineMax} values={values} />
    </>
  );
  if (tooltip === undefined) {
    return <div className={CELL_CLASS}>{content}</div>;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            className={cn(
              CELL_CLASS,
              "rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            )}
            tabIndex={0}
          />
        }
      >
        {content}
      </TooltipTrigger>
      <TooltipPopup side="top" sideOffset={8}>
        <div className="flex flex-col gap-1">{tooltip}</div>
      </TooltipPopup>
    </Tooltip>
  );
}

function byteParts(value: string | null): { amount: string; unit: string } | null {
  if (value === null) return null;
  const separator = value.lastIndexOf(" ");
  if (separator < 0) return { amount: value, unit: "" };
  return { amount: value.slice(0, separator), unit: value.slice(separator + 1) };
}

function loadSparklineMax(values: readonly (number | null)[]): number {
  const peak = Math.max(0.2, ...values.flatMap((value) => (value === null ? [] : [value])));
  for (const limit of [0.2, 0.4, 0.6, 0.8, 1, 2, 4, 8] as const) {
    if (peak <= limit) return limit;
  }
  return Math.ceil(peak / 4) * 4;
}

export function ServerMetricGrid({
  server,
  history,
  pressure = null,
}: {
  readonly server: ServerDataEntry;
  readonly history: readonly ServerDataHistoryPoint[];
  readonly pressure?: HostPressure | null;
}) {
  const gt = useGT();
  const locale = useLocale();
  const snapshot = server.snapshot;
  const memory = snapshot?.memory;
  const storage = fullestStorage(snapshot?.storage ?? []);

  const cpuPercent = snapshot?.cpu?.usagePercent ?? null;
  const memoryPercent = memoryUsedPercent(snapshot);
  const swapPercent = swapUsedPercent(snapshot);
  const diskPercent = storage?.usedPercent ?? null;
  const temperature = snapshot?.cpu?.temperatureCelsius ?? null;
  const load = snapshot?.cpu?.loadAverage ?? null;
  const perCore = loadPerCore(load, snapshot?.cpu?.logicalCores ?? null);

  const cpuSeries = history.map((point) => point.cpuPercent);
  const memorySeries = history.map((point) => point.memoryPercent);
  const swapSeries = history.map((point) => point.swapPercent);
  const diskSeries = history.map((point) => point.diskPercent);
  const temperatureSeries = history.map((point) => point.temperatureCelsius);
  const loadSeries = history.map((point) => {
    const cores = snapshot?.cpu?.logicalCores ?? 1;
    return point.loadAverage === null ? null : point.loadAverage[0] / Math.max(1, cores);
  });

  const memoryBytes = byteParts(formatBytes(memory?.usedBytes ?? null, locale));
  const swapBytes = byteParts(formatBytes(memory?.swapUsedBytes ?? null, locale));
  const loadOne = load?.[0] ?? null;
  const loadFive = load?.[1] ?? null;
  const loadFifteen = load?.[2] ?? null;
  const ioLevel: HostPressureLevel = pressure?.io ?? "none";
  const ioKnown = pressure !== null;
  const ioTone =
    ioLevel === "severe"
      ? "text-error-foreground"
      : ioLevel === "elevated"
        ? "text-warning-foreground"
        : "text-muted-foreground";

  return (
    <section
      aria-label={server.state === "offline" ? gt`Last measurement` : gt`Live values`}
      className="rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6"
    >
      <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-7 lg:gap-y-0">
        <MetricCell
          detail={
            loadOne === null || perCore === null ? (
              <T>Load unavailable</T>
            ) : (
              gt`Load ${{ load: formatDecimal(loadOne, locale) }} · ${{ perCore: formatDecimal(perCore[0], locale, 2) }} per core`
            )
          }
          label={<T>CPU</T>}
          tone="text-primary"
          unit={cpuPercent === null ? undefined : "%"}
          value={cpuPercent === null ? "–" : formatDecimal(cpuPercent, locale, 1)}
          values={cpuSeries}
        />
        <MetricCell
          detail={
            memoryPercent === null ? (
              <T>Memory unavailable</T>
            ) : (
              gt`${{ percent: formatDecimal(memoryPercent, locale, 0) }} % of ${{ total: formatBytes(memory?.totalBytes ?? null, locale) ?? "–" }}`
            )
          }
          label={<T>Memory</T>}
          tone="text-success"
          unit={memoryBytes?.unit}
          value={memoryBytes?.amount ?? "–"}
          values={memorySeries}
        />
        <MetricCell
          detail={
            storage === null ? (
              <T>No drive found</T>
            ) : (
              gt`${{ free: formatBytes(storage.availableBytes, locale) ?? "–" }} free · ${{ mount: storage.mount }}`
            )
          }
          label={<T>Disk</T>}
          tone="text-info"
          unit="%"
          value={diskPercent === null ? "–" : formatDecimal(diskPercent, locale, 1)}
          values={diskSeries}
        />
        <MetricCell
          detail={<T>Input/output</T>}
          label="I/O"
          tone={ioTone}
          tooltip={
            <>
              <span className={ioTone}>
                <PressureStateLabel level={ioLevel} />
              </span>
              <span className="text-muted-foreground">
                {gt`I/O means input/output: reading from and writing to disk.`}
              </span>
              {ioLevel === "none" ? null : (
                <span className={ioTone}>
                  {gt`Work waits on disk reads and writes most of the time, so agents run slowly.`}
                </span>
              )}
            </>
          }
          value={
            ioKnown ? (
              <span className="text-lg xl:text-xl">
                <PressureStateLabel level={ioLevel} />
              </span>
            ) : (
              "–"
            )
          }
          values={[]}
        />
        <MetricCell
          detail={<T>CPU sensor</T>}
          label={<T>Temperature</T>}
          sparklineMax={100}
          tone="text-warning"
          unit="°C"
          value={temperature === null ? "–" : formatDecimal(temperature, locale, 1)}
          values={temperatureSeries}
        />
        <MetricCell
          detail={
            loadFive === null || loadFifteen === null ? (
              <T>Load unavailable</T>
            ) : (
              gt`5 min ${{ five: formatDecimal(loadFive, locale) }} · 15 min ${{ fifteen: formatDecimal(loadFifteen, locale) }}`
            )
          }
          label={<T>Load</T>}
          sparklineMax={loadSparklineMax(loadSeries)}
          tone="text-foreground/50"
          value={loadOne === null ? "–" : formatDecimal(loadOne, locale)}
          values={loadSeries}
        />
        <MetricCell
          detail={
            swapPercent === null ? (
              <T>Swap unavailable</T>
            ) : (
              gt`${{ percent: formatDecimal(swapPercent, locale, 0) }} % of ${{ total: formatBytes(memory?.swapTotalBytes ?? null, locale) ?? "–" }}`
            )
          }
          label={<T>Swap</T>}
          tone="text-warning"
          unit={swapBytes?.unit}
          value={swapBytes?.amount ?? "–"}
          values={swapSeries}
        />
      </div>
    </section>
  );
}
