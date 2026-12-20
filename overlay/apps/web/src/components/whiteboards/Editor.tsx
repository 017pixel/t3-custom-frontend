/* oxlint-disable shadcn/no-unknown-classes -- React Flow hooks and scoped rules in whiteboards.css. */
import { useGT } from "gt-react";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useStableCallback } from "../../hooks/useStableCallback";
import { randomUUID } from "../../lib/utils";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBlocker } from "@tanstack/react-router";
import {
  ReactFlow,
  Background,
  MiniMap,
  ConnectionMode,
  MarkerType,
  applyNodeChanges,
  applyEdgeChanges,
  useReactFlow,
  type NodeChange,
  type XYPosition,
} from "@xyflow/react";
import {
  ArrowLeft,
  Check,
  CloudCheck,
  Code2,
  Copy,
  Ellipsis,
  File,
  FileText,
  Hand,
  ImagePlus,
  Link2,
  Maximize,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  Shapes,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
  Search,
  Download,
  MessageSquarePlus,
} from "lucide-react";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { isElectron } from "../../env";
import { requestConfirmDialog } from "../../confirmDialog";
import { Button } from "../ui/button";
import { Picker } from "../Picker";
import { ProjectSelect, type PageProps } from "./ProjectSelect";
import { useBoardPreferences } from "./preferences";
import { CardActions, CardView } from "./CardView";
import { Drawing } from "./Drawing";
import { SnapGuides } from "./SnapGuides";
import { computeSnap, type SnapBox, type SnapGuide } from "./snapping";
import { useBoard } from "./useBoard";
import { boardReference, request } from "./api";
import {
  colors,
  content,
  formats,
  maxUpload,
  webUrl,
  type Board,
  type Card,
  type CardData,
  type Kind,
  type Wire,
} from "./model";

// Only use a local, unpredictable clipboard marker. Never parse arbitrary clipboard JSON as nodes.
const clipboardType = "application/x-t3-whiteboard";
let clipboard: { key: string; nodes: Card[]; edges: Wire[] } | null = null;
const nodeTypes = { card: CardView };
const defaults = { markerEnd: { type: MarkerType.ArrowClosed }, type: "smoothstep" };
const grid: [number, number] = [20, 20];
const duration = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220);
const isInput = (el: EventTarget | null) =>
  el instanceof Element && el.closest("input,textarea,select,[contenteditable=true]");
