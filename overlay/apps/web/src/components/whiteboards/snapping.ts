export type SnapBox = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type SnapGuide =
  | { readonly kind: "line-x"; readonly x: number; readonly y1: number; readonly y2: number }
  | { readonly kind: "line-y"; readonly y: number; readonly x1: number; readonly x2: number }
  | {
      readonly kind: "gap-x";
      readonly x1: number;
      readonly x2: number;
      readonly y: number;
      readonly reference?: boolean;
    }
  | {
      readonly kind: "gap-y";
      readonly y1: number;
      readonly y2: number;
      readonly x: number;
      readonly reference?: boolean;
    };

export type SnapResult = {
  readonly dx: number;
  readonly dy: number;
  readonly guides: SnapGuide[];
};

type Axis = "x" | "y";
type Projected = {
  readonly id: string;
  readonly main: number;
  readonly size: number;
  readonly cross: number;
  readonly crossSize: number;
};
type AxisCandidate = { readonly delta: number; readonly guides: SnapGuide[] };

function bounds(boxes: ReadonlyArray<SnapBox>) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const box of boxes) {
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x: left, y: top, left, top, right, bottom, width: right - left, height: bottom - top };
}

function project(
  id: string,
  box: { x: number; y: number; width: number; height: number },
  axis: Axis,
): Projected {
  return axis === "x"
    ? { id, main: box.x, size: box.width, cross: box.y, crossSize: box.height }
    : { id, main: box.y, size: box.height, cross: box.x, crossSize: box.width };
}

function lineGuide(axis: Axis, line: number, from: number, to: number): SnapGuide {
  const pad = 8;
  return axis === "x"
    ? { kind: "line-x", x: line, y1: from - pad, y2: to + pad }
    : { kind: "line-y", y: line, x1: from - pad, x2: to + pad };
}

function gapGuide(
  axis: Axis,
  from: number,
  to: number,
  cross: number,
  reference = false,
): SnapGuide {
  const start = Math.min(from, to);
  const end = Math.max(from, to);
  if (axis === "x")
    return reference
      ? { kind: "gap-x", x1: start, x2: end, y: cross, reference: true }
      : { kind: "gap-x", x1: start, x2: end, y: cross };
  return reference
    ? { kind: "gap-y", y1: start, y2: end, x: cross, reference: true }
    : { kind: "gap-y", y1: start, y2: end, x: cross };
}

function anchors(projected: Projected) {
  return {
    start: projected.main,
    center: projected.main + projected.size / 2,
    end: projected.main + projected.size,
  };
}

function snapAlignment(
  axis: Axis,
  moving: Projected,
  stationary: ReadonlyArray<Projected>,
  threshold: number,
): AxisCandidate | null {
  const movingAnchors = anchors(moving);
  const candidates: Array<{
    readonly delta: number;
    readonly line: number;
    readonly crossStart: number;
    readonly crossEnd: number;
  }> = [];
  for (const key of ["start", "center", "end"] as const) {
    const movingAnchor = movingAnchors[key];
    for (const other of stationary) {
      const otherAnchor = anchors(other)[key];
      const delta = otherAnchor - movingAnchor;
      if (Math.abs(delta) <= threshold) {
        candidates.push({
          delta,
          line: otherAnchor,
          crossStart: other.cross,
          crossEnd: other.cross + other.crossSize,
        });
      }
    }
  }
  if (candidates.length === 0) return null;
  let best = candidates[0]!;
  for (const candidate of candidates) {
    if (Math.abs(candidate.delta) < Math.abs(best.delta) - 1e-6) best = candidate;
  }
  const matching = candidates.filter((candidate) => Math.abs(candidate.delta - best.delta) < 0.5);
  const lines: Array<{ line: number; from: number; to: number }> = [];
  for (const candidate of matching) {
    const from = Math.min(moving.cross, candidate.crossStart);
    const to = Math.max(moving.cross + moving.crossSize, candidate.crossEnd);
    const existing = lines.find((line) => Math.abs(line.line - candidate.line) < 0.5);
    if (existing) {
      existing.from = Math.min(existing.from, from);
      existing.to = Math.max(existing.to, to);
    } else {
      lines.push({ line: candidate.line, from, to });
    }
  }
  return {
    delta: best.delta,
    guides: lines.map((line) => lineGuide(axis, line.line, line.from, line.to)),
  };
}

function crossOverlap(left: Projected, right: Projected) {
  const start = Math.max(left.cross, right.cross);
  const end = Math.min(left.cross + left.crossSize, right.cross + right.crossSize);
  return end - start;
}

function overlapCenter(left: Projected, right: Projected) {
  const start = Math.max(left.cross, right.cross);
  const end = Math.min(left.cross + left.crossSize, right.cross + right.crossSize);
  return end > start
    ? (start + end) / 2
    : (left.cross + left.crossSize / 2 + right.cross + right.crossSize / 2) / 2;
}

