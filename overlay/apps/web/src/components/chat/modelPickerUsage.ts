import type {
  ServerProvider,
  ServerProviderUsageWindow,
  UsageLimitSourceSnapshots,
} from "@t3tools/contracts";
import { remainingPercent, usageWindowsForModel } from "@t3tools/shared/usageLimits";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { resolveThreadDetailsLimits } from "./ThreadDetailsUsage.logic";

export interface ModelPickerUsageWindow {
  readonly id: string;
  readonly label: string;
  readonly percent: number;
}

export interface ModelPickerUsage {
  readonly percent: number;
  readonly windows: ReadonlyArray<ModelPickerUsageWindow>;
}

function toModelPickerUsage(
  windows: ReadonlyArray<ServerProviderUsageWindow>,
): ModelPickerUsage | null {
  if (windows.length === 0) return null;
  const entries = windows.map((window) => ({
    id: window.id,
    label: window.label,
    percent: remainingPercent(window),
  }));
  return {
    percent: Math.min(...entries.map((entry) => entry.percent)),
    windows: entries,
  };
}

export function resolveModelPickerUsage(input: {
  readonly provider: ServerProvider;
  readonly model: string;
  readonly providers: readonly ServerProvider[];
  readonly sources: UsageLimitSourceSnapshots;
  readonly now: number;
}): ModelPickerUsage | null {
  const { provider, model, providers, sources, now } = input;
  const resolved = resolveThreadDetailsLimits(provider.instanceId, model, providers, sources, now);
  if (resolved === null) {
    if (!provider.usageLimits || limitsNotice(provider.usageLimits) !== null) return null;
    return toModelPickerUsage(
      usageWindowsForModel({
        driver: provider.driver,
        models: provider.models,
        windows: provider.usageLimits.windows,
        model,
        now,
      }),
    );
  }
  if (resolved.kind === "pool") {
    if (resolved.windows.length === 0) return null;
    const entries = resolved.windows.map((window) => ({
      id: window.id,
      label: window.label,
      percent: window.remainingPercent,
    }));
    return {
      percent: Math.min(...entries.map((entry) => entry.percent)),
      windows: entries,
    };
  }
  if (limitsNotice(resolved.limits) !== null) return null;
  return toModelPickerUsage(
    usageWindowsForModel({
      driver: provider.driver,
      models: provider.models,
      windows: resolved.limits.windows,
      model,
      now,
    }),
  );
}
