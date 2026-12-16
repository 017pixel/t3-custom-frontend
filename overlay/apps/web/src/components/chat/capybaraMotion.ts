// Frame sequences and day phases adapted from Wrapt (MIT). See public/capybara/LICENSE.txt.
export const FRAMES = {
  calm: "idle",
  blink: "blink",
  happyA: "happy-a",
  happyB: "happy-b",
  happyC: "happy-c",
  lookLeft: "look-left",
  lookRight: "look-right",
  walkA: "walk-a",
  walkB: "walk-b",
  sneezeA: "sneeze-a",
  sneezeB: "sneeze-b",
  sneezeC: "sneeze-c",
  hopA: "hop-a",
  hopB: "hop-b",
  hopC: "hop-c",
  worry: "worry",
  sleep: "sleep",
  yawnA: "yawn-a",
  yawnB: "yawn-b",
} as const;

export type CapybaraFrame = keyof typeof FRAMES;
export interface CapybaraAnimationStep {
  frame: CapybaraFrame;
  duration: number;
  rise: number;
  nod: number;
}

export function cel(frame: CapybaraFrame, duration = 70, rise = 0, nod = 0): CapybaraAnimationStep {
  return { frame, duration, rise, nod };
}

function nod(frame: CapybaraFrame, offsets: number[], duration = 80) {
  return offsets.map((offset) => cel(frame, duration, 0, offset));
}

const jump = [
  cel("blink", 80, 0, 1),
  cel("blink", 70, 0, 3),
  cel("hopA", 50, 1),
  cel("hopA", 50, 5),
  cel("hopB", 50, 8),
  cel("hopB", 50, 10),
  cel("hopB", 85, 11),
  cel("hopC", 50, 10),
  cel("hopC", 50, 8),
  cel("hopC", 50, 5),
  cel("hopA", 50, 1),
];
const land = [
  cel("blink", 55, 0, 2),
  cel("blink", 65, 0, 3),
  cel("calm", 70, 0, 1),
  cel("calm", 85),
];
const cheer = [
  cel("happyA", 85),
  cel("happyA", 60, 2),
  cel("happyB", 75, 4),
  cel("happyB", 90, 5),
  cel("happyC", 75, 3),
  cel("happyC", 70, 1),
  cel("happyA", 160),
];
// One quiet breath. Longer pauses at either end keep the pixel steps subtle.
export const sleepCycle = [
  cel("sleep", 680, 0, 4),
  cel("sleep", 340, 0, 3),
  cel("sleep", 320, 1, 2),
  cel("sleep", 560, 2, 1),
  cel("sleep", 420, 1, 2),
  cel("sleep", 480, 0, 3),
  cel("sleep", 800, 0, 4),
];

export function fallDuration(height: number) {
  return Math.min(850, Math.max(170, Math.round(Math.sqrt(height) * 32)));
}

const sniff = [...nod("lookRight", [0, -1, -2, -1, 0]), ...nod("sneezeA", [-1, -2, -1, 0])];
const repeat = (count: number, draw: (i: number) => CapybaraAnimationStep) =>
  Array.from({ length: count }, (_, i) => draw(i));

export const CAPYBARA_ANIMATIONS = {
  celebrate: [...cheer, ...land],
  hop: [...jump, ...land],
  land,
  party: [...cheer, ...jump, ...land, ...cheer],
  sneeze: [
    ...nod("sneezeA", [0, -1, -2, -3], 90),
    cel("sneezeA", 180, 0, -3),
    cel("sneezeB", 60),
    cel("sneezeC", 100, 0, 2),
    cel("sneezeB", 80),
    ...nod("blink", [3, 2, 1, 0]),
  ],
  yawn: [
    ...nod("blink", [1, 2, 2, 1], 85),
    ...nod("yawnA", [0, -1, -2, -3, -4], 85),
    cel("yawnA", 220, 0, -5),
    cel("yawnA", 170, 0, -4),
    ...nod("yawnA", [-4, -3, -2, 0, 1], 85),
    ...nod("blink", [2, 2, 1, 0], 105),
  ],
  stretch: [
    ...nod("blink", [0, 1, 2, 3]),
    ...nod("yawnA", [2, 1, 0, -1, -2, -3]),
    cel("yawnA", 300, 0, -3),
    ...nod("calm", [-2, -1, 0]),
  ],
  sniff,
  bow: [
    ...nod("calm", [0, 1, 2]),
    ...nod("blink", [3, 4, 5, 5, 5, 4, 3]),
    ...nod("calm", [2, 1, 0]),
  ],
  wiggle: repeat(16, (i) =>
    cel(i % 8 < 4 ? "walkA" : "walkB", 65, 0, Math.round(2 * Math.sin((i * Math.PI) / 4))),
  ),
  wave: repeat(16, (i) => cel(i < 3 || i > 12 ? "calm" : "happyA", 80, 0, i < 3 ? -i : -1)),
  butterfly: repeat(42, (i) =>
    cel(
      i === 23 || i === 24 ? "blink" : i < 10 ? "lookLeft" : "lookRight",
      70,
      0,
      i > 11 && i < 32 ? -2 : -1,
    ),
  ),
  orange: repeat(36, (i) =>
    cel(
      i === 8 || i === 9 || i === 27 ? "blink" : i > 10 && i < 25 ? "happyA" : "calm",
      75,
      0,
      i === 8 ? 2 : i === 9 ? 1 : 0,
    ),
  ),
  heart: repeat(18, (i) => cel(i < 2 ? "blink" : "happyA", 75, 0, i < 4 ? 1 : -1)),
  typing: repeat(28, (i) =>
    cel(i === 12 || i === 13 ? "blink" : "lookRight", 80, 0, i < 3 ? i : 2 + (i % 6 < 3 ? 1 : 0)),
  ),
  alert: repeat(14, (i) => cel(i < 2 ? "blink" : "worry", 85, 0, i < 2 ? 1 : i < 10 ? -2 : -1)),
  blink: [cel("blink", 130)],
  doubleBlink: [cel("blink", 120), cel("calm", 110), cel("blink", 125)],
  look: [cel("lookLeft", 460), cel("blink", 95), cel("lookRight", 540)],
};
export type CapybaraGesture = keyof typeof CAPYBARA_ANIMATIONS;
export type CapybaraAction =
  | CapybaraGesture
  | "walk"
  | "idle"
  | "sleep"
  | "held"
  | "glide"
  | "throw"
  | "fall"
  | "scene";
