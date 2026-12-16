import { fakeTimers } from "../../test/render";
import { expect, it, vi } from "vite-plus/test";
import { watchRipples } from "./asciiRipples";

it("keeps all ten click origins visible and releases the canvas after the last wave", () => {
  const layer = document.createElement("div");
  layer.style.cssText = "position:fixed;inset:0 auto auto 0;width:1000px;height:120px";
  document.body.append(layer);
  using _timers = fakeTimers();
  const stop = watchRipples(layer);
  try {
    layer.dataset.waveShape = "none";
    layer.dispatchEvent(
      new PointerEvent("pointerdown", { clientX: 50, clientY: 60, bubbles: true }),
    );
    vi.advanceTimersByTime(96);
    expect(layer.querySelector("canvas")).toBeNull();
    layer.dataset.waveShape = "wave";
    for (let i = 0; i < 10; i++) {
      layer.dispatchEvent(
        new PointerEvent("pointerdown", { clientX: i * 100 + 50, clientY: 60, bubbles: true }),
      );
    }
    vi.advanceTimersByTime(96);
    const canvas = layer.querySelector("canvas");
    const ctx = canvas?.getContext("2d");
    expect(ctx).toBeTruthy();
    for (let i = 0; i < 10; i++) {
      const pixels = ctx!.getImageData(i * 100 + 5, 10, 90, 100).data;
      expect(pixels.some((value, j) => j % 4 === 3 && value > 0)).toBe(true);
    }
    vi.advanceTimersByTime(800);
    layer.dispatchEvent(
      new PointerEvent("pointerdown", { clientX: 500, clientY: 60, bubbles: true }),
    );
    vi.advanceTimersByTime(800);
    expect(layer.querySelector("canvas")).toBe(canvas);
    vi.advanceTimersByTime(800);
    expect(layer.querySelector("canvas")).toBeNull();
  } finally {
    stop?.();
    layer.remove();
  }
});
