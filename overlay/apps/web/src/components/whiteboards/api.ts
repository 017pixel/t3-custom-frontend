// @effect-diagnostics extendsNativeError:off -- HTTP failures carry a status outside the Effect runtime.
import { useEffect, useState } from "react";
import { desktop, desktopHost, endpoint, type Summary } from "./model";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function request<T>(
  path = "",
  method = "GET",
  body?: unknown,
  revision?: number,
): Promise<T> {
  const headers = new Headers({ "X-Whiteboard": "1" });
  if (revision) headers.set(method === "GET" ? "If-None-Match" : "If-Match", String(revision));
  const result = await fetch(endpoint + "/" + path, {
    method,
    headers,
    signal: AbortSignal.timeout(body instanceof File ? 600000 : 20000),
    body: body instanceof File ? body : body ? JSON.stringify(body) : null,
  });
  if (result.status === 304) return null as T;
  const value = await result.json();
  if (!result.ok) throw new ApiError(result.status, value.error ?? "Verbindung fehlgeschlagen");
  return value;
}
export function useBoardList(active: boolean, query = "") {
  const [list, set] = useState<Summary[]>([]);
  const [error, setError] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribe to the filtered server list while this surface is open.
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: number;
    async function refresh() {
      try {
        const data = await request<Summary[]>("?q=" + encodeURIComponent(query));
        if (!cancelled) {
          set(data);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
      if (!cancelled) timer = window.setTimeout(refresh, 10000);
    }
    timer = window.setTimeout(refresh, query ? 160 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, query]);
  return { list, error };
}
export function boardReference(board: Pick<Summary, "title" | "id">) {
  const host = desktop ? desktopHost : location.origin;
  const title = board.title.replace(/[[\]\r\n\\]/g, " ");
  return `[Whiteboard · ${title}](${host}/whiteboards?board=${board.id}) (Kontext mit whiteboard_read abrufen)`;
}