const newId = () => randomUUID();
function Tool({
  label,
  children,
  run,
  active,
  disabled,
}: {
  label: string;
  children: ReactNode;
  run: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <Button
          aria-label={label}
          variant="ghost"
          size="icon"
          aria-pressed={active}
          disabled={disabled}
          onClick={run}
        >
          {children}
        </Button>
      }
    />
  );
}
function makeCard(data: CardData, center: XYPosition): Card {
  const [width = 260, height = 160] = {
    note: [218, 182],
    shape: [196, 98],
    text: [330, 78],
    code: [380, 230],
    markdown: [330, 240],
    link: [308, 128],
    file: [308, 128],
    image: [340, 240],
    video: [380, 240],
    drawing: [],
  }[data.kind];
  return {
    id: newId(),
    type: "card",
    position: { x: center.x - width / 2, y: center.y - height / 2 },
    width,
    height,
    data,
    selected: true,
  };
}
export function Editor({ initial, go, projects, openFile }: PageProps & { initial: Board }) {
  const gt = useGT();
  const { doc, stateRef, historySize, change, history, flush, status, conflict } =
    useBoard(initial);
  const [prefs] = useBoardPreferences();
  const flow = useReactFlow<Card, Wire>();
  const root = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [mode, tool] = useState<"select" | "hand" | "pen">(() =>
    matchMedia("(pointer:coarse)").matches ? "hand" : "select",
  );
  const [editing, edit] = useState<string | null>(null);
  const [popup, show] = useState<"more" | "link" | "file" | "search" | null>(null);
  const [addressId, address] = useState<string | null>(null);
  const [message, notify] = useState("");
  const [uploading, busy] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [term, search] = useState("");
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const guidesKey = useRef("");
  const dragSnap = useRef<Map<string, XYPosition> | null>(null);
  const selected = doc.nodes.filter((n) => n.selected);
  const current = selected.length === 1 ? selected[0] : undefined;
  const wire = doc.edges.find((e) => e.selected);
  const released = useRef(false);
  useBlocker({
    shouldBlockFn: async () =>
      !released.current &&
      (uploading > 0 || !(await flush())) &&
      !(await requestConfirmDialog(gt`Discard unsaved changes?`, { variant: "destructive" })),
    enableBeforeUnload: () =>
      !released.current && (uploading > 0 || stateRef.current.modified !== stateRef.current.saved),
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Dismiss transient feedback after the timer expires.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);
  function center() {
    const box = root.current!.getBoundingClientRect();
    return flow.screenToFlowPosition({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }
  function update(id: string, patch: Partial<CardData>) {
    change(
      (d) => ({
        ...d,
        nodes: d.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      }),
      "edit" + id,
    );
  }
  const updateCard = useStableCallback(update);
  function setGuides(next: SnapGuide[]) {
    const key = next.length ? JSON.stringify(next) : "";
    if (key === guidesKey.current) return;
    guidesKey.current = key;
    setSnapGuides(next);
  }
  const fitCard = useStableCallback((id: string, height: number) => {
    const node = stateRef.current.doc.nodes.find((candidate) => candidate.id === id);
    if (!node || Math.abs(node.height - height) < 0.75) return;
    change(
      (d) => ({
        ...d,
        nodes: d.nodes.map((candidate) =>
          candidate.id === id ? { ...candidate, height } : candidate,
        ),
      }),
      "fit",
      "auto",
    );
  });
  const actions = {
    editing,
    edit,
    update: updateCard,
    fit: fitCard,
    notify,
    openFile: (value: string) => {
      if (!value || (!value.startsWith("/") && !doc.project)) {
        notify(gt`Enter an absolute path or choose a project`);
        return;
      }
      const path = value.startsWith("/") ? value : doc.project + "/" + value;
      void openFile(path).then(
        (ok) => {
          if (!ok) notify(gt`Could not open file`);
        },
        () => notify(gt`Could not open file`),
      );
    },
  };
  function insert(cards: Card[], edges: Wire[] = []) {
    change((d) => ({
      ...d,
      nodes: [...d.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), ...cards],
      edges: [...d.edges.map((e) => (e.selected ? { ...e, selected: false } : e)), ...edges],
    }));
  }
  function add(kind: Kind, text = "", point?: XYPosition, url?: string) {
    const c = makeCard(
      {
        kind,
        text,
        url,
        color: kind === "note" ? "yellow" : kind === "shape" ? "blue" : "neutral",
      },
      point ?? center(),
    );
    if (!point) {
      for (
        let i = 0;
        i < 8 &&
        stateRef.current.doc.nodes.some(
          (n) =>
            Math.abs(n.position.x - c.position.x) < 15 &&
            Math.abs(n.position.y - c.position.y) < 15,
        );
        i++
      ) {
        c.position.x += 32;
        c.position.y += 32;
      }
    }
    insert([c]);
    tool("select");
    show(null);
    if (!text && !url) edit(c.id);
    if (kind === "link" && url && prefs.previews) {
      void request<{ title: string }>("preview", "POST", { url })
        .then(({ title }) => {
          if (
            title &&
            stateRef.current.doc.nodes.some(
              (n) => n.id === c.id && n.data.url === url && n.data.text === text,
            )
          )
            update(c.id, { text: title });
        })
        .catch(() => {});
    }
  }
  function addText(text: string, point?: XYPosition) {
    if (text.length > 200000) {
      notify(gt`Unsupported file format`);
      return;
    }
    const url = webUrl(text.trim());
    if (url && !text.trim().includes("\n"))
      add("link", url.pathname === "/" ? url.hostname : url.pathname, point, url.href);
    else if (text.startsWith("```"))
      add("code", text.replace(/^`{3}[^\n]*\n?|\n?`{3}$/g, ""), point);
    else add(/(^|\n)(#{1,6} |[-*] |\d+\. )|\*\*/.test(text) ? "markdown" : "note", text, point);
  }
  async function upload(files: File[], point = center()) {
    busy((n) => n + 1);
    try {
      for (const [index, file] of files.entries()) {
        const pos = { x: point.x + (index % 3) * 370, y: point.y + Math.floor(index / 3) * 280 };
        if (!Object.hasOwn(formats, file.type)) {
          if (
            file.size < 200000 &&
            (/\.(md|tsx?|jsx?|py|json|txt|css|html|sql|rs|go|sh)$/i.test(file.name) ||
              file.type.startsWith("text/"))
          )
            add(file.name.endsWith(".md") ? "markdown" : "code", await file.text(), pos);
          else notify(gt`Unsupported file format`);
          continue;
        }
        if (file.size > maxUpload) {
          notify(gt`Maximum 256 MB per file`);
          continue;
        }
        const { asset } = await request<{ asset: string }>("assets", "POST", file);
        const card = makeCard(
          { kind: file.type.startsWith("video") ? "video" : "image", text: file.name, asset },
          pos,
        );
        if (card.data.kind === "image") {
          const image = await createImageBitmap(file).catch(() => null);
          if (image) {
            card.height = Math.max(60, Math.min(600, (card.width * image.height) / image.width));
            image.close();
          }
        }
        insert([card]);
      }
    } catch {
      notify(gt`Upload failed`);
    }
    busy((n) => n - 1);
  }
  function cloneCards(cards: Card[], edges: Wire[], at?: XYPosition) {
    const ids = new Map(cards.map((n) => [n.id, newId()]));
    const dx = at
      ? at.x -
        (Math.min(...cards.map((n) => n.position.x)) +
          Math.max(...cards.map((n) => n.position.x + n.width))) /
          2
      : 32;
    const dy = at
      ? at.y -
        (Math.min(...cards.map((n) => n.position.y)) +
          Math.max(...cards.map((n) => n.position.y + n.height))) /
          2
      : 32;
    insert(
      cards.map(({ width, height, data, position, id }) => ({
        id: ids.get(id)!,
        type: "card",
        selected: true,
        width,
        height,
        data,
        position: { x: position.x + dx, y: position.y + dy },
      })),
      edges
        .filter((e) => ids.has(e.source) && ids.has(e.target))
        .map((e) => ({
          ...e,
          id: newId(),
          source: ids.get(e.source)!,
          target: ids.get(e.target)!,
          selected: false,
        })),
    );
  }
  function duplicate() {
    cloneCards(selected, doc.edges);
  }
  function remove() {
    const ids = new Set(selected.map((n) => n.id));
    change((d) => ({
      ...d,
      nodes: d.nodes.filter((n) => !ids.has(n.id)),
      edges: d.edges.filter((e) => !e.selected && !ids.has(e.source) && !ids.has(e.target)),
    }));
  }
  async function copyBoard() {
    try {
      if (!conflict && !(await flush())) return;
      const copy = await request<Board>("", "POST", {
        ...content(stateRef.current.doc),
        title: doc.title.slice(0, 148) + " · " + gt`Copy`,
      });
      released.current = true;
      go(copy.id);
    } catch {
      notify(gt`Could not save copy`);
    }
  }
  async function deleteBoard() {
    if (
      !(await requestConfirmDialog(gt`Delete this whiteboard?`, { variant: "destructive" })) ||
      !(await flush())
    )
      return;
    try {
      await request(initial.id, "DELETE", undefined, stateRef.current.revision);
      released.current = true;
      go();
    } catch {
      notify(gt`Could not delete. Check the latest revision.`);
    }
  }
  function exportBoard() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(content(doc), null, 2)], { type: "application/json" }),
    );
    a.download = doc.title + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribe to the active editor’s clipboard and keyboard events.
  useEffect(() => {
    function copy(e: ClipboardEvent) {
      if (
        !selected.length ||
        e.defaultPrevented ||
        !e.clipboardData ||
        isInput(e.target) ||
        document.querySelector('[role="dialog"]') ||
        !root.current?.getClientRects().length ||
        window.getSelection()?.toString()
      )
        return;
      const key = newId();
      const ids = new Set(selected.map((n) => n.id));
      clipboard = {
        key,
        nodes: selected,
        edges: doc.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
      };
      e.clipboardData.setData(clipboardType, key);
      e.clipboardData.setData(
        "text/plain",
        selected.map((n) => n.data.url || n.data.text).join("\n\n"),
      );
      e.preventDefault();
      if (e.type === "cut") remove();
    }
    function paste(e: ClipboardEvent) {
      if (
        e.defaultPrevented ||
        document.querySelector('[role="dialog"]') ||
        isInput(e.target) ||
        !e.clipboardData ||
        !root.current?.getClientRects().length
      )
        return;
      if (clipboard && e.clipboardData.getData(clipboardType) === clipboard.key) {
        e.preventDefault();
        cloneCards(clipboard.nodes, clipboard.edges, center());
        return;
      }
      const files = Array.from(e.clipboardData.files),
        text = e.clipboardData.getData("text/plain");
      if (files.length) {
        e.preventDefault();
        void upload(files);
      } else if (text) {
        e.preventDefault();
        addText(text);
      }
    }
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        isInput(e.target) ||
        !root.current?.getClientRects().length ||
        document.querySelector('[role="dialog"]')
      )
        return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") history(e.shiftKey);
      else if (mod && k === "a")
        change(
          (d) => ({ ...d, nodes: d.nodes.map((n) => ({ ...n, selected: true })) }),
          "",
          "view",
        );
      else if (mod && k === "d" && selected.length) duplicate();
      else if (mod && k === "f") show("search");
      else if (mod || e.altKey) return;
      else if (k === "escape") {
        tool("select");
        show(null);
        edit(null);
      } else if (k === "delete" || k === "backspace") {
        if (selected.length || wire) remove();
        else return;
      } else if (k === "enter" && current && !(e.target instanceof HTMLButtonElement))
        edit(current.id);
      else if (k === "n") add("note");
      else if (k === "t") add("text");
      else if (k === "v") tool("select");
      else if (k === "h") tool("hand");
      else if (k === "p") tool("pen");
      else if (k === "0") void flow.fitView({ duration: duration() });
      else return;
      e.preventDefault();
    }
    window.addEventListener("copy", copy);
    window.addEventListener("cut", copy);
    window.addEventListener("paste", paste);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("copy", copy);
      window.removeEventListener("cut", copy);
      window.removeEventListener("paste", paste);
      window.removeEventListener("keydown", key);
    };
  });
  const result = term
    ? doc.nodes.filter((n) =>
        (n.data.text + " " + (n.data.url ?? "")).toLowerCase().includes(term.toLowerCase()),
      )
    : [];
  return (
    <>
      <WorkspacePageHeader electron={isElectron} className="border-b border-border">
        <div className="flex min-w-0 flex-1 items-center gap-2 [-webkit-app-region:no-drag]">
          <Tool label={gt`All whiteboards`} run={() => go()}>
            <ArrowLeft />
          </Tool>
          <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
            {!status && <CloudCheck size={15} aria-label={gt`Saved`} />}
          </span>
          <input
            aria-label={gt`Rename whiteboard`}
            className="min-w-6 max-w-64 [field-sizing:content] truncate rounded px-1 py-1 text-sm font-medium hover:bg-muted focus:bg-muted"
            maxLength={160}
            value={doc.title}
            onFocus={(e) => e.target.select()}
            onChange={(e) => change((d) => ({ ...d, title: e.target.value }), "title")}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={() => {
              if (!doc.title.trim()) change((d) => ({ ...d, title: gt`Untitled` }));
            }}
          />
        </div>
        <div className="flex items-center gap-1 [-webkit-app-region:no-drag]">
          <div className="hidden sm:block">
            <ProjectSelect
              projects={projects}
              value={doc.project}
              onChange={(project) => change((d) => ({ ...d, project }))}
            />
          </div>
          <Tool label={gt`Search`} run={() => show(popup === "search" ? null : "search")}>
            <Search />
          </Tool>
          <Tool label={gt`More actions`} run={() => show(popup === "more" ? null : "more")}>
            <Ellipsis />
          </Tool>
        </div>
      </WorkspacePageHeader>
      <div
        ref={root}
        className="wb-canvas relative min-h-0 flex-1 overflow-hidden"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const pos = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          if (e.dataTransfer.files.length) void upload(Array.from(e.dataTransfer.files), pos);
          else {
            const text =
              e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
            if (text) addText(text, pos);
          }
        }}
      >
        <CardActions.Provider value={actions}>
          <ReactFlow<Card, Wire>
            nodes={doc.nodes}
            edges={doc.edges}
            nodeTypes={nodeTypes}
            defaultEdgeOptions={defaults}
            minZoom={0.05}
            maxZoom={4}
            fitView={initial.nodes.length > 0}
            fitViewOptions={{ maxZoom: 1, padding: 0.22 }}
            onlyRenderVisibleElements={doc.nodes.length > 80}
            connectionMode={ConnectionMode.Loose}
            snapToGrid={prefs.snap}
            snapGrid={grid}
            deleteKeyCode={null}
            nodesDraggable={mode !== "hand"}
            panOnDrag={mode === "hand" ? true : [1, 2]}
            selectionOnDrag={mode === "select"}
            panOnScroll
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            onMoveEnd={(_, v) => setZoom(Math.round(v.zoom * 100))}
            onNodeDragStart={() => {
              dragSnap.current = null;
              setGuides([]);
            }}
            onNodeDragStop={() => {
              dragSnap.current = null;
              setGuides([]);
            }}
            onPaneClick={() => {
              show(null);
              edit(null);
            }}
            onDoubleClick={(e) => {
              if ((e.target as Element).classList.contains("react-flow__pane"))
                add("note", "", flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            onNodesChange={(changes) => {
              const view = changes.every(
                (c) => c.type === "select" || (c.type === "dimensions" && !c.setAttributes),
              );
              let effective = changes;
              const dragging = changes.filter(
                (c): c is Extract<NodeChange<Card>, { type: "position" }> =>
                  c.type === "position" && c.dragging === true && c.position !== undefined,
              );
              if (dragging.length > 0) {
                if (prefs.guides !== false) {
                  const nodes = stateRef.current.doc.nodes;
                  const movingIds = new Set(dragging.map((c) => c.id));
                  const moving: SnapBox[] = [];
                  for (const c of dragging) {
                    const node = nodes.find((candidate) => candidate.id === c.id);
                    if (node && c.position)
                      moving.push({
                        id: node.id,
                        x: c.position.x,
                        y: c.position.y,
                        width: node.width,
                        height: node.height,
                      });
                  }
                  const stationary: SnapBox[] = nodes
                    .filter((node) => !movingIds.has(node.id))
                    .map((node) => ({
                      id: node.id,
                      x: node.position.x,
                      y: node.position.y,
                      width: node.width,
                      height: node.height,
                    }));
                  const result =
                    moving.length > 0 && stationary.length > 0
                      ? computeSnap(
                          moving,
                          stationary,
                          Math.min(48, 10 / Math.max(0.1, flow.getZoom())),
                        )
                      : { dx: 0, dy: 0, guides: [] };
                  if (result.dx !== 0 || result.dy !== 0)
                    effective = changes.map((c) =>
                      c.type === "position" &&
                      c.dragging === true &&
                      c.position &&
                      movingIds.has(c.id)
                        ? {
                            ...c,
                            position: {
                              x: c.position.x + result.dx,
                              y: c.position.y + result.dy,
                            },
                          }
                        : c,
                    );
                  const finalPositions = new Map<string, XYPosition>();
                  for (const c of effective) {
                    if (
                      c.type === "position" &&
                      c.dragging === true &&
                      c.position &&
                      movingIds.has(c.id)
                    )
                      finalPositions.set(c.id, c.position);
                  }
                  dragSnap.current = finalPositions;
                  setGuides(result.guides);
                }
              } else if (
                dragSnap.current &&
                changes.some(
                  (c) =>
                    c.type === "position" &&
                    c.dragging === false &&
                    c.position !== undefined &&
                    dragSnap.current?.has(c.id),
                )
              ) {
                const snapped = dragSnap.current;
                effective = changes.map((c) => {
                  if (c.type === "position" && c.dragging === false && c.position) {
                    const position = snapped.get(c.id);
                    if (position) return { ...c, position };
                  }
                  return c;
                });
                dragSnap.current = null;
              }
              change(
                (d) => ({ ...d, nodes: applyNodeChanges(effective, d.nodes) }),
                "move",
                view ? "view" : "normal",
              );
            }}
            onEdgesChange={(changes) =>
              change(
                (d) => ({ ...d, edges: applyEdgeChanges(changes, d.edges) }),
                "",
                changes.every((c) => c.type === "select") ? "view" : "normal",
              )
            }
            onConnect={(connection) =>
              change((d) => ({ ...d, edges: [...d.edges, { ...connection, id: newId() }] }))
            }
            proOptions={{ hideAttribution: true }}
          >
            {prefs.grid && <Background gap={20} size={1.2} color="var(--wb-dot)" />}
            {prefs.map && (
              <MiniMap
                pannable
                zoomable
                position="bottom-left"
                nodeColor="var(--muted-foreground)"
                maskColor="color-mix(in srgb,var(--background) 65%,transparent)"
              />
            )}
            <SnapGuides guides={snapGuides} />
          </ReactFlow>
        </CardActions.Provider>
        {mode === "pen" && <Drawing onFinish={(card) => insert([card])} />}
        <div className="wb-dock wb-tools">
          <Tool label={gt`Select (V)`} active={mode === "select"} run={() => tool("select")}>
            <MousePointer2 />
          </Tool>
          <Tool label={gt`Pan (H)`} active={mode === "hand"} run={() => tool("hand")}>
            <Hand />
          </Tool>
          <Tool label={gt`Draw (P)`} active={mode === "pen"} run={() => tool("pen")}>
            <Pencil />
          </Tool>
          <i />
          <Tool label={gt`Sticky note (N)`} run={() => add("note")}>
            <StickyNote />
          </Tool>
          <Tool label={gt`Text (T)`} run={() => add("text")}>
            <Type />
          </Tool>
          <Tool label={gt`Shape`} run={() => add("shape")}>
            <Shapes />
          </Tool>
          <Tool label={gt`Image or video`} run={() => picker.current?.click()}>
            <ImagePlus />
          </Tool>
          <Tool
            label={gt`Link`}
            run={() => {
              address(null);
              show("link");
            }}
          >
            <Link2 />
          </Tool>
          <Tool
            label={gt`File path`}
            run={() => {
              address(null);
              show("file");
            }}
          >
            <File />
          </Tool>
          <Tool label={gt`Markdown`} run={() => add("markdown")}>
            <FileText />
          </Tool>
          <Tool label={gt`Code`} run={() => add("code")}>
            <Code2 />
          </Tool>
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            accept={Object.keys(formats).join(",") + ",.md,.txt,.ts,.tsx,.py,.js,.json"}
            onChange={(e) => {
              void upload(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </div>
        <div className="wb-dock wb-zoom">
          <Tool label={gt`Undo`} disabled={!historySize.undo} run={() => history()}>
            <Undo2 />
          </Tool>
          <Tool label={gt`Redo`} disabled={!historySize.redo} run={() => history(true)}>
            <Redo2 />
          </Tool>
          <i />
          <Tool label={gt`Zoom out`} run={() => void flow.zoomOut({ duration: duration() })}>
            <Minus />
          </Tool>
          <button
            className="w-12 text-xs tabular-nums"
            onClick={() => void flow.zoomTo(1, { duration: duration() })}
          >
            {zoom}%
          </button>
          <Tool label={gt`Zoom in`} run={() => void flow.zoomIn({ duration: duration() })}>
            <Plus />
          </Tool>
          <Tool
            label={gt`Fit to view (0)`}
            run={() => void flow.fitView({ duration: duration(), padding: 0.2 })}
          >
            <Maximize />
          </Tool>
        </div>
        {(selected.length > 0 || wire) && !editing && mode === "select" && !popup && (
          <div className="wb-dock wb-selection">
            {selected.length > 0 ? (
              <>
                {colors.map((color) => (
                  <button
                    key={color}
                    data-color={color}
                    aria-label={color}
                    className="wb-swatch"
                    onClick={() =>
                      change((d) => ({
                        ...d,
                        nodes: d.nodes.map((n) =>
                          n.selected ? { ...n, data: { ...n.data, color } } : n,
                        ),
                      }))
                    }
                  >
                    {current?.data.color === color && <Check size={12} />}
                  </button>
                ))}
                {current?.data.kind === "shape" && (
                  <Picker
                    label={gt`Shape`}
                    value={current.data.shape ?? "rectangle"}
                    choices={[
                      ["rectangle", gt`Rectangle`],
                      ["ellipse", gt`Ellipse`],
                      ["diamond", gt`Diamond`],
                    ]}
                    select={(shape) => update(current.id, { shape: shape as CardData["shape"] })}
                    trigger={<Button variant="ghost" size="compact" />}
                  />
                )}
                {current && !["image", "video", "drawing"].includes(current.data.kind) && (
                  <>
                    <Picker
                      label={gt`Font size`}
                      value={String(
                        current.data.size ??
                          (current.data.kind === "text"
                            ? 26
                            : current.data.kind === "code"
                              ? 13
                              : 16),
                      )}
                      choices={[12, 13, 16, 20, 26, 32, 48, 64].map((size) => [
                        String(size),
                        String(size),
                      ])}
                      select={(size) => update(current.id, { size: Number(size) })}
                      trigger={<Button variant="ghost" size="compact" />}
                    />
                    {(current.data.kind === "link" || current.data.kind === "file") && (
                      <Tool
                        label={gt`Change address`}
                        run={() => {
                          address(current.id);
                          show(current.data.kind === "file" ? "file" : "link");
                        }}
                      >
                        <Link2 />
                      </Tool>
                    )}
                    <Tool label={gt`Edit`} run={() => edit(current.id)}>
                      <Pencil />
                    </Tool>
                  </>
                )}
                <Tool label={gt`Duplicate`} run={duplicate}>
                  <Copy />
                </Tool>
              </>
            ) : (
              wire && (
                <input
                  placeholder={gt`Label connection`}
                  maxLength={500}
                  value={wire.label ?? ""}
                  onChange={(e) =>
                    change(
                      (d) => ({
                        ...d,
                        edges: d.edges.map((w) =>
                          w.id === wire.id ? { ...w, label: e.target.value } : w,
                        ),
                      }),
                      "wire",
                    )
                  }
                />
              )
            )}
            <Tool label={gt`Delete selection`} run={remove}>
              <Trash2 />
            </Tool>
          </div>
        )}
        {popup === "more" && (
          <div className="wb-menu">
            <div className="sm:hidden">
              <ProjectSelect
                projects={projects}
                value={doc.project}
                onChange={(project) => change((d) => ({ ...d, project }))}
              />
            </div>
            <button
              onClick={() => {
                void navigator.clipboard
                  .writeText(boardReference({ ...initial, title: doc.title }))
                  .then(
                    () => notify(gt`Chat reference copied`),
                    () => notify(gt`Copy failed`),
                  );
                show(null);
              }}
            >
              <MessageSquarePlus />
              {gt`Copy for chat`}
            </button>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(location.href).then(
                  () => notify(gt`Link copied`),
                  () => notify(gt`Copy failed`),
                );
                show(null);
              }}
            >
              <Link2 />
              {gt`Copy link`}
            </button>
            <button disabled={uploading > 0} onClick={copyBoard}>
              <Copy />
              {gt`Duplicate`}
            </button>
            <button onClick={exportBoard}>
              <Download />
              {gt`Export JSON`}
            </button>
            <button className="text-destructive-foreground" onClick={deleteBoard}>
              <Trash2 />
              {gt`Delete`}
            </button>
          </div>
        )}
        {(popup === "link" || popup === "file") && (
          <form
            key={popup}
            className="wb-menu"
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("url")).trim();
              if (popup === "link" && !webUrl(value)) {
                notify(gt`Enter an HTTP or HTTPS address`);
                return;
              }
              if (addressId && value) {
                update(addressId, { url: value });
                show(null);
                address(null);
                return;
              }
              if (popup === "link") addText(value);
              else if (value && (value.startsWith("/") || doc.project))
                add("file", value.split("/").pop() || value, undefined, value);
              else notify(gt`Enter an absolute path or choose a project`);
            }}
          >
            <input
              name="url"
              defaultValue={addressId ? current?.data.url : ""}
              required
              autoFocus
              placeholder={popup === "file" ? gt`File path` : "https://"}
              onKeyDown={(e) => {
                if (e.key === "Escape") show(null);
              }}
            />
            <Button type="submit">{addressId ? gt`Update` : gt`Insert`}</Button>
          </form>
        )}
        {popup === "search" && (
          <div className="wb-menu wb-search">
            <label>
              <Search />
              <input
                aria-label={gt`Search this board`}
                autoFocus
                type="search"
                placeholder={gt`Search this board`}
                value={term}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") show(null);
                }}
              />
            </label>
            {result.slice(0, 30).map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  void flow.fitView({ nodes: [n], maxZoom: 1.2, duration: duration() });
                  show(null);
                }}
              >
                <span className="truncate">{n.data.text || n.data.url}</span>
              </button>
            ))}
          </div>
        )}
        {(message || uploading > 0 || (status && status !== "saving")) && (
          <div role="status" className="wb-dock wb-status">
            {message || (uploading ? gt`Uploading…` : status)}
            {conflict ? (
              <>
                <Button onClick={copyBoard}>{gt`Save a copy`}</Button>
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (
                      await requestConfirmDialog(gt`Discard local changes?`, {
                        variant: "destructive",
                      })
                    ) {
                      released.current = true;
                      location.reload();
                    }
                  }}
                >{gt`Reload`}</Button>
              </>
            ) : status && status !== "saving" ? (
              <Button onClick={() => void flush()}>{gt`Retry`}</Button>
            ) : (
              <Tool run={() => notify("")} label={gt`Close`}>
                <X />
              </Tool>
            )}
          </div>
        )}
      </div>
    </>
  );
}
