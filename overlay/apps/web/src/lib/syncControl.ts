import * as Schema from "effect/Schema";
import { useSyncExternalStore } from "react";
import { useLocalStorage } from "../hooks/useLocalStorage";
export const syncKey = "t3code:preferences-sync";
let state: "waiting" | "ready" | "offline" = "waiting";
const listeners = new Set<() => void>();
export function reportSync(next: typeof state) {
  if (state === next) return;
  state = next;
  for (const notify of listeners) notify();
}
export function useSyncControl() {
  const [enabled, setEnabled] = useLocalStorage(syncKey, true, Schema.Boolean);
  const status = useSyncExternalStore(subscribe, () => state);
  return { enabled, setEnabled, status };
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
