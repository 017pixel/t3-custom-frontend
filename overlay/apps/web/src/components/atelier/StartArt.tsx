import { useGT } from "gt-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useStableCallback } from "../../hooks/useStableCallback";
import { observeResize } from "../../lib/observeResize";
import { observeVisibleAnimation } from "../../lib/visibleAnimation";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { type gallery, byId, loadUploads, useAtelier, type Upload } from "./collection";
import { arrange, fit, readFrame, type Frame, type Point, type Positions } from "./layout";
import { AsciiWallpaperLayer } from "../AsciiWallpaper";
import { useAsciiWallpaper } from "../../lib/asciiWallpaper";
import { ArrowUpIcon, PaperclipIcon } from "lucide-react";
import "./startArt.css";

type Artwork = (typeof gallery)[number] | Upload;

function useUploads(ids: string) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the selected local files on demand.
  useEffect(() => {
    if (!ids) return;
    let active = true;
    void loadUploads(ids.split(","))
      .then((items) => {
        if (active) setUploads(items.filter((item) => item !== undefined));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ids]);
  return uploads;
}

export function ArtworkMedia({ item, thumbnail = false }: { item: Artwork; thumbnail?: boolean }) {
  if ("src" in item)
    return (
      <span className="grid size-full place-items-center">
        <img
          src={item.src}
          alt=""
          draggable={false}
          decoding="async"
          loading={thumbnail ? "lazy" : "eager"}
          className={
            item.kind === "photo"
              ? "size-full rounded-xl object-cover"
              : "size-full rounded-md object-contain"
          }
        />
      </span>
    );
  return <UploadedMedia item={item} thumbnail={thumbnail} />;
}

function UploadedMedia({ item, thumbnail }: { item: Upload; thumbnail: boolean }) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [visible, setVisible] = useState(false);
  const observe = (node: HTMLSpanElement | null) => {
    if (!node || thumbnail || reduced || !(item.kind === "video" || item.kind === "animated"))
      return;
    let inView = false;
    const update = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = !!entry?.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  };
  const play = visible && !reduced && !thumbnail;
  const assign = (node: HTMLImageElement | HTMLVideoElement | null) => {
    if (!node) return;
    const url = URL.createObjectURL(play ? item.image : item.poster);
    node.src = url;
    return () => URL.revokeObjectURL(url);
  };
  return (
    <span ref={observe} className="grid size-full place-items-center">
      {item.kind === "video" && play ? (
        <video
          ref={assign}
          muted
          autoPlay
          loop
          playsInline
          disablePictureInPicture
          className="size-full rounded-xl object-contain"
        />
      ) : (
        <img
          ref={assign}
          decoding="async"
          alt=""
          draggable={false}
          loading={thumbnail ? "lazy" : "eager"}
          className={
            item.kind === "photo"
              ? "max-h-full max-w-full rounded-xl"
              : "size-full rounded-md object-contain"
          }
        />
      )}
    </span>
  );
}

function surprise(button: HTMLButtonElement, index: number) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = button.querySelector("[data-atelier-drift] > span")!;
  for (const a of target.getAnimations()) a.cancel();
  const spins = ["rotate(-17deg) scale(1.16)", "translateY(-18%) rotate(12deg)", "rotateY(180deg)"];
  target.animate(
    [
      { transform: "none" },
      { transform: spins[index % 3]!, offset: 0.36 },
      { transform: "rotate(4deg) scale(.96)", offset: 0.75 },
      { transform: "none" },
    ],
    { duration: 570, easing: "ease-in-out" },
  );
  for (const el of button.querySelectorAll("i")) el.remove();
  for (let n = 0; n < 8; n++) {
    const spark = document.createElement("i");
    spark.textContent = ["+", "*", "/", "<>"][(n + index) % 4]!;
    const angle = (n * Math.PI) / 4;
    button.append(spark);
    const distance = button.clientWidth * (0.72 + (n % 2) * 0.22);
    const move = `translate(${distance * Math.cos(angle)}px,${distance * Math.sin(angle)}px)`;
    const animation = spark.animate(
      [
        { opacity: 0, transform: "scale(.4)" },
        { opacity: 1, offset: 0.35 },
        { opacity: 0, transform: move + " rotate(36deg)" },
      ],
      { duration: 640, easing: "cubic-bezier(.15,.7,.25,1)" },
    );
    animation.onfinish = () => spark.remove();
  }
}

