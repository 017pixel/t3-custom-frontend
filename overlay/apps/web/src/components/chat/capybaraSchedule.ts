export const SCENE_INTERVAL = 5 * 60_000;

// Shared by chat mounts so changing threads doesn't restart the five minutes.
export function createSceneSchedule<T extends string>(scenes: readonly T[], random = Math.random) {
  let remaining: T[] = [];
  let previous: T | undefined;
  let due: number | undefined;

  function delay(now: number) {
    due ??= now + SCENE_INTERVAL;
    return Math.max(0, due - now);
  }

  function take(now: number) {
    if (delay(now) > 0) return;
    if (!remaining.length) remaining = [...scenes];
    // Choose uniformly among the eligible entries, including at the round boundary.
    const choices = remaining.filter((scene) => scene !== previous);
    const scene = choices[Math.floor(random() * choices.length)];
    if (!scene) return;
    remaining.splice(remaining.indexOf(scene), 1);
    previous = scene;
    due = now + SCENE_INTERVAL;
    return scene;
  }
  return { delay, take };
}
