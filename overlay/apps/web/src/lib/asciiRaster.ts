import { sampleTheme, type AsciiTheme } from "./asciiThemes";
export type Masks = { image: Blob; accents: Blob };
const GLYPHS = " .,:;~-+=!|i1tfX#%MW@";
export const CELL_WIDTH = 8;
export const CELL_HEIGHT = 12;
export function createDrawing(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  return { canvas, context };
}

export function renderTheme(theme: AsciiTheme) {
  return renderGlyphs(256, 112, (x, y) => sampleTheme(theme, x / 256, y / 112));
}

export async function renderGlyphs(
  columns: number,
  rows: number,
  sample: (x: number, y: number) => { tone: number; alpha: number },
): Promise<Masks> {
  const ink = createDrawing(columns * CELL_WIDTH, rows * CELL_HEIGHT);
  const accents = createDrawing(ink.canvas.width, ink.canvas.height);
  for (const { context } of [ink, accents]) {
    context.font = "12px monospace";
    context.textBaseline = "top";
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const { tone, alpha } = sample(x, y);
      if (alpha === 0) continue;
      const glyph = Math.max(1, Math.round(tone * (GLYPHS.length - 1)));
      ink.context.globalAlpha = alpha * (0.48 + 0.52 * tone);
      ink.context.fillText(GLYPHS[glyph]!, x * CELL_WIDTH, y * CELL_HEIGHT);
      if ((x * 29 + y * 17 + x * y * 13) % 19 < 5 + 3 * Math.sin(x * 0.15 + y * 0.26)) {
        accents.context.globalAlpha = alpha;
        accents.context.fillText(GLYPHS[glyph]!, x * CELL_WIDTH, y * CELL_HEIGHT);
      }
    }
  }
  const [image, highlights] = await Promise.all([
    ink.canvas.convertToBlob(),
    accents.canvas.convertToBlob(),
  ]);
  return { image, accents: highlights };
}
