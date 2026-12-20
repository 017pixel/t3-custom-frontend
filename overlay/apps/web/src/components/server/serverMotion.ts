// SVG can interpolate d only when the commands match. Repeat existing vertices
// up to the proxy's 360-sample window, keeping peaks and gaps intact.
export function chartVertices(points: readonly string[]): readonly string[] {
  if (points.length < 2 || points.length >= 360) return points;
  return Array.from(
    { length: 360 },
    (_, i) => points[Math.round((i * (points.length - 1)) / 359)]!,
  );
}
