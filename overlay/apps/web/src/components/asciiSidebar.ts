import { observeResize } from "../lib/observeResize";
// Merge occupied rows before feathering. One mask avoids seams between adjacent
// rows and keeps the foreground text outside the filtered layer.
const occupied = [
  ':scope > [data-slot="sidebar-footer"]',
  ':scope > div:has(> [data-slot="sidebar-group"], > .sidebar-stage-backdrop)',
  '[data-slot="sidebar-content"] > [data-slot="sidebar-group"] > :not(ul)',
  '[data-slot="sidebar-content"] > [data-slot="sidebar-group"] > ul > li',
  "[data-thread-details-unit]",
].join(",");

export function watchSidebarBlur(layer: HTMLElement) {
  const panel = layer.parentElement;
  if (!panel) return;
  const mask = document.createElement("canvas");
  const ctx = mask.getContext("2d");
  if (!ctx) return;
  const scale = 4;
  const feather = 32 / scale;
  let frame = 0;
  let previous = "";
  const paint = () => {
    frame = 0;
    const box = layer.getBoundingClientRect();
    const w = Math.ceil(box.width / scale),
      h = Math.ceil(box.height / scale);
    if (!w || !h) return;
    const ranges: number[][] = [];
    for (const row of panel.querySelectorAll(occupied)) {
      const rect = row.getBoundingClientRect();
      if (!rect.height || rect.bottom <= box.top || rect.top >= box.bottom) continue;
      const start = Math.round((rect.top - box.top) / scale);
      const end = Math.round((rect.bottom - box.top) / scale);
      const last = ranges.at(-1);
      if (last && last[1]! >= start) last[1] = Math.max(last[1]!, end);
      else ranges.push([start, end]);
    }
    const key = [w, h, ...ranges].join(":");
    if (previous === key) return;
    previous = key;
    mask.width = w;
    mask.height = h;
    const pixels = ctx.createImageData(w, h);
    const leftPanel = !panel.hasAttribute("data-thread-details-panel");
    const smooth = (d: number) => {
      const t = Math.max(0, Math.min(1, d / feather));
      return t * t * (3 - 2 * t);
    };
    for (let y = 0; y < h; y++) {
      let alpha = 0;
      for (const range of ranges) {
        const distance = Math.max(range[0]! - y, y - range[1]!, 0);
        alpha = Math.max(alpha, 1 - smooth(distance));
      }
      for (let x = 0; x < w; x++) {
        const edge = leftPanel ? w - 1 - x : x;
        pixels.data[4 * (y * w + x) + 3] = 255 * alpha * smooth(edge);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    layer.style.setProperty("--ascii-focus", `url("${mask.toDataURL()}")`);
  };
  const schedule = () => {
    frame ||= requestAnimationFrame(paint);
  };
  let stopResize: (() => void) | undefined;
  const observe = () => {
    stopResize?.();
    stopResize = observeResize([panel, ...panel.querySelectorAll(occupied)], schedule);
    schedule();
  };
  const changes = new MutationObserver((records) => {
    // Streaming text, badges and timestamps do not change the observed rows.
    // ResizeObserver covers size changes inside already mounted rows.
    if (
      records.some(
        (record) =>
          !layer.contains(record.target) &&
          [...record.addedNodes, ...record.removedNodes].some(
            (node) =>
              node instanceof Element &&
              (node.matches(
                "li,ul,[data-thread-details-unit],[data-slot=sidebar-group],[data-slot=sidebar-footer]",
              ) ||
                node.querySelector("li,[data-thread-details-unit],[data-slot=sidebar-group]")),
          ),
      )
    )
      observe();
  });
  changes.observe(panel, { subtree: true, childList: true });
  panel.addEventListener("scroll", schedule, true);
  observe();
  return () => {
    changes.disconnect();
    stopResize?.();
    panel.removeEventListener("scroll", schedule, true);
    cancelAnimationFrame(frame);
  };
}
