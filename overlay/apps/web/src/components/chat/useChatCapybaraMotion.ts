import * as Schema from "effect/Schema";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import { observeResize } from "../../lib/observeResize";
import {
  CAPYBARA_ANIMATIONS,
  cel,
  fallDuration,
  advanceThrow,
  throwVelocity,
  type DragSample,
  sleepCycle,
  type CapybaraAction,
  capybaraWalkTarget,
  napDelay,
  pickCapybaraAction,
  type CapybaraFrame,
  type CapybaraGesture,
} from "./capybaraMotion";
import { createPixelActor, preloadCapybaraFrames } from "./capybaraPixels";
import { createSceneSchedule } from "./capybaraSchedule";
import { sceneNames, SCENE_DURATION } from "./capybaraScenes";

const scenes = createSceneSchedule(sceneNames);
export const CAPYBARA_SPEECH_MS = 4_200;
const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
const POSITION_KEY = "t3code:chat-capybara-position:v1";
const Position = Schema.NullOr(
  Schema.Struct({ position: Schema.Number, facing: Schema.Literals(["left", "right"]) }),
);

type Facing = "left" | "right";
type Point = { x: number; lift: number };

let preloaded = false;

function preloadFrames() {
  if (preloaded) return;
  preloaded = true;
  preloadCapybaraFrames();
}

function scheduleFramePreload(): () => void {
  if (preloaded) return () => undefined;
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(preloadFrames);
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(preloadFrames, 1_000);
  return () => window.clearTimeout(timer);
}

