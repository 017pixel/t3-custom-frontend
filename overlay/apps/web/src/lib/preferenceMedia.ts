import { get, del, set } from "idb-keyval";
import { uploadStore, type Upload, acceptedMedia } from "../components/atelier/collection";
import { loadMasks, receiveMask } from "./asciiWallpaper";

// Keep media binary on the wire. The header only describes the two local blobs.
export async function packMedia(key: string, id: string) {
  const item = key === "mask" ? await loadMasks(id) : await get<Upload>(key, uploadStore);
  if (!item) throw new Error("Missing local media");
  const { image } = item;
  const poster = "accents" in item ? item.accents : item.poster;
  const header = JSON.stringify({
    name: "name" in item ? item.name : "",
    kind: "kind" in item ? item.kind : "mask",
    size: image.size,
    type: image.type,
    poster: poster.type,
  });
  return new Blob([header, "\n", image, poster]);
}
export async function receiveMedia(key: string, id: string | null, blob?: Blob) {
  if (!blob || !id) {
    if (key === "mask") await receiveMask(null);
    else await del(key, uploadStore);
    return;
  }
  const bytes = new Uint8Array(await blob.slice(0, 8192).arrayBuffer());
  const end = bytes.indexOf(10);
  if (end < 0) throw new Error("Invalid media");
  const meta = JSON.parse(new TextDecoder().decode(bytes.slice(0, end)));
  if (
    !Number.isSafeInteger(meta.size) ||
    meta.size <= 0 ||
    meta.size + end + 1 >= blob.size ||
    !acceptedMedia.split(",").includes(meta.type) ||
    !["image/png", "image/webp"].includes(meta.poster)
  )
    throw new Error("Invalid media format");
  const image = blob.slice(end + 1, end + 1 + meta.size, meta.type);
  const poster = blob.slice(end + 1 + meta.size, undefined, meta.poster);
  if (key === "mask") {
    if (meta.type !== "image/png" || meta.poster !== "image/png") throw new Error("Invalid mask");
    await receiveMask(id, { image, accents: poster });
  } else {
    if (
      !["object", "photo", "video", "animated"].includes(meta.kind) ||
      typeof meta.name !== "string"
    )
      throw new Error("Invalid upload");
    await set(
      key,
      { id: key, name: meta.name, kind: meta.kind, image, poster } satisfies Upload,
      uploadStore,
    );
  }
}
