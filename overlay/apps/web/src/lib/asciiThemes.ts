export const themes = [
  "waves",
  "aurora",
  "contours",
  "orbit",
  "rain",
  "spiral",
  "peaks",
  "fabric",
  "stars",
  "echo",
] as const;
export type AsciiTheme = (typeof themes)[number];

const { sin, cos, exp, hypot, atan2, abs, min, max } = Math;
const ridge = (angle: number) => (0.5 + 0.5 * cos(angle)) ** 4;
const noise = (x: number, y: number) => {
  const n = sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// Sample once per glyph, only when selecting a different motif.
function field(theme: AsciiTheme, u: number, v: number) {
  const x = (u - 0.5) * 1.52,
    y = v - 0.5;
  const r = hypot(x, y),
    a = atan2(y, x);
  switch (theme) {
    case "waves": {
      const h =
        v + 0.14 * sin(7 * u + v * 3) + 0.09 * cos(11 * u - 4 * v) + 0.06 * sin(u * 19 + v * 6);
      return exp(-10 * (h - 0.55) ** 2) * (0.26 + 0.74 * ridge(44 * h));
    }
    case "aurora": {
      const curtain = y + 0.16 * sin(8 * u) + 0.07 * sin(16 * u + 0.9) + 0.09 * cos(3 * u + v);
      return (
        exp(-(curtain ** 2) / 0.055) * (0.24 + 0.76 * ridge(125 * u + 12 * sin(14 * u) + v * 3))
      );
    }
    case "contours":
      return 0.09 + 0.88 * ridge(8 * sin(5 * x + 3 * y) + 6 * cos(y * 8) + 3 * sin(10 * x - 7 * y));
    case "orbit": {
      const d = hypot(x * 0.79 + y * 0.47, y * 1.7 - x * 0.53);
      return max(
        exp(-90 * (d - 0.49) ** 2) * (0.35 + 0.65 * ridge(111 * d)),
        exp(-1400 * (r - 0.205) ** 2),
      );
    }
    case "rain": {
      const column = Math.floor(u * 256);
      const phase = (v * (1 + noise(column, 3)) + noise(column, 9)) % 1;
      return (
        phase ** 4 *
        (0.25 + 0.75 * noise(column, Math.floor(v * 112))) *
        (column % 3 === 0 ? 1 : 0.4)
      );
    }
    case "spiral":
      return (0.2 + 0.8 * ridge(4 * a - 32 * r)) * exp(-12 * (r - 0.36) ** 2);
    case "peaks": {
      let tone = 0;
      for (let i = 0; i < 5; i++) {
        const d =
          y +
          0.16 -
          i * 0.113 +
          0.105 * sin(8 * u + i) +
          0.046 * sin(22 * u + 3 * i) +
          0.018 * cos(53 * u + i);
        if (d > 0) tone = (0.35 + 0.65 * ridge(d * 141)) * exp(-12 * d);
      }
      return tone;
    }
    case "fabric":
      return 0.1 + 0.45 * ridge(48 * x + 6 * sin(8 * y)) + 0.45 * ridge(48 * y + 6 * cos(8 * x));
    case "stars": {
      const dust = noise(Math.floor(u * 256), Math.floor(v * 112));
      return max(dust ** 48, exp(-45 * (y - 0.52 * x - 0.07 * sin(12 * x)) ** 2) * dust ** 3);
    }
    case "echo":
      return 0.1 + 0.9 * abs(cos(34 * hypot(x - 0.32, y)) * sin(34 * hypot(x + 0.32, y))) ** 3;
  }
}
export function sampleTheme(theme: AsciiTheme, u: number, v: number) {
  const tone = field(theme, u, v);
  const clearing = min(1, hypot((u - 0.5) * 3, (v - 0.5) * 4));
  return { tone, alpha: (0.28 + 0.72 * clearing) * (0.2 + 0.8 * min(1, tone * 2.7)) };
}
