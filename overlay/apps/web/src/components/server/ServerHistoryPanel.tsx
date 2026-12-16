import { T, useGT, useLocale } from "gt-react";
import { useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { ServerHistoryChart, type ServerChartSeries } from "./ServerHistoryChart";
import { summarizeSeries, type SeriesSummary } from "./serverMetrics";
import { formatClockTime, formatDecimal, formatPercent, formatSampleStamp } from "./serverFormat";
import type { ServerDataHistoryPoint } from "./serverDataTypes";

type HistoryTab = "compute" | "load" | "temperature" | "storage";

interface TabModel {
  readonly series: readonly ServerChartSeries[];
  readonly domainMax: number;
  readonly scaleHint?: string;
  readonly emptyLabel: string;
  readonly ariaLabel: string;
}

function loadChartMax(points: readonly ServerDataHistoryPoint[], cores: number): number {
  let peak = 0.2;
  for (const point of points) {
    if (point.loadAverage === null) continue;
    peak = Math.max(
      peak,
      point.loadAverage[0] / cores,
      point.loadAverage[1] / cores,
      point.loadAverage[2] / cores,
    );
  }
  for (const limit of [0.2, 0.4, 0.6, 0.8, 1, 2, 4, 8] as const) {
    if (peak <= limit) return limit;
  }
  return Math.ceil(peak / 4) * 4;
}

function currentValue(summary: SeriesSummary | null): number | null {
  return summary === null ? null : summary.current;
}

function StatRow({
  label,
  color,
  format,
  summary,
}: {
  readonly label: ReactNode;
  readonly color: string;
  readonly format: (value: number | null) => string;
  readonly summary: SeriesSummary | null;
}) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <span
          aria-hidden="true"
          className="h-0.5 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span className="truncate">{label}</span>
      </span>
      <span className="text-end tabular-nums">{format(currentValue(summary))}</span>
      <span className="text-end tabular-nums text-muted-foreground">
        {format(summary?.average ?? null)}
      </span>
      <span className="text-end tabular-nums text-muted-foreground">
        {format(summary?.min ?? null)}
      </span>
      <span className="text-end tabular-nums text-muted-foreground">
        {format(summary?.max ?? null)}
      </span>
    </>
  );
}

