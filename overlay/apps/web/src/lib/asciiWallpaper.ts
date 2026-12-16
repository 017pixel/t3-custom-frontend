import { themes, type AsciiTheme } from "./asciiThemes";
import {
  CELL_WIDTH,
  CELL_HEIGHT,
  createDrawing,
  renderGlyphs,
  renderTheme,
  type Masks,
} from "./asciiRaster";
import * as Schema from "effect/Schema";

import { createStore, get, set, del } from "idb-keyval";
import { useEffect, useState } from "react";
import { randomUUID } from "./utils";
import { readLocalStorageValue, useLocalStorage } from "../hooks/useLocalStorage";

export const MIN_ASCII_WALLPAPER_INTENSITY = 5;
export const MAX_ASCII_WALLPAPER_INTENSITY = 35;
export const MAX_ASCII_WALLPAPER_FILE_BYTES = 25 * 1024 * 1024;
const DEFAULT_INTENSITY = 16;

const PngMask = Schema.String.check(Schema.isPattern(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/));
const AsciiArtwork = Schema.Struct({ image: PngMask, accents: PngMask });
const controls = {
  scope: Schema.Literals(["chat", "sidebars"]),
  intensity: Schema.Int.check(
    Schema.isBetween({
      minimum: MIN_ASCII_WALLPAPER_INTENSITY,
      maximum: MAX_ASCII_WALLPAPER_INTENSITY,
    }),
  ),
};
const LegacySettings = Schema.Struct({ ...controls, artwork: Schema.NullOr(AsciiArtwork) });
export const AsciiWallpaperSettings = Schema.Struct({
  ...controls,
  artwork: Schema.NullOr(Schema.String),
  enabled: Schema.Boolean,
  shape: Schema.optional(Schema.Literals(["wave", "circle", "diamond", "square", "none"])),
  strength: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))),
  speed: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 50, maximum: 200 }))),
  theme: Schema.optional(Schema.Literals(themes)),
});
export type AsciiWallpaperSettings = typeof AsciiWallpaperSettings.Type;

const key = "t3code:ascii-wallpaper:v2";
const legacyKey = "t3code:ascii-wallpaper:v1";
const images = createStore("t3code:ascii-masks", "layers");

function initialSettings(): AsciiWallpaperSettings {
  const fallback: AsciiWallpaperSettings = {
    artwork: null,
    scope: "sidebars",
    intensity: DEFAULT_INTENSITY,
    enabled: false,
  };
  const existing = readLocalStorageValue(key, null, Schema.NullOr(AsciiWallpaperSettings));
  if (existing) return existing;
  const previous = readLocalStorageValue(legacyKey, null, Schema.NullOr(LegacySettings));
  if (!previous) return fallback;
  return {
    scope: previous.scope,
    intensity: previous.intensity,
    artwork: previous.artwork ? "legacy" : null,
    enabled: !!previous.artwork,
  };
}

export function useAsciiWallpaper() {
  const [defaults] = useState(initialSettings);
  const [settings, setSettings] = useLocalStorage(key, defaults, AsciiWallpaperSettings);
  return {
    settings,
    activeArtwork: settings.theme ?? settings.artwork ?? "waves",
    setSettings,
    enabled: settings.enabled,
    setEnabled: (enabled: boolean) => setSettings((current) => ({ ...current, enabled })),
  };
}

export async function removeAsciiArtwork() {
  await del("current", images);
  localStorage.removeItem(legacyKey);
}

export async function loadMasks(id: string | null) {
  const theme = themes.find((name) => name === id);
  if (theme || id === null) return getTheme(theme ?? "waves");
  if (id === "legacy") {
    const old = readLocalStorageValue(legacyKey, null, Schema.NullOr(LegacySettings))?.artwork;
    if (old)
      return {
        image: await (await fetch(old.image)).blob(),
        accents: await (await fetch(old.accents)).blob(),
      };
  }
  return (await get<Masks>("current", images)) ?? getTheme("waves");
}

