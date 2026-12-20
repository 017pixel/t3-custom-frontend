import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  useEffect,
  useState,
  type CSSProperties,
  type MouseEventHandler,
  type ReactNode,
} from "react";

import { usePanelAnimationSettings, usePanelPresence } from "../../panelAnimations";
import { observeResize } from "../../lib/observeResize";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { RESIZABLE_WIDTH_PROPERTY, useResizableWidth } from "../../hooks/useResizableWidth";
import type { ThreadPanelPresentation } from "../../rightPanelLayout";
import { selectThreadPanelOpen, useRightPanelStore } from "../../rightPanelStore";
import { AsciiWallpaper } from "../AsciiWallpaper";
import { RightPanelResizeHandle } from "../preview/RightPanelResizeHandle";
import { ScrollArea } from "../ui/scroll-area";
import { Sheet, SheetPopup, SheetTitle } from "../ui/sheet";

const MIN_WIDTH = 256;
const MAX_WIDTH = 480;
const MIN_CHAT_WIDTH = 420;

export function ThreadDetailsSidebar({
  threadRef,
  presentation,
  preview,
  onContextMenu,
  children,
}: {
  threadRef: ScopedThreadRef;
  presentation: ThreadPanelPresentation;
  preview?: ReactNode;
  onContextMenu?: MouseEventHandler<HTMLElement>;
  children: ReactNode;
}) {
  const gt = useGT();
  const label = gt`Thread details`;
  const focusArea = {
    ...workspaceAreaProps("details", 3, label),
    "data-workspace-focus-key": `details:${threadRef.environmentId}:${threadRef.threadId}`,
  };
  const inline = presentation === "inline";
  const inlineOpen = useRightPanelStore((state) =>
    selectThreadPanelOpen(state.threadPanelVisibilityByThreadKey, threadRef, "inline"),
  );
  const drawerOpen = useRightPanelStore((state) =>
    selectThreadPanelOpen(state.threadPanelVisibilityByThreadKey, threadRef, "popover"),
  );
  const { active, durationMs } = usePanelAnimationSettings();
  const { present } = usePanelPresence(
    inline && inlineOpen,
    true,
    active,
    focusArea["data-workspace-focus-key"],
    durationMs,
  );
  const [maxWidth, setMaxWidth] = useState(MAX_WIDTH);
  const { width, setWidth, handlers } = useResizableWidth({
    storageKey: "t3code:thread-details-sidebar-width",
    defaultWidth: 304,
    minWidth: MIN_WIDTH,
    maxWidth,
    edge: "left",
  });
  const observeRow = (node: HTMLElement) => {
    const row = node.parentElement;
    if (!row) return;
    const measure = () =>
      setMaxWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, row.clientWidth - MIN_CHAT_WIDTH)));
    measure();
    return observeResize(row, measure);
  };
  const { environmentId, threadId } = threadRef;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a drawer that became inline should stay dismissed when the viewport narrows again
  useEffect(() => {
    if (inline && drawerOpen) {
      useRightPanelStore
        .getState()
        .setThreadPanelOpen({ environmentId, threadId }, "popover", false);
    }
  }, [inline, drawerOpen, environmentId, threadId]);

  const content = (
    <>
      <AsciiWallpaper sidebar />
      <ScrollArea
        className="min-h-0 flex-1 [&_*]:[scrollbar-width:none] [&_*::-webkit-scrollbar]:hidden"
        hideScrollbars
        observeContent
      >
        <div className="pt-1 pb-3 [&_[data-thread-details-unit]]:py-1">{children}</div>
      </ScrollArea>
      {preview}
    </>
  );
  if (inline) {
    return present ? (
      <aside
        {...focusArea}
        ref={observeRow}
        inert={!inlineOpen}
        data-open={inlineOpen}
        role={undefined}
        data-thread-details-card=""
        data-thread-details-panel="inline"
        onContextMenu={onContextMenu}
        className="transition-[margin-inline-end] ease-out starting:me-[calc(-1*var(--resizable-width))] data-[open=false]:me-[calc(-1*var(--resizable-width))] relative flex min-h-0 w-(--resizable-width) shrink-0 flex-col border-s bg-sidebar pt-(--workspace-topbar-height) text-sidebar-foreground outline-none has-[>[data-ascii-wallpaper]]:isolate"
        style={
          {
            transitionDuration: active ? `${durationMs}ms` : "0ms",
            [RESIZABLE_WIDTH_PROPERTY]: `${width}px`,
          } as CSSProperties
        }
      >
        <RightPanelResizeHandle
          handlers={handlers}
          label={gt`Drag to resize sidebar`}
          className="w-2 -translate-x-1/2 [&>span]:left-1/2"
          tabIndex={0}
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={maxWidth}
          aria-valuenow={width}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            event.stopPropagation();
            setWidth(width + (event.key === "ArrowLeft" ? 16 : -16));
          }}
        />
        {content}
      </aside>
    ) : null;
  }

  return (
    <Sheet
      open={drawerOpen}
      onOpenChange={(open, details) => {
        if (
          !open &&
          details.reason === "escape-key" &&
          details.event.target instanceof Element &&
          details.event.target.closest("[aria-roledescription='sortable'][aria-pressed='true']")
        ) {
          details.cancel();
          details.allowPropagation();
          return;
        }
        useRightPanelStore.getState().setThreadPanelOpen(threadRef, "popover", open);
      }}
    >
      <SheetPopup
        transitionDurationMs={active ? durationMs : 0}
        className="max-w-[22rem]"
        side="right"
      >
        <div
          {...focusArea}
          data-thread-details-card=""
          data-thread-details-panel="drawer"
          onContextMenu={onContextMenu}
          className="relative flex min-h-0 flex-1 flex-col bg-sidebar pt-12 text-sidebar-foreground outline-none has-[>[data-ascii-wallpaper]]:isolate"
        >
          <div className="sr-only">
            <SheetTitle>{label}</SheetTitle>
          </div>
          {content}
        </div>
      </SheetPopup>
    </Sheet>
  );
}