export function ServerHistoryPanel({
  points,
  logicalCores,
}: {
  readonly points: readonly ServerDataHistoryPoint[];
  readonly logicalCores: number | null;
}) {
  const gt = useGT();
  const locale = useLocale();
  const [tab, setTab] = useState<HistoryTab>("compute");

  const cores = logicalCores === null || logicalCores <= 0 ? 1 : logicalCores;
  const percentFormat = (value: number | null) =>
    value === null ? "–" : (formatPercent(value, locale, 1) ?? "–");
  const temperatureFormat = (value: number | null) =>
    value === null ? "–" : `${formatDecimal(value, locale, 1)} °C`;
  const loadFormat = (value: number | null) =>
    value === null ? "–" : formatDecimal(value, locale, 2);
  const axisPercent = (value: number) => `${formatDecimal(value, locale, 0)} %`;
  const axisTemperature = (value: number) => `${formatDecimal(value, locale, 0)}°`;
  const axisLoad = (value: number) => formatDecimal(value, locale, 2);

  const loadSeries = (slot: 0 | 1 | 2) =>
    points.map((point) => (point.loadAverage === null ? null : point.loadAverage[slot] / cores));

  const cpuValues = points.map((point) => point.cpuPercent);
  const memoryValues = points.map((point) => point.memoryPercent);
  const swapValues = points.map((point) => point.swapPercent);
  const temperatureValues = points.map((point) => point.temperatureCelsius);
  const diskValues = points.map((point) => point.diskPercent);
  const loadOne = loadSeries(0);
  const loadFive = loadSeries(1);
  const loadFifteen = loadSeries(2);

  const models: Record<HistoryTab, TabModel> = {
    compute: {
      series: [
        {
          id: "cpu",
          label: gt`CPU`,
          color: "var(--primary)",
          values: cpuValues,
          format: percentFormat,
        },
        {
          id: "memory",
          label: gt`Memory`,
          color: "var(--success)",
          values: memoryValues,
          format: percentFormat,
        },
        {
          id: "swap",
          label: gt`Swap`,
          color: "var(--warning)",
          values: swapValues,
          format: percentFormat,
        },
      ],
      domainMax: 100,
      emptyLabel: gt`The chart fills as samples arrive.`,
      ariaLabel: gt`Measurement history for CPU, memory and swap`,
    },
    load: {
      series: [
        {
          id: "load-1",
          label: gt`1 min`,
          color: "var(--primary)",
          values: loadOne,
          format: loadFormat,
        },
        {
          id: "load-5",
          label: gt`5 min`,
          color: "var(--success)",
          values: loadFive,
          format: loadFormat,
        },
        {
          id: "load-15",
          label: gt`15 min`,
          color: "var(--warning)",
          values: loadFifteen,
          format: loadFormat,
        },
      ],
      domainMax: loadChartMax(points, cores),
      scaleHint: gt`Load per core`,
      emptyLabel: gt`The chart fills as samples arrive.`,
      ariaLabel: gt`Measurement history for load per core`,
    },
    temperature: {
      series: [
        {
          id: "temperature",
          label: gt`Temperature`,
          color: "var(--warning)",
          values: temperatureValues,
          format: temperatureFormat,
        },
      ],
      domainMax: 100,
      emptyLabel: gt`The chart fills as samples arrive.`,
      ariaLabel: gt`Measurement history for CPU temperature`,
    },
    storage: {
      series: [
        {
          id: "disk",
          label: gt`Disk used`,
          color: "var(--info)",
          values: diskValues,
          format: percentFormat,
        },
      ],
      domainMax: 100,
      emptyLabel: gt`The chart fills as samples arrive.`,
      ariaLabel: gt`Measurement history for disk usage`,
    },
  };

  const active = models[tab];
  const summaries = active.series.map((item) => summarizeSeries(item.values));
  const tabs: readonly { id: HistoryTab; label: ReactNode }[] = [
    { id: "compute", label: <T>CPU / RAM</T> },
    { id: "load", label: <T>Load</T> },
    { id: "temperature", label: <T>Temperature</T> },
    { id: "storage", label: <T>Disk</T> },
  ];

  return (
    <section
      aria-label={gt`Measurement history`}
      className="rounded-lg border border-border/70 bg-card"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3 border-b border-border/60 px-5 pt-4 sm:px-6">
        <h2 className="pb-2.5 text-sm font-medium">
          <T>Measurement history</T>
        </h2>
        <div
          aria-label={gt`History metric`}
          className="flex min-w-0 max-w-full gap-4 overflow-x-auto [scrollbar-width:none] sm:gap-6 [&::-webkit-scrollbar]:hidden"
          onKeyDown={(event) => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
            event.preventDefault();
            const index = tabs.findIndex((entry) => entry.id === tab);
            const direction = event.key === "ArrowRight" ? 1 : -1;
            const nextTab = tabs[(index + direction + tabs.length) % tabs.length];
            if (nextTab === undefined) return;
            setTab(nextTab.id);
            const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
            buttons[tabs.indexOf(nextTab)]?.focus();
          }}
          role="tablist"
        >
          {tabs.map((item) => (
            <button
              aria-controls="server-history-panel"
              aria-selected={tab === item.id}
              className={cn(
                "shrink-0 border-b-2 pb-2.5 text-xs transition-colors outline-none focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                tab === item.id
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              id={`server-history-tab-${item.id}`}
              key={item.id}
              onClick={() => setTab(item.id)}
              role="tab"
              tabIndex={tab === item.id ? 0 : -1}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="px-5 sm:px-6">
        <div
          aria-labelledby={`server-history-tab-${tab}`}
          className="py-4"
          id="server-history-panel"
          role="tabpanel"
        >
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {active.series.map((item) => (
                <span
                  className="flex items-center gap-1.5 text-xs text-muted-foreground"
                  key={item.id}
                >
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.label}
                </span>
              ))}
            </div>
            {active.scaleHint ? (
              <span className="text-xs text-muted-foreground">{active.scaleHint}</span>
            ) : null}
          </div>
          <ServerHistoryChart
            ariaLabel={active.ariaLabel}
            domainMax={active.domainMax}
            emptyLabel={active.emptyLabel}
            formatAxis={
              tab === "temperature" ? axisTemperature : tab === "load" ? axisLoad : axisPercent
            }
            formatAxisTime={(at) => formatClockTime(at, locale)}
            formatStamp={(at) => formatSampleStamp(at, locale)}
            points={points}
            series={active.series}
          />

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_repeat(4,minmax(2.75rem,auto))] items-baseline gap-x-3 gap-y-2 border-t border-border/60 pt-4 text-2xs sm:gap-x-5">
            <span className="text-muted-foreground">
              <T>Series</T>
            </span>
            <span className="text-end text-muted-foreground">
              <T>Current</T>
            </span>
            <span className="text-end text-muted-foreground">Ø</span>
            <span className="text-end text-muted-foreground">
              <T>Min</T>
            </span>
            <span className="text-end text-muted-foreground">
              <T>Max</T>
            </span>
            {active.series.map((item, index) => (
              <StatRow
                color={item.color}
                format={(value) => (value === null ? "–" : item.format(value))}
                key={item.id}
                label={item.label}
                summary={summaries[index] ?? null}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
