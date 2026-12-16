import { paintScene, type SceneName } from "./capybaraScenes";
import {
  FRAMES,
  CAPYBARA_ANIMATIONS,
  capybaraImage,
  type CapybaraAction,
  type CapybaraAnimationStep,
  type CapybaraFrame,
} from "./capybaraMotion";

// Source poses have different baselines. All motion is measured in whole source pixels.
const clearance: Partial<Record<CapybaraFrame, number>> = {
  happyA: 1,
  happyB: 6,
  happyC: 3,
  hopA: 3,
  hopB: 8,
  hopC: 3,
};
const images = new Map<CapybaraFrame, HTMLImageElement>();
function sprite(frame: CapybaraFrame, priority: "low" | "auto" = "auto") {
  let image = images.get(frame);
  if (!image || (image.complete && !image.naturalWidth)) {
    image = new Image();
    image.fetchPriority = priority;
    image.src = capybaraImage(FRAMES[frame]);
    images.set(frame, image);
  }
  return image;
}

export function preloadCapybaraFrames() {
  for (const frame of Object.keys(FRAMES) as CapybaraFrame[]) sprite(frame, "low");
}

const colors: Record<string, string> = {
  i: "#fff9e7",
  h: "#8cdce8",
  d: "#428ba7",
  u: "#28556e",
  k: "#482e29",
  b: "#986045",
  t: "#d08c54",
  o: "#f38a20",
  y: "#ffcd54",
  w: "#fff1b1",
  g: "#61864a",
  l: "#b2d15d",
  p: "#eb5777",
  r: "#af395a",
  v: "#8850a6",
  m: "#e4a4ef",
  a: "#434358",
  s: "#939bb7",
  c: "#87efcf",
};
const fruit = [
  "         ggll",
  "       kgglg",
  "       kg",
  "    kkkkkkk",
  "  kkooyyyyokk",
  " koywwyyyyyyok",
  " koywyyyyyyyok",
  "koyyyyyyyyyyook",
  "koyyyyyyyyyyook",
  "kooyyyyyyyyyook",
  " kooyyyyyooook",
  "  koooooooook",
  "   kkkkkkkkk",
];
const heart = [
  " kk   kk ",
  "kppk kppk",
  "kpwpkpppk",
  "kpppppppk",
  " krppprk ",
  "  krprk  ",
  "   krk   ",
  "    k    ",
];
// Crown coordinates on each source pose, before baseline correction.
const crown: Partial<Record<CapybaraFrame, [number, number]>> = {
  happyB: [44, 9],
  hopB: [44, 7],
  happyC: [45, 10],
  hopC: [45, 10],
};
const hat = [
  "      kk",
  "     kppk",
  "     kwpk",
  "    kwwprk",
  "    kppprk",
  "   kppprrwk",
  "   kpprwwwk",
  "  kprwwwpprk",
  "  kwwwpppprk",
  " kwwppppprrrk",
  " kppppprrrrrk",
  "kkkppprrrrkkkk",
  "kcckkkkkkkccdk",
  " kcccccccccak",
  "  kkkkkkkkkk",
];
const pom = [" kkk ", "kwyyk", "kyyok", " koo "];
const startledEye = [" kkkk ", "kiiikk", "kiikkk", "kikkik", "kiiikk", " kkkk "];
const mouth = [
  [" kkk ", "kkkkk"],
  [" kkkk ", "kkkkkk", " krrk ", "  kk  "],
  [" kkkkk ", "kkkkkkk", "kkkkkkk", " krprk ", "  kkk  "],
  ["  kkkk ", " kkkkkk", "kkkkkkk", "kkkkkkk", " krpprk", "  kkkk "],
];
const yawnJaw = [0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 0];
const paw = [" kkkk ", "kttttk", "kbbtbk", " kbbk ", " kbbk ", "  kk  "];
const stride = [-4, -3, -2, -1, 0, 1, 2, 3, 4, 4, 4, 3, 1, -1, -3, -4];
const stepHeight = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 2, 1, 0];