type Editor = (id: string, point: Point) => void;

function drag(
  event: React.PointerEvent<HTMLButtonElement>,
  place: Point & { id: string; size: number },
  frame: Frame,
  save: Editor,
) {
  if (!event.isPrimary || event.button !== 0) return;
  const target = event.currentTarget;
  const tile = target.parentElement!;
  const bounds = tile.parentElement!.getBoundingClientRect();
  const startX = event.clientX,
    startY = event.clientY;
  target.setPointerCapture(event.pointerId);
  target.focus({ preventScroll: true });
  let next: Point | undefined;
  function paint(p: Point) {
    tile.style.left = p.x * 100 + "%";
    tile.style.top = p.y * 100 + "%";
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== event.pointerId) return;
    next = fit(frame, place.size, {
      x: place.x + (e.clientX - startX) / bounds.width,
      y: place.y + (e.clientY - startY) / bounds.height,
    });
    paint(next);
  }
  function end(e: PointerEvent) {
    if (e.pointerId !== event.pointerId) return;
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", end);
    target.removeEventListener("lostpointercapture", end);
    if (e.type === "pointerup" && next) save(place.id, next);
    else paint(place);
  }
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", end);
  target.addEventListener("lostpointercapture", end);
}

function Scene({
  selected,
  positions,
  frame,
  save,
}: {
  selected: readonly string[];
  positions: Positions;
  frame: Frame;
  save?: Editor;
}) {
  const gt = useGT();
  const places = arrange(frame, selected, positions);
  const uploads = useUploads(selected.filter((id) => id.startsWith("user-")).join(","));
  return places.map((place, index) => {
    const { id, x, y, size, angle } = place;
    const item = byId.get(id) ?? uploads.find((entry) => entry.id === id);
    if (!item) return null;
    const photo = item.kind === "photo";
    return (
      <div
        key={id}
        data-atelier-place=""
        className="absolute"
        style={
          {
            left: x * 100 + "%",
            top: y * 100 + "%",
            width: (((photo ? 0.88 : 1) * size) / frame.width) * 100 + "%",
            height: (((photo ? 1.08 : 1) * size) / frame.height) * 100 + "%",
            "--tilt": angle + "deg",
            "--stagger": Math.min(index, 9) * 29 + "ms",
            "--period": 6 + (index % 4) + "s",
            "--phase": -index * 1.35 + "s",
          } as CSSProperties
        }
      >
        <button
          type="button"
          className="pointer-events-auto block size-full cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={save ? gt`Move ${{ name: item.name }}` : gt`Animate ${{ name: item.name }}`}
          onPointerDown={save ? (event) => drag(event, place, frame, save) : undefined}
          onKeyDown={
            save
              ? (event) => {
                  const step = event.shiftKey ? 0.05 : 0.012;
                  const dx =
                    event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                  const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                  if (!dx && !dy) return;
                  event.preventDefault();
                  event.stopPropagation();
                  let next = fit(frame, size, { x: x + dx, y: y + dy });
                  if (dy && Math.abs(next.y - y) < 0.00001)
                    next = fit(frame, size, {
                      x,
                      y: dy > 0 ? 1 - frame.bottom / frame.height : frame.top / frame.height,
                    });
                  save(id, next);
                }
              : undefined
          }
          onClick={save ? undefined : (event) => surprise(event.currentTarget, index)}
        >
          <span className="pointer-events-none block size-full">
            <span data-atelier-drift="" className="block size-full">
              <ArtworkMedia item={item} />
            </span>
          </span>
        </button>
      </div>
    );
  });
}

