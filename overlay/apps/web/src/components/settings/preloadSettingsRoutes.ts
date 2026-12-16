import type { AppRouter } from "../../router";
import type { SettingsPath } from "./settingsSearch";

export function preloadSettingsRoutesWhenIdle(
  router: AppRouter,
  paths: readonly (SettingsPath | "/settings")[],
): () => void {
  const queue = paths.values();
  let stopped = false;
  let cancelIdle: (() => void) | undefined;

  const scheduleNext = () => {
    const path = queue.next().value;
    if (stopped || path === undefined) return;

    const load = async () => {
      const route = router.routesByPath[path];
      if (route) {
        // Warm the component only. Environment queries still follow user intent.
        await router.loadRouteChunk(route)?.catch(() => undefined);
      }
      scheduleNext();
    };

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => void load());
      cancelIdle = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(() => void load(), 150);
      cancelIdle = () => window.clearTimeout(id);
    }
  };

  scheduleNext();
  return () => {
    stopped = true;
    cancelIdle?.();
  };
}
