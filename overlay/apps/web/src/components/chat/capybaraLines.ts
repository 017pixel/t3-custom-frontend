import { remainingPercent } from "@t3tools/shared/usageLimits";
import type { ServerProvider } from "@t3tools/contracts";
import type { useGT } from "gt-react";
import { capybaraCustomLines } from "./capybaraCustomLines";

type GT = ReturnType<typeof useGT>;
export type CapybaraStatus = "offline" | "waiting" | "failed" | "working" | "finished" | "idle";

export function capybaraLowLimit(provider: ServerProvider | null) {
  const limits = provider?.usageLimits;
  if (!limits || limits.needsUsageAccess || limits.unavailable) return null;
  let left = 100;
  for (const window of limits.windows) {
    if (window.resetsAt && Date.parse(window.resetsAt) <= Date.now()) continue;
    left = Math.min(left, remainingPercent(window));
  }
  return left <= 15 ? left : null;
}

function statusLines(status: CapybaraStatus, gt: GT) {
  switch (status) {
    case "offline":
      return [gt`No connection. I'll keep watch.`, gt`Offline? A good time for a nap.`];
    case "waiting":
      return [gt`The agent is waiting for you.`, gt`I think it's your turn.`];
    case "failed":
      return [
        gt`That didn't quite work. I'm still here.`,
        gt`One bump in the road. We'll be okay.`,
      ];
    case "working":
      return [gt`The agent is on it. I'll keep you company.`, gt`Things are moving. So am I.`];
    case "finished":
      return [gt`The agent is done. Time for a little hop.`, gt`One more thing done!`];
    case "idle":
      return [];
  }
}

export function selectCapybaraLine(
  gt: GT,
  locale: string,
  context: {
    status: CapybaraStatus;
    project: string | null;
    provider: string | null;
    remaining: number | null;
    waking: boolean;
  },
  previous: string | null,
  random: () => number,
) {
  const { status, project, provider, remaining, waking } = context;
  const language = locale === "de" || locale.startsWith("de-") ? "de" : "en";
  const variables = { project, provider, remaining };
  const additions = (category: keyof typeof capybaraCustomLines) =>
    capybaraCustomLines[category].map((line) =>
      line[language].replaceAll(
        /\$\{\{ (project|provider|remaining) \}\}/g,
        (_placeholder, key: keyof typeof variables) => String(variables[key] ?? ""),
      ),
    );
  const generic = [
    gt`Hello there!`,
    gt`All calm down here.`,
    gt`How's the new feature coming along?`,
    gt`I'm keeping an eye on things.`,
    gt`Have you had some water yet?`,
    gt`I'd trade a code review for a warm bath.`,
    gt`I'm very good at doing nothing.`,
    gt`Did you see that hop?`,
    ...additions("generic"),
  ];
  const projectLines = project
    ? [
        gt`How's ${{ project }} going?`,
        gt`I'll keep you company in ${{ project }}.`,
        ...additions("project"),
      ]
    : [];
  const quotaLines =
    provider !== null && remaining !== null
      ? [
          gt`${{ provider }} has ${{ remaining }}% left. Stretch break?`,
          ...additions("providerUsage"),
        ]
      : [];
  const contextual = [...statusLines(status, gt), ...additions(status)];
  const pool = waking
    ? [gt`I was just resting my eyes.`, gt`Is it snack time already?`, ...additions("waking")]
    : status === "offline" || status === "waiting"
      ? contextual
      : quotaLines.length > 0 && random() < 0.35
        ? quotaLines
        : random() < 0.75
          ? [...contextual, ...projectLines]
          : generic;
  const choices = pool.filter((line) => line !== previous);
  return choices[Math.floor(random() * choices.length)] ?? pool[0] ?? generic[0]!;
}
