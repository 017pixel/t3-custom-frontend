export function formatBytes(bytes: number | null, locale: string): string | null {
  if (bytes === null || !Number.isFinite(bytes)) return null;
  const units = ["B", "KiB", "MiB", "GiB", "TiB"] as const;
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const formatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: value >= 100 ? 0 : 1,
  });
  return `${formatter.format(value)} ${units[unit]}`;
}

export function formatPercent(percent: number | null, locale: string, digits = 0): string | null {
  if (percent === null || !Number.isFinite(percent)) return null;
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
    style: "percent",
  }).format(percent / 100);
}

export function formatTime(isoTimestamp: string | null, locale: string): string | null {
  if (!isoTimestamp) return null;
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatDecimal(value: number, locale: string, digits = 2): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
}

/** Chart axis labels stay short: 20:48. */
export function formatClockTime(epochMilliseconds: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(epochMilliseconds));
}

/** Tooltip labels name the full moment once, including the date when it is not today. */
export function formatSampleStamp(epochMilliseconds: number, locale: string): string {
  const date = new Date(epochMilliseconds);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return new Intl.DateTimeFormat(locale, {
    ...(sameDay ? {} : { day: "2-digit", month: "2-digit" }),
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatUptime(seconds: number | null, locale: string): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.floor(seconds);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const unitValue = (value: number, unit: "day" | "hour" | "minute") =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
      style: "unit",
      unit,
      unitDisplay: "narrow",
    }).format(value);
  if (days > 0) return `${unitValue(days, "day")} ${unitValue(hours, "hour")}`;
  if (hours > 0) return `${unitValue(hours, "hour")} ${unitValue(minutes, "minute")}`;
  return unitValue(minutes, "minute");
}
