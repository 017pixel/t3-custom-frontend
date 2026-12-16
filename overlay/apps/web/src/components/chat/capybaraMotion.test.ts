import { expect, it } from "vite-plus/test";
import { createSceneSchedule } from "./capybaraSchedule";
import { paintScene, sceneNames } from "./capybaraScenes";
import {
  CAPYBARA_ANIMATIONS,
  capybaraWalkTarget,
  pickCapybaraAction,
  fallDuration,
  advanceThrow,
  throwVelocity,
  sleepCycle,
} from "./capybaraMotion";

it("returns to the same floor after one continuous jump", () => {
  const jump = CAPYBARA_ANIMATIONS.hop;
  const heights = jump.map((step) => step.rise);
  expect(heights[0]).toBe(0);
  expect(heights.at(-1)).toBe(0);
  const peak = heights.indexOf(Math.max(...heights));
  expect(peak).toBeGreaterThan(2);
  expect(heights.slice(0, peak + 1)).toEqual(heights.slice(0, peak + 1).toSorted((a, b) => a - b));
  expect(heights.slice(peak)).toEqual(heights.slice(peak).toSorted((a, b) => b - a));
  expect(jump.at(-1)?.nod).toBe(0);
});

it("keeps all spontaneous actions playable without triggering agent-only signals", () => {
  for (const hour of [0, 8, 14, 20]) {
    const actions = new Set(
      Array.from({ length: 1000 }, (_, i) => pickCapybaraAction(hour, () => i / 1000)),
    );
    expect(actions.has("walk")).toBe(true);
    for (const action of actions) {
      expect(["typing", "alert", "heart", "land"]).not.toContain(action);
      if (action !== "walk") expect(CAPYBARA_ANIMATIONS[action].length).toBeGreaterThan(0);
    }
  }
});

it("keeps walks within the chat after a resize", () => {
  for (const max of [25, 90, 900]) {
    for (const from of [0, max / 2, max]) {
      for (const value of [0, 0.3, 0.6, 0.99]) {
        const to = capybaraWalkTarget(from, max, () => value);
        expect(to).toBeGreaterThanOrEqual(0);
        expect(to).toBeLessThanOrEqual(max);
      }
    }
  }
});

it("spaces scenes five minutes apart without building up a queue while hidden", () => {
  const schedule = createSceneSchedule(sceneNames, () => 0);
  expect(schedule.delay(0)).toBe(300_000);
  expect(schedule.take(299_999)).toBeUndefined();
  expect(schedule.take(300_000)).toBeDefined();
  expect(schedule.take(300_000)).toBeUndefined();
  expect(schedule.take(3_000_000)).toBeDefined();
  expect(schedule.delay(3_000_000)).toBe(300_000);
});

it("plays every scene once per round and avoids repeats at round boundaries", () => {
  expect(sceneNames).toHaveLength(100);
  for (const random of [() => 0, () => 0.99999, () => 0.5]) {
    const schedule = createSceneSchedule(sceneNames, random);
    schedule.delay(0);
    const picks = Array.from({ length: 300 }, (_, i) => schedule.take((i + 1) * 300_000));
    for (let i = 0; i < 300; i += 100)
      expect(new Set(picks.slice(i, i + 100))).toEqual(new Set(sceneNames));
    expect(picks.every((scene, i) => scene !== picks[i - 1])).toBe(true);
  }
  let sample = 0;
  const boundary = createSceneSchedule(["one", "two"], () => sample);
  boundary.delay(0);
  expect(boundary.take(300_000)).toBe("one");
  expect(boundary.take(600_000)).toBe("two");
  sample = 0.99;
  expect(boundary.take(900_000)).toBe("one");
});

