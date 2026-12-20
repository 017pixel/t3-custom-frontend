import { chartVertices } from "./serverMotion";
import { useLayoutEffect, useRef, useState } from "react";

import { observeResize } from "../../lib/observeResize";
import type { ServerDataHistoryPoint } from "./serverDataTypes";

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 240;
const PAD_TOP = 10;
const PAD_BOTTOM = 10;
const TICK_COUNT = 4;

export interface ServerChartSeries {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly values: readonly (number | null)[];
  readonly format: (value: number) => string;
}

interface SeriesPath {
  readonly id: string;
  readonly line: string;
  readonly area: string;
}

function pointY(value: number, min: number, max: number): number {
  const span = Math.max(max - min, 0.0001);
  const clamped = Math.min(max, Math.max(min, value));
  const usableHeight = VIEW_HEIGHT - PAD_TOP - PAD_BOTTOM;
  return PAD_TOP + (1 - (clamped - min) / span) * usableHeight;
}

function timeRange(points: readonly ServerDataHistoryPoint[]): {
  readonly first: number;
  readonly last: number;
} {
  return { first: points[0]?.at ?? 0, last: points.at(-1)?.at ?? 0 };
}

function xForTime(at: number, range: { readonly first: number; readonly last: number }): number {
  return range.last === range.first
    ? 0
    : ((at - range.first) / (range.last - range.first)) * VIEW_WIDTH;
}

function buildSeriesPath(
  series: ServerChartSeries,
  points: readonly ServerDataHistoryPoint[],
  min: number,
  max: number,
): SeriesPath {
  const baseline = VIEW_HEIGHT - PAD_BOTTOM;
  const range = timeRange(points);
  let line = "";
  let area = "";
  let segment: string[] = [];
  let segmentStart = 0;

  const flush = () => {
    if (segment.length === 0) return;
    const start = xForTime(points[segmentStart]?.at ?? range.first, range);
    const end = xForTime(points[segmentStart + segment.length - 1]?.at ?? range.last, range);
    const vertices =
      segmentStart === 0 && segment.length === points.length ? chartVertices(segment) : segment;
    line += vertices.map((command, index) => `${index === 0 ? "M" : "L"}${command}`).join("");
    area += `M${start.toFixed(2)},${baseline.toFixed(2)}`;
    for (const command of vertices) {
      area += `L${command}`;
    }
    area += `L${end.toFixed(2)},${baseline.toFixed(2)}Z`;
    segment = [];
  };

  for (let index = 0; index < series.values.length; index += 1) {
    const value = series.values[index];
    const point = points[index];
    if (value === null || value === undefined || point === undefined) {
      flush();
      continue;
    }
    if (segment.length === 0) segmentStart = index;
    segment.push(`${xForTime(point.at, range).toFixed(2)},${pointY(value, min, max).toFixed(2)}`);
  }
  flush();

  return { id: series.id, line, area };
}

function chartTicks(min: number, max: number): readonly number[] {
  return Array.from(
    { length: TICK_COUNT + 1 },
    (_, index) => min + ((max - min) * index) / TICK_COUNT,
  );
}