// Build the coverage once in sprite coordinates. Applying it after compositing
// also softens overlapping pixels without changing the solid centre of the actor.
function makeSceneMask() {
  const mask = document.createElement("canvas");
  mask.width = mask.height = 96;
  const context = mask.getContext("2d")!;
  const pixels = context.createImageData(96, 96);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const t = Math.min(1, x / 18, (95 - x) / 18, y / 20);
      pixels.data[4 * (96 * y + x) + 3] = Math.round(255 * t * t * (3 - 2 * t));
    }
  }
  context.putImageData(pixels, 0, 0);
  return mask;
}
let sceneMask: HTMLCanvasElement | undefined;

export function createPixelActor(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  // Leave space for the arc of a jump, props and bouncing particles.
  ctx.setTransform(1, 0, 0, 1, 16, 24);
  let current = 0;
  function box(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = colors[color]!;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function stamp(rows: string[], x: number, y: number) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const color = row[i]!;
        if (color !== " ") box(x + i, y + j, 1, 1, color);
      }
    });
  }
  function paint(step: CapybaraAnimationStep, action: CapybaraAction, index = 0) {
    const id = ++current;
    const image = sprite(step.frame);
    if (!image.complete) {
      image.addEventListener(
        "load",
        () => {
          if (current === id) paint(step, action, index);
        },
        { once: true },
      );
      return;
    }
    if (!image.naturalWidth) return;
    ctx.clearRect(-16, -24, 96, 96);
    body(step, image, action, index);
    if (action !== "idle" && action !== "sleep" && action !== "walk") fadeEdges();
  }
  function fadeEdges() {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage((sceneMask ??= makeSceneMask()), -16, -24);
    ctx.restore();
  }
  function body(
    step: CapybaraAnimationStep,
    image: HTMLImageElement,
    action: CapybaraAction,
    index: number,
  ) {
    const falling = action === "fall";
    const movingFeet = action === "walk" || falling;
    if (action === "sleep") {
      // The flank expands on the inhale. Keep the paws on the same baseline.
      const neck = step.nod;
      for (let x = 6; x < 59; x++) {
        const blend = Math.min(1, Math.max(0, (x - 24) / 18));
        const offset = Math.round(blend * neck - (1 - blend) * step.rise);
        ctx.drawImage(image, x, 0, 1, 37, x, offset, 1, 37);
        ctx.drawImage(image, x, 37, 1, 14, x, 37 + offset, 1, 14 - offset);
      }
      ctx.drawImage(image, 0, 51, 64, 13, 0, 51, 64, 13);
      return;
    }
    const dy = (clearance[step.frame] ?? 0) - step.rise;
    const head = step.nod;
    // Keep feet planted as the neck flexes. Overlap the shoulder by one pixel.
    const bottom = movingFeet ? 48 : 64;
    if (!head) ctx.drawImage(image, 0, 0, 64, bottom, 0, dy, 64, bottom);
    else {
      ctx.drawImage(image, 0, 0, 30, bottom, 0, dy, 30, bottom);
      for (let x = 30; x < 64; x++) {
        const offset = Math.round(head * Math.min(1, (x - 29) / 12));
        ctx.drawImage(image, x, 0, 1, 34, x, dy + offset, 1, 34);
        ctx.drawImage(image, x, 34, 1, 11, x, dy + 34 + offset, 1, 11 - offset);
        ctx.drawImage(image, x, 45, 1, bottom - 45, x, dy + 45, 1, bottom - 45);
      }
    }
    if (movingFeet) {
      // Front/rear legs contact a quarter cycle apart. Draw far feet first.
      for (const [x, width, phase] of [
        [18, 9, 4],
        [38, 7, 12],
        [8, 10, 8],
        [30, 9, 0],
      ] as const) {
        const beat = (index + phase) % 16;
        const delta = falling ? (x < 30 ? -2 : 2) + stride[beat]! : -stride[beat]!;
        const foot = 55 - stepHeight[beat]!;
        for (let y = 47 + dy; y < foot; y++) {
          const t = (y - 47 - dy) / (foot - 47 - dy);
          ctx.drawImage(
            image,
            x,
            47 + Math.floor(t * 8),
            width,
            1,
            x + Math.round(delta * t),
            y,
            width,
            1,
          );
        }
      }
    }
    const i = index;
    if (falling) {
      stamp(startledEye, 42, 19 + head);
      stamp([" kk ", "kkkk", "krrk", " kk "], 51, 29 + head);
      if (i > 0) {
        // Short streaks stream past the ears and the flailing feet.
        for (const [x, phase] of [
          [1, 0],
          [-5, 21],
          [24, 34],
          [53, 10],
          [63, 26],
          [68, 3],
        ] as const) {
          const y = 31 - ((i * 3 + phase) % 46);
          const length = Math.min(13, 4 + Math.floor(i / 3));
          const end = Math.min(y + length, x === 24 ? 15 : x === 53 ? 10 : 42);
          if (end <= y) continue;
          ctx.globalAlpha = 0.4;
          box(x, y, 1, end - y, "h");
          ctx.globalAlpha = 0.85;
          box(x, end - 2, 1, 2, "i");
        }
        ctx.globalAlpha = 1;
      }
    }
    if (action === "idle" && i === 2) {
      // A one-pixel ear twitch, using the tuft from the current resting pose.
      ctx.drawImage(image, 35, 12, 7, 5, 34, 10 + head, 7, 5);
    }
    if (action === "party") {
      const [x, y] = crown[step.frame] ?? [45, 12];
      const edge = Math.min(i, CAPYBARA_ANIMATIONS.party.length - 1 - i);
      const top = y + dy + head - 10 - Math.max(0, 3 - edge) ** 2;
      ctx.globalAlpha = Math.min(1, (edge + 1) / 4);
      stamp(hat, x - 7, top);
      stamp(pom, x - 3 + Math.round(Math.sin(i * 0.8)), top - 3);
      ctx.globalAlpha = 1;
      // The near ear sits in front of the brim.
      ctx.drawImage(image, x - 10, y, 7, 7, x - 10, y + dy + Math.round(head * 0.8), 7, 7);
    }
    if (action === "heart") {
      const y = 8 - i - Math.max(0, i - 12) * 4;
      ctx.globalAlpha = Math.min(1, i / 4, (17 - i) / 4);
      stamp(heart, 39 + Math.round(2 * Math.sin(i / 3)), y);
      ctx.globalAlpha = 1;
      if (i > 4 && i < 15) {
        box(34, y + 6, 2, 2, "w");
        box(53, y + 1, 2, 2, "p");
      }
    }
    if (action === "orange") {
      const bounce = [-15, -13, -10, -6, -2, 3, 7, 11, 14, 10, 8, 7, 8, 10, 12];
      // Toss the fruit off the forehead, then catch it at the muzzle.
      const toss = Math.max(0, i - 22);
      if (toss < 10) {
        const x = 36 + Math.round(Math.sin((toss * Math.PI) / 16) * 25);
        const y =
          toss === 0 ? (bounce[i] ?? 12) - 11 : 1 + Math.round(toss * toss * 0.74 - 4.1 * toss);
        stamp(fruit.slice(0, Math.min(fruit.length, Math.max(0, 32 - y))), x, y);
      } else {
        const bite = toss - 10;
        box(56 + bite, 29 + bite, Math.max(1, 5 - bite), 2, "o");
        box(61 + bite * 2, 29 - bite, 2, 2, "y");
        box(60 + bite, 32 + bite * 2, 1, 1, "y");
      }
    }
    if (action === "butterfly") {
      const t = Math.min(1, i / 18);
      const out = Math.max(0, i - 28);
      const x = Math.round(-23 + 79 * t - out * 6.5);
      const y = Math.round(
        9 + 9 * t - 14 * Math.sin(Math.PI * t) + 3 * Math.sin(3 * t * Math.PI) - out * 2,
      );
      const spread = [4, 3, 1, 2, 4, 5][i % 6]!;
      for (const side of [-1, 1]) {
        const left = side < 0 ? x - spread : x + 1;
        box(left, y - 5, spread, 4, "v");
        box(left, y - 4, spread, 2, "m");
        box(left, y - 1, spread, 2, "p");
        box(x + side, y - 6, 1, 1, "k");
      }
      box(x, y - 4, 1, 6, "k");
    }
    if (action === "yawn") {
      const jaw = yawnJaw[i - 4];
      if (jaw !== undefined) {
        const open = mouth[jaw]!;
        stamp(open, 54 - Math.floor(open[0]!.length / 2), 29 + head);
      }
    }
    if (action === "typing") {
      const phase = Math.min(i, CAPYBARA_ANIMATIONS.typing.length - 1 - i);
      const h = Math.min(17, Math.max(0, (phase - 1) * 5));
      const x = 35 + Math.round(46 * Math.max(0, 1 - phase / 4) ** 2);
      const visibility = Math.min(1, phase / 4);
      ctx.globalAlpha = visibility * visibility * (3 - 2 * visibility);
      // A low keyboard and a tilted lid, opening from the hinge.
      box(x, 51, 40, 4, "k");
      box(x + 1, 52, 38, 2, "s");
      for (let key = 0; key < 5; key++) box(x + 2 + key * 3, 50, 2, 1, "a");
      for (let row = 0; row < h; row++) {
        const left = x + 13 + Math.floor(row / 5);
        box(left, 51 - row, 26, 1, "k");
        if (row && row < h - 1) {
          box(left + 1, 51 - row, 24, 1, "a");
          box(left + 1, 51 - row, 1, 1, "s");
        }
      }
      if (h === 17) {
        stamp(["cc     ", " cc    ", "  cc   ", " cc    ", "cc  ccc"], x + 24, 40);
        for (const offset of [7, 0]) {
          const tap = (i + (offset ? 2 : 0)) % 4 < 2 ? 0 : 3;
          stamp(paw, x + 1 + offset, 40 + tap);
        }
        if (i % 6 < 3) box(x + 35, 52, 2, 1, "c");
      }
      ctx.globalAlpha = 1;
    }
    if (action === "wave" && i > 0 && i < 15) {
      const h = Math.min(10, i * 3, (15 - i) * 3);
      const reach = Math.round(Math.sin(i * 1.12) * 2);
      box(42, 43, 6, 3, "b");
      box(45, 45 - h, 4, h, "b");
      stamp(paw, 44 + reach, 42 - h);
    }
    if (action === "alert") {
      const y = i < 3 ? i * -2 : -6 - Math.max(0, i - 9) ** 2;
      ctx.globalAlpha = Math.min(1, i / 3, (13 - i) / 4);
      box(49, y, 3, 8, "y");
      box(49, y + 10, 3, 3, "y");
      ctx.globalAlpha = 1;
    }
    if (action === "land" || (action === "hop" && i >= 11)) {
      const n = action === "land" ? i : i - 11;
      for (const side of [-1, 1]) {
        box(27 + side * (20 + n * 2), 52 - n, 2, 2, "t");
        box(27 + side * (23 + n), 54 - n * 2, 1, 1, "y");
      }
    }
    if (action === "sneeze" && i >= 5 && i <= 8) {
      for (const d of [-1, 0, 1]) box(59 + (i - 5) * 3, 31 + d * (i - 3), 2, 2, "c");
    }
  }
  return {
    paint,
    scene(name: SceneName, t: number) {
      current++;
      ctx.clearRect(-16, -24, 96, 96);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-16, -24, 96, 79);
      ctx.clip();
      const edge = Math.max(0, Math.min(1, t * 8, (1 - t) * 8));
      const opacity = edge * edge * (3 - 2 * edge);
      ctx.globalAlpha = opacity;
      paintScene(name, t, box, stamp, (frame, nod, rise) => {
        ctx.globalAlpha = 1;
        const source = sprite(frame);
        const image = source.naturalWidth ? source : sprite("calm");
        if (image.naturalWidth) body({ frame, nod, rise, duration: 0 }, image, "scene", 0);
        ctx.globalAlpha = opacity;
      });
      ctx.restore();
      fadeEdges();
    },
    dispose() {
      current++;
    },
  };
}
