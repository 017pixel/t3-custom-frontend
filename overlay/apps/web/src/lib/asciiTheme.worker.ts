import { renderTheme } from "./asciiRaster";
import type { AsciiTheme } from "./asciiThemes";

self.onmessage = async (event: MessageEvent<AsciiTheme>) => {
  const masks = await renderTheme(event.data).catch(() => null);
  self.postMessage(masks, {});
};
