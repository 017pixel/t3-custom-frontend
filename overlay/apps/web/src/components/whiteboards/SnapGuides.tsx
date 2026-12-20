/* oxlint-disable shadcn/no-unknown-classes -- Scoped guide styles live in whiteboards.css. */
import { ViewportPortal } from "@xyflow/react";
import type { SnapGuide } from "./snapping";

function guideKey(guide: SnapGuide) {
  switch (guide.kind) {
    case "line-x":
      return `lx:${guide.x}:${guide.y1}:${guide.y2}`;
    case "line-y":
      return `ly:${guide.y}:${guide.x1}:${guide.x2}`;
    case "gap-x":
      return `gx:${guide.x1}:${guide.x2}:${guide.y}`;
    case "gap-y":
      return `gy:${guide.y1}:${guide.y2}:${guide.x}`;
  }
}

export function SnapGuides({ guides }: { readonly guides: ReadonlyArray<SnapGuide> }) {
  if (guides.length === 0) return null;
  return (
    <ViewportPortal>
      <svg className="wb-guides" aria-hidden="true">
        {guides.map((guide) => {
          const key = guideKey(guide);
          switch (guide.kind) {
            case "line-x":
              return <line key={key} x1={guide.x} y1={guide.y1} x2={guide.x} y2={guide.y2} />;
            case "line-y":
              return <line key={key} x1={guide.x1} y1={guide.y} x2={guide.x2} y2={guide.y} />;
            case "gap-x":
              return (
                <g key={key} className={guide.reference ? "wb-guide-reference" : undefined}>
                  <line x1={guide.x1} y1={guide.y} x2={guide.x2} y2={guide.y} />
                  <line x1={guide.x1} y1={guide.y - 4} x2={guide.x1} y2={guide.y + 4} />
                  <line x1={guide.x2} y1={guide.y - 4} x2={guide.x2} y2={guide.y + 4} />
                </g>
              );
            case "gap-y":
              return (
                <g key={key} className={guide.reference ? "wb-guide-reference" : undefined}>
                  <line x1={guide.x} y1={guide.y1} x2={guide.x} y2={guide.y2} />
                  <line x1={guide.x - 4} y1={guide.y1} x2={guide.x + 4} y2={guide.y1} />
                  <line x1={guide.x - 4} y1={guide.y2} x2={guide.x + 4} y2={guide.y2} />
                </g>
              );
          }
        })}
      </svg>
    </ViewportPortal>
  );
}
