export const kinds = [
  "note",
  "text",
  "markdown",
  "code",
  "link",
  "file",
  "image",
  "video",
  "shape",
  "drawing",
] as const;
export type Kind = (typeof kinds)[number];
export const colors = ["neutral", "yellow", "blue", "green", "purple", "red"] as const;
export const formats: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/ogg": "ogv",
};
export type CardData = {
  kind: Kind;
  text: string;
  color?: (typeof colors)[number] | undefined;
  url?: string | undefined;
  asset?: string | undefined;
  shape?: "rectangle" | "ellipse" | "diamond" | undefined;
  points?: number[][] | undefined;
  size?: number | undefined;
};
export type Card = {
  selected?: boolean;
  id: string;
  type: "card";
  position: { x: number; y: number };
  width: number;
  height: number;
  data: CardData;
};
export type Wire = {
  selected?: boolean;
  id: string;
  source: string;
  target: string;
  label?: string | undefined;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};
export type Content = { title: string; project: string; nodes: Card[]; edges: Wire[] };
export type Board = Content & { id: string; revision: number; updated: number };
export type Summary = Omit<Board, "nodes" | "edges"> & { count: number; sample: Card[] };
export const apiPath = "/whiteboard-data";
// Desktop signs only GET responses and buffers up to 64 MiB. Use the same HTTPS
// service directly for all data, including writes and streaming media.
export const desktopHost = "https://frontend.example.invalid:5733";
export const desktop =
  typeof location !== "undefined" && /^t3code(-dev)?:$/.test(location.protocol);
export const endpoint = (desktop ? desktopHost : "") + apiPath;
export const maxUpload = 256 * 1024 * 1024;
export function content({ title, project, nodes, edges }: Content): Content {
  return {
    title,
    project,
    nodes: nodes.map(({ id, type, data, position, width, height }) => ({
      id,
      type,
      data,
      position,
      width,
      height,
    })),
    edges: edges.map(({ selected: _, ...edge }) => edge),
  };
}
export function webUrl(value: string) {
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password)
      return url;
  } catch {}
  return null;
}
