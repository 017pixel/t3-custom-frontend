import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { formatBytes, formatBytesRange } from "./formatBytes";

const runtime = vi.hoisted(() => ({ formattingLocale: "en" as string | undefined }));
vi.mock("../i18n/runtime", () => ({ getFormattingLocale: () => runtime.formattingLocale }));

afterEach(() => {
  runtime.formattingLocale = "en";
});

describe("formatBytes", () => {
  it.each([
    [0, "0 B"],
    [1_536, "1.50 KB"],
    [1_048_576, "1.00 MB"],
  ])("formats %d bytes as %s", (value, label) => {
    expect(formatBytes(value)).toBe(label);
  });
});

it("keeps German decimal separators and prints a shared unit only once", () => {
  runtime.formattingLocale = "de-DE";
  expect(formatBytesRange(6.62 * 1024 ** 3, 14.9 * 1024 ** 3)).toBe("6,62 / 14,9 GB");
  expect(formatBytesRange(0, 14.9 * 1024 ** 3)).toBe("0 B / 14,9 GB");
});
