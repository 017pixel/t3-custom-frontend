/* oxlint-disable shadcn/no-unknown-classes -- React Flow hooks and scoped rules in whiteboards.css. */
import { useGT } from "gt-react";
import { createContext, memo, useContext, useLayoutEffect, useRef } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ArrowUpRight, FileText, Globe, Copy } from "lucide-react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { endpoint, webUrl, type Card, type CardData, type Kind } from "./model";
import { observeResize } from "../../lib/observeResize";

export const CardActions = createContext<{
  editing: string | null;
  edit: (id: string | null) => void;
  update: (id: string, patch: Partial<CardData>) => void;
  fit: (id: string, height: number) => void;
  openFile: (path: string) => void;
  notify: (message: string) => void;
} | null>(null);
const markdownComponents: Components = {
  img: ({ alt }) => <span>{alt}</span>,
  a: ({ href, children }) =>
    webUrl(href ?? "") ? (
      <a className="nodrag" href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
};
const ports = [Position.Top, Position.Right, Position.Bottom, Position.Left];
const AUTO_HEIGHT_KINDS: ReadonlySet<Kind> = new Set([
  "note",
  "text",
  "markdown",
  "code",
  "link",
  "file",
  "shape",
]);
const MIN_HEIGHT: Partial<Record<Kind, number>> = {
  note: 120,
  text: 56,
  markdown: 96,
  code: 96,
  link: 110,
  file: 110,
  shape: 72,
};
export const CardView = memo(function CardView({
  id,
  data,
  selected,
  height,
}: Pick<NodeProps<Card>, "id" | "data" | "selected"> & {
  height?: number | undefined;
}) {
  const gt = useGT();
  const { editing, edit, update, fit, openFile, notify } = useContext(CardActions)!;
  const { kind, text, asset, url = "", shape } = data;
  const link = webUrl(url);
  const media = endpoint + "/assets/" + asset;
  const editable = !["image", "video", "drawing"].includes(kind);
  const active = editing === id && editable;
  const size = data.size ?? (kind === "text" ? 26 : kind === "code" ? 13 : 16);
  const autoHeight = AUTO_HEIGHT_KINDS.has(kind);
  const cardRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastAutoHeight = useRef<number | null>(null);
  const current = useRef({ height, fit, kind });
  current.current = { height, fit, kind };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Measure card content to grow or shrink the node to its text.
  useLayoutEffect(() => {
    if (!autoHeight) return;
    let cancelled = false;
    function measure() {
      if (cancelled) return;
      const card = cardRef.current;
      const content = contentRef.current;
      if (!card || !content) return;
      const style = getComputedStyle(card);
      const extra =
        parseFloat(style.paddingTop) +
        parseFloat(style.paddingBottom) +
        parseFloat(style.borderTopWidth) +
        parseFloat(style.borderBottomWidth);
      const minimum = MIN_HEIGHT[current.current.kind] ?? 48;
      const needed = Math.min(20000, Math.max(minimum, Math.ceil(content.scrollHeight + extra)));
      const nodeHeight =
        typeof current.current.height === "number" && current.current.height > 0
          ? current.current.height
          : card.offsetHeight;
      const previousAuto = lastAutoHeight.current;
      if (needed > nodeHeight + 0.75) {
        lastAutoHeight.current = needed;
        current.current.fit(id, needed);
      } else if (
        previousAuto !== null &&
        Math.abs(nodeHeight - previousAuto) < 1.25 &&
        needed < nodeHeight - 0.75
      ) {
        lastAutoHeight.current = needed;
        current.current.fit(id, needed);
      }
    }
    measure();
    const stopObserving = observeResize(contentRef.current!, measure);
    void document.fonts?.ready.then(measure);
    return () => {
      cancelled = true;
      stopObserving();
    };
  }, [autoHeight, id]);
  const body = active ? (
    <textarea
      maxLength={200000}
      className="nodrag nowheel"
      autoFocus
      aria-label={gt`Edit content`}
      value={text}
      placeholder={kind === "link" || kind === "file" ? gt`Caption` : gt`Enter text`}
      onChange={(event) => update(id, { text: event.target.value })}
      onBlur={() => edit(null)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey)))
          event.currentTarget.blur();
      }}
    />
  ) : kind === "drawing" ? (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
      <polyline
        points={data.points?.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : kind === "image" ? (
    <img crossOrigin="anonymous" src={media} alt={text} draggable={false} loading="lazy" />
  ) : kind === "video" ? (
    <video
      crossOrigin="anonymous"
      className="nodrag"
      src={media}
      controls
      playsInline
      preload="metadata"
    />
  ) : kind === "link" || kind === "file" ? (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {link ? <Globe size={15} /> : <FileText size={15} />}
        <span className="min-w-0 flex-1 truncate">{link?.hostname ?? gt`File`}</span>
        {link ? (
          <a
            aria-label={gt`Open link`}
            className="nodrag shrink-0 p-1"
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ArrowUpRight size={17} />
          </a>
        ) : (
          <button
            aria-label={gt`Open file`}
            className="nodrag shrink-0 p-1"
            onClick={() => openFile(url)}
          >
            <ArrowUpRight size={17} />
          </button>
        )}
      </div>
      <strong className="break-words font-medium">{text || url}</strong>
      <span className="break-all text-xs text-muted-foreground">{url}</span>
    </div>
  ) : kind === "markdown" ? (
    <div className="wb-md nowheel">
      <Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {text}
      </Markdown>
    </div>
  ) : kind === "code" ? (
    <>
      <button
        className="nodrag absolute top-2 right-2 rounded bg-popover p-1.5"
        aria-label={gt`Copy code`}
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => notify(gt`Code copied`),
            () => notify(gt`Copy failed`),
          )
        }
      >
        <Copy size={14} />
      </button>
      <pre className="nowheel">{text}</pre>
    </>
  ) : (
    <div className="wb-copy">{text || gt`Double-click to edit`}</div>
  );
  return (
    <>
      <NodeResizer
        isVisible={selected && !active}
        minWidth={kind === "drawing" ? 10 : 90}
        minHeight={kind === "drawing" ? 10 : 48}
        keepAspectRatio={kind === "image" || kind === "drawing"}
      />
      <div
        ref={cardRef}
        className={"wb-card wb-" + kind}
        data-color={data.color ?? "neutral"}
        data-shape={shape}
        style={{ fontSize: size }}
        onDoubleClick={() => editable && edit(id)}
      >
        {autoHeight ? (
          <div ref={contentRef} className="wb-content">
            {body}
          </div>
        ) : (
          body
        )}
      </div>
      {ports.map((position) => (
        <Handle key={position} id={position} type="source" position={position} />
      ))}
    </>
  );
});