function Arrangement({
  onExit,
  selected,
  positions,
  open,
}: {
  selected: readonly string[];
  positions: Positions;
  open: boolean;
  onExit: () => void;
}) {
  const [frame, setFrame] = useState<Frame | null>(null);
  const refresh = useStableCallback((node: HTMLElement, composer: HTMLElement) => {
    if (open) setFrame(readFrame(node, composer));
  });
  const measure = useStableCallback((node: HTMLDivElement | null) => {
    if (!node || !open) return;
    const composer = node
      .closest("[data-chat-column]")
      ?.querySelector<HTMLElement>("[data-chat-composer-stack]");
    if (!composer) return;
    const stop = observeVisibleAnimation(node);
    const header = composer.querySelector("h1");
    const resize = observeResize(header ? [node, composer, header] : [node, composer], () =>
      refresh(node, composer),
    );
    return () => {
      stop?.();
      resize();
    };
  });
  return (
    <div
      ref={measure}
      data-atelier-stage=""
      className="pointer-events-none absolute inset-0 z-10 overflow-clip select-none"
      inert={!open}
      data-open={open}
      onTransitionEnd={(event) => {
        if (!open && event.target === event.currentTarget && event.propertyName === "opacity")
          onExit();
      }}
    >
      {frame ? <Scene frame={frame} selected={selected} positions={positions} /> : null}
    </div>
  );
}

export function AtelierPreview() {
  const gt = useGT();
  const [settings, update] = useAtelier();
  const { enabled, settings: ascii, activeArtwork } = useAsciiWallpaper();
  const [frame, setFrame] = useState<Frame | null>(null);
  const measure = useStableCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const stage = document.querySelector<HTMLElement>("[data-atelier-frame]");
    const column = document.querySelector<HTMLElement>("[data-chat-column]");
    const composer = column?.querySelector<HTMLElement>("[data-chat-composer-stack]");
    const source = stage ?? column ?? document.documentElement;
    const stop = observeVisibleAnimation(node);
    const resize = observeResize(composer ? [source, composer] : source, () => {
      const measured = readFrame(source, composer);
      setFrame(
        measured.width > 0 && measured.height > 0 ? measured : readFrame(document.documentElement),
      );
    });
    return () => {
      resize();
      stop?.();
    };
  });
  return (
    <div ref={measure} className="grid min-w-0 place-items-center">
      {frame ? (
        <div
          data-atelier-editor=""
          className="relative isolate w-full overflow-clip rounded-xl border border-border bg-background select-none"
          style={{
            aspectRatio: frame.width / frame.height,
            maxWidth: (frame.width / frame.height) * 400,
            containerType: "inline-size",
          }}
        >
          {enabled ? (
            <AsciiWallpaperLayer artwork={activeArtwork} settings={ascii} preview />
          ) : null}
          <div
            aria-hidden
            data-atelier-sample=""
            className="pointer-events-none absolute flex flex-col items-center justify-center text-center text-foreground"
            style={{
              inset: `${((frame.top + 14) / frame.height) * 100}% ${(frame.side / frame.width) * 100}% ${((frame.bottom + 18) / frame.height) * 100}%`,
              fontSize: Math.min(3.2, (15 / frame.width) * 100) + "cqw",
            }}
          >
            <span className="tracking-tight">{gt`What should we build?`}</span>
            <div className="flex w-full flex-col justify-between border border-border bg-muted/80 text-start text-muted-foreground">
              {gt`Ask anything. @ files, $ skills, / commands`}
              <div className="flex items-center justify-between">
                <PaperclipIcon size="1.1em" />
                <ArrowUpIcon
                  className="rounded-full bg-primary text-primary-foreground"
                  size="2em"
                />
              </div>
            </div>
          </div>
          <Scene
            selected={settings.selected}
            positions={settings.positions ?? {}}
            frame={frame}
            save={(id, point) =>
              update((current) => ({
                ...current,
                positions: { ...current.positions, [id]: point },
              }))
            }
          />
        </div>
      ) : null}
    </div>
  );
}

export function StartArt({ open, threadKey }: { open: boolean; threadKey: string }) {
  const [{ enabled, selected, positions }] = useAtelier();
  const [last, setLast] = useState<string | null>(null);
  const active = enabled && open && selected.length > 0;
  if (active && last !== threadKey) setLast(threadKey);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Safety cleanup when a hidden tab or interrupted entry suppresses transitionend.
  useEffect(() => {
    if (active || last === null) return;
    const timeout = setTimeout(() => setLast(null), 2000);
    return () => clearTimeout(timeout);
  }, [active, last]);
  return last === null ? null : (
    <Arrangement
      key={last}
      onExit={() => setLast(null)}
      open={active}
      selected={selected}
      positions={positions ?? {}}
    />
  );
}
