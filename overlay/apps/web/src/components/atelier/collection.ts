import { randomUUID } from "../../lib/utils";
import * as Schema from "effect/Schema";
import { createStore, del, getMany, set, values } from "idb-keyval";
import { readLocalStorageValue, useLocalStorage } from "../../hooks/useLocalStorage";

const titles = [
  "Source",
  "Retro",
  "Save",
  "Pointer",
  "Mixtape",
  "Silicon",
  "Blocks",
  "Type",
  "Stereo",
  "Pocket",
  "Analog",
  "Link",
  "Papaver",
  "Monstera",
  "Sky Island",
  "Amethyst",
  "Undo",
  "Air Mail",
  "Ultramarine",
  "Knot",
  "Cactus",
  "Limone",
  "Origami",
  "Lux",
  "Atlantic",
  "Aurora",
  "Dew",
  "Alpenglow",
  "Studio",
  "Wafer",
  "Home Office",
  "Circuit",
  "Collage",
  "Bauhaus",
  "Fluid",
  "Chrome",
  "Alpine",
  "Fog",
  "Corona",
  "Prism",
  "Bloom",
  "Radar",
  "Shell",
  "Audio",
  "Vortex",
  "Atom",
  "Orbit",
  "Layers",
  "Iris",
  "Eclipse",
  "Switch",
  "Rack",
  "Disk",
  "Scope",
  "Mouse",
  "Synth",
  "Markup",
  "Doodle",
  "Print",
  "Folder",
  "Spectrum",
  "Launch",
  "Pigment",
  "Magnolia",
  "Bubble",
  "Bonsai",
  "Citrus",
  "Superstar",
  "Clay",
  "Mesa",
  "Filament",
  "Matcha",
  "Dice",
  "Maple",
  "Lava",
  "Lagoon",
  "Luna",
  "Pleats",
  "Valve",
  "Patch",
  "Cluster",
  "Mix",
  "Cascade",
  "Tulip",
  "Cabin",
  "Amber",
  "Helix",
  "Sketch",
  "Summit",
  "Silk",
  "Vinyl",
  "Tide",
  "Tempo",
  "Rings",
  "Editor",
  "Frost",
  "Signal",
  "Solar",
  "Graph",
  "Tunnel",
];

// Keep the first collection’s persisted IDs stable.
export const gallery = titles.map((name, index) => {
  const part = index % 50;
  const kind = part < 24 ? "object" : part < 40 ? "photo" : "motion";
  return {
    id: String(index),
    name,
    kind,
    src: `/atelier/${index}.${kind === "motion" ? "svg" : "webp"}`,
  };
});

export const byId = new Map(gallery.map((item) => [item.id, item]));

export const initialSelection = ["30", "3", "12", "27", "42", "16", "25", "0", "45", "17"];
export const atelierSchema = Schema.Struct({
  enabled: Schema.Boolean,
  selected: Schema.Array(Schema.String),
  positions: Schema.optional(
    Schema.Record(Schema.String, Schema.Struct({ x: Schema.Number, y: Schema.Number })),
  ),
});
// Keep a small decoded working set only during navigation intent. Avoid
// loading unselected artwork, videos or a hundred images on every startup.
let warmImages: HTMLImageElement[] = [];
let expiry: number | undefined;
export function warmStartArt() {
  const state = readLocalStorageValue("t3code:atelier:v1", null, Schema.NullOr(atelierSchema));
  if (!state?.enabled || warmImages.length || document.querySelector("[data-atelier-stage]"))
    return;
  for (const id of state.selected) {
    const item = byId.get(id);
    if (!item || item.kind === "motion") continue;
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    image.src = item.src;
    warmImages.push(image);
    void image.decode().catch(() => {});
    if (warmImages.length === 12) break;
  }
  clearTimeout(expiry);
  expiry = window.setTimeout(() => {
    warmImages = [];
  }, 8000);
}

export function useAtelier() {
  return useLocalStorage(
    "t3code:atelier:v1",
    { enabled: false, selected: initialSelection },
    atelierSchema,
  );
}

export type Upload = {
  id: string;
  name: string;
  image: Blob;
  poster: Blob;
  kind: "video" | "animated" | "object" | "photo";
};

export const uploadStore = createStore("t3code:atelier", "media");
export const listUploads = () => values<Upload>(uploadStore);
export const loadUploads = (ids: string[]) => getMany<Upload>(ids, uploadStore);
export const removeUpload = (id: string) => del(id, uploadStore);
export const acceptedMedia =
  "image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime";
export const maxBytes = 25 * 1024 * 1024;

function thumbnail(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, 512 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx || !width || !height) throw new Error("Invalid media");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Cannot encode image"))),
      "image/webp",
      0.9,
    ),
  );
}

async function videoPoster(file: File) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  try {
    video.muted = true;
    video.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("Cannot decode video"));
      video.src = url;
    });
    return await thumbnail(video, video.videoWidth, video.videoHeight);
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

async function prepare(
  file: File,
  cutout: boolean,
): Promise<Pick<Upload, "kind" | "poster" | "image">> {
  if (!acceptedMedia.split(",").includes(file.type) || file.size > maxBytes)
    throw new Error("Unsupported file");
  if (file.type.startsWith("video/"))
    return { image: file, kind: "video", poster: await videoPoster(file) };
  const bitmap = await createImageBitmap(file);
  try {
    const preview = await thumbnail(bitmap, bitmap.width, bitmap.height);
    if (file.type === "image/gif") return { image: file, kind: "animated", poster: preview };
    if (cutout) {
      const image = await new Promise<Blob>((resolve, reject) => {
        const worker = new Worker(new URL("./cutout.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = (event: MessageEvent<Blob | null>) => {
          worker.terminate();
          if (event.data) resolve(event.data);
          else reject(new Error("No foreground"));
        };
        worker.onerror = () => {
          worker.terminate();
          reject(new Error("Cutout failed"));
        };
        worker.postMessage(preview, []);
      });
      return { image, kind: "object", poster: image };
    }
    const alpha = new OffscreenCanvas(1, 1).getContext("2d");
    alpha?.drawImage(bitmap, 0, 0, 1, 1);
    const transparent = (alpha?.getImageData(0, 0, 1, 1).data[3] ?? 255) < 255;
    return { image: preview, poster: preview, kind: transparent ? "object" : "photo" };
  } finally {
    bitmap.close();
  }
}

export async function saveUpload(file: File, cutout: boolean) {
  const upload: Upload = {
    id: `user-${randomUUID()}`,
    name: file.name,
    ...(await prepare(file, cutout)),
  };
  await set(upload.id, upload, uploadStore);
  return upload;
}
