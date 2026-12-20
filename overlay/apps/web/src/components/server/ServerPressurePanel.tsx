import {
  type HostPressure,
  type HostPressureKind,
  type HostPressureLevel,
  hostPressureRanking,
} from "@t3tools/contracts";
import { T, useGT, useLocale } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { formatBytes, formatDecimal } from "./serverFormat";
import {
  PRESSURE_KINDS_IN_DISPLAY_ORDER,
  type MatchedServerPressure,
  activePressureKinds,
  worstPressureLevel,
} from "./serverPressure";
import type { ServerDataEntry } from "./serverDataTypes";

const LEVEL_TONE: Record<HostPressureLevel, string> = {
  none: "text-muted-foreground",
  elevated: "text-warning-foreground",
  severe: "text-error-foreground",
};

function toneFor(level: HostPressureLevel | null): string {
  return level === null ? "text-muted-foreground" : LEVEL_TONE[level];
}

function PressureKindLabel({ kind }: { readonly kind: HostPressureKind }) {
  switch (kind) {
    case "cpu":
      return <T>CPU</T>;
    case "memory":
      return <T>Memory</T>;
    case "disk":
      return <T>Disk</T>;
    case "io":
      return <>I/O</>;
  }
}

export function PressureStateLabel({ level }: { readonly level: HostPressureLevel }) {
  return level === "severe" ? (
    <T>Severe</T>
  ) : level === "elevated" ? (
    <T>Elevated</T>
  ) : (
    <T>Normal</T>
  );
}

function PressureExplanation({ kind }: { readonly kind: HostPressureKind }) {
  const gt = useGT();
  switch (kind) {
    case "cpu":
      return (
        <>{gt`Work waits for a free CPU most of the time, so agents and builds run slowly.`}</>
      );
    case "memory":
      return <>{gt`Agents keep waiting while the system frees up memory.`}</>;
    case "disk":
      return <>{gt`Agents fail once the disk is full. Free space or remove unused worktrees.`}</>;
    case "io":
      return <>{gt`Work waits on disk reads and writes most of the time, so agents run slowly.`}</>;
  }
}

/** Compact warning row on the overview cards. Hidden while every pressure level is calm. */
export function ServerPressureSummary({ pressure }: { readonly pressure: HostPressure | null }) {
  if (pressure === null) return null;
  const active = activePressureKinds(pressure);
  if (active.length === 0) return null;
  const tone = worstPressureLevel(pressure);
  return (
    <span
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/60 px-4 py-2 text-2xs sm:px-5",
        LEVEL_TONE[tone],
      )}
    >
      <TriangleAlertIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {active.map(({ kind, level }, index) => (
        <span className="inline-flex items-center gap-1" key={kind}>
          {index > 0 ? (
            <span aria-hidden="true" className="text-muted-foreground">
              ·
            </span>
          ) : null}
          <PressureKindLabel kind={kind} />
          <span className="font-medium">
            <PressureStateLabel level={level} />
          </span>
        </span>
      ))}
    </span>
  );
}

/** Live T3 host pressure for one server: CPU, memory, disk space and I/O stalls, plus top agents. */
export function ServerPressurePanel({
  pressure: matched,
  server,
}: {
  readonly pressure: MatchedServerPressure | null;
  readonly server: ServerDataEntry;
}) {
  const gt = useGT();
  const locale = useLocale();
  const pressure = matched?.pressure ?? null;
  const active = pressure === null ? [] : activePressureKinds(pressure);
  const agents = pressure?.heaviestAgents ?? [];
  const rankedBy = pressure === null ? "memory" : hostPressureRanking(pressure);
  const label = matched?.label ?? server.snapshot?.server.hostname ?? server.id;

  return (
    <section
      aria-label={gt`Machine load`}
      className="overflow-hidden rounded-lg border border-border/70 bg-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border/60 px-5 py-3 sm:px-6 sm:py-4">
        <h2 className="text-sm font-medium">
          <T>Machine load</T>
        </h2>
        <span className="min-w-0 truncate font-mono text-2xs text-muted-foreground">{label}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 px-5 py-4 sm:grid-cols-4 sm:px-6 sm:py-5">
        {PRESSURE_KINDS_IN_DISPLAY_ORDER.map((kind) => {
          const level = pressure === null ? null : pressure[kind];
          return (
            <div className="flex min-w-0 flex-col gap-1.5" key={kind}>
              <span className="truncate text-2xs text-muted-foreground">
                <PressureKindLabel kind={kind} />
              </span>
              <span className={cn("text-sm font-medium", toneFor(level))}>
                {level === null ? "–" : <PressureStateLabel level={level} />}
              </span>
            </div>
          );
        })}
      </div>
      {active.length > 0 || agents.length > 0 ? (
        <div className="flex flex-col gap-3 border-t border-border/60 px-5 py-4 sm:px-6">
          {active.map(({ kind, level }) => (
            <div className="flex items-start gap-2 text-xs" key={kind}>
              <TriangleAlertIcon
                aria-hidden="true"
                className={cn("mt-0.5 size-3.5 shrink-0", LEVEL_TONE[level])}
              />
              <p className="min-w-0 text-muted-foreground">
                <span className={cn("font-medium", LEVEL_TONE[level])}>
                  <PressureKindLabel kind={kind} /> <PressureStateLabel level={level} />
                </span>
                {" · "}
                <PressureExplanation kind={kind} />
                {kind === "io" ? (
                  <> {gt`I/O means input/output: reading from and writing to disk.`}</>
                ) : null}
              </p>
            </div>
          ))}
          {agents.length > 0 ? (
            <div
              className={cn(
                "flex flex-col gap-2",
                active.length > 0 && "border-t border-border/60 pt-3",
              )}
            >
              <p className="text-2xs text-muted-foreground">
                <T>Agents</T>
              </p>
              <ul className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                {agents.map((agent, index) => (
                  <li
                    className="flex min-w-0 items-baseline justify-between gap-3"
                    key={agent.threadId ?? `${agent.agent}-${index}`}
                  >
                    <span className="min-w-0 truncate">{agent.agent}</span>
                    <span className="whitespace-nowrap text-2xs tabular-nums text-muted-foreground">
                      {rankedBy === "memory"
                        ? (formatBytes(agent.memoryBytes, locale) ?? "–")
                        : agent.cpuCores === null
                          ? "–"
                          : `${formatDecimal(agent.cpuCores, locale, 1)} CPU`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