it("renders 100 distinct scenes with valid pixel coordinates and grounded endpoints", () => {
  const signatures = new Set<string>();
  for (const scene of sceneNames) {
    const sample: string[] = [];
    for (let i = 0; i <= 20; i++) {
      const poses: string[] = [];
      paintScene(
        scene,
        i / 20,
        (x, y, w, h, c) => {
          if (![x, y, w, h].every(Number.isFinite) || w < 0 || h < 0) throw new Error(scene);
          sample.push([Math.round(x), Math.round(y), w, h, c].join(","));
        },
        (rows, x, y) => sample.push(rows.join("") + x + y),
        (frame, nod, rise) => poses.push([frame, nod, rise].join(",")),
      );
      expect(poses).toHaveLength(1);
      if (!i || i === 20) expect(poses).toEqual(["calm,0,0"]);
      sample.push(...poses);
    }
    signatures.add(sample.join("|"));
  }
  expect(signatures.size).toBe(100);
});

it("rolls water across the floor and drains it back to the same bank", () => {
  function wetColumns(t: number) {
    const columns = new Set<number>();
    paintScene(
      "takeSip",
      t,
      (x, _y, _w, h, color) => {
        if (color === "u" && h > 0) columns.add(x);
      },
      () => {},
      () => {},
    );
    return columns;
  }
  expect(wetColumns(0).size).toBe(0);
  expect(wetColumns(0.08).has(55)).toBe(true);
  expect(wetColumns(0.08).has(10)).toBe(false);
  expect(wetColumns(0.5).has(10)).toBe(true);
  expect(wetColumns(0.92).has(10)).toBe(false);
  expect(wetColumns(0.92).has(55)).toBe(true);
  expect(wetColumns(1).size).toBe(0);
});

it("gives a higher drop more airtime and caps long falls", () => {
  expect(fallDuration(12)).toBeLessThan(fallDuration(120));
  expect(fallDuration(120)).toBeLessThan(fallDuration(500));
  expect(fallDuration(5000)).toBe(850);
});

it("closes a sleeping breath without a jump and keeps it in time with the Zs", () => {
  expect(sleepCycle.at(-1)).toMatchObject({ rise: sleepCycle[0]!.rise, nod: sleepCycle[0]!.nod });
  expect(sleepCycle.reduce((sum, step) => sum + step.duration, 0)).toBe(3600);
  expect(Math.max(...sleepCycle.map((step) => step.rise))).toBe(2);
});

it("only throws on a quick release and respects the last direction", () => {
  const samples = [
    { x: 0, y: 0, time: 0 },
    { x: 90, y: -100, time: 300 },
    { x: 35, y: -142, time: 355 },
  ];
  expect(throwVelocity(samples, 360)?.vx).toBeLessThan(0);
  expect(throwVelocity(samples, 360)?.vy).toBeGreaterThan(0);
  expect(throwVelocity(samples, 460)).toBeNull();
  expect(
    throwVelocity(
      [
        { x: 0, y: 0, time: 0 },
        { x: 22, y: 0, time: 100 },
      ],
      100,
    ),
  ).toBeNull();
});
it("gives a lateral flick enough loft to travel from the floor", () => {
  const v = throwVelocity(
    [
      { x: 0, y: 0, time: 0 },
      { x: 75, y: 0, time: 75 },
    ],
    75,
  )!;
  expect(v.vx).toBeGreaterThan(0);
  expect(v.vy).toBeGreaterThan(0);
});

it("arcs upwards, rebounds at the edge and reaches the floor", () => {
  let state = { x: 170, lift: 110, vx: 650, vy: 430 };
  state = advanceThrow(state, 0.05, 190, 200);
  expect(state.lift).toBeGreaterThan(110);
  expect(state.vx).toBeLessThan(0);
  for (let i = 0; i < 130 && state.lift > 0; i++) {
    state = advanceThrow(state, 1 / 60, 190, 200);
    expect(state.x).toBeGreaterThanOrEqual(0);
    expect(state.x).toBeLessThanOrEqual(190);
    expect(state.lift).toBeLessThanOrEqual(200);
  }
  expect(state.lift).toBe(0);
});