// A single pair of decoded masks survives route changes and is shared by all
// visible panes. Release the URLs after the last pane has been gone for a while.
let cached: { id: string | null; data: Promise<Masks> } | undefined;
type MaskUrls = typeof AsciiArtwork.Type;
const shared = new Map<Masks, { urls: MaskUrls; users: number; timer?: number }>();
function retain(masks: Masks) {
  let entry = shared.get(masks);
  if (!entry) {
    entry = {
      urls: {
        image: URL.createObjectURL(masks.image),
        accents: URL.createObjectURL(masks.accents),
      },
      users: 0,
    };
    shared.set(masks, entry);
  }
  clearTimeout(entry.timer);
  entry.users++;
  return entry.urls;
}
function release(masks: Masks) {
  const entry = shared.get(masks);
  if (!entry || --entry.users) return;
  entry.timer = window.setTimeout(() => {
    URL.revokeObjectURL(entry.urls.image);
    URL.revokeObjectURL(entry.urls.accents);
    shared.delete(masks);
  }, 3000);
}

export function useMaskUrls(id: string | null) {
  const [urls, setUrls] = useState<MaskUrls | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Acquire the shared masks only for mounted surfaces.
  useEffect(() => {
    let active = true;
    let held: Masks | undefined;
    if (!cached || cached.id !== id) cached = { id, data: loadMasks(id) };
    const request = cached;
    void request.data
      .then((masks) => {
        if (!active) return;
        held = masks;
        setUrls(retain(masks));
      })
      .catch(() => {
        if (cached === request) cached = undefined;
      });
    return () => {
      active = false;
      if (held) release(held);
    };
  }, [id]);
  return urls;
}

async function getTheme(theme: AsciiTheme) {
  // Rasterising 28,672 glyphs synchronously blocks the first chat frame.
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL("./asciiTheme.worker.ts", import.meta.url), { type: "module" });
    const task = worker;
    return await new Promise<Masks>((resolve, reject) => {
      task.onmessage = (event: MessageEvent<Masks | null>) =>
        event.data ? resolve(event.data) : reject(new Error("Cannot render theme"));
      task.onerror = () => reject(new Error("Theme worker unavailable"));
      task.postMessage(theme, []);
    });
  } catch {
    return renderTheme(theme);
  } finally {
    worker?.terminate();
  }
}

const MAX_COLUMNS = 264;
const MAX_ROWS = 160;

function rasterizeAscii(image: HTMLImageElement) {
  const aspect = image.naturalWidth / image.naturalHeight;
  const columns = Math.max(
    1,
    Math.min(MAX_COLUMNS, Math.round((MAX_ROWS * CELL_HEIGHT * aspect) / CELL_WIDTH)),
  );
  const rows = Math.max(
    1,
    Math.min(MAX_ROWS, Math.round((columns * CELL_WIDTH) / (aspect * CELL_HEIGHT))),
  );
  const sample = createDrawing(columns, rows);
  sample.context.imageSmoothingQuality = "high";
  sample.context.drawImage(image, 0, 0, columns, rows);
  const { data } = sample.context.getImageData(0, 0, columns, rows);
  const luminance = new Float32Array(columns * rows);
  let min = 1,
    max = 0;
  for (let i = 0; i < luminance.length; i++) {
    const offset = i * 4;
    if (!data[offset + 3]) continue;
    const value =
      (0.2126 * data[offset]! + 0.7152 * data[offset + 1]! + 0.0722 * data[offset + 2]!) / 255;
    luminance[i] = value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return renderGlyphs(columns, rows, (x, y) => {
    const i = y * columns + x;
    const light = luminance[i]!;
    const contrast = max - min > 0.15 ? (light - min) / (max - min) : light;
    const edge =
      Math.abs(light - (x ? luminance[i - 1]! : light)) +
      Math.abs(light - (y ? luminance[i - columns]! : light));
    return {
      tone: Math.min(1, Math.pow(contrast, 0.85) + edge * 0.6),
      alpha: data[4 * i + 3]! / 255,
    };
  });
}

export async function makeAsciiArtwork(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const masks = await rasterizeAscii(image);
    const id = randomUUID();
    await set("current", masks, images);
    cached = { id, data: Promise.resolve(masks) };
    return id;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function receiveMask(id: string | null, masks?: Masks) {
  if (id && masks) {
    await set("current", masks, images);
    cached = { id, data: Promise.resolve(masks) };
  } else {
    await removeAsciiArtwork();
    cached = undefined;
  }
}
