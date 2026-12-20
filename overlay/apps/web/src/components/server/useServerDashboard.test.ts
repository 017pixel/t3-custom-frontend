import { expect, it, vi } from "vite-plus/test";
import { preloadServerDashboard } from "./useServerDashboard";

it("retries failed preloads, shares in-flight reads and reuses a successful snapshot", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({
        fetchedAt: new Date().toISOString(),
        servers: [],
        history: {},
      }),
    );
  vi.stubGlobal("fetch", request);
  try {
    await preloadServerDashboard();
    expect(request).toHaveBeenCalledTimes(1);
    await Promise.all([preloadServerDashboard(), preloadServerDashboard()]);
    await preloadServerDashboard();
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