function snapGaps(
  axis: Axis,
  moving: Projected,
  stationary: ReadonlyArray<Projected>,
  threshold: number,
): AxisCandidate | null {
  const row = stationary.filter((other) => crossOverlap(moving, other) > 0.5);
  if (row.length === 0) return null;
  const sorted = [...row].sort((left, right) => left.main - right.main);
  const movingCenter = moving.main + moving.size / 2;
  const leftNeighbor = sorted
    .filter(
      (other) =>
        other.main + other.size <= moving.main + 1 && other.main + other.size / 2 < movingCenter,
    )
    .sort((left, right) => right.main + right.size - (left.main + left.size))[0];
  const rightNeighbor = sorted
    .filter(
      (other) =>
        other.main >= moving.main + moving.size - 1 && other.main + other.size / 2 > movingCenter,
    )
    .sort((left, right) => left.main - right.main)[0];

  const existingGaps: Array<{
    readonly gap: number;
    readonly left: Projected;
    readonly right: Projected;
  }> = [];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const left = sorted[index]!;
    const right = sorted[index + 1]!;
    const gap = right.main - (left.main + left.size);
    if (gap >= 4) existingGaps.push({ gap, left, right });
  }

  const candidates: AxisCandidate[] = [];

  if (leftNeighbor && rightNeighbor) {
    const room = rightNeighbor.main - (leftNeighbor.main + leftNeighbor.size);
    if (room >= moving.size - 0.5) {
      const target = leftNeighbor.main + leftNeighbor.size + (room - moving.size) / 2;
      const delta = target - moving.main;
      if (Math.abs(delta) <= threshold) {
        const cross = moving.cross + moving.crossSize / 2;
        candidates.push({
          delta,
          guides: [
            gapGuide(axis, leftNeighbor.main + leftNeighbor.size, target, cross),
            gapGuide(axis, target + moving.size, rightNeighbor.main, cross),
          ],
        });
      }
    }
  }

  const gapMatches = (delta: number, neighbor: Projected, side: "left" | "right", gap: number) => {
    if (Math.abs(delta) > threshold) return;
    const target = moving.main + delta;
    if (leftNeighbor && target < leftNeighbor.main + leftNeighbor.size - 1) return;
    if (rightNeighbor && target + moving.size > rightNeighbor.main + 1) return;
    const cross = overlapCenter(moving, neighbor);
    const guides: SnapGuide[] = [];
    if (side === "left") {
      guides.push(gapGuide(axis, neighbor.main + neighbor.size, target, cross));
    } else {
      guides.push(gapGuide(axis, target + moving.size, neighbor.main, cross));
    }
    let referenceCount = 0;
    for (const reference of existingGaps) {
      if (Math.abs(reference.gap - gap) > 0.5 || referenceCount >= 3) continue;
      guides.push(
        gapGuide(
          axis,
          reference.left.main + reference.left.size,
          reference.right.main,
          overlapCenter(reference.left, reference.right),
          true,
        ),
      );
      referenceCount += 1;
    }
    candidates.push({ delta, guides });
  };

  for (const reference of existingGaps) {
    if (leftNeighbor) {
      const target = leftNeighbor.main + leftNeighbor.size + reference.gap;
      gapMatches(target - moving.main, leftNeighbor, "left", reference.gap);
    }
    if (rightNeighbor) {
      const target = rightNeighbor.main - moving.size - reference.gap;
      gapMatches(target - moving.main, rightNeighbor, "right", reference.gap);
    }
  }

  if (candidates.length === 0) return null;
  let best = candidates[0]!;
  for (const candidate of candidates) {
    if (Math.abs(candidate.delta) < Math.abs(best.delta) - 1e-6) best = candidate;
  }
  return {
    delta: best.delta,
    guides: candidates
      .filter((candidate) => Math.abs(candidate.delta - best.delta) < 0.05)
      .flatMap((candidate) => candidate.guides),
  };
}

function snapAxis(
  axis: Axis,
  movingBoxes: ReadonlyArray<SnapBox>,
  stationary: ReadonlyArray<SnapBox>,
  threshold: number,
) {
  const grouped = bounds(movingBoxes);
  const moving = project("__moving__", grouped, axis);
  const projected = stationary.map((box) => project(box.id, box, axis));
  const alignment = snapAlignment(axis, moving, projected, threshold);
  const gaps = snapGaps(axis, moving, projected, threshold);
  const choices = [alignment, gaps].filter((choice): choice is AxisCandidate => choice !== null);
  if (choices.length === 0) return { delta: 0, guides: [] as SnapGuide[] };
  let best = choices[0]!;
  for (const choice of choices) {
    if (Math.abs(choice.delta) < Math.abs(best.delta) - 1e-6) best = choice;
  }
  return {
    delta: best.delta,
    guides: choices
      .filter((choice) => Math.abs(choice.delta - best.delta) < 0.05)
      .flatMap((choice) => choice.guides),
  };
}

export function computeSnap(
  moving: ReadonlyArray<SnapBox>,
  stationary: ReadonlyArray<SnapBox>,
  threshold: number,
): SnapResult {
  if (moving.length === 0 || stationary.length === 0) return { dx: 0, dy: 0, guides: [] };
  const x = snapAxis("x", moving, stationary, threshold);
  const y = snapAxis("y", moving, stationary, threshold);
  return { dx: x.delta, dy: y.delta, guides: [...x.guides, ...y.guides] };
}
