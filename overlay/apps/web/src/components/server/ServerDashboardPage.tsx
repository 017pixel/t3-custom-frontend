import { CircleAlertIcon, ServerIcon } from "lucide-react";
import { T, useGT, useLocale } from "gt-react";
import { useEffect, useState } from "react";

import { cn } from "../../lib/utils";
import { AppRouteModal, AppRouteModalClose } from "../AppRouteModal";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { Button } from "../ui/button";
import { RefreshIcon } from "../ui/refresh-icon";
import { ScrollArea } from "../ui/scroll-area";
import { Skeleton } from "../ui/skeleton";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { ServerServicesPanel, ServerStoragePanel, ServerSystemPanel } from "./ServerDetailPanels";
import { ServerHistoryPanel } from "./ServerHistoryPanel";
import { ServerMetricGrid } from "./ServerMetricGrid";
import { findServerByHost, isOlderThan } from "./serverDataLogic";
import type { ServerDataState } from "./serverDataTypes";
import { formatTime, formatUptime } from "./serverFormat";
import { useServerDashboard } from "./useServerDashboard";

function ServerStatus({ state }: { readonly state: ServerDataState }) {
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

function ServerDashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-6 w-40" />
        <div className="flex gap-5">
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-8 w-16" />
        </div>
      </div>
      <div className="rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {["cpu", "memory", "disk", "temperature", "load", "swap"].map((key) => (
            <div className="flex flex-col gap-3" key={key}>
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6">
        <Skeleton className="h-4 w-40" />
        <div className="mt-6 flex gap-6">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="mt-5 h-64 w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-5 h-32 w-full" />
        </div>
        <div className="rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-5 h-20 w-full" />
        </div>
      </div>
    </div>
  );
}

function ServerDashboardError({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-border/70 bg-card p-6">
      <p className="text-sm font-medium">
        <T>The data proxy is not reachable.</T>
      </p>
      {error ? <p className="font-mono text-2xs text-muted-foreground">{error}</p> : null}
      <Button onClick={onRetry} size="sm" variant="secondary">
        <T>Retry</T>
      </Button>
    </div>
  );
}

function ProxyNotice({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="flex items-start gap-2 text-xs text-warning-foreground">
      <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p>
          <T>Connection to the data proxy lost. Showing the last known state.</T>
        </p>
        <p className="mt-0.5 font-mono text-2xs opacity-70">{error}</p>
      </div>
      <Button onClick={onRetry} size="micro" variant="ghost-warning">
        <T>Retry</T>
      </Button>
    </div>
  );
}

