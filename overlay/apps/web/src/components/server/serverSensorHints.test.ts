import { describe, expect, it } from "vite-plus/test";

import { comparePressure, compareTemperature, sensorDomain } from "./serverSensorHints";

describe("room sensor comparisons", () => {
  it("picks everyday temperature comparisons at the band edges", () => {
    expect(compareTemperature(10)).toBe("coolSpring");
    expect(compareTemperature(18.8)).toBe("coolSummer");
    expect(compareTemperature(21)).toBe("mildEvening");
    expect(compareTemperature(24.9)).toBe("mildEvening");
    expect(compareTemperature(25)).toBe("hotSummer");
  });

  it("relates air pressure to normal pressure and height", () => {
    expect(comparePressure(1013.2)).toEqual({
      relation: "normal",
      deltaHpa: 0,
      altitudeMeters: null,
    });
    expect(comparePressure(988.1)).toEqual({
      relation: "low",
      deltaHpa: 25,
      altitudeMeters: 200,
    });
    expect(comparePressure(1020)).toEqual({
      relation: "high",
      deltaHpa: 7,
      altitudeMeters: null,
    });
  });

  it("builds a tidy chart domain around small sensor ranges", () => {
    const temperature = sensorDomain([18.5, 18.7, 18.8], 0.4);
    expect(temperature.digits).toBe(1);
    expect(temperature.min).toBeLessThanOrEqual(18.5);
    expect(temperature.max).toBeGreaterThanOrEqual(18.8);
    expect(temperature.max - temperature.min).toBeGreaterThanOrEqual(0.4 - 1e-9);

    const pressure = sensorDomain([987.9, 988.2], 0.8);
    expect(pressure.digits).toBe(1);
    expect(pressure.min).toBeLessThanOrEqual(987.9);
    expect(pressure.max).toBeGreaterThanOrEqual(988.2);
    expect(pressure.max - pressure.min).toBeGreaterThanOrEqual(0.8 - 1e-9);

    expect(sensorDomain([], 1)).toEqual({ min: 0, max: 1, digits: 1 });
  });
});
