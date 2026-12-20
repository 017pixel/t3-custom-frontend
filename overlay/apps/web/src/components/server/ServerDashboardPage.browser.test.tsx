import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { render } from "../../../test/render";
import { ServerDashboardPage } from "./ServerDashboardPage";
import type { ServerDataEntry } from "./serverDataTypes";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- The dashboard test renders fixed sensor readings without the app voice indicator.
vi.mock("../chat/GlobalVoiceInputIndicator", () => ({ GlobalVoiceInputIndicator: () => null }));

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- The dashboard test needs deterministic sensor history without polling the proxy.
vi.mock("./useServerDashboard", () => {
  const sampledAt = new Date().toISOString();
  const server = (id: string): ServerDataEntry => ({
    id,
    name: id,
    state: "online",
    offlineSince: null,
    lastSuccessAt: sampledAt,
    error: null,
    refreshSeconds: 5,
    staleAfterSeconds: 30,
    sensors:
      id === "beta"
        ? {
            generatedAt: sampledAt,
            warnings: [],
            error: null,
            readings: [
              {
                id: "bmp280",
                name: "BMP280",
                kind: "climate",
                location: "Zimmer",
                bus: "i2c-1",
                address: "0x76",
                temperatureCelsius: 18.8,
                humidityPercent: null,
                pressureHpa: 988.1,
                sampledAt,
              },
            ],
          }
        : null,
    snapshot: {
      schemaVersion: 1,
      status: "online",
      server: {
        id,
        name: id,
        hostname: `host-${id}`,
        platform: null,
        distro: null,
        release: null,
        kernel: null,
        architecture: null,
        uptimeSeconds: 3600,
      },
      gpu: null,
      cpu: {
        brand: "CPU",
        physicalCores: 4,
        logicalCores: 8,
        usagePercent: 12,
        loadAverage: [0.1, 0.2, 0.3],
        temperatureCelsius: 40,
        sampledAt,
      },
      memory: {
        totalBytes: 8_000_000_000,
        usedBytes: 4_000_000_000,
        availableBytes: 4_000_000_000,
        swapTotalBytes: 1_000_000_000,
        swapUsedBytes: 0,
        sampledAt,
      },
      storage: [],
      services: [],
      generatedAt: sampledAt,
      refreshSeconds: 5,
      staleAfterSeconds: 30,
      warnings: [],
    },
  });
  const base = Date.now() - 10_000;
  const historyPoint = (index: number, temperature: number, pressure: number) => ({
    at: base + index * 5_000,
    cpuPercent: 12,
    memoryPercent: 50,
    swapPercent: 0,
    diskPercent: null,
    temperatureCelsius: 40,
    loadAverage: [0.1, 0.2, 0.3] as const,
    sensorTemperatureCelsius: temperature,
    sensorPressureHpa: pressure,
  });
  return {
    preloadServerDashboard: () => Promise.resolve(),
    useServerDashboard: () => ({
      phase: "ready" as const,
      servers: [server("alpha"), server("beta")],
      history: {
        beta: [
          historyPoint(0, 18.5, 988),
          historyPoint(1, 18.7, 988.2),
          historyPoint(2, 18.8, 988.1),
        ],
      },
      receivedAt: Date.now(),
      cursor: 0,
      error: null,
      refreshing: false,
      refresh: () => undefined,
    }),
  };
});

describe("ServerDashboardPage", () => {
  it("switches servers with Tab and Shift+Tab even when focus left the dialog", async () => {
    await using _screen = await render(<ServerDashboardPage />, { router: "/server" });

    const tabs = page.getByRole("group", { name: "Servers" });
    const overview = tabs.getByRole("button", { name: "Overview" });
    const alpha = tabs.getByRole("button", { name: /alpha/ });
    const beta = tabs.getByRole("button", { name: /beta/ });
    await expect.element(overview).toHaveAttribute("aria-pressed", "true");

    // Electron can keep focus on the document body when a cached page opens.
    (document.activeElement as HTMLElement | null)?.blur();

    await userEvent.keyboard("{Tab}");
    await expect.element(alpha).toHaveAttribute("aria-pressed", "true");

    await userEvent.keyboard("{Tab}");
    await expect.element(beta).toHaveAttribute("aria-pressed", "true");

    await userEvent.keyboard("{Tab}");
    await expect.element(overview).toHaveAttribute("aria-pressed", "true");

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(beta).toHaveAttribute("aria-pressed", "true");

    await expect.element(page.getByRole("heading", { name: "Room climate" })).toBeVisible();
    await expect.element(page.getByText("18.8", { exact: true })).toBeVisible();
    await expect.element(page.getByText("988.1", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Feels like a cool summer day outside.")).toBeVisible();
    await expect
      .element(
        page.getByText(
          "About 25 hPa below normal pressure of 1013 hPa, similar to around 200 m altitude.",
        ),
      )
      .toBeVisible();

    await userEvent.click(page.getByRole("button", { name: "Show room temperature history" }));
    await expect
      .element(page.getByRole("tab", { name: "Room temperature" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(page.getByRole("group", { name: "Measurement history for room temperature" }))
      .toBeVisible();

    await userEvent.click(page.getByRole("button", { name: "Show air pressure history" }));
    await expect
      .element(page.getByRole("tab", { name: "Air pressure" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(page.getByRole("group", { name: "Measurement history for air pressure" }))
      .toBeVisible();
  });
});
