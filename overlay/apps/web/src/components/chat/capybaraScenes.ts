import type { CapybaraFrame } from "./capybaraMotion";

export const SCENE_DURATION = 6000;
type Box = (x: number, y: number, width: number, height: number, color: string) => void;
type Stamp = (rows: string[], x: number, y: number) => void;
type Pose = (frame: CapybaraFrame, nod: number, rise: number) => void;
const { sin, cos, PI, round, min, max, abs } = Math;
const wave = (cycles: number) => sin(2 * PI * cycles);
function ramp(t: number, start: number, end: number) {
  const x = max(0, min(1, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
}
function toolsForScene(t: number, box: Box, stamp: Stamp, draw: Pose) {
  const ease = (start: number, end: number) => ramp(t, start, end);
  const pulse = (at: number, width = 0.06) => ramp(abs(t - at), width, 0);
  const active = ease(0, 0.15) * ease(1, 0.85);
  const blink = (at: number) => abs(t - at) < 0.014;
  function pose(nod = 0, frame: CapybaraFrame = "calm", rise = 0) {
    const watching = frame === "lookLeft" || frame === "lookRight" || frame === "calm";
    const expression = watching && blink(0.57) ? "blink" : frame;
    draw(t < 0.035 || t > 0.965 ? "calm" : expression, round(nod * active), round(rise * active));
  }
  function dot(x: number, y: number, c: string, size = 1) {
    box(x, y, size, size, c);
  }
  function oval(x: number, y: number, rx: number, ry: number, c: string) {
    const radius = round(ry);
    for (let i = -radius; i <= radius; i++) {
      const w = round(rx * Math.sqrt(1 - (i / (radius + 0.35)) ** 2));
      box(x - w, y + i, 2 * w + 1, 1, c);
    }
  }
  function line(x: number, y: number, u: number, v: number, c: string, width = 1) {
    const n = max(1, Math.ceil(max(abs(u - x), abs(v - y))));
    for (let i = 0; i <= n; i++) dot(x + ((u - x) * i) / n, y + ((v - y) * i) / n, c, width);
  }
  function ripple(x: number, y: number, phase: number, radius = 10) {
    if (phase <= 0 || phase >= 1) return;
    const r = round(radius * phase);
    for (const side of [-1, 1]) {
      const edge = x + side * r;
      dot(edge, y, "d");
      line(edge - side, y + 1, edge - side * max(1, r * 0.5), y + 1, "h");
      if (phase < 0.7) dot(edge - side, y - 1, "i");
    }
  }
  function spray(x: number, y: number, p: number, c = "h", height = 13, range = 13) {
    if (p <= 0 || p >= 1) return;
    for (let i = -2; i <= 2; i++) {
      const u = x + (i * range * p) / 2;
      const v = y - 4 * p * (1 - p) * (height - abs(i) * 3);
      dot(u, v, c, i % 2 === 0 && p < 0.65 ? 2 : 1);
    }
  }
  // Plants build from the root outwards. Reverse the same stages as they wilt.
  function growth(delay = 0, duration = 0.24) {
    return ease(delay, delay + duration) * ease(1 - delay, 1 - delay - duration);
  }
  function leaf(x: number, y: number, c = "l", shade = "g", dir = 1, open = 1) {
    if (open <= 0) return;
    const dx = dir * open;
    const weight = 1 + round(open);
    line(x, y, x + dx * 6, y - 4 * open, shade, weight);
    line(x + dx * 2, y - 2 * open, x + dx * 5, y - 4 * open, c, weight);
    line(x + dx * 3, y, x + dx * 6, y - 3 * open, shade);
    dot(x + dx * 7, y - 5 * open, c);
  }
  function flower(x: number, y: number, c: string, size = 1, open = 1) {
    if (open <= 0) return;
    for (let i = 0; i < 5; i++) {
      const radius = size * open;
      oval(x + 3 * open * wave(i / 5), y - 3 * open * cos((i * 2 * PI) / 5), radius, radius, c);
    }
    oval(x, y, open, open, "y");
    dot(x, y - open, "w");
  }
  function paw(x: number, y: number) {
    // Bend at the wrist and hide the upper leg in the shoulder fur.
    const elbow = min(43, y + 8);
    line(37, elbow, x, y, "k", 6);
    line(37, elbow, x, y, "b", 5);
    line(37, elbow - 1, x, y, "t", 3);
    oval(38, elbow, 3, 3, "t");
    stamp([" kkkk ", "kttttk", "kbbtbk", " kbbk ", "  kk  "], x - 1, y);
  }
  return {
    t,
    box,
    stamp,
    ease,
    pulse,
    active,
    growth,
    blink,
    pose,
    dot,
    oval,
    line,
    ripple,
    spray,
    leaf,
    flower,
    paw,
  };
}
type Scene = (tools: ReturnType<typeof toolsForScene>) => void;

// Pull the food towards the lip. Each bite removes another strip from the cut edge.
function snack(
  rows: string[],
  bites: number,
  crumb: string,
  approach: "roll" | "pull" | "pluck" | "lift",
): Scene {
  const width = max(...rows.map((row) => row.length));
  return ({ t, pose, stamp, ease, pulse, box, active, leaf, line, paw }) => {
    const meet = ease(0.13, 0.35);
    const bite = max(0, min(bites, ((t - 0.36) * bites) / 0.41));
    const chew = sin(PI * (bite % 1)) ** 2;
    const nod = round((approach === "pluck" ? -3 : 4) * pulse(0.26, 0.17) + 2 * chew - pulse(0.84));
    const x = round(55 + (1 - meet) * (approach === "pull" ? 5 : 12));
    const y = round(29 + nod - rows.length / 2 + (1 - meet) * (approach === "pluck" ? -19 : 17));
    pose(nod, chew > 0.72 ? "blink" : meet < 1 ? "lookRight" : "calm");
    if (approach === "lift") {
      const hold = ease(0.06, 0.35) - ease(0.71, 0.87);
      if (hold > 0) paw(37 + 15 * hold, 49 - 16 * hold);
    }
    if (approach === "pluck") {
      const tip = 10 + 3 * pulse(0.17) - 42 * (1 - ease(0, 0.14) + ease(0.19, 0.42));
      line(64, -24, 73, tip, "b", 2);
      leaf(71, tip - 4, "l", "g", -1);
      leaf(71, tip - 7);
    }
    if (t < 0.77) {
      const entry = 1 - ease(0, 0.14);
      if (approach === "pull") {
        const stem = ease(0, 0.12) * ease(0.35, 0.22);
        if (stem) {
          line(65, 54, 65 + (x - 60) * stem, 54 - (51 - y) * stem, "g", 2);
          leaf(65, 52, "l", "g", -1, stem);
        }
      }
      const bitesTaken = Math.floor(bite);
      const n = Math.floor(((bitesTaken + ramp(bite - bitesTaken, 0.38, 0.98)) * width) / bites);
      const art = rows.map((row) => row.slice(n));
      const fromSide = approach === "roll" || approach === "lift";
      const drop = approach === "pluck" ? -42 : 16;
      stamp(
        art,
        x + round(fromSide ? entry * 19 : 0),
        y +
          round(fromSide ? 0 : drop * entry) -
          (approach === "roll" ? round(5 * abs(wave(t * 5)) * (1 - meet)) : 0),
      );
    }
    if (bite > 0 && bite < bites) {
      const p = bite % 1;
      box(61 + 6 * p, 32 + 14 * p * p, 2, 2, crumb);
      box(61 + 10 * p, 31 - 6 * p + 17 * p * p, 1, 1, "w");
    }
    if (active && t > 0.79 && t < 0.865) box(56, 30 + nod, round(3 * pulse(0.827, 0.038)), 2, "p");
  };
}

const food = {
  nibbleCarrot: snack(
    [
      "           l g",
      "       kk glgg",
      "    kkooykgll",
      "  kooyoyoog",
      "kooyoooook",
      "  kooookk",
      "    kk",
    ],
    4,
    "o",
    "pull",
  ),
  crunchApple: snack(
    [
      "      b ll",
      "     bggg",
      "  kkkbkkk",
      " kppprpppk",
      "kpwwppppprk",
      "kpwpppppprk",
      "kppppppprrk",
      " kppppprrk",
      "  krrkrrk",
    ],
    3,
    "p",
    "roll",
  ),
  stripCorn: snack(
    [
      "    llll",
      "  oooooogg",
      " oywywyyoog",
      "oyyyyyyyyoog",
      "oyoyoyoyoolgg",
      " yyyyyylllg",
      "  gllllggg",
    ],
    5,
    "y",
    "lift",
  ),
  tugGrass: snack(
    ["         l  g", "      l gl g", "   g  lglgg  l", "    glggggll", " lllglggg", "   gggg"],
    3,
    "l",
    "pull",
  ),
  pluckGrapes: snack(
    [
      "       bggll",
      "   bbbb gg",
      "  vvmvvv",
      " vmvvmvmv",
      " vvvmvvv",
      "  vmvmvv",
      "   vvvv",
      "    mv",
      "    vv",
    ],
    4,
    "m",
    "pluck",
  ),
  eatMelon: snack(
    [
      "           g",
      "        ppwl",
      "      ppkpwl",
      "    ppkpppwg",
      "  ppkppkpwlg",
      " ppppppwwlg",
      "wwwwwwwllg",
      "llllllggg",
      "gggggg",
    ],
    3,
    "p",
    "lift",
  ),
  nibbleCucumber: snack(
    [
      "   ggggggggg",
      " glwllglglglg",
      "glwwllggglgggg",
      "gllgllglggglgg",
      " glllgllglggg",
      "  gggggggggg",
    ],
    5,
    "l",
    "roll",
  ),
  pullRadish: snack(
    [
      "         l gl",
      "     kk glgg",
      "   kpppkgll",
      "  kpwpppg",
      "  kpppprk",
      "  kiiprrk",
      " kiiiikk",
      "k  kk",
    ],
    2,
    "p",
    "pull",
  ),
  pickPear: snack(
    [
      "       ggl",
      "      bgg",
      "     bb",
      "    kllk",
      "   klwllk",
      "  klwlllgk",
      " klyyllllgk",
      " kyylllllgk",
      "  kllllggk",
      "   kkkkkk",
    ],
    3,
    "l",
    "pluck",
  ),
  chewReed: snack(
    ["        gggggg", "   gggggwlllyy", "glyylwllglllgg", "gggggggggggg"],
    6,
    "g",
    "lift",
  ),
};

// Airborne visitors approach along a curved path, perch, then fly off.
function visitor(
  art: string[],
  wing: string,
  site: "nose" | "ear" | "back" | "air" | "foot",
  beats: number,
  arc: number,
): Scene {
  return ({ t, pose, ease, pulse, blink, stamp, oval, line, dot }) => {
    const arrive = ease(0.02, 0.4),
      leave = ease(0.64, 0.99);
    const flight = 1 - arrive + leave;
    const nod = round(
      (site === "foot" ? 4 : -2) * arrive * (1 - leave) + 2 * pulse(0.42) - 3 * pulse(0.65),
    );
    pose(nod, blink(0.42) || blink(0.65) ? "blink" : site === "back" ? "lookLeft" : "lookRight");
    const [u, v] = {
      nose: [56, 19 + nod],
      ear: [40, 12 + nod],
      back: [21, 21],
      air: [65, 14 + nod],
      foot: [62, 55],
    }[site] as [number, number];
    const drift = site === "back" ? 9 * ease(0.4, 0.64) * (1 - leave) : 0;
    const orbit = site === "air" ? 9 * wave(2 * t) : 0;
    const x = round(
      u - (u + 24) * (1 - arrive) + (86 - u) * leave + wave(t * 3) * flight * 5 + drift + orbit,
    );
    const y = round(
      v - art.length - arc * flight + wave(t * 4) * (site === "air" ? 4 : flight * 7),
    );
    const flap = wave(t * beats);
    if (flight > 0 || site === "air") {
      const h = round(flap * 5);
      line(x, y + 3, x - 5, y - h, wing, 2);
      line(x, y + 3, x + 5, y - h, wing, 2);
      dot(x - 5, y - h, "i");
    } else oval(x - 2, y + 2, 3, 1, wing);
    stamp(art, x - Math.floor(art[0]!.length / 2), y);
  };
}
const insects = {
  beeOnNose: visitor([" kkkk ", "kykykk", "kykykw", " kkkk "], "i", "nose", 27, 16),
  dragonflyPass: visitor(["        c  ", "ddddhhhhakk", "        c  "], "h", "air", 31, 18),
  ladybirdEar: visitor([" rrrk ", "rpkppk", "rppkpk", "kkkkkk"], "r", "ear", 19, 12),
  mothOnBack: visitor([" m   m ", "vmmkmmv", " vvk vv", "  vkv  "], "m", "back", 12, 20),
  hoverfly({ t, pose, line, ease, stamp, pulse }: Parameters<Scene>[0]) {
    const x = 84 - 21 * ease(0.02, 0.23) - 37 * pulse(0.5, 0.2) + 22 * ease(0.73, 0.96);
    const y = 24 + 3 * wave(6 * t) - 19 * pulse(0.5, 0.23);
    pose(2 - 5 * pulse(0.5, 0.21), x < 44 ? "lookLeft" : "lookRight");
    line(x + 3, y, x + 6, y - 4 * wave(t * 36), "i", 2);
    stamp(["  sss ", "aaayak", "  yy  "], x, y);
  },
  groundCricket({ pose, stamp, line, ease, pulse }: Parameters<Scene>[0]) {
    const first = ease(0.03, 0.31),
      second = ease(0.49, 0.74),
      third = ease(0.78, 0.97);
    const x = 83 - 24 * first - 40 * second - 45 * third;
    const y = 50 - 15 * sin(PI * first) - 45 * sin(PI * second) - 21 * sin(PI * third);
    pose(4 - 8 * pulse(0.62, 0.18), second > 0.45 ? "lookLeft" : "lookRight");
    line(x + 1, y + 1, x - 3, y - 4, "l");
    line(x + 6, y + 1, x + 10, y + 4, "g", 2);
    stamp([" lg  gg", "klglglg", " gggggg", " g g  g"], x, y);
  },
  lacewing: visitor(["   g g ", "llcclgk", "  gg g "], "c", "ear", 22, 26),
  beetleLanding: visitor([" ddddk ", "dhddakk", "daadak ", " a  a  "], "d", "back", 15, 7),
  bumblebeeFoot: visitor(
    ["  kkkk  ", " kyykykk", "kyoykykw", " kyokyk ", "  kkkk  "],
    "w",
    "foot",
    24,
    32,
  ),
  damselfly: visitor(["       mm  ", "vvvvvvmvva ", "        v  "], "m", "nose", 20, 10),
};

const neighbors = {
  frogLeap({ t, ease, pose, pulse, stamp, spray }) {
    const leap = ease(0.31, 0.52),
      exit = ease(0.67, 0.87);
    pose(4 - 7 * pulse(0.42, 0.2) - 6 * pulse(0.76, 0.15), t < 0.45 ? "lookRight" : "lookLeft");
    const x = 75 - 14 * ease(0, 0.22) - 41 * leap - 44 * exit;
    const y = 54 - 34 * leap - 34 * sin(PI * leap) - 28 * sin(PI * exit);
    stamp([" lk  lk ", " gllllg ", "glgglllg", "ggwwwwgg", "gg    gg"], x - 4, y - 4);
    if (leap > 0 && leap < 1) stamp([" g    g", "  g    g"], x - 3, y);
    spray(61, 54, (t - 0.31) * 7, "l", 6);
  },
  snailCrossing({ t, pose, stamp, line, ease }) {
    const x = 80 - 104 * t;
    pose(5 * ease(0, 0.3), t > 0.5 ? "lookLeft" : "lookRight");
    line(x + 6, 54, min(x + 19, 79), 54, "h");
    stamp(
      ["k k   bbb ", " gg  botob", " g  botbob", " gggboooob", "gggggbbbgg"],
      x,
      50 + round(wave(t * 7)),
    );
  },
  mousePeek({ t, ease, pose, stamp, line, pulse }) {
    const x = 80 - 21 * ease(0.06, 0.25) + 7 * pulse(0.42) + 21 * ease(0.74, 0.87);
    pose(4 * pulse(0.38, 0.17) + 3 * pulse(0.69, 0.12), t < 0.5 ? "lookRight" : "blink");
    line(x + 10, 52, x + 17, 50 + wave(t * 6) * 2, "p");
    stamp(
      ["   aa aa   ", "  aspspsaa ", " assisssssa", "psakssssssa", " aassssssa ", "   pp  pp  "],
      x,
      49,
    );
  },
  turtleShelter({ t, pose, stamp, ease, oval }) {
    const x = 81 - 22 * ease(0.01, 0.34) + 22 * ease(0.69, 1);
    pose(4 * ease(0.15, 0.43), t > 0.45 && t < 0.58 ? "blink" : "lookRight");
    stamp(
      ["   gggg   ", "  glgglg  ", " glgggglg ", "gllggggllg", "gggggggggg", " gg    gg "],
      x,
      49,
    );
    const reach = 4 * (1 - ease(0.4, 0.46) + ease(0.55, 0.65));
    oval(x - reach, 52, 2, 2, "l");
    oval(x - reach - 1, 51, 0, 0, "k");
  },
  antTrail({ t, pose, dot, leaf, blink }) {
    pose(5, blink(0.35) || blink(0.67) ? "blink" : "lookRight");
    for (let i = 0; i < 6; i++) {
      const x = -12 + 145 * t - i * 10,
        y = 53 + round(wave(17 * t + i * 0.4));
      for (let j = 0; j < 3; j++) dot(x + j * 2, y, "a", 2);
      if (i === 2 || i === 4) leaf(x + 2, y - 2, "l", "g", -1);
    }
  },
  bunnyGreeting({ t, ease, pose, stamp, pulse }) {
    const jump = ease(0.05, 0.29) + ease(0.67, 0.94);
    const y = 54 - abs(sin(jump * PI)) * 15;
    pose(
      3 * pulse(0.43, 0.15) - 2 * pulse(0.76, 0.15),
      t > 0.44 && t < 0.48 ? "blink" : "lookRight",
    );
    stamp(
      [
        "   ss ss  ",
        "   ipsip  ",
        "   ipsip  ",
        "  iiiiiis ",
        " iki iiiis",
        "piiiiiiiis",
        "  iisssssi",
        "  ss  sss ",
      ],
      80 - 21 * sin((PI * jump) / 2),
      y - 7,
    );
  },
  curiousDuckling({ t, ease, pose, stamp, ripple }) {
    const x = 80 - 33 * ease(0.02, 0.4) + 33 * ease(0.7, 0.99);
    pose(4, t > 0.36 && t < 0.65 ? "blink" : "lookRight");
    stamp(["   yyy   ", "  ykyyy  ", "oooyyyy y", "  yyyywyy", "   oyooy "], x, 49 + wave(t * 10));
    ripple(x + 5, 53, (t * 5) % 1, 8);
  },
  geckoClimb({ t, pose, line, dot, ease }) {
    const x = -19 + 31 * ease(0.02, 0.29) + 20 * ease(0.29, 0.48) - 52 * ease(0.6, 0.95);
    const y = 53 - 30 * ease(0.21, 0.41) + 30 * ease(0.63, 0.78);
    pose(-2 * wave(2 * t), "lookLeft");
    for (let i = 0; i < 14; i++) {
      const v = y + wave(i / 10 - 6 * t) * 2;
      dot(x - i, v, i < 8 ? "g" : "l", i < 6 ? 3 : 1);
      if (i === 2 || i === 6) line(x - i - 1, v - 2, x - i + 2, v + 4, "l");
    }
    dot(x + 1, y + wave(-6 * t), "k");
  },
  hedgehogRoll({ t, ease, pose, oval, line, dot }) {
    const x = 84 - 27 * ease(0.01, 0.31) + 27 * ease(0.68, 0.96);
    pose(4, t > 0.47 && t < 0.54 ? "blink" : "lookRight");
    oval(x, 49, 6, 5, "b");
    for (let i = 0; i < 10; i++) {
      const a = i / 10 + 1.5 * (1 - ease(0, 0.31) + ease(0.68, 1));
      line(x + 4 * wave(a), 49 + 4 * wave(a + 0.25), x + 6 * wave(a), 49 + 6 * wave(a + 0.25), "t");
    }
    if (t > 0.31 && t < 0.68) {
      oval(x - 5, 51, 4, 3, "w");
      dot(x - 7, 50, "k");
      dot(x - 9, 52, "k", 2);
    }
  },
  crabSidestep({ t, pose, ease, stamp, line }) {
    const x =
      81 -
      25 * ease(0.03, 0.25) +
      7 * ease(0.32, 0.43) -
      9 * ease(0.51, 0.6) +
      29 * ease(0.72, 0.93);
    pose(3 * wave(2 * t), t > 0.35 && t < 0.68 ? "worry" : "lookRight");
    for (const side of [-1, 1]) line(x + side * 3, 50, x + side * 6, 47 + wave(7 * t) * 2, "o", 2);
    stamp(["   k  k  ", "  oooooo ", " orroorro", "o ooooo o", " o o o o "], x - 4, 50);
  },
} satisfies Record<string, Scene>;

// A crest travels across the floor before the pool settles. The low trailing
// edge drains back to the same bank. Foam follows the moving shoreline.
function pond({ active, box, ripple, t }: ReturnType<typeof toolsForScene>, depth = 8) {
  const front = 82 - 104 * active;
  const level = 55 - round(depth * active);
  const surface = (x: number) => {
    const behind = x - front;
    const fill = ramp(behind, 0, 22);
    const crest = 8 * ramp(behind, 0, 10) * ramp(behind, 22, 10);
    const swell = wave(t * 3 + x / 34) * 0.85;
    const bank = ramp(min(x + 5, 72 - x), 0, 11);
    return 55 - round((depth * fill + crest + swell * fill) * ramp(active, 0, 0.52) * bank);
  };
  for (let x = -5; x < 72; x++) {
    const y = surface(x);
    if (y >= 55) continue;
    box(x, y, 1, 55 - y, "u");
    box(x, y, 1, min(3, 55 - y), "d");
    box(x, y, 1, 1, x - front < 17 ? "i" : "h");
    if (x - front < 20 && (x + round(t * 70)) % 5 === 0) box(x, y - 2, 2, 1, "h");
    if (y < 51 && (x + round(t * 31)) % 13 < 5) box(x, y + 3, 1, 1, "h");
  }
  for (let i = 0; i < 4; i++) {
    const x = 8 + i * 16;
    const y = surface(x);
    if (y < 51) ripple(x, y + 2, (t * 4 + i * 0.3) % 1, 7 * ramp(x - front, 0, 14));
  }
  return level;
}

const water = {
  takeSip(s) {
    const { t, pose, dot, ease, pulse } = s;
    const down = ease(0.13, 0.33) - ease(0.68, 0.79);
    pose(6 * down + wave(t * 5) * down, down > 0.9 ? "blink" : "calm", -round(down * 4));
    pond(s, 16);
    if (t > 0.74 && t < 0.87) dot(57, 32 + 7 * pulse(0.8, 0.08), "h", 2);
  },
  hotSpring(s) {
    const { t, pose, line, active, oval, dot, ripple, growth } = s;
    pose(2 + wave(t * 2), "blink", -3);
    const level = pond(s, 19);
    for (const [x, offset, size] of [
      [4, 3, 6],
      [62, 4, 7],
      [9, 9, 5],
      [58, 11, 4],
      [2, 14, 7],
      [65, 16, 6],
    ] as const) {
      const y = level + offset + 22 * (1 - growth(0.09, 0.15));
      oval(x, y, size, 4, "a");
      oval(x - 1, y - 1, size - 1, 3, "s");
      line(x - 3, y - 3, x, y - 3, "i");
      dot(x - 2, y, "a");
    }
    for (let i = 0; i < 5; i++) {
      const p = (t * 3 + i * 0.37) % 1;
      const x = 15 + i * 9;
      if (active < 0.99) continue;
      if (p < 0.55) oval(x, level + 10 - 17 * p, 1, 1, "h");
      else ripple(x, level + 1, (p - 0.55) / 0.45, 5);
    }
    for (let i = 0; i < 3; i++) {
      const p = (t * 2 + i * 0.33) % 1;
      if (p < 0.85)
        for (let j = 0; j < 9 * sin((PI * p) / 0.85) * growth(0.13, 0.14); j++) {
          const x = 9 + i * 19 + 2 * wave(j / 9 + p),
            y = 33 - 26 * p - j;
          line(x, y, x + 1, y, "i");
        }
    }
  },
  splashPaw(s) {
    const { pose, paw, pulse, t, spray } = s;
    const reach = pulse(0.28, 0.11) + pulse(0.58, 0.13);
    pose(3 - 4 * reach, reach > 0.8 ? "blink" : "lookRight");
    const extend = s.growth(0.12, 0.13);
    if (extend) paw(37 + 7 * extend, 49 - 2 * extend - 10 * reach);
    pond(s);
    for (const at of [0.35, 0.66]) spray(47, 47, (t - at) * 4, "h", 22, 20);
  },
  dive(s) {
    const { t, pose, ease, spray, oval } = s;
    const depth = ease(0.21, 0.42) - ease(0.59, 0.8);
    pose(5 - 8 * ease(0.56, 0.71), "blink", -34 * depth);
    const level = pond(s, 13);
    for (let i = 0; i < 4; i++) {
      const p = (t * 4 + i * 0.23) % 1;
      if (depth > 0.65) oval(44 + i * 4 + wave(p), level - 8 * p, 1, 1, "h");
    }
    spray(43, level, (t - 0.65) * 4, "i", 25, 24);
  },
  fishJump(s) {
    const { t, ease, pose, stamp, spray } = s;
    const jump = ease(0.22, 0.7);
    pose(4 - 8 * sin(PI * jump), jump < 0.55 ? "lookRight" : "lookLeft");
    pond(s, 10);
    const height = 52 * sin(PI * jump);
    if (height > 0)
      stamp(
        ["  ooo   o", " okyyoooy", "oyyyooyo ", "  oo    o"].slice(0, Math.ceil(height)),
        60 - 62 * jump,
        45 - height,
      );
    spray(60, 45, (t - 0.21) * 6);
    spray(4, 45, (t - 0.68) * 5);
  },
  lilyRaft(s) {
    const { pose, oval, flower, t } = s;
    pose(3, t < 0.5 ? "lookLeft" : "lookRight");
    pond(s, 12);
    const x = 89 - 118 * t,
      y = 47 + wave(t * 4);
    oval(x, y, 9, 2, "g");
    oval(x, y - 1, 7, 1, "l");
    flower(x, y - 4, "p");
  },
  bubblePop(s) {
    const { pose, oval, dot, t, spray, pulse } = s;
    pose(4 - 6 * pulse(0.6, 0.3), abs(t - 0.64) < 0.04 ? "blink" : "lookRight");
    pond(s, 9);
    const p = (t - 0.15) / 0.49;
    if (p > 0 && p < 1) {
      const x = 61 + 3 * wave(p),
        y = 45 - 26 * p,
        r = round(2 + p * 4);
      for (let i = 0; i < 40; i++) dot(x + r * wave(i / 40), y + r * wave(i / 40 + 0.25), "h");
      oval(x - 2, y - 2, 1, 1, "i");
    }
    spray(61, 19, (t - 0.64) * 6, "h", 8);
  },
  floatingLog(s) {
    const { t, pose, line, dot, oval, paw, ease } = s;
    pose(3, "lookRight");
    pond(s, 11);
    const x = 81 - 40 * ease(0.02, 0.42) + 40 * ease(0.56, 0.94);
    line(x, 46, x + 22, 46 + wave(3 * t) * 2, "b", 6);
    oval(x, 48, 3, 3, "t");
    dot(x, 48, "b", 2);
    const extend = s.growth(0.27, 0.12);
    if (extend) paw(37 + extend * (4 + 6 * ease(0.45, 0.56)), 49 - 8 * extend);
  },
  swimWithMinnows(s) {
    const { pose, t, stamp } = s;
    pose(wave(t * 3), "calm", wave(t * 3) - 4);
    pond(s, 16);
    for (let i = 0; i < 5; i++) {
      const x = 92 - 139 * t + i * 8;
      const left = max(0, Math.ceil(1 - x)),
        right = min(6, Math.floor(66 - x));
      if (right > left)
        stamp(
          ["  h  h", "ikihh ", "  d  d"].map((row) => row.slice(left, right)),
          x + left,
          42 + (i % 3) * 3 + wave(4 * t + i * 0.4),
        );
    }
  },
  shakeDry(s) {
    const { pose, t, spray, ease } = s;
    const shake = ease(0.25, 0.39) - ease(0.67, 0.78);
    pose(4 * wave(12 * t) * shake, shake > 0.3 ? "blink" : "calm", shake);
    pond({ ...s, active: s.active * ease(0.55, 0.24) }, 9);
    for (let i = 0; i < 5; i++) spray(14 + 9 * i, 23, (t - 0.28 - i * 0.09) * 5, "h", 16, 18);
  },
} satisfies Record<string, Scene>;

const weather = {
  drizzle({ pose, t, line, ripple }) {
    pose(1, "blink");
    for (let i = 0; i < 88; i++) {
      const p = (t - i * 0.009) / 0.16;
      if (p < 0 || p > 1.3) continue;
      const x = ((i * 23) % 83) - 4;
      if (p < 1) line(x + 4 * (1 - p), -29 + 79 * p, x + 4 * (1 - p) - 1, -25 + 79 * p, "h");
      else if (i % 4 === 0) ripple(x, 53, (p - 1) / 0.3, 5);
    }
  },
  snowOnHead({ pose, t, dot, ease, line, pulse }) {
    const nod = round(4 * pulse(0.76) - 3 * pulse(0.81));
    pose(nod, t > 0.72 && t < 0.84 ? "blink" : "lookRight");
    for (let i = 0; i < 20; i++) {
      const y = 179 * t - i * 5 - 26,
        x = 36 + wave(i * 0.37) * 31 + 4 * wave(i + t * 2);
      dot(x, y, "i", i % 3 ? 2 : 1);
    }
    const w = round(8 * ease(0.24, 0.7) * ease(0.87, 0.75));
    if (w)
      line(
        43 - w,
        12 + nod - 15 * ease(0.74, 0.87),
        43 + w,
        12 + nod - 15 * ease(0.74, 0.87),
        "i",
        2,
      );
  },
  gust({ t, pose, line, leaf, ease }) {
    pose(3 * ease(0.1, 0.45), "blink");
    for (let i = 0; i < 6; i++) {
      const x = 89 - 170 * t + 12 * i,
        y = 6 + i * 7 + 6 * wave(t * 3 + i * 0.3);
      line(x, y, x + 8, y - 1, "s");
      leaf(x - 4, y, i % 2 ? "y" : "l", i % 2 ? "o" : "g");
    }
  },
  catchRaindrop({ pose, t, oval, spray, pulse, ripple }) {
    pose(-4 + 6 * pulse(0.48), t > 0.45 && t < 0.53 ? "blink" : "lookRight");
    if (t < 0.47) oval(55, -25 + 42 * (t / 0.47) ** 2, 2, 3, "h");
    spray(55, 17, (t - 0.47) * 5, "h", 9);
    ripple(63, 53, (t - 0.66) * 4);
  },
  sunbathe({ t, pose, oval, line, active }) {
    pose(-3, "blink", -2);
    const x = -27 + 117 * t,
      y = 4 - 15 * sin(PI * t);
    oval(x, y, 6, 6, "o");
    oval(x - 1, y - 1, 5, 5, "y");
    for (let i = 0; i < 8; i++) {
      const a = i / 8 + t * 0.25;
      line(
        x + 8 * wave(a),
        y + 8 * wave(a + 0.25),
        x + 11 * wave(a),
        y + 11 * wave(a + 0.25),
        "w",
        2,
      );
    }
    if (active) line(8, 19, 8 + round(9 * active), 18, "y");
  },
  coldBreath({ t, pose, oval, active }) {
    pose(2 * wave(4 * t), "calm");
    for (let i = 0; i < 3; i++) {
      const p = (t - 0.09 - i * 0.26) * 3;
      if (p > 0 && p < 1)
        for (let j = 0; j < 4; j++)
          oval(59 + p * (14 + j * 3), 26 - 14 * p + j * 2, round(3 * sin(PI * p) * active), 1, "i");
    }
  },
  hailBounce({ t, pose, dot, pulse }) {
    pose(3 * pulse(0.41) + 3 * pulse(0.55), "blink");
    for (let i = 0; i < 9; i++) {
      const p = (t - 0.062 * i) * 2.1;
      if (p < 0 || p > 1) continue;
      const x = 6 + 7 * i,
        base = i < 7 ? 19 : 54;
      const y =
        p < 0.43
          ? -25 + (base + 25) * (p / 0.43) ** 2
          : base - 16 * sin((PI * (p - 0.43)) / 0.57) + 35 * ((p - 0.43) / 0.57) ** 2;
      dot(x + max(0, p - 0.43) * 19, y, "i", 3);
    }
  },
  rainbowMist({ t, pose, dot }) {
    pose(-3, t > 0.5 ? "lookRight" : "lookLeft");
    for (const [i, c] of ["p", "o", "y", "l", "h", "m"].entries()) {
      for (let j = 0; j < 100; j++) {
        if (j > easeEnd(t) * 100 || j < easeEnd(t - 0.51) * 100) continue;
        const a = (PI * j) / 100;
        dot(32 - (39 - i * 2) * cos(a), 26 - (38 - i * 2) * sin(a), c, 2);
      }
    }
    function easeEnd(time: number) {
      return ramp(time, 0, 0.49);
    }
  },
  fogBank({ t, pose, line }) {
    pose(-2, "lookRight");
    for (let i = 0; i < 12; i++) {
      const x = -105 + 211 * t + ((i * 29) % 65),
        y = 36 + (i % 5) * 4 + wave(t * 3 + i) * 2;
      line(x, y, x + 17, y, i % 2 ? "s" : "i", 2);
    }
  },
  firstFrost({ t, pose, line, dot, ease }) {
    pose(2 * wave(10 * t), "blink");
    for (let i = 0; i < 7; i++) {
      const x = 2 + 10 * i,
        h = round((7 + (i % 3) * 3) * (ease(i * 0.05, 0.48 + i * 0.04) - ease(0.71, 0.95)));
      if (h < 1) continue;
      line(x, 54, x, 54 - h, "h");
      for (let j = 2; j < h; j += 3)
        for (const side of [-1, 1]) {
          line(x, 54 - j, x + side * 2, 52 - j, "i");
          dot(x + side * 3, 51 - j, "h");
        }
    }
  },
} satisfies Record<string, Scene>;

const care = {
  scratchEar({ pose, t, paw, ease, blink }) {
    const reach = ease(0.09, 0.29) - ease(0.7, 0.91);
    pose(6 * reach, reach > 0.8 || blink(0.19) ? "blink" : "calm");
    if (reach > 0) paw(35, 49 - reach * (26 + 2 * wave(8 * t)));
  },
  washFace({ pose, t, paw, ease, dot }) {
    const rub = ease(0.1, 0.31) - ease(0.72, 0.93);
    pose(6 * rub, rub > 0.7 ? "blink" : "calm");
    if (rub > 0) {
      paw(38 + rub * (8 + 3 * wave(5 * t)), 49 - rub * (21 + 2 * wave(7 * t)));
      for (let i = 0; i < 4; i++) dot(48 + i * 2, 30 + ((t * 4 + 0.3 * i) % 1) * 19, "h");
    }
  },
  lickPaw({ t, pose, paw, ease, box }) {
    const reach = ease(0.1, 0.3) - ease(0.74, 0.87);
    pose(5 * reach, "lookRight");
    if (reach > 0) paw(38 + 10 * reach, 49 - 12 * reach);
    if (reach === 1) box(53, 34, 3, round(3 + 2 * wave(7 * t)), "p");
  },
  rubTree({ t, pose, box, leaf, growth }) {
    const height = round(64 * growth(0, 0.29));
    const top = 55 - height;
    const x = 54;
    const width = round(10 * growth(0, 0.18));
    if (width > 0) {
      box(x, top, width, height, "k");
      if (width > 2) box(x + 1, top, width - 2, height, "g");
      if (width > 4) box(x + 2, top, 2, height, "l");
      for (let i = 0; i < 5; i++) {
        const y = 44 - i * 12;
        if (y < top) break;
        box(x - 1, y, width + 2, 2, "g");
        box(x, y, width, 1, "l");
        const unfold = ramp(y - top, 1, 12);
        leaf(x + width, y, "l", "g", 1, unfold);
        if (i > 2) leaf(x, y, "l", "g", -1, unfold);
      }
    }
    pose(4 * wave(4 * t) * growth(0.18, 0.15), height > 57 ? "blink" : "lookRight");
  },
  mudWallow({ t, pose, oval, active, spray, dot }) {
    pose(2 * wave(4 * t), "blink", -6);
    oval(32, 53, 32 * active, 5 * active, "b");
    for (let i = 0; i < 8; i++) {
      spray(12 + i * 6, 50, (t - 0.07 * i) * 3, "b", 19);
      const drip = ramp(t, 0.66 + i * 0.015, 0.88 + i * 0.012);
      const size = round(3 * ramp(t, 0.14 + i * 0.06, 0.2 + i * 0.06) * (1 - drip));
      if (size) dot(16 + 4 * i, 34 + 6 * wave(i * 0.33) + 18 * drip, "b", size);
    }
  },
  dustBath({ t, pose, oval, active }) {
    pose(3 * wave(5 * t), "blink", -4);
    for (let i = 0; i < 9; i++) {
      const p = (t * 3 + i * 0.17) % 1;
      if (active > 0)
        oval(
          30 + (i % 2 ? 1 : -1) * p * 39,
          54 - 20 * p + (i % 3),
          6 * active * sin(PI * p),
          3 * active * sin(PI * p),
          i % 2 ? "t" : "w",
        );
    }
  },
  stretchForelegs({ pose, paw, ease }) {
    const reach = ease(0.07, 0.39) - ease(0.62, 0.95);
    pose(5 * reach, reach > 0.7 ? "yawnA" : "blink", -2 * reach);
    if (reach > 0) paw(37 + 16 * reach, 49);
  },
  itchyNose({ t, pose, paw, spray, pulse }) {
    const itch = pulse(0.31, 0.21);
    pose(3 * itch - 4 * pulse(0.59) + 5 * pulse(0.68), t > 0.63 && t < 0.79 ? "sneezeC" : "blink");
    if (itch > 0) paw(38 + 14 * itch, 49 - 21 * itch);
    spray(60, 30, (t - 0.68) * 5, "h", 7);
  },
  flickBurr({ pose, t, paw, ease, line, oval }) {
    const lift = ease(0.18, 0.37) - ease(0.46, 0.58),
      p = ease(0.43, 0.92);
    const x = 36 - 58 * p,
      y = 14 - 24 * sin(PI * p) + 39 * p - 48 * (1 - ease(0.04, 0.24));
    pose(2 * lift - 3 * ease(0.46, 0.6), "lookLeft");
    if (lift > 0) paw(37, 49 - 26 * lift);
    if (t > 0.04) {
      oval(x, y, 3, 3, "b");
      for (let i = 0; i < 7; i++) line(x, y, x + 5 * wave(i / 7), y + 5 * wave(i / 7 + 0.25), "y");
    }
  },
  shakeSand({ pose, t, ease, dot }) {
    const shake = ease(0.09, 0.36) - ease(0.67, 0.87);
    pose(3 * wave(11 * t) * shake, "blink", 2 * abs(wave(t * 7)) * shake);
    for (let i = 0; i < 28; i++) {
      const p = (t - i * 0.019 - 0.12) * 3;
      if (p > 0 && p < 1)
        dot(
          26 + wave(i * 0.38) * (15 + 22 * p),
          19 - 12 * sin(PI * p) + 36 * p * p,
          i % 3 ? "t" : "w",
          (i % 2) + 1,
        );
    }
  },
} satisfies Record<string, Scene>;

const garden = {
  smellDaisy({ t, pose, line, flower, leaf, ease, growth }) {
    const y = 55 - 23 * (ease(0, 0.27) - ease(0.73, 1)),
      x = 64 + wave(t * 4) * 2;
    pose(4 + wave(t * 6), t > 0.33 && t < 0.67 ? "blink" : "lookRight");
    line(65, 54, x, y, "g", 2);
    leaf(65, 45, "l", "g", 1, growth(0.13, 0.14));
    flower(x, y, "i", 2, growth(0.17, 0.17));
  },
  blowDandelion({ t, pose, ease, line, dot, pulse }) {
    const y = 55 - 24 * ease(0.02, 0.26) + 24 * ease(0.74, 0.97);
    pose(3 - 6 * pulse(0.37, 0.13), t > 0.41 && t < 0.53 ? "blink" : "lookRight");
    line(64, 54, 63, y, "g");
    for (let i = 0; i < 13; i++) {
      const p = ease(0.42 + i * 0.009, 0.92 + i * 0.005);
      const bloom = ease(0.13, 0.32);
      const x = 63 + 5 * bloom * wave(i / 13) + p * (14 + 23 * wave(i * 0.41)),
        v = y + 5 * bloom * wave(i / 13 + 0.25) - p * (87 + i * 3);
      dot(x, v, "w", 2);
      line(x - 1, v - 1, x + 1, v - 1, "i");
    }
  },
  hideInReeds({ pose, t, line, growth, leaf }) {
    pose(2 * wave(3 * t), t > 0.5 ? "lookRight" : "lookLeft", -3);
    for (let i = 0; i < 9; i++) {
      const delay = ((i * 5) % 9) * 0.014;
      const progress = growth(delay, 0.23);
      if (!progress) continue;
      const x = i * 9,
        y = 55 - progress * (24 + 19 * abs(wave(i * 0.32)));
      const sway = 5 * wave(t * 2 + i * 0.08) * progress;
      line(x, 55, x + sway, y, "g", 2);
      leaf(
        x + sway * 0.56,
        55 + (y - 55) * 0.56,
        "l",
        "g",
        i % 2 ? 1 : -1,
        ramp(progress, 0.36, 0.95),
      );
      const head = growth(delay + 0.15, 0.11);
      if (i % 2 === 0 && head)
        line(x + sway, y, x + sway + 1, y - 7 * head, "b", 1 + round(2 * head));
    }
  },
  cloverPatch({ pose, t, oval, growth, line }) {
    pose(5 + wave(4 * t), "lookRight");
    for (let i = 0; i < 7; i++) {
      const delay = i * 0.021;
      const x = 2 + i * 11 + wave(t * 3),
        y = 55 - growth(delay, 0.16) * (10 + (i % 3) * 3);
      line(x, 55, x, y, "g");
      for (let j = 0; j < (i === 5 ? 4 : 3); j++) {
        const open = growth(delay + 0.09 + j * 0.027, 0.1);
        if (open)
          oval(
            x + 3 * open * wave(j / 4),
            y + 3 * open * wave(j / 4 + 0.25),
            2 * open,
            2 * open,
            j % 2 ? "l" : "g",
          );
      }
    }
  },
  mushroomShade({ pose, t, oval, box, dot, growth }) {
    pose(-2, t > 0.35 && t < 0.69 ? "blink" : "lookRight");
    for (const [x, h, r, delay] of [
      [7, 17, 10, 0.05],
      [65, 43, 13, 0],
      [71, 9, 7, 0.13],
    ] as const) {
      const height = round(h * growth(delay, 0.22)),
        y = 55 - height;
      const cap = growth(delay + 0.06, 0.19);
      const width = round(2 * growth(delay, 0.15));
      box(x - width, y, 2 * width + 1, height, "w");
      if (!cap) continue;
      oval(x, y, r * cap, 5 * cap, "r");
      oval(x, y - 2 * cap, (r - 2) * cap, 4 * cap, "p");
      dot(x - 4 * cap, y - 4 * cap, "i", round(3 * cap));
      dot(x + 2 * cap, y - 2 * cap, "w", round(2 * cap));
    }
  },
  pollenSneeze({ t, pose, flower, spray, ease, dot }) {
    const p = ease(0.12, 0.6),
      out = ease(0.62, 0.95);
    const x = 86 - 24 * p + 27 * out,
      y = 44 - 18 * p + 10 * out;
    pose(
      3 * p - 6 * ease(0.51, 0.61) + 6 * ease(0.61, 0.67),
      t > 0.6 && t < 0.7 ? "sneezeC" : "lookRight",
    );
    flower(x, y, "y", 2);
    for (let i = 0; i < 8; i++)
      dot(x - 6 * wave(i * 0.3 + t * 4), y + 6 * wave(i * 0.31 + t * 3), "w");
    spray(58, 29, (t - 0.62) * 4, "y", 12);
  },
  fallingAcorn({ pose, stamp, t, pulse, ease }) {
    const p = ease(0.35, 0.91);
    pose(3 * pulse(0.35), abs(t - 0.35) < 0.04 ? "blink" : "lookLeft");
    if (t < 0.93)
      stamp(
        ["   b  ", " kkkk ", "kbbbbk", " toot ", "  tt  "],
        20 - 45 * p,
        15 - 46 * (1 - min(1, t / 0.35) ** 2) + 35 * p - 20 * abs(sin(PI * p * 2)) * (1 - p),
      );
  },
  mapleCrown({ t, pose, ease, stamp, pulse }) {
    const p = ease(0.01, 0.43),
      q = ease(0.61, 0.98),
      nod = round(2 * pulse(0.44) - 3 * pulse(0.62));
    pose(nod, t > 0.4 && t < 0.63 ? "blink" : "lookRight");
    stamp(
      [
        "     o     ",
        "    oyo    ",
        " o  oyo  o ",
        " ooooooyoo ",
        "  roooooo  ",
        "rrroooooorr",
        "  rrrbrrr  ",
        "     b     ",
      ],
      37 + (1 - p) * wave(3 * t) * 18 + 52 * q,
      5 + nod - 33 * (1 - p) - 12 * sin(PI * q) + 35 * q,
    );
  },
  hangingVine({ pose, t, line, leaf, flower, ease }) {
    const len = ease(0, 0.3) - ease(0.66, 1);
    pose(-3 + 2 * wave(t * 4), len > 0.9 ? "blink" : "lookRight");
    for (let i = 0; i < 10; i++) {
      const x = 62 + wave(t * 2 + i * 0.04) * 4,
        y = -33 + i * 6 * len;
      line(x, y, x + 1, y + 6, "g", 2);
      if (i % 2) leaf(x, y + 3, "l", "g", i % 4 === 1 ? 1 : -1);
      if (i === 9) flower(x, y + 6, "m");
    }
  },
  thistleTufts({ pose, t, line, dot, active }) {
    pose(-2, t < 0.5 ? "lookRight" : "lookLeft");
    for (let i = 0; i < 8; i++) {
      const x = 81 - 144 * t + i * 8,
        y = 36 - 42 * t + wave(3 * t + i * 0.27) * 11;
      line(x, y, x - 2, y + 5, "w");
      for (let j = -2; j <= 2; j++) dot(x + j, y + abs(j), "i", round(active * 2));
    }
  },
} satisfies Record<string, Scene>;

const birds = {
  backPreening: bird(
    ["    aa    ", "   aisa   ", "  oksssa a", "   sbbbaa ", "    bbb   "],
    "b",
    "back",
    "peck",
  ),
  wagtail: bird(
    ["    aaa     ", "   aika    a", "  oiiiaa aa ", "    iaaaa   ", "     iii    "],
    "s",
    "ear",
    "wag",
  ),
  sparrowBath: bird(
    ["   bbb    ", "  bkwtb   ", " owwtbb bb", "  ttbbbbb ", "   wwww   "],
    "t",
    "pond",
    "wash",
  ),
  kingfisherDive: bird(
    ["   dddd     ", "  dikhdd    ", "kkkoowhddddd", "   ooohhd   ", "    ooo     "],
    "h",
    "pond",
    "dive",
  ),
  robinSong: bird(
    ["   bbbb   ", "  biktbb  ", " oooorbbb ", "  oooobbbb", "   wwww   "],
    "b",
    "back",
    "sing",
  ),
  finchSeed: bird(
    ["  kkk    ", " kykky   ", "oyyyykk k", " yykyykk ", "  yyy    "],
    "y",
    "ground",
    "seed",
  ),
  egretFishing: bird(
    [
      "   iii    ",
      "  ikii    ",
      "ooooii    ",
      "    i     ",
      "   ii     ",
      "   i    ii",
      "   iiiiiii",
      "    iiiii ",
    ],
    "i",
    "pond",
    "fish",
  ),
  doveRest: bird(
    ["  sss     ", " sikss    ", " oiiissss ", "  iissssss", "   iiii ss"],
    "i",
    "back",
    "rest",
  ),
  swallowSwoop: bird(
    ["   aa     a", "  akda  aa ", " oopddaaa  ", "   iiia aa ", "          a"],
    "d",
    "ear",
    "swoop",
  ),
  duckSplash: bird(
    ["   ggg    ", "  gkgg    ", " ooggw   a", "   bssssa ", "    ssss  "],
    "s",
    "pond",
    "splash",
  ),
};
function bird(
  rows: string[],
  color: string,
  site: "back" | "ear" | "pond" | "ground",
  behavior:
    | "peck"
    | "wag"
    | "wash"
    | "dive"
    | "sing"
    | "seed"
    | "fish"
    | "rest"
    | "swoop"
    | "splash",
): Scene {
  return (s) => {
    const { pose, ease, t, stamp, box, line, spray, pulse, dot, oval } = s;
    const swoop = behavior === "swoop";
    const arrive = ease(0.01, swoop ? 0.49 : 0.29),
      leave = ease(swoop ? 0.49 : 0.71, 0.99);
    const landed = arrive - leave;
    const onHead = site === "ear",
      water = site === "pond";
    const nod = round((water || site === "ground" ? 4 : -2) * landed + 2 * pulse(0.31));
    pose(
      nod,
      behavior === "rest" && landed === 1 ? "blink" : site === "back" ? "lookLeft" : "lookRight",
    );
    const floor = water ? pond(s, 10) : site === "ground" ? 55 : onHead ? 12 + nod : 21;
    const dive = behavior === "dive" ? pulse(0.46, 0.19) : 0;
    const x = round(
      82 -
        (82 - (site === "back" ? 18 : onHead ? 40 : 59)) * arrive -
        (site === "back" ? 46 : 88) * leave,
    );
    const y = round(
      -16 + (floor + 16) * landed - rows.length - 2 + 3 * wave(t * 4) * (1 - landed) + dive * 9,
    );
    const peck = behavior === "peck" || behavior === "seed" || behavior === "fish";
    const tilt = landed === 1 && peck ? round(3 * max(0, wave(t * 7))) : 0;
    if (behavior === "seed") {
      const size = round(3 * ease(0.08, 0.2) * ease(0.57, 0.48));
      if (size) box(58, 53 - 38 * (1 - ease(0.02, 0.24)), size, 2, "y");
    }
    if (behavior === "fish") {
      const catchFish = ease(0.4, 0.55);
      const fishY = 46 + (y + 3 + tilt - 46) * catchFish;
      if (catchFish) stamp(["doo d", " ooo "].slice(0, Math.ceil(2 * catchFish)), x - 4, fishY);
    }
    if (landed === 1 && dive < 0.2) {
      for (const i of [4, 6]) line(x + i, y + rows.length - 1, x + i, floor - 1, "o");
      if (behavior === "sing") {
        const p = ((t - 0.29) / 0.21) % 1;
        const size = sin(PI * p);
        if (size > 0) {
          const u = x - 4 - p * 8,
            v = y - 9 * p;
          line(u, v, u, v - 5 * size, "y");
          dot(u - 2 * size, v, "y", round(2 * size));
          dot(u + size, v - 5 * size, "y", round(2 * size));
        }
      }
      if (behavior === "wag") line(x + 8, y + 3, x + 15, y + wave(t * 8) * 4, "a", 2);
    }
    const visibleRows = water ? rows.slice(0, max(0, floor - y)) : rows;
    if (visibleRows.length) {
      // Keep the feet and tail still while the beak dips.
      if (tilt)
        visibleRows.forEach((row, j) => {
          for (let i = 0; i < row.length; i++)
            if (row[i] !== " ") dot(x + i, y + j + round(tilt * max(0, 1 - i / 6)), row[i]!);
        });
      else stamp(visibleRows, x, y);
      if (landed < 1 || behavior === "wash" || behavior === "splash") {
        const lift = round(7 * wave(12 * t));
        line(x + 5, y + 3, x + 11, y - lift, color, 2);
        line(x + 6, y + 3, x + 10, y - lift + 2, color, 2);
      } else if (visibleRows.length >= 4) oval(x + 7, y + 3, 2, 1, color);
    }
    if (behavior === "wash" || behavior === "splash" || behavior === "dive")
      spray(x + 4, floor, (t - 0.35) * 3, "h", behavior === "wash" ? 8 : 19);
  };
}

const trail = {
  digSand({ t, pose, paw, oval, spray, active }) {
    pose(4, "lookRight");
    oval(47, 54, 18 * active, 3, "t");
    const p = (t * 5) % 1;
    if (active > 0) {
      paw(37 + active * (5 + 5 * wave(p)), 49 - active * (1 + 3 * wave(p + 0.25)));
      spray(41, 52, p, "w", 8, 15);
    }
  },
  pushPebble({ pose, ease, paw, oval, line }) {
    const touch = ease(0.17, 0.43) - ease(0.54, 0.74),
      roll = ease(0.45, 0.94);
    pose(4 * touch, "lookRight");
    if (touch > 0) paw(38 + 11 * touch, 49 - 4 * touch);
    const x = 83 - 30 * ease(0.02, 0.3) + 34 * roll;
    oval(x, 49, 6, 5, "a");
    oval(x - 1, 48, 5, 4, "s");
    line(x - 3 + 4 * wave(roll), 46, x, 45, "i");
  },
  trackPrints({ t, pose, oval, dot }) {
    pose(4, t < 0.5 ? "lookRight" : "lookLeft");
    for (let i = 0; i < 7; i++) {
      const age = t - 0.08 * i;
      const impression = ramp(age, 0, 0.06) * ramp(age, 0.46, 0.31);
      if (!impression) continue;
      const x = 67 - i * 11,
        y = 49 + (i % 2) * 4;
      oval(x, y, 3 * impression, impression, "b");
      for (let j = -1; j <= 1; j++) dot(x + j * 2, y - 3 * impression, "t", round(impression));
    }
  },
  twigBalance({ t, pose, line, leaf, ease, pulse }) {
    const p = ease(0.07, 0.34),
      q = ease(0.65, 0.94),
      nod = round(2 * pulse(0.34) - 3 * pulse(0.66));
    pose(nod, "lookRight");
    const x = 42 - 85 * q,
      y = 9 - 53 * (1 - p) + 46 * q;
    const dy = 3 * wave(3 * t) + 10 * q;
    line(x - 14, y + dy, x + 14, y - dy, "b", 2);
    leaf(x - 12, y + dy, "l", "g", -1);
    leaf(x + 12, y - dy);
  },
  stepOverBranch({ t, pose, line, ease, leaf }) {
    const x = 87 - 128 * ease(0.01, 0.99);
    const h = max(0, 1 - ((t - 0.54) / 0.23) ** 2);
    pose(-2 * h, h > 0.3 ? "hopB" : "calm", round(14 * h));
    line(x, 52, x + 18, 51, "b", 3);
    line(x + 11, 52, x + 17, 47, "t", 2);
    leaf(x + 16, 48);
  },
  seedScatter({ t, pose, paw, spray, oval, ease }) {
    const reach = ease(0.1, 0.33) - ease(0.43, 0.69);
    pose(4, "lookRight");
    if (reach > 0) paw(37 + 11 * reach, 49 - 4 * reach);
    for (let i = 0; i < 8; i++) {
      const p = ease(0.35 + i * 0.02, 0.85 + i * 0.02);
      oval(
        49 + 36 * p + (i % 3) * 3,
        53 - (i % 4) - abs(wave(p)) * i - 85 * (1 - ease(0.01 + i * 0.012, 0.21 + i * 0.012)) ** 2,
        2,
        1,
        i % 2 ? "y" : "o",
      );
    }
    spray(50, 52, (t - 0.38) * 4, "y", 11);
  },
  pebblePool(s) {
    const { pose, ease, t, oval, ripple, spray } = s;
    pose(4, "lookRight");
    pond(s, 6);
    const p = ease(0.12, 0.79);
    if (p < 1) oval(80 - p * 69, 46 - abs(sin(3 * PI * p)) * (17 - 14 * p), 3, 2, "s");
    for (const i of [1, 2, 3]) {
      const phase = (p - i / 3) * 4;
      ripple(80 - 23 * i, 49, phase);
      spray(80 - 23 * i, 49, phase, "h", 6, 8);
    }
    if (t > 0.79) ripple(11, 49, (t - 0.79) * 5);
  },
  shelterUnderLeaf({ pose, leaf, line, oval, growth }) {
    const stem = growth(0, 0.25),
      open = growth(0.17, 0.18);
    pose(-2, open > 0.8 ? "blink" : "lookRight");
    const y = 55 - 51 * stem;
    line(65, 55, 65 - 6 * stem, y, "g", 2);
    leaf(63, 38, "l", "g", 1, growth(0.1, 0.14));
    if (!open) return;
    oval(59 - 22 * open, y, 25 * open, 6 * open, "g");
    oval(59 - 22 * open, y - 2 * open, 23 * open, 4 * open, "l");
    line(59 - 42 * open, y, 59, y, "g");
    for (let i = 0; i < 6; i++)
      line(59 - (39 - i * 7) * open, y, 59 - (33 - i * 7) * open, y - 4 * open, "g");
  },
  tumbleweed({ t, pose, line, ease }) {
    const p = ease(0.02, 0.98),
      x = 87 - 116 * p,
      y = 46 - 10 * abs(wave(2 * p));
    pose(3, t < 0.5 ? "lookRight" : "lookLeft");
    for (let i = 0; i < 11; i++) {
      const a = i / 11 - 3 * p;
      line(
        x + 8 * wave(a),
        y + 8 * wave(a + 0.25),
        x + 8 * wave(a + 0.37),
        y + 8 * wave(a + 0.62),
        i % 2 ? "t" : "y",
      );
    }
  },
  mudPrint({ pose, paw, oval, dot, ease }) {
    const reach = ease(0.12, 0.35) - ease(0.53, 0.71);
    pose(4 * reach, "lookRight");
    const puddle = ease(0.02, 0.24) * ease(0.97, 0.74);
    if (puddle) oval(51, 52, 10 * puddle, 3 * puddle, "b");
    if (reach > 0) paw(37 + 11 * reach, 49);
    const mark = ease(0.47, 0.59) * ease(0.85, 0.72);
    if (mark) {
      oval(50, 53, 4 * mark, mark, "k");
      for (let j = -1; j <= 1; j++) dot(50 + j * 3, 52 - 3 * mark, "k", round(2 * mark));
    }
  },
} satisfies Record<string, Scene>;

const night = {
  fireflies({ t, pose, oval, dot, active }) {
    pose(-3, t > 0.5 ? "lookLeft" : "lookRight");
    for (let i = 0; i < 9; i++) {
      const x = 32 + 37 * wave(t * 0.74 + i * 0.39),
        y = 8 + 19 * wave(t * 1.35 + i * 0.27);
      const glow = active * ramp(wave(3 * t + i * 0.33), -0.75, 0.7);
      if (glow > 0) {
        oval(x, y, 2 * glow, 2 * glow, "g");
        dot(x, y, "w", round(2 * glow));
      }
    }
  },
  shootingStar({ pose, t, line, dot, ease }) {
    pose(-4, t > 0.47 ? "lookRight" : "lookLeft");
    const p = ease(0.16, 0.76),
      x = -19 + 118 * p,
      y = -20 + 29 * p;
    line(x - 19, y - 5, x, y, "o");
    line(x - 9, y - 2, x, y, "y");
    dot(x, y, "w", 3);
    for (let i = 0; i < 7; i++) dot(x - 4 * i, y - i * 1.6 + wave(t * 9 + i * 0.6) * 2, "i");
  },
  moonrise({ pose, t, oval, box }) {
    pose(-3, t < 0.51 ? "lookLeft" : "lookRight");
    const x = -27 + 118 * t,
      y = 4 - 16 * sin(PI * t);
    oval(x, y, 8, 8, "w");
    oval(x - 1, y - 1, 7, 7, "i");
    oval(x - 4, y - 2, 2, 2, "s");
    box(x + 2, y + 2, 3, 3, "s");
    box(x + 3, y - 4, 2, 2, "s");
  },
  batPass({ pose, t, line, dot, oval }) {
    pose(-2, t < 0.5 ? "lookLeft" : "lookRight");
    const x = -29 + 122 * t,
      y = 4 + 9 * wave(2 * t),
      h = 7 * wave(10 * t);
    oval(x, y, 2, 3, "a");
    for (const side of [-1, 1]) {
      dot(x + side, y - 1, "w");
      dot(x + side * 2, y - 4, "a");
      line(x + 2 * side, y, x + 6 * side, y - h, "v", 3);
      line(x + 6 * side, y - h, x + 10 * side, y - h + 3, "a", 2);
    }
  },
  owlWatch({ t, pose, stamp, line, ease, dot }) {
    const x = -36 + 40 * (ease(0.01, 0.3) - ease(0.68, 0.99));
    pose(-2, "lookLeft");
    line(x - 19, 16, x + 12, 16, "b", 3);
    stamp(
      [
        "b       b",
        "bbtttttbb",
        "byyybyyyb",
        "bykybykyb",
        "bttyyyttb",
        "btwwowwtb",
        "bbtwwwtbb",
        " bbtttbb ",
        "  oo oo  ",
      ],
      x,
      7,
    );
    if (abs(t - 0.46) < 0.026 || abs(t - 0.58) < 0.018)
      for (let i = 0; i < 2; i++) dot(x + 1 + i * 4, 9, "b", 3);
  },
  stargaze({ t, pose, dot, active }) {
    pose(-4, t < 0.5 ? "lookLeft" : "lookRight");
    for (let i = 0; i < 15; i++) {
      const x = ((i * 41) % 83) - 10,
        y = ((i * 23) % 29) - 20;
      const glow = wave(t * 2 + i * 0.29) * active;
      if (glow > 0) dot(x, y, "i", round(2 * glow));
      if (glow > 0.59)
        for (const d of [-1, 2]) {
          dot(x + d, y, "h");
          dot(x, y + d, "h");
        }
    }
  },
  moonlitRipples(s) {
    const { t, pose, line, oval, active } = s;
    pose(2, "blink");
    pond(s, 12);
    const x = 86 - 115 * t;
    oval(x, -4, 6, 6, "i");
    for (let i = 0; i < 5; i++) {
      const u = x + wave(t * 3 + i * 0.3) * 4;
      if (u > 6 && u < 61) line(u - 5 * active, 44 + 2 * i, u + 5 * active, 44 + 2 * i, "w");
    }
  },
  frogChorus({ pose, t, stamp, oval, ease }) {
    pose(3, t < 0.53 ? "lookLeft" : "lookRight");
    for (const side of [-1, 1]) {
      const x = 32 + side * (59 - 29 * (ease(0, 0.27) - ease(0.73, 1)));
      stamp([" gk  gk ", "gllllllg", "gggggggg", "g g  g g"], x - 4, 51);
      const r = round(3 + 2 * wave(5 * t + side * 0.25));
      oval(x, 50, r, r, "l");
      oval(x - 1, 49, 1, 1, "w");
    }
  },
  bedOfHay({ pose, line, ease }) {
    const settle = ease(0.13, 0.35) - ease(0.69, 0.93);
    pose(0, settle > 0.7 ? "sleep" : "blink", -2 * settle);
    for (let i = 0; i < 24; i++) {
      const x = (i * 19) % 63,
        y = 58 - ((i % 6) + 5) * settle;
      line(x, y, x + (i % 2 ? 7 : -7), y + 4, i % 3 ? "t" : "y", 2);
    }
  },
  dreamSwim({ t, pose, oval, stamp, ease }) {
    pose(0, t > 0.14 && t < 0.84 ? "sleep" : "blink");
    const p = ease(0.17, 0.41) - ease(0.66, 0.83);
    if (p > 0) {
      oval(52, 17, 2 * p, 2 * p, "i");
      oval(52 + 4 * p, 17 - 7 * p, 3 * p, 3 * p, "i");
      oval(52 + 6 * p, 17 - 20 * p, 14 * p, 10 * p, "i");
      const fish = ["  oo    o", " okyooooo", "  yoo   o", "         ", "h  hh  hh", " hh  hh  "];
      const width = round(9 * ramp(p, 0.52, 0.99));
      if (width)
        stamp(
          fish.map((row) => row.slice(0, width)),
          54 + wave(t * 4) * 3,
          -6,
        );
    }
  },
} satisfies Record<string, Scene>;

const scenes = {
  ...food,
  ...insects,
  ...neighbors,
  ...water,
  ...weather,
  ...care,
  ...garden,
  ...birds,
  ...trail,
  ...night,
};
export type SceneName = keyof typeof scenes;
export const sceneNames = Object.keys(scenes) as SceneName[];
export function paintScene(name: SceneName, t: number, box: Box, stamp: Stamp, draw: Pose) {
  scenes[name](toolsForScene(t, box, stamp, draw));
}
