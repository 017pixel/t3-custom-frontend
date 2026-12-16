import { T, useGT } from "gt-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import { formatBytes, formatPercent } from "./serverFormat";
import type { ServerDataEntry, ServerDataService, ServerDataStorage } from "./serverDataTypes";

function Panel({
  title,
  meta,
  children,
}: {
  readonly title: ReactNode;
  readonly meta?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-lg border border-border/70 bg-card px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-medium">{title}</h2>
        {meta === undefined ? null : <span className="text-2xs text-muted-foreground">{meta}</span>}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, children }: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <>
      <dt className="text-2xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-xs break-words">{children}</dd>
    </>
  );
}

export function ServerSystemPanel({ server }: { readonly server: ServerDataEntry }) {
  const gt = useGT();
  const snapshot = server.snapshot;
  const facts = snapshot?.server;
  const cpu = snapshot?.cpu;
  const system = [facts?.distro, facts?.release].filter(Boolean).join(" ");

  return (
    <Panel
      meta={
        facts?.hostname === undefined || facts.hostname === null ? null : (
          <span className="font-mono">{facts.hostname}</span>
        )
      }
      title={<T>System</T>}
    >
      <dl className="mt-4 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
        <Fact label={<T>Processor</T>}>{cpu?.brand ?? <T>Unknown</T>}</Fact>
        <Fact label={<T>Cores</T>}>
          {cpu?.physicalCores === null || cpu?.physicalCores === undefined ? (
            <T>Unknown</T>
          ) : (
            gt`${{ physical: cpu.physicalCores }} physical · ${{ logical: cpu.logicalCores ?? cpu.physicalCores }} logical`
          )}
        </Fact>
        <Fact label={<T>Architecture</T>}>{facts?.architecture ?? <T>Unknown</T>}</Fact>
        <Fact label={<T>System</T>}>{system === "" ? <T>Unknown</T> : system}</Fact>
        <Fact label={<T>Kernel</T>}>{facts?.kernel ?? <T>Unknown</T>}</Fact>
      </dl>
    </Panel>
  );
}

const SERVICE_TONE: Record<ServerDataService["state"], string> = {
  active: "text-foreground",
  inactive: "text-muted-foreground",
  error: "text-destructive-foreground",
  unknown: "text-warning-foreground",
};

function ServiceState({ state }: { readonly state: ServerDataService["state"] }) {
  return (
    <span className={cn("shrink-0 text-2xs", SERVICE_TONE[state])}>
      {state === "active" ? (
        <T>Active</T>
      ) : state === "inactive" ? (
        <T>Inactive</T>
      ) : state === "error" ? (
        <T>Error</T>
      ) : (
        <T>Unknown</T>
      )}
    </span>
  );
}

export function ServerServicesPanel({
  services,
}: {
  readonly services: readonly ServerDataService[];
}) {
  return (
    <Panel title={<T>Services</T>}>
      {services.length === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          <T>No services configured.</T>
        </p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {services.map((service, index) => (
            <li
              className={cn(
                "flex items-center justify-between gap-3 py-2.5",
                index > 0 && "border-t border-border/50",
              )}
              key={service.id}
            >
              <div className="min-w-0">
                <p className="truncate text-xs">{service.name}</p>
                {service.message !== null && service.state !== "active" ? (
                  <p className="mt-0.5 text-2xs break-words text-muted-foreground">
                    {service.message}
                  </p>
                ) : null}
              </div>
              <ServiceState state={service.state} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function UsageBar({ percent }: { readonly percent: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const tone = clamped >= 90 ? "bg-destructive" : clamped >= 75 ? "bg-warning" : "bg-primary";
  return (
    <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${clamped}%` }} />
    </div>
  );
}

function StorageEntry({
  storage,
  locale,
}: {
  readonly storage: ServerDataStorage;
  readonly locale: string;
}) {
  const gt = useGT();
  const percent = storage.usedPercent;
  const available = formatBytes(storage.availableBytes, locale);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-xs">{storage.mount}</span>
        <span className="text-xs tabular-nums">
          {percent === null ? <T>Unknown</T> : formatPercent(percent, locale, 1)}
        </span>
      </div>
      <UsageBar percent={percent ?? 0} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-2xs text-muted-foreground">
        <span className="truncate">
          {[storage.filesystem, storage.type].filter(Boolean).join(" · ") || "–"}
        </span>
        <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
          <span>
            {gt`${{ used: formatBytes(storage.usedBytes, locale) ?? "–" }} of ${{ total: formatBytes(storage.totalBytes, locale) ?? "–" }}`}
          </span>
          {available === null ? null : <span>{gt`${{ available }} free`}</span>}
        </div>
      </div>
    </div>
  );
}

export function ServerStoragePanel({
  storage,
  locale,
}: {
  readonly storage: readonly ServerDataStorage[];
  readonly locale: string;
}) {
  return (
    <Panel title={<T>Drives</T>}>
      {storage.length === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          <T>No drives reported.</T>
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {storage.map((entry) => (
            <StorageEntry key={entry.mount} locale={locale} storage={entry} />
          ))}
        </div>
      )}
    </Panel>
  );
}
