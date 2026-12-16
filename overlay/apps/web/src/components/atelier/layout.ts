export type Point = { x: number; y: number };
export type Frame = { width: number; height: number; top: number; bottom: number; side: number };
export type Positions = Readonly<Record<string, Point>>;

export function readFrame(stage: HTMLElement, composer?: HTMLElement | null): Frame {
  const { width, height, top } = stage.getBoundingClientRect();
  const heading = composer?.querySelector("h1");
  const box = composer?.getBoundingClientRect();
  if (heading && box) {
    return {
      width,
      height,
      top: heading.getBoundingClientRect().top - top - 14,
      bottom: top + height - box.bottom - 18,
      side: (width - box.width) / 2,
    };
  }
  return {
    width,
    height,
    top: height / 2 - 180,
    bottom: height / 2 - 115,
    side: Math.max(12, (width - 736) / 2),
  };
}

// Keep the centre clear when a panel opens, the editor grows or a saved point
// from a different aspect ratio falls inside the prompt.
export function fit(frame: Frame, size: number, position: Point): Point {
  const { width, height, top, bottom, side } = frame;
  const r = size * 0.67;
  const x = Math.min(width - r, Math.max(r, position.x * width));
  let y = Math.min(height - r, Math.max(r, position.y * height));
  if (x + r > side && x - r < width - side && y + r > top && y - r < height - bottom) {
    const upper = top - r;
    const lower = height - bottom + r;
    y = upper >= r && (lower > height - r || y - upper < lower - y) ? upper : lower;
  }
  return { x: x / width, y: y / height };
}

export function arrange(frame: Frame, ids: readonly string[], positions: Positions) {
  const { width, height, top, bottom } = frame;
  const count = ids.length;
  const room = Math.max(top, bottom);
  if (!count || width < 100 || room < 34) return [];
  const size = Math.min(160, width * 0.19, height * 0.162, room * 0.63);
  // Anchor the larger prints first, then tuck small cutouts over their edges.
  const groups = [
    [0.17, 0.52, 1.08, -11],
    [0.803, -0.54, 0.8, 13],
    [0.86, 0.69, 0.84, 13],
    [0.204, -0.54, 1.03, -8],
    [0.394, 0.39, 0.61, 9],
    [0.626, -0.36, 0.62, -14],
    [0.776, 0.43, 1, 7],
    [0.277, -0.34, 0.59, 11],
    [0.241, 0.73, 0.6, -9],
    [0.738, -0.73, 0.65, 9],
    [0.575, 0.57, 0.6, -7],
    [0.426, -0.65, 0.85, 5],
  ] as const;
  const useGroups = count <= groups.length;
  const topRows =
    top >= 34
      ? Math.max(1, Math.round(Math.sqrt(count / (width * (top + Math.max(0, bottom)))) * top))
      : 0;
  const bottomRows =
    bottom >= 34
      ? Math.max(1, Math.round(Math.sqrt(count / (width * (bottom + Math.max(0, top)))) * bottom))
      : 0;
  const rows = topRows + bottomRows;
  return ids.map((id, i) => {
    const [anchor, level, scale, angle] = groups[i % groups.length]!;
    let upper = level > 0;
    let x = anchor;
    let depth = Math.abs(level);
    let span = size * scale;
    if (!useGroups) {
      const row = i % rows;
      const cols = Math.ceil((count - row) / rows);
      upper = row < topRows;
      const lines = upper ? topRows : bottomRows;
      x = (Math.floor(i / rows) + 0.5 + 0.09 * Math.sin(i * 3.1 + row)) / cols;
      depth = ((upper ? row : row - topRows) + 0.5 + 0.1 * Math.sin(i * 2)) / lines;
      span = Math.min(width / cols, (upper ? top : bottom) / lines, 158) * (0.87 + scale * 0.25);
    } else if ((upper ? top : bottom) < Math.min(70, room * 0.56)) {
      upper = !upper;
      depth = 1 - depth;
    }
    const available = upper ? top : bottom;
    span = Math.min(span, available * 0.69, width * 0.24);
    const y = upper ? depth * top : height - depth * bottom;
    return { id, angle, size: span, ...fit(frame, span, positions[id] ?? { x, y: y / height }) };
  });
}