function ServerChartTooltip({
  tooltipRef,
  stamp,
  series,
  index,
}: {
  readonly tooltipRef: React.Ref<HTMLDivElement>;
  readonly stamp: string;
  readonly series: readonly ServerChartSeries[];
  readonly index: number;
}) {
  const rows = series.flatMap((item) => {
    const value = item.values[index];
    return value === null || value === undefined ? [] : [{ item, value }];
  });
  return (
    <div
      ref={tooltipRef}
      className="surface-glass pointer-events-none absolute z-10 min-w-44 max-w-64 rounded-lg border border-border/60 px-3 py-2 text-xs shadow-lg"
      style={{
        left: "var(--server-tooltip-left, 0px)",
        top: "var(--server-tooltip-top, 0px)",
      }}
    >
      <div className="text-2xs text-muted-foreground">{stamp}</div>
      {rows.length === 0 ? (
        <div className="mt-1 text-muted-foreground">–</div>
      ) : (
        <div className="mt-1.5 flex flex-col gap-1">
          {rows.map(({ item, value }) => (
            <div className="flex items-center justify-between gap-4" key={item.id}>
              <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="h-0.5 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="shrink-0 tabular-nums">{item.format(value)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ServerHistoryChart({
  points,
  series,
  domainMin = 0,
  domainMax,
  formatAxis,
  formatAxisTime,
  formatStamp,
  emptyLabel,
  ariaLabel,
}: {
  readonly points: readonly ServerDataHistoryPoint[];
  readonly series: readonly ServerChartSeries[];
  readonly domainMin?: number;
  readonly domainMax: number;
  readonly formatAxis: (value: number) => string;
  readonly formatAxisTime: (at: number) => string;
  readonly formatStamp: (at: number) => string;
  readonly emptyLabel: string;
  readonly ariaLabel: string;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const hoverPositionRef = useRef<{ x: number; y: number } | null>(null);

  const ticks = chartTicks(domainMin, domainMax);
  const range = timeRange(points);
  const midTime = range.first + (range.last - range.first) / 2;
  const paths = series.map((item) => buildSeriesPath(item, points, domainMin, domainMax));
  const hasValues = series.some((item) => item.values.some((value) => value !== null));
  const empty = points.length < 2 || !hasValues;

  const positionTooltip = () => {
    const plot = plotRef.current;
    const tooltip = tooltipRef.current;
    const hoverPosition = hoverPositionRef.current;
    if (plot === null || tooltip === null || hoverPosition === null) return;

    const gap = 14;
    const tooltipWidth = tooltip.offsetWidth;
    const tooltipHeight = tooltip.offsetHeight;
    const plotWidth = plot.clientWidth;
    const plotHeight = plot.clientHeight;
    const preferredLeft =
      hoverPosition.x + gap + tooltipWidth <= plotWidth
        ? hoverPosition.x + gap
        : hoverPosition.x - gap - tooltipWidth;
    const preferredTop =
      hoverPosition.y + gap + tooltipHeight <= plotHeight
        ? hoverPosition.y + gap
        : hoverPosition.y - gap - tooltipHeight;
    const left = Math.min(Math.max(0, preferredLeft), Math.max(0, plotWidth - tooltipWidth));
    const top = Math.min(Math.max(0, preferredTop), Math.max(0, plotHeight - tooltipHeight));
    plot.style.setProperty("--server-tooltip-left", `${left}px`);
    plot.style.setProperty("--server-tooltip-top", `${top}px`);
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- positions the hover tooltip through plot CSS variables before paint and on ResizeObserver
  useLayoutEffect(() => {
    if (hoverIndex === null) return;
    positionTooltip();

    const plot = plotRef.current;
    const tooltip = tooltipRef.current;
    if (plot === null || tooltip === null) return;

    return observeResize([plot, tooltip], positionTooltip);
  }, [hoverIndex, positionTooltip]);

  const selectIndex = (index: number) => {
    if (points.length === 0) return;
    const clamped = Math.min(points.length - 1, Math.max(0, index));
    const plot = plotRef.current;
    if (plot !== null) {
      hoverPositionRef.current = {
        x: xForTime(points[clamped]?.at ?? range.first, range) * (plot.clientWidth / VIEW_WIDTH),
        y: plot.clientHeight * 0.25,
      };
    }
    setHoverIndex(clamped);
  };

  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const plot = plotRef.current;
    if (plot === null || points.length === 0) return;
    const bounds = plot.getBoundingClientRect();
    if (bounds.width === 0) return;
    const localX = Math.min(bounds.width, Math.max(0, event.clientX - bounds.left));
    const localY = Math.min(bounds.height, Math.max(0, event.clientY - bounds.top));
    hoverPositionRef.current = { x: localX, y: localY };
    positionTooltip();
    const target = range.first + (localX / bounds.width) * (range.last - range.first);
    let nearest = 0;
    for (let index = 1; index < points.length; index += 1) {
      const candidate = points[index];
      const current = points[nearest];
      if (candidate === undefined || current === undefined) continue;
      if (Math.abs(candidate.at - target) < Math.abs(current.at - target)) nearest = index;
    }
    setHoverIndex(nearest);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    const current = hoverIndex ?? points.length - 1;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectIndex(current - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      selectIndex(current + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectIndex(points.length - 1);
    } else if (event.key === "Escape") {
      setHoverIndex(null);
    }
  };

  const hoveredPoint = hoverIndex === null ? undefined : points[hoverIndex];
  return (
    <div className="flex flex-col">
      <div className="flex gap-2">
        <div aria-hidden="true" className="relative h-44 w-11 shrink-0 sm:h-52">
          {ticks.map((tick) => {
            const y = pointY(tick, domainMin, domainMax);
            return (
              <span
                className="absolute right-0 -translate-y-1/2 text-2xs text-muted-foreground tabular-nums"
                key={tick}
                style={{ top: `${(y / VIEW_HEIGHT) * 100}%` }}
              >
                {formatAxis(tick)}
              </span>
            );
          })}
        </div>

        <div
          aria-label={ariaLabel}
          className="relative h-44 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-muted-foreground/70 focus-visible:ring-inset sm:h-52"
          onBlur={() => setHoverIndex(null)}
          onFocus={() => {
            if (hoverIndex === null) selectIndex(points.length - 1);
          }}
          onKeyDown={handleKeyDown}
          onMouseLeave={() => {
            hoverPositionRef.current = null;
            setHoverIndex(null);
          }}
          onMouseMove={handleMove}
          ref={plotRef}
          role="group"
          tabIndex={0}
        >
          <svg
            aria-hidden="true"
            className="h-full w-full motion-safe:[&>path]:transition-[d] motion-safe:[&>path]:duration-150 motion-safe:[&>path]:ease-out"
            preserveAspectRatio="none"
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          >
            {ticks.map((tick) => {
              const y = pointY(tick, domainMin, domainMax);
              return (
                <line
                  className="text-border"
                  key={tick}
                  stroke="currentColor"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  x1={0}
                  x2={VIEW_WIDTH}
                  y1={y}
                  y2={y}
                />
              );
            })}

            {empty
              ? null
              : paths.map((path) => (
                  <path
                    d={path.area}
                    fill={series.find((item) => item.id === path.id)?.color}
                    fillOpacity={0.04}
                    key={`${path.id}-area`}
                  />
                ))}

            {empty
              ? null
              : paths.map((path) => {
                  const item = series.find((entry) => entry.id === path.id);
                  if (item === undefined) return null;
                  return (
                    <path
                      d={path.line}
                      fill="none"
                      key={`${path.id}-line`}
                      stroke={item.color}
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}

            {empty || hoverIndex === null ? null : (
              <line
                className="text-muted-foreground"
                stroke="currentColor"
                strokeOpacity={0.5}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                x1={xForTime(points[hoverIndex]?.at ?? range.first, range)}
                x2={xForTime(points[hoverIndex]?.at ?? range.first, range)}
                y1={PAD_TOP}
                y2={VIEW_HEIGHT - PAD_BOTTOM}
              />
            )}

            {empty || hoverIndex === null
              ? null
              : series.map((item) => {
                  const value = item.values[hoverIndex];
                  if (value === null || value === undefined) return null;
                  return (
                    <circle
                      cx={xForTime(points[hoverIndex]?.at ?? range.first, range)}
                      cy={pointY(value, domainMin, domainMax)}
                      fill={item.color}
                      key={`${item.id}-dot`}
                      r={2.6}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}
          </svg>

          {empty ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-muted-foreground">
              <span className="bg-card px-3 py-1">{emptyLabel}</span>
            </div>
          ) : null}

          {empty || hoverIndex === null || hoveredPoint === undefined ? null : (
            <ServerChartTooltip
              index={hoverIndex}
              series={series}
              stamp={formatStamp(hoveredPoint.at)}
              tooltipRef={tooltipRef}
            />
          )}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-2 flex min-h-lh justify-between ps-13 text-2xs text-muted-foreground"
      >
        <span>{points.length === 0 ? "" : formatAxisTime(range.first)}</span>
        <span>{points.length === 0 ? "" : formatAxisTime(midTime)}</span>
        <span>{points.length === 0 ? "" : formatAxisTime(range.last)}</span>
      </div>
    </div>
  );
}
