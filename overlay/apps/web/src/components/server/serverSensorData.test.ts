import { describe, expect, it } from "vite-plus/test";

import { emptySensorsWithError, normalizeSensorsPayload } from "./serverSensorData";

describe("sensor extension payload", () => {
  it("normalizes readings and keeps real zero measurements", () => {
    const payload = normalizeSensorsPayload({
      generatedAt: "2026-12-20T14:00:00.000Z",
      refreshSeconds: 5,
      sensors: [
        {
          id: "bmp280",
          name: "BMP280",
          kind: "climate",
          location: "Zimmer",
          bus: "i2c-1",
          address: "0x76",
          temperatureCelsius: 0,
          humidityPercent: 0,
          pressureHpa: 987.96,
          sampledAt: "2026-12-20T13:59:55.000Z",
        },
        { id: "", name: "ignored" },
      ],
      warnings: ["Sensorfehler: I2C"],
    });

    expect(payload.refreshSeconds).toBe(5);
    expect(payload.warnings).toEqual(["Sensorfehler: I2C"]);
    expect(payload.readings).toHaveLength(1);
    expect(payload.readings[0]).toEqual({
      id: "bmp280",
      name: "BMP280",
      kind: "climate",
      location: "Zimmer",
      bus: "i2c-1",
      address: "0x76",
      temperatureCelsius: 0,
      humidityPercent: 0,
      pressureHpa: 987.96,
      sampledAt: "2026-12-20T13:59:55.000Z",
    });
  });

  it("rejects invalid payloads and builds an error state", () => {
    expect(() => normalizeSensorsPayload(null)).toThrow();
    expect(
      emptySensorsWithError({ code: "UNREACHABLE", message: "Sensor-API nicht erreichbar." }),
    ).toEqual({
      generatedAt: null,
      readings: [],
      warnings: [],
      error: { code: "UNREACHABLE", message: "Sensor-API nicht erreichbar." },
    });
  });
});