function startCapybara(
  stage: HTMLDivElement,
  actor: HTMLDivElement,
  setAction: (action: CapybaraAction) => void,
) {
  const pixels = createPixelActor(actor.querySelector("canvas")!);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const remembered = readLocalStorageValue(POSITION_KEY, null, Position);
  let position = remembered?.position ?? Math.max(0, stage.clientWidth - actor.offsetWidth) * 0.3;
  let facing: Facing = remembered?.facing ?? "right";
  let max = 0;
  let maxLift = 0;
  let stepTimer = 0;
  let idleTimer = 0;
  let lastInput = Date.now();
  let speechEnds = 0;
  let action: CapybaraAction = "idle";
  let sceneTimer = 0;
  let sceneFrame = 0;
  let lastPoke = 0;
  let hoverTimer = 0;
  let breathTimer = 0;
  let baseFrame: CapybaraFrame = "calm";
  let sleeping = false;
  let paused = false;
  let hovered = false;
  let focused = false;
  let lift = 0;
  let grabOrigin: Point | null = null;
  let flightFrame = 0;
  const samples: DragSample[] = [];
  const airborne = () => action === "glide" || action === "throw" || action === "fall";
  let movement: { animation: Animation; from: Point; to: Point } | null = null;

  function place(next: number, nextLift = lift) {
    position = Math.min(max, Math.max(0, next));
    lift = Math.min(maxLift, Math.max(0, nextLift));
    actor.style.setProperty("--capybara-x", `${position}px`);
    actor.style.setProperty("--capybara-lift", `${lift}px`);
    actor.dataset.facing = facing;
  }

  function show(frame: CapybaraFrame, nextAction: CapybaraAction, step = cel(frame), index = 0) {
    window.clearTimeout(breathTimer);
    if (action !== nextAction) setAction(nextAction);
    if (action === "scene") delete actor.dataset.scene;
    action = nextAction;
    actor.dataset.frame = frame;
    pixels.paint(step, action, index);
  }

  function rest() {
    const still = paused || document.hidden || reducedMotion.matches;
    if (sleeping) {
      function dream(phase: number) {
        const step = sleepCycle[phase]!;
        show("sleep", "sleep", step);
        if (!still)
          breathTimer = window.setTimeout(
            () => dream((phase + 1) % sleepCycle.length),
            step.duration,
          );
      }
      dream(0);
      return;
    }
    show(baseFrame, "idle");
    if (still) return;
    function breathe(phase: number) {
      if (action !== "idle") return;
      const twitch = phase === 1 && Math.random() < 0.35;
      show(baseFrame, "idle", cel(baseFrame, 0, 0, phase === 0 ? 0 : -1), twitch ? 2 : 0);
      breathTimer = window.setTimeout(
        () => breathe(twitch ? 2 : phase === 0 ? 1 : 0),
        twitch ? 120 : 850,
      );
    }
    breathTimer = window.setTimeout(() => breathe(1), 800);
  }

  function stop() {
    cancelAnimationFrame(sceneFrame);
    window.cancelAnimationFrame(flightFrame);
    actor.style.removeProperty("--flight-angle");
    actor.style.removeProperty("--cloud-opacity");
    window.clearTimeout(stepTimer);
    window.clearTimeout(breathTimer);
    if (!movement) return;
    const { animation, from, to } = movement;
    const progress = animation.effect?.getComputedTiming().progress ?? 0;
    place(from.x + (to.x - from.x) * progress, from.lift + (to.lift - from.lift) * progress);
    animation.cancel();
    movement = null;
  }

  function schedule(delay = 2_400 + Math.random() * 4_500) {
    window.clearTimeout(stepTimer);
    if (
      paused ||
      sleeping ||
      hovered ||
      focused ||
      grabOrigin ||
      document.hidden ||
      reducedMotion.matches
    )
      return;
    stepTimer = window.setTimeout(wander, Math.max(delay, speechEnds - Date.now()));
  }

  function finish() {
    rest();
    schedule();
  }

  function play(gesture: CapybaraGesture) {
    stop();
    window.clearTimeout(hoverTimer);
    const sequence = reducedMotion.matches
      ? [cel(gesture === "alert" ? "worry" : "happyA", 650)]
      : CAPYBARA_ANIMATIONS[gesture];
    function next(index: number) {
      const step = sequence[index];
      if (!step) {
        finish();
        return;
      }
      show(step.frame, reducedMotion.matches ? "blink" : gesture, step, index);
      stepTimer = window.setTimeout(() => next(index + 1), step.duration);
    }
    next(0);
  }

  function animateTo(to: Point, duration: number, easing: string) {
    const from = { x: position, lift };
    const animation = actor.animate(
      [from, to].map((point) => ({ transform: `translate(${point.x}px, ${-point.lift}px)` })),
      { duration, fill: "forwards", easing },
    );
    movement = { animation, from, to };
    return animation;
  }

  function startWalk(to = capybaraWalkTarget(position, max, Math.random), manual = false) {
    const distance = Math.abs(to - position);
    const duration = manual ? 340 : Math.max(650, distance * 23);
    const cycles = manual ? 1 : Math.max(1, Math.round(distance / 20));
    facing = to < position ? "left" : "right";
    place(position, 0);
    const animation = animateTo({ x: to, lift: 0 }, duration, "cubic-bezier(.38,.25,.72,.92)");
    let previousIndex = -1;
    const stride = () => {
      if (movement?.animation !== animation) return;
      const progress = animation.effect?.getComputedTiming().progress ?? 0;
      const index = Math.floor(progress * cycles * 16) % 16;
      if (previousIndex === index) {
        stepTimer = window.setTimeout(stride, 29);
        return;
      }
      previousIndex = index;
      const rise = index % 8 >= 2 && index % 8 <= 5 ? 1 : 0;
      show("calm", "walk", cel("calm", 0, rise, index % 8 === 6 ? 1 : 0), index);
      stepTimer = window.setTimeout(stride, 29);
    };
    stride();
    animation.onfinish = () => {
      if (movement?.animation !== animation) return;
      stop();
      finish();
      rememberPosition();
    };
  }

  function grab(time: number) {
    samples.length = 0;
    samples.push({ x: 0, y: 0, time });
    stop();
    grabOrigin = { x: position, lift };
    speechEnds = 0;
    sleeping = false;
    lastInput = Date.now();
    checkIdle();
    show("happyA", "held", cel("happyA", 0, 4));
  }

  function drag(dx: number, dy: number, time: number) {
    if (!grabOrigin) return;
    samples.push({ x: dx, y: dy, time });
    while (samples.length > 1 && time - samples[0]!.time > 105) samples.shift();
    place(grabOrigin.x + dx, Math.max(reducedMotion.matches ? 0 : 12, grabOrigin.lift - dy));
  }

  function drop(time: number, cancelled: boolean) {
    if (!grabOrigin) return;
    grabOrigin = null;
    hovered = false;
    noteActivity();
    checkIdle();
    if (reducedMotion.matches || lift === 0) {
      place(position, 0);
      finish();
      rememberPosition();
      return;
    }
    const velocity = cancelled ? null : throwVelocity(samples, time);
    if (velocity && Math.abs(velocity.vx) > 150) facing = velocity.vx < 0 ? "left" : "right";
    let flight = { x: position, lift, vx: velocity?.vx ?? 0, vy: velocity?.vy ?? 0 };
    const origin = { x: position, lift };
    const duration = Math.min(5.5, 0.72 + lift / 110);
    const start = performance.now();
    let previous = start;
    show("happyA", velocity ? "throw" : "glide", cel("happyA", 0, 4));
    function fly(now: number) {
      const elapsed = Math.max(0, (now - start) / 1000);
      let angle: number;
      if (velocity) {
        flight = advanceThrow(
          flight,
          Math.max(0, Math.min(0.05, (now - previous) / 1000)),
          max,
          maxLift,
        );
        previous = now;
        place(flight.x, flight.lift);
        angle = Math.max(-14, Math.min(14, flight.vx / 95));
      } else {
        const t = Math.min(1, elapsed / duration);
        const wave = elapsed * 3.2;
        const sway = Math.min(23, origin.lift / 6) * Math.sin(wave);
        place(origin.x + sway, origin.lift * (1 - t * t * (3 - 2 * t)));
        angle = 7 * Math.cos(wave) * Math.min(elapsed * 5, 1);
      }
      const softness = Math.min(1, lift / 30);
      actor.style.setProperty("--flight-angle", angle * softness + "deg");
      actor.style.setProperty("--cloud-opacity", String(softness));
      if (lift > 0) flightFrame = window.requestAnimationFrame(fly);
      else {
        stop();
        if (velocity) play("land");
        else finish();
        rememberPosition();
      }
    }
    flightFrame = window.requestAnimationFrame(fly);
  }

  function burstCloud() {
    if (action === "fall") return true;
    if (action !== "glide" && action !== "throw") return false;
    stop();
    fall();
    return true;
  }

  function fall() {
    const height = lift;
    // Quadratic descent, with the landing absorbing the speed at floor contact.
    const animation = animateTo(
      { x: position, lift: 0 },
      fallDuration(height),
      "cubic-bezier(.333,0,.667,.333)",
    );
    function tumble() {
      if (movement?.animation !== animation) return;
      const elapsed = Number(animation.currentTime ?? 0);
      const phase = Math.floor(elapsed / 42);
      const kick = height >= 48 ? phase * 3 : 0;
      show(
        "worry",
        "fall",
        cel("worry", 0, 0, height >= 48 ? [-1, -2, -1, 0][phase % 4]! : 0),
        kick,
      );
      stepTimer = window.setTimeout(tumble, 42);
    }
    tumble();
    animation.onfinish = () => {
      if (movement?.animation !== animation) return;
      stop();
      play("land");
      rememberPosition();
    };
  }

  function wander() {
    if (paused || document.hidden || grabOrigin || reducedMotion.matches) return;
    const gesture = pickCapybaraAction(new Date().getHours(), Math.random);
    if (gesture === "walk") {
      if (max > 24) startWalk();
      else finish();
      return;
    }
    play(gesture);
  }

  function scheduleScene() {
    window.clearTimeout(sceneTimer);
    if (paused || document.hidden || reducedMotion.matches) return;
    sceneTimer = window.setTimeout(startScene, scenes.delay(Date.now()));
  }

  function startScene() {
    if (paused || document.hidden || reducedMotion.matches) return;
    // Leave direct interactions and status feedback intact. Never queue a backlog.
    if (grabOrigin || Date.now() < speechEnds || !["idle", "sleep", "walk"].includes(action)) {
      sceneTimer = window.setTimeout(startScene, 400);
      return;
    }
    const scene = scenes.take(Date.now());
    scheduleScene();
    if (!scene) return;
    stop();
    window.clearTimeout(hoverTimer);
    window.clearTimeout(idleTimer);
    sleeping = false;
    if (position < 24) facing = "right";
    else if (max - position < 24) facing = "left";
    place(position, 0);
    action = "scene";
    setAction(action);
    delete actor.dataset.frame;
    actor.dataset.scene = scene;
    checkIdle();
    const start = performance.now();
    const draw = () => {
      const elapsed = performance.now() - start;
      if (elapsed >= SCENE_DURATION) {
        finish();
        checkIdle();
        return;
      }
      pixels.scene(scene, elapsed / SCENE_DURATION);
      sceneFrame = requestAnimationFrame(draw);
    };
    draw();
  }

  function checkIdle() {
    window.clearTimeout(idleTimer);
    if (paused || document.hidden || grabOrigin) return;
    const remaining = napDelay(new Date().getHours()) - (Date.now() - lastInput);
    if (remaining > 0) {
      idleTimer = window.setTimeout(checkIdle, remaining);
      return;
    }
    if (action === "scene") {
      idleTimer = window.setTimeout(checkIdle, SCENE_DURATION);
      return;
    }
    sleeping = true;
    stop();
    place(position, 0);
    if (reducedMotion.matches) return rest();
    show("blink", "blink", cel("blink", 0, 0, 2));
    stepTimer = window.setTimeout(() => {
      show("blink", "blink", cel("blink", 0, 0, 5));
      stepTimer = window.setTimeout(rest, 180);
    }, 140);
  }

  function noteActivity() {
    if (paused) return;
    lastInput = Date.now();
    if (!sleeping) return;
    sleeping = false;
    checkIdle();
    play("yawn");
  }

  function resize() {
    max = Math.max(0, stage.clientWidth - actor.offsetWidth);
    maxLift = Math.max(0, (stage.parentElement?.clientHeight ?? 0) - stage.clientHeight);
    if (
      movement &&
      (Math.max(movement.from.x, movement.to.x) > max || movement.from.lift > maxLift)
    ) {
      stop();
      place(position, 0);
      finish();
    }
    place(position);
  }

  function syncActivity() {
    scheduleScene();
    if (paused || document.hidden) {
      window.clearTimeout(hoverTimer);
      window.clearTimeout(idleTimer);
      stop();
      grabOrigin = null;
      place(position, 0);
      if (document.hidden) rememberPosition();
      rest();
      return;
    }
    if (sleeping) return rest();
    checkIdle();
    if (sleeping) return;
    rest();
    schedule(650);
  }

  function rememberPosition() {
    writeLocalStorageValue(POSITION_KEY, { position, facing }, null, Position);
  }

  function motionChanged() {
    scheduleScene();
    if (grabOrigin) return;
    stop();
    place(position, 0);
    finish();
  }

  function setInteraction(kind: "hover" | "focus", active: boolean) {
    if (kind === "hover") hovered = active;
    else focused = active;
    if (active && action === "walk") {
      stop();
      rest();
    }
    if (action === "idle") schedule();
    window.clearTimeout(hoverTimer);
    if (active && !reducedMotion.matches && !paused && !sleeping && action === "idle") {
      hoverTimer = window.setTimeout(() => {
        if (action === "idle" && !grabOrigin && !paused && !document.hidden) play("sniff");
      }, 230);
    }
  }

  resize();
  place(position);
  rest();
  const cancelFramePreload = scheduleFramePreload();
  checkIdle();
  scheduleScene();
  schedule(550 + Math.random() * 800);
  const unobserve = observeResize(
    stage.parentElement ? [stage, stage.parentElement] : stage,
    resize,
  );
  for (const event of ACTIVITY_EVENTS) {
    window.addEventListener(event, noteActivity, { passive: true });
  }
  document.addEventListener("visibilitychange", syncActivity);
  reducedMotion.addEventListener("change", motionChanged);

  return {
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      if (paused) {
        hovered = false;
        focused = false;
      }
      syncActivity();
    },
    setInteraction,
    grab,
    drag,
    drop,
    burstCloud,
    nudge(dx: number) {
      if (grabOrigin || paused || airborne()) return;
      stop();
      facing = dx < 0 ? "left" : "right";
      const target = Math.min(max, Math.max(0, position + dx));
      if (!reducedMotion.matches && Math.abs(target - position) > 8) {
        startWalk(target, true);
        return;
      }
      place(target, 0);
      finish();
      rememberPosition();
    },
    setWorry(worry: boolean) {
      baseFrame = worry ? "worry" : "calm";
      if (action === "idle") rest();
    },
    trick(gesture: "hop" | "orange" | "butterfly") {
      if (paused || grabOrigin || airborne() || document.hidden) return;
      noteActivity();
      play(gesture);
    },
    react(gesture: CapybaraGesture) {
      if (
        paused ||
        sleeping ||
        grabOrigin ||
        airborne() ||
        document.hidden ||
        Date.now() < speechEnds
      )
        return;
      play(gesture);
    },
    poke() {
      speechEnds = Date.now() + CAPYBARA_SPEECH_MS;
      const waking = sleeping || action === "yawn";
      noteActivity();
      if (waking) return true;
      const repeat = Date.now() - lastPoke < 620;
      lastPoke = Date.now();
      if (repeat) {
        play("heart");
        return false;
      }
      const gestures = [
        "celebrate",
        "hop",
        "wave",
        "bow",
        "wiggle",
        "butterfly",
        "orange",
      ] as const;
      const gesture = gestures[Math.floor(Math.random() * gestures.length)] ?? "celebrate";
      play(gesture);
      return false;
    },
    dispose() {
      cancelFramePreload();
      window.clearTimeout(sceneTimer);
      window.clearTimeout(hoverTimer);
      pixels.dispose();
      stop();
      rememberPosition();
      window.clearTimeout(idleTimer);
      unobserve();
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, noteActivity);
      document.removeEventListener("visibilitychange", syncActivity);
      reducedMotion.removeEventListener("change", motionChanged);
    },
  };
}

export function useChatCapybaraMotion(
  stageRef: RefObject<HTMLDivElement | null>,
  actorRef: RefObject<HTMLDivElement | null>,
  paused: boolean,
) {
  const [action, setAction] = useState<CapybaraAction>("idle");
  const control = useRef<ReturnType<typeof startCapybara> | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the actor's DOM animation, input listeners and idle timers
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const actor = actorRef.current;
    if (!stage || !actor) return;
    const capybara = startCapybara(stage, actor, setAction);
    control.current = capybara;
    return () => {
      capybara.dispose();
      control.current = null;
    };
  }, [stageRef, actorRef]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- suspends motion while the chat is inert behind an app dialog
  useLayoutEffect(() => control.current?.setPaused(paused), [paused]);

  return { action, control };
}