export function ServerDashboardPage({ host }: { host?: string | undefined }) {
  const gt = useGT();
  const locale = useLocale();
  const { phase, servers, history, error, refreshing, refresh } = useServerDashboard();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const activeServer =
    servers.find((server) => server.id === selectedId) ??
    findServerByHost(servers, host) ??
    servers[0] ??
    null;
  const activeHistory = activeServer === null ? [] : (history[activeServer.id] ?? []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- advances staleness while the dashboard is open
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  const stale =
    activeServer !== null &&
    (isOlderThan(activeServer.lastSuccessAt, activeServer.staleAfterSeconds, now) ||
      isOlderThan(activeServer.snapshot?.generatedAt ?? null, activeServer.staleAfterSeconds, now));
  const lastUpdated = formatTime(activeServer?.lastSuccessAt ?? null, locale);
  const uptime = formatUptime(activeServer?.snapshot?.server.uptimeSeconds ?? null, locale);
  const services = activeServer?.snapshot?.services ?? [];
  const activeServices = services.filter((service) => service.state === "active").length;
  const warnings = activeServer?.snapshot?.warnings ?? [];

  return (
    <AppRouteModal label={gt`Server`}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-12 shrink-0 items-center gap-1 border-b border-border/60 ps-5 pe-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <ServerIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <h1 className="truncate text-sm font-medium">
              <T>Server</T>
            </h1>
          </div>
          <Button
            aria-busy={refreshing}
            aria-label={gt`Refresh server data`}
            disabled={refreshing}
            onClick={refresh}
            size="icon-sm"
            variant="ghost"
          >
            <RefreshIcon refreshing={refreshing} size="sm" />
          </Button>
          <AppRouteModalClose />
        </header>

        <ScrollArea className="min-h-0 flex-1" hideScrollbars observeContent>
          <WorkspacePageContainer className="gap-5 pt-4 pb-8" width="expanded">
            {phase === "loading" ? <ServerDashboardSkeleton /> : null}
            {phase === "error" && servers.length === 0 ? (
              <ServerDashboardError error={error} onRetry={refresh} />
            ) : null}
            {error !== null && servers.length > 0 ? (
              <ProxyNotice error={error} onRetry={refresh} />
            ) : null}
            {activeServer !== null ? (
              <>
                <section className="flex flex-col gap-4">
                  {servers.length > 1 ? (
                    <ToggleGroup
                      aria-label={gt`Servers`}
                      value={[activeServer.id]}
                      onValueChange={(next) => {
                        if (next[0] !== undefined) setSelectedId(next[0]);
                      }}
                    >
                      {servers.map((server) => (
                        <Toggle className="pointer-coarse:h-11" key={server.id} value={server.id}>
                          {server.id}
                          <ServerStatus state={server.state} />
                        </Toggle>
                      ))}
                    </ToggleGroup>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                      <h2 className="text-xl font-medium tracking-tight">
                        {activeServer.snapshot?.server.name ?? activeServer.name}
                      </h2>
                      {servers.length === 1 ? (
                        <div className="text-xs">
                          <ServerStatus state={activeServer.state} />
                        </div>
                      ) : null}
                    </div>
                    <dl className="flex flex-wrap gap-x-6 gap-y-2 sm:text-end">
                      <div>
                        <dt className="text-2xs text-muted-foreground">
                          <T>Uptime</T>
                        </dt>
                        <dd className="text-xs tabular-nums">{uptime ?? "–"}</dd>
                      </div>
                      {services.length > 0 ? (
                        <div>
                          <dt className="text-2xs text-muted-foreground">
                            <T>Services</T>
                          </dt>
                          <dd
                            className={cn(
                              "text-xs tabular-nums",
                              activeServices < services.length && "text-warning-foreground",
                            )}
                          >
                            {gt`${{ active: activeServices }} of ${{ total: services.length }} active`}
                          </dd>
                        </div>
                      ) : null}
                      <div>
                        <dt className="text-2xs text-muted-foreground">
                          <T>Last measurement</T>
                        </dt>
                        <dd className="text-xs tabular-nums">{lastUpdated ?? "–"}</dd>
                      </div>
                    </dl>
                  </div>

                  {activeServer.state === "offline" ? (
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-1 text-xs text-destructive-foreground">
                      <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      <p className="min-w-0 flex-1">
                        {activeServer.error?.message ?? (
                          <T>Server not reachable. Showing the last known values.</T>
                        )}
                      </p>
                      <Button onClick={refresh} size="micro" variant="link">
                        <T>Retry</T>
                      </Button>
                    </div>
                  ) : null}
                  {activeServer.state === "degraded" ? (
                    <p className="text-xs text-warning-foreground">
                      <T>Degraded: some values are missing.</T>
                    </p>
                  ) : null}
                  {stale && activeServer.state === "online" ? (
                    <p className="text-xs text-warning-foreground">
                      {gt`Values are older than ${{ seconds: activeServer.staleAfterSeconds }} s.`}
                    </p>
                  ) : null}
                </section>

                <ServerMetricGrid history={activeHistory} server={activeServer} />

                <ServerHistoryPanel
                  logicalCores={activeServer.snapshot?.cpu?.logicalCores ?? null}
                  points={activeHistory}
                />

                <div className="grid gap-5 lg:grid-cols-2">
                  <ServerSystemPanel server={activeServer} />
                  <div className="grid gap-5 lg:grid-rows-[auto_1fr]">
                    <ServerServicesPanel services={services} />
                    <ServerStoragePanel
                      locale={locale}
                      storage={activeServer.snapshot?.storage ?? []}
                    />
                  </div>
                </div>

                {warnings.length > 0 ? (
                  <section className="flex flex-col gap-2 border-t border-border/60 pt-5">
                    <h2 className="flex items-center gap-2 text-xs font-medium text-warning-foreground">
                      <CircleAlertIcon aria-hidden="true" className="size-3.5" />
                      <T>Warnings</T>
                    </h2>
                    <ul className="flex list-disc flex-col gap-1 ps-5 text-xs text-warning-foreground">
                      {warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </>
            ) : null}
            {phase === "ready" && servers.length === 0 ? (
              <div className="flex flex-col items-start gap-2 py-10">
                <ServerIcon aria-hidden="true" className="size-5 text-muted-foreground" />
                <p className="text-sm">
                  <T>No servers configured.</T>
                </p>
                <p className="text-xs text-muted-foreground">
                  <T>Add the two server data sources to the environment to see live values.</T>
                </p>
              </div>
            ) : null}
          </WorkspacePageContainer>
        </ScrollArea>
      </div>
    </AppRouteModal>
  );
}
