import { randomUUID } from "../../lib/utils";
import { useRef } from "react";
import { useReactFlow, type XYPosition } from "@xyflow/react";
import type { Card } from "./model";

export function Drawing({ onFinish }: { onFinish: (card: Card) => void }) {
  const flow = useReactFlow();
  const line = useRef<SVGPolylineElement>(null);
  const points = useRef<XYPosition[]>([]);
  return (
    <svg
      className="absolute inset-0 z-10 size-full touch-none cursor-crosshair"
      onPointerDown={(event) => {
        if (!event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        points.current = [{ x: event.clientX, y: event.clientY }];
      }}
      onPointerMove={(event) => {
        const last = points.current.at(-1);
        if (
          !last ||
          !event.isPrimary ||
          points.current.length >= 30000 ||
          Math.hypot(event.clientX - last.x, event.clientY - last.y) < 2
        )
          return;
        points.current.push({ x: event.clientX, y: event.clientY });
        const box = event.currentTarget.getBoundingClientRect();
        const p = event.currentTarget.createSVGPoint();
        p.x = event.clientX - box.left;
        p.y = event.clientY - box.top;
        line.current?.points.appendItem(p);
      }}
      onPointerCancel={() => {
        points.current = [];
        line.current?.points.clear();
      }}
      onPointerUp={(event) => {
        if (!event.isPrimary) return;
        const path = points.current.map((p) => flow.screenToFlowPosition(p, { snapToGrid: false }));
        points.current = [];
        line.current?.points.clear();
        if (path.length < 2) return;
        const xs = path.map((p) => p.x),
          ys = path.map((p) => p.y);
        const x = Math.min(...xs),
          y = Math.min(...ys);
        const width = Math.max(2, Math.max(...xs) - x),
          height = Math.max(2, Math.max(...ys) - y);
        onFinish({
          id: randomUUID(),
          type: "card",
          position: { x, y },
          width,
          height,
          data: {
            text: "",
            kind: "drawing",
            points: path.map((p) => [
              Math.round(((p.x - x) * 1000) / width) / 10,
              Math.round(((p.y - y) * 1000) / height) / 10,
            ]),
          },
        });
      }}
    >
      <polyline
        ref={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
