import { describe, expect, it } from "vite-plus/test";
import {
  boardTitleFromLabel,
  collectWhiteboardReferences,
  whiteboardDisplayText,
} from "./reference";

const boardId = "6e482767-a342-440e-9e54-bc3445a76169";
const url = `https://frontend.example.invalid:5733/whiteboards?board=${boardId}`;

describe("whiteboard chat references", () => {
  it("collects a chat reference with its model-facing hint", () => {
    const source = `[Whiteboard · BetterNotes](${url}) (Kontext mit whiteboard_read abrufen)`;
    expect(collectWhiteboardReferences(`Look at ${source} next`)).toEqual([
      {
        boardId,
        title: "BetterNotes",
        label: "Whiteboard · BetterNotes",
        url,
        source,
        start: 8,
        end: 8 + source.length,
        linkEnd: 8 + `[Whiteboard · BetterNotes](${url})`.length,
      },
    ]);
    expect(whiteboardDisplayText(`Look at ${source} next`)).toBe(
      `Look at [Whiteboard · BetterNotes](${url}) next`,
    );
  });

  it("collects plain whiteboard links and ignores other links", () => {
    expect(collectWhiteboardReferences(`Open ${url}.`)).toEqual([
      {
        boardId,
        title: "",
        label: "",
        url,
        source: url,
        start: 5,
        end: 5 + url.length,
        linkEnd: 5 + url.length,
      },
    ]);
    expect(collectWhiteboardReferences("https://example.com/whiteboards?board=abc")).toEqual([]);
    expect(whiteboardDisplayText(`Open ${url}.`)).toBe(`Open [${url}](${url}).`);
  });

  it("strips the Whiteboard prefix from link labels", () => {
    expect(boardTitleFromLabel("Whiteboard · BetterNotes")).toBe("BetterNotes");
    expect(boardTitleFromLabel("Whiteboard")).toBe("");
  });
});