type Action = CapybaraGesture | "walk";
type Phase = "night" | "morning" | "day" | "evening";
type Weights = Partial<Record<Action, number>>;

// Keep background motion subtle between the scheduled scenes.
const WEIGHTS: Record<Phase, Weights> = {
  night: { walk: 10, blink: 48, look: 20, doubleBlink: 10, yawn: 12 },
  morning: { walk: 27, blink: 35, look: 20, doubleBlink: 6, sniff: 12 },
  day: { walk: 24, blink: 38, look: 20, doubleBlink: 8, sniff: 10 },
  evening: { walk: 18, blink: 40, look: 23, doubleBlink: 10, yawn: 9 },
};

const NAP_DELAYS: Record<Phase, number> = {
  night: 90_000,
  morning: 300_000,
  day: 300_000,
  evening: 240_000,
};

function phaseForHour(hour: number): Phase {
  if (hour < 6 || hour >= 23) return "night";
  if (hour < 12) return "morning";
  return hour < 18 ? "day" : "evening";
}

export function napDelay(hour: number) {
  return NAP_DELAYS[phaseForHour(hour)];
}

export function pickCapybaraAction(hour: number, random: () => number): Action {
  const entries = Object.entries(WEIGHTS[phaseForHour(hour)]);
  let roll = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [action, weight] of entries) {
    roll -= weight;
    if (roll < 0) return action as Action;
  }
  return "blink";
}

export function capybaraWalkTarget(from: number, max: number, random: () => number) {
  const distance = Math.min(max, 55 + random() * 165);
  const direction = random() < 0.5 ? -1 : 1;
  const target = from + direction * distance;
  const other = from - direction * distance;
  if (target >= 0 && target <= max) return target;
  if (other >= 0 && other <= max) return other;
  return from < max / 2 ? max : 0;
}

export function capybaraImage(name: string) {
  return `/capybara/capybara-${name}.png`;
}

export type DragSample = { x: number; y: number; time: number };

// Use the last part of the gesture, so a pause before release cancels the throw.
export function throwVelocity(samples: DragSample[], releaseTime: number) {
  const end = samples.at(-1);
  if (!end || releaseTime - end.time > 80) return null;
  const start = samples.find((sample) => end.time - sample.time <= 105);
  if (!start) return null;
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const speed = (distance * 1000) / Math.max(16, releaseTime - start.time);
  if (distance < 19 || speed < 440) return null;
  const scale = Math.min(1350, speed * 0.84) / distance;
  const vx = (end.x - start.x) * scale;
  const vy = (start.y - end.y) * scale;
  // A sideways flick from floor level needs a little loft to clear the ground.
  return { vx, vy: Math.abs(vy) < Math.abs(vx) * 0.15 ? Math.min(350, Math.abs(vx) * 0.42) : vy };
}

export function advanceThrow(
  flight: { x: number; lift: number; vx: number; vy: number },
  dt: number,
  width: number,
  ceiling: number,
) {
  const gravity = 1850;
  let x = flight.x + flight.vx * dt;
  let lift = flight.lift + (flight.vy - (gravity * dt) / 2) * dt;
  let vx = flight.vx * Math.exp(-1.15 * dt);
  let vy = flight.vy - gravity * dt;
  if (x < 0 || x > width) {
    x = Math.max(0, Math.min(width, x));
    vx *= -0.44;
  }
  if (lift > ceiling) {
    lift = ceiling;
    vy = Math.min(0, -vy * 0.18);
  }
  return { x, lift: Math.max(0, lift), vx, vy };
}
