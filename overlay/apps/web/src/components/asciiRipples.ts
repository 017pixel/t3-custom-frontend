const radius = 288;
const duration = 1550;

// Precompute a gently distorted wavefront on the ASCII grid. The two angular
// harmonics travel at different speeds, so the crests change shape as they move.
function waveGrid() {
  const cells = [];
  for (let y = -radius; y <= radius; y += 12) {
    for (let x = -radius; x <= radius; x += 8) {
      const d = Math.hypot(x, y * 1.18);
      if (Math.abs(x) >= radius || Math.abs(y) >= radius) continue;
      const a = Math.atan2(y, x);
      const k = Math.min(d / 105, 1);
      const phase = a * 5 + d / 57;
      cells.push({
        x,
        y,
        d,
        circle: Math.hypot(x, y),
        diamond: Math.abs(x) + Math.abs(y),
        square: Math.max(Math.abs(x), Math.abs(y)),

        u: k * (20 * Math.sin(phase) + 10 * Math.cos(9 * a)),
        v: k * (20 * Math.cos(phase) - 10 * Math.sin(9 * a)),
      });
    }
  }
  return cells;
}
let grid: ReturnType<typeof waveGrid> | undefined;

export function watchRipples(layer: HTMLDivElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const preview = layer.dataset.asciiWallpaper === "preview";
  const waves: {
    x: number;
    y: number;
    start: number;
    lifetime: number;
    shape: string;
    strength: number;
  }[] = [];
  let frame = 0;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    waves.length = 0;
    canvas.remove();
    canvas.width = canvas.height = 0;
  }
  function draw(now: number) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const wave = waves[i]!;
      if (now - wave.start >= wave.lifetime) waves.splice(i, 1);
    }
    if (!ctx || !waves.length || document.hidden || reduced.matches) {
      clear();
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    grid ??= waveGrid();
    for (const wave of waves) {
      const t = Math.max(0, (now - wave.start) / wave.lifetime);
      const travel = 395 * (1 - (1 - t) ** 1.35);
      const sin = Math.sin(t * 5),
        cos = Math.cos(t * 5);
      const fade = (1 - t * t) * Math.min(1, t * 18);
      for (const cell of grid) {
        const x = wave.x + cell.x,
          y = wave.y + cell.y;
        if (x < -6 || y < -9 || x > canvas.width + 6 || y > canvas.height + 9) continue;
        const distance =
          wave.shape === "circle"
            ? cell.circle
            : wave.shape === "diamond"
              ? cell.diamond
              : wave.shape === "square"
                ? cell.square
                : cell.d + cell.u * cos + cell.v * sin;
        const behind = travel - distance;
        if (behind < -19 || behind > 126) continue;
        const envelope = Math.max(0, 1 - Math.abs(behind) / 126);
        const crest = (0.5 + 0.5 * Math.cos(behind * 0.137)) ** 2;
        const strength = envelope * crest;
        if (strength < 0.04) continue;
        ctx.globalAlpha = Math.min(
          1,
          strength *
            fade *
            Math.max(0, Math.min(1, (radius - (wave.shape === "wave" ? cell.d : distance)) / 50)) *
            wave.strength,
        );
        ctx.fillText(".:~+=xX#"[Math.round(strength * 7)]!, x - 3, y + 4 - 5 * strength);
      }
    }
    frame = requestAnimationFrame(draw);
  }
  function pulse(event: PointerEvent) {
    if (
      !ctx ||
      reduced.matches ||
      document.hidden ||
      layer.dataset.waveShape === "none" ||
      event.button !== 0 ||
      !(event.target instanceof Element)
    )
      return;
    if (
      preview
        ? !layer.parentElement?.contains(event.target)
        : event.target.closest("[role=dialog],[role=menu],input,textarea,[contenteditable=true]")
    )
      return;
    const box = layer.getBoundingClientRect();
    const x = event.clientX - box.left,
      y = event.clientY - box.top;
    if (
      !box.width ||
      !box.height ||
      x < -radius ||
      y < -radius ||
      x > box.width + radius ||
      y > box.height + radius
    )
      return;
    const strength = Number(layer.dataset.waveStrength ?? 60) / 60;
    if (!strength) return;
    if (!frame) {
      canvas.width = Math.ceil(box.width);
      canvas.height = Math.ceil(box.height);
      ctx.font = "12px monospace";
      ctx.fillStyle = getComputedStyle(layer).color;
      layer.prepend(canvas);
      frame = requestAnimationFrame(draw);
    }
    waves.push({
      x,
      y,
      start: performance.now(),
      strength,
      shape: layer.dataset.waveShape ?? "wave",
      lifetime: (duration * 100) / Number(layer.dataset.waveSpeed ?? 100),
    });
  }
  document.addEventListener("pointerdown", pulse, { capture: true, passive: true });
  document.addEventListener("visibilitychange", clear);
  return () => {
    clear();
    document.removeEventListener("pointerdown", pulse, true);
    document.removeEventListener("visibilitychange", clear);
  };
}
