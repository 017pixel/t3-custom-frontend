import { CircleAlertIcon, ServerIcon } from "lucide-react";
import { T, useGT, useLocale } from "gt-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "../../lib/utils";
import { AppRouteModal, AppRouteModalClose } from "../AppRouteModal";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { Button } from "../ui/button";
import { RefreshIcon } from "../ui/refresh-icon";
import { ScrollArea } from "../ui/scroll-area";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { ServerServicesPanel, ServerStoragePanel, ServerSystemPanel } from "./ServerDetailPanels";
import { ServerHistoryPanel, type ServerHistoryTab } from "./ServerHistoryPanel";
import { ServerMetricGrid } from "./ServerMetricGrid";
import { ServerPressurePanel } from "./ServerPressurePanel";
import { ServerSensorsPanel } from "./ServerSensorsPanel";
import { findServerByHost, isOlderThan, orderedServers } from "./serverDataLogic";
import { ServerOverview, ServerStatus, measurementTime } from "./ServerOverview";
import { useServerPressures } from "./serverPressure";
import { formatSampleStamp, formatUptime } from "./serverFormat";
import { useServerDashboard } from "./useServerDashboard";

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
  const pressures = useServerPressures(servers);
  const serverTabs = useRef<HTMLDivElement>(null);
  const historyPanel = useRef<HTMLElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState<ServerHistoryTab>("compute");
  const ordered = orderedServers(servers);
  const activeServer =
    (selectedId === null
      ? findServerByHost(servers, host)
      : servers.find((server) => server.id === selectedId)) ?? null;
  const activeHistory = activeServer === null ? [] : (history[activeServer.id] ?? []);
  const activePressure = activeServer === null ? null : (pressures.get(activeServer.id) ?? null);

  const dashboard = useRef<HTMLDivElement>(null);
  const previousServer = useRef<string | undefined>(undefined);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Animate the new readings without remounting controls or moving focus.
  useLayoutEffect(() => {
    const previous = previousServer.current;
    previousServer.current = activeServer?.id;
    if (
      !previous ||
      previous === activeServer?.id ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animations = Array.from(
      dashboard.current?.querySelectorAll("[data-server-reading]") ?? [],
      (element) =>
        element.animate(
          [
            { opacity: 0.62, transform: "translateY(2px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 140, easing: "ease-out" },
        ),
    );
    return () => animations.forEach((animation) => animation.cancel());
  }, [activeServer?.id]);

  // Hear Tab on the document while this page is mounted. The dialog portal mounts in its own
  // commit and Electron can leave focus outside the popup, so neither the group ref nor the
  // modal element is a reliable anchor at attach time.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Syncs the mounted dashboard with document-level Tab navigation inside the modal.
  useEffect(() => {
    const switchServer = (event: KeyboardEvent) => {
      if (
        event.key !== "Tab" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable='true']")
      )
        return;
      const group = document.querySelector<HTMLElement>("[data-app-modal] [data-server-tabs]");
      const modal = group?.closest<HTMLElement>("[data-app-modal]");
      if (!group || !modal || modal.hasAttribute("data-ending-style")) return;
      const tabs = Array.from(group.querySelectorAll<HTMLButtonElement>("button"));
      const index = tabs.findIndex((tab) => tab.getAttribute("aria-pressed") === "true");
      if (index < 0) return;
      const step = event.shiftKey ? -1 : 1;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      if (!next) return;
      event.preventDefault();
      next.focus();
      next.click();
    };
    document.addEventListener("keydown", switchServer, true);
    return () => document.removeEventListener("keydown", switchServer, true);
  }, []);

  // oxlint-disable-next-line react/purity -- Compares the polled readings with the current wall clock when the dashboard renders.
  const now = Date.now();
  const stale =
    activeServer !== null &&
    (isOlderThan(activeServer.lastSuccessAt, activeServer.staleAfterSeconds, now) ||
      isOlderThan(activeServer.snapshot?.generatedAt ?? null, activeServer.staleAfterSeconds, now));
  const lastUpdated = activeServer ? measurementTime(activeServer, locale) : "–";
  const offlineStamp = activeServer?.offlineSince
    ? formatSampleStamp(Date.parse(activeServer.offlineSince), locale)
    : "–";
  const uptime = formatUptime(activeServer?.snapshot?.server.uptimeSeconds ?? null, locale);
  const services = activeServer?.snapshot?.services ?? [];
  const activeServices = services.filter((service) => service.state === "active").length;
  const warnings = activeServer?.snapshot?.warnings ?? [];

  const showSensorHistory = (tab: "roomTemperature" | "airPressure") => {
    setHistoryTab(tab);
    requestAnimationFrame(() => {
      const panel = historyPanel.current;
      if (panel === null) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      panel
        .querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true });
    });
  };

  return (
    <AppRouteModal label={gt`Server`}>
      <div ref={dashboard} className="flex min-h-0 min-w-0 flex-1 flex-col">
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
            {phase === "error" && servers.length === 0 ? (
              <ServerDashboardError error={error} onRetry={refresh} />
            ) : null}
            {error !== null && servers.length > 0 ? (
              <ProxyNotice error={error} onRetry={refresh} />
            ) : null}
            {servers.length > 0 ? (
              <ToggleGroup
                className="max-w-full flex-wrap"
                data-server-tabs=""
                ref={serverTabs}
                aria-label={gt`Servers`}
                value={[activeServer?.id ?? "overview"]}
                onValueChange={(next) => {
                  if (next[0] !== undefined) setSelectedId(next[0]);
                }}
              >
                <Toggle className="pointer-coarse:h-11" value="overview">
                  {gt`Overview`}
                </Toggle>
                {ordered.map((server) => (
                  <Toggle className="pointer-coarse:h-11" key={server.id} value={server.id}>
                    {server.id}
                    <ServerStatus state={server.state} />
                  </Toggle>
                ))}
              </ToggleGroup>
            ) : null}
            {activeServer === null && ordered.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {ordered.map((server, index) => (
                  <ServerOverview
                    key={server.id}
                    server={server}
                    history={history[server.id] ?? []}
                    pressure={pressures.get(server.id)?.pressure ?? null}
                    onSelect={() => {
                      const nextTab =
                        serverTabs.current?.querySelectorAll<HTMLButtonElement>("button")[
                          index + 1
                        ];
                      nextTab?.focus();
                      setSelectedId(server.id);
                    }}
                  />
                ))}
              </div>
            ) : null}
            {activeServer !== null ? (
              <>
                <section className="flex flex-col gap-4">
                  <div
                    data-server-reading
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                      <h2 className="text-xl font-medium tracking-tight">
                        {activeServer.snapshot?.server.name ?? activeServer.name}
                      </h2>
                      {activeServer.state === "offline" ? (
                        <Button
                          disabled={refreshing}
                          onClick={refresh}
                          size="micro"
                          variant="ghost"
                        >
                          <T>Retry</T>
                        </Button>
                      ) : null}
                    </div>
                    <dl className="flex flex-wrap gap-x-6 gap-y-2 sm:text-end">
                      <div>
                        <dt className="text-2xs text-muted-foreground">
                          <T>Uptime</T>
                        </dt>
                        <dd className="text-xs tabular-nums">{uptime ?? "–"}</dd>
                      </div>
                      {activeServer.state === "offline" ? (
                        <div>
                          <dt className="text-2xs text-muted-foreground">
                            <T>Offline</T>
                          </dt>
                          {activeServer.error?.message ? (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <dd
                                    className="text-xs tabular-nums text-destructive-foreground"
                                    tabIndex={0}
                                  />
                                }
                              >
                                {offlineStamp}
                              </TooltipTrigger>
                              <TooltipPopup side="top" sideOffset={8}>
                                {activeServer.error.message}
                              </TooltipPopup>
                            </Tooltip>
                          ) : (
                            <dd className="text-xs tabular-nums text-destructive-foreground">
                              {offlineStamp}
                            </dd>
                          )}
                        </div>
                      ) : services.length > 0 ? (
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
                        <dd className="text-xs tabular-nums">{lastUpdated}</dd>
                      </div>
                    </dl>
                  </div>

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

                <ServerMetricGrid
                  history={activeHistory}
                  pressure={activePressure?.pressure ?? null}
                  server={activeServer}
                />

                {activeServer.sensors ? (
                  <ServerSensorsPanel
                    onShowHistory={showSensorHistory}
                    points={activeHistory}
                    sensors={activeServer.sensors}
                  />
                ) : null}

                {activePressure !== null ? (
                  <ServerPressurePanel pressure={activePressure} server={activeServer} />
                ) : null}

                <ServerHistoryPanel
                  gpu={activeServer.snapshot?.gpu ?? null}
                  logicalCores={activeServer.snapshot?.cpu?.logicalCores ?? null}
                  offlineMessage={
                    activeServer.state === "offline"
                      ? (activeServer.error?.message ?? gt`Offline`)
                      : null
                  }
                  onSelectTab={setHistoryTab}
                  points={activeHistory}
                  sectionRef={historyPanel}
                  selectedTab={historyTab}
                  sensors={activeServer.sensors ?? null}
                />
                <div data-server-reading className="grid gap-5 lg:grid-cols-2">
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
