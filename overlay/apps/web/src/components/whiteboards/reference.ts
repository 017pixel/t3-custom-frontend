import { desktop, desktopHost, webUrl } from "./model";

const WHITEBOARD_ID = /^[a-f0-9-]{36}$/;
const REFERENCE_SUFFIX =
  /^[ \t]*\((?:Kontext mit whiteboard_read abrufen|Fetch context with whiteboard_read)\)/;
const MARKDOWN_LINK = /\[([^\]\r\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
const PLAIN_URL = /https?:\/\/[^\s<>]+/g;

export type WhiteboardReference = {
  readonly boardId: string;
  readonly title: string;
  readonly label: string;
  readonly url: string;
  readonly source: string;
  readonly start: number;
  readonly end: number;
  readonly linkEnd: number;
};

export function boardIdFromWhiteboardUrl(value: string): string | null {
  const url = webUrl(value);
  if (!url || url.pathname.replace(/\/+$/, "") !== "/whiteboards") return null;
  const board = url.searchParams.get("board");
  return board && WHITEBOARD_ID.test(board) ? board : null;
}

export function boardTitleFromLabel(label: string) {
  const clean = label.trim();
  if (/^Whiteboard$/i.test(clean)) return "";
  return clean.replace(/^Whiteboard\s*[·:-]\s*/i, "").trim();
}

function cleanPlainUrl(value: string) {
  let end = value.length;
  while (end > 0 && /[.,;:!?)\]]/.test(value[end - 1] ?? "")) end -= 1;
  return value.slice(0, end);
}

export function collectWhiteboardReferences(text: string): WhiteboardReference[] {
  if (!text.includes("/whiteboards") || !text.includes("board=")) return [];
  const references: WhiteboardReference[] = [];
  const covered: Array<[number, number]> = [];
  for (const match of text.matchAll(MARKDOWN_LINK)) {
    const href = match[2] ?? "";
    const boardId = boardIdFromWhiteboardUrl(href);
    if (!boardId) continue;
    const start = match.index ?? 0;
    const linkEnd = start + match[0].length;
    const suffix = REFERENCE_SUFFIX.exec(text.slice(linkEnd));
    const end = linkEnd + (suffix?.[0].length ?? 0);
    const label = (match[1] ?? "").trim();
    references.push({
      boardId,
      title: boardTitleFromLabel(label),
      label,
      url: href,
      source: text.slice(start, end),
      start,
      end,
      linkEnd,
    });
    covered.push([start, end]);
  }
  for (const match of text.matchAll(PLAIN_URL)) {
    const start = match.index ?? 0;
    if (covered.some(([from, to]) => start < to && start + match[0].length > from)) continue;
    const url = cleanPlainUrl(match[0]);
    const boardId = boardIdFromWhiteboardUrl(url);
    if (!boardId) continue;
    const end = start + url.length;
    if (covered.some(([from, to]) => start < to && end > from)) continue;
    references.push({
      boardId,
      title: "",
      label: "",
      url,
      source: url,
      start,
      end,
      linkEnd: end,
    });
    covered.push([start, end]);
  }
  return references.sort((left, right) => left.start - right.start);
}

/** Shows the same compact reference without the model-facing hint after the link. */
export function whiteboardDisplayText(text: string) {
  const references = collectWhiteboardReferences(text);
  if (!references.length) return text;
  let result = "";
  let cursor = 0;
  for (const reference of references) {
    const link = text.slice(reference.start, reference.linkEnd);
    result +=
      text.slice(cursor, reference.start) + (link.startsWith("[") ? link : `[${link}](${link})`);
    cursor = reference.end;
  }
  return result + text.slice(cursor);
}

/** Shows a compact whiteboard label instead of the full Markdown link in one-line previews. */
export function whiteboardReferencesToPlainText(text: string, fallbackLabel: string) {
  const references = collectWhiteboardReferences(text);
  if (!references.length) return text;
  let result = "";
  let cursor = 0;
  for (const reference of references) {
    result +=
      text.slice(cursor, reference.start) + (reference.label || reference.title || fallbackLabel);
    cursor = reference.end;
  }
  return result + text.slice(cursor);
}

export function boardReference(board: { readonly id: string; readonly title: string }) {
  const host = desktop ? desktopHost : location.origin;
  const title = board.title.replace(/[[\]\r\n\\]/g, " ");
  const label = ["Whiteboard", title].filter(Boolean).join(" · ");
  return `[${label}](${host}/whiteboards?board=${board.id}) (Kontext mit whiteboard_read abrufen)`;
}

export function boardChatReference(label: string, href: string) {
  return `[${label}](${href}) (Kontext mit whiteboard_read abrufen)`;
}
