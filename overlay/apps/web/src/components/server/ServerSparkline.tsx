import { cn } from "../../lib/utils";

const VIEW_WIDTH = 160;
const VIEW_HEIGHT = 32;
const PADDING = 3;

function buildLine(values: readonly (number | null)[], min: number, max: number): string {
  const span = Math.max(max - min, 0.0001);
  const usableHeight = VIEW_HEIGHT - PADDING * 2;
  let path = "";
  let drawing = false;
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === null || value === undefined) {
      drawing = false;
      continue;
    }
    const x = values.length < 2 ? 0 : (index / (values.length - 1)) * VIEW_WIDTH;
    const clamped = Math.min(max, Math.max(min, value));
    const y = PADDING + (1 - (clamped - min) / span) * usableHeight;
    path += `${drawing ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
    drawing = true;
  }
  return path;
}

/** A compact trend line under a metric. Decorative: the value and detail carry the meaning. */
export function ServerSparkline({
  values,
  min = 0,
  max = 100,
  className,
}: {
  readonly values: readonly (number | null)[];
  readonly min?: number;
  readonly max?: number;
  readonly className?: string;
}) {
  const line =
    values.length === 1 && values[0] !== null && values[0] !== undefined
      ? buildLine([values[0], values[0]], min, max)
      : buildLine(values, min, max);
  return (
    <svg
      aria-hidden="true"
      className={cn("h-7 w-full overflow-visible", className)}
      preserveAspectRatio="none"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
    >
      <line
        stroke="currentColor"
        strokeOpacity={0.16}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        x1={0}
        x2={VIEW_WIDTH}
        y1={VIEW_HEIGHT - PADDING}
        y2={VIEW_HEIGHT - PADDING}
      />
      {line === "" ? null : (
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}
