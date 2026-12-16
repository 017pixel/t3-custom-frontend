import * as Schema from "effect/Schema";
import type { ServerProvider } from "@t3tools/contracts";
import { T, useGT, useLocale } from "gt-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { Switch } from "../ui/switch";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { capybaraLowLimit, selectCapybaraLine, type CapybaraStatus } from "./capybaraLines";
import { CAPYBARA_SPEECH_MS, useChatCapybaraMotion } from "./useChatCapybaraMotion";
import "./chatCapybara.css";

const STORAGE_KEY = "t3code:chat-capybara-enabled";
const SPEECH_EXIT_MS = 140;
// Two staggered bursts, the second timed to the high jump.
const PARTY_CONFETTI = Array.from({ length: 22 }, (_, i) => {
  const side = i % 2 ? 1 : -1;
  const spread = (i * 7) % 11;
  return {
    key: side * (spread + 1),
    style: {
      "--piece-x": side * (0.12 + spread * 0.051),
      "--piece-y": -(0.44 + ((i * 5) % 9) * 0.055),
      "--piece-delay": `${(i < 12 ? 90 : 800) + (i % 6) * 29}ms`,
      "--piece-turn": `${side * (200 + spread * 32)}deg`,
      "--piece-time": `${915 + (i % 5) * 58}ms`,
    } as CSSProperties,
  };
});

function useCapybaraPreference() {
  return useLocalStorage(STORAGE_KEY, true, Schema.Boolean);
}

export function useChatCapybaraEnabled() {
  return useCapybaraPreference()[0];
}

export function ChatCapybara({
  threadKey,
  paused,
  completedRun,
  pendingRequest,
  project,
  provider,
  status,
}: {
  threadKey: string;
  paused: boolean;
  completedRun: string | null;
  pendingRequest: string | null;
  project: string | null;
  provider: ServerProvider | null;
  status: CapybaraStatus;
}) {
  const gt = useGT();
  const locale = useLocale();
  const stage = useRef<HTMLDivElement>(null);
  const actor = useRef<HTMLDivElement>(null);
  const { action, control } = useChatCapybaraMotion(stage, actor, paused);
  const previous = useRef({ threadKey, completedRun, pendingRequest, status });
  const lastLine = useRef<string | null>(null);
  const timer = useRef(0);
  const speechExitTimer = useRef(0);
  const pointer = useRef<{ id: number; x: number; y: number; time: number; moved: boolean } | null>(
    null,
  );
  const dragged = useRef(false);
  const holdTimer = useRef(0);
  const [speech, setSpeech] = useState<{
    thread: string;
    text: string;
    leaving: boolean;
  } | null>(null);
  const remaining = capybaraLowLimit(provider);
  const worried = status === "offline" || status === "failed" || remaining !== null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- applies thread status to the actor's current resting frame
  useEffect(() => control.current?.setWorry(worried), [control, worried]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays gestures for new events in the visible thread
  useEffect(() => {
    const before = previous.current;
    previous.current = { threadKey, completedRun, pendingRequest, status };
    if (before.threadKey !== threadKey) return;
    if (pendingRequest !== null && before.pendingRequest !== pendingRequest)
      control.current?.react("hop");
    else if (completedRun !== null && before.completedRun !== completedRun)
      control.current?.react("party");
    else if (before.status !== status) {
      if (status === "working") control.current?.react("typing");
      else if (status === "failed" || status === "offline") control.current?.react("alert");
      else if (before.status === "offline") control.current?.react("wave");
    }
  }, [completedRun, control, pendingRequest, threadKey, status]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels the speech bubble timer on unmount
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(speechExitTimer.current);
      window.clearTimeout(holdTimer.current);
    },
    [],
  );

  const dismissSpeech = () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(speechExitTimer.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSpeech(null);
      return;
    }
    setSpeech((current) => (current && !current.leaving ? { ...current, leaving: true } : current));
    speechExitTimer.current = window.setTimeout(() => {
      setSpeech((current) => (current?.leaving ? null : current));
    }, SPEECH_EXIT_MS);
  };

  const speak = () => {
    const waking = control.current?.poke() ?? false;
    const text = selectCapybaraLine(
      gt,
      locale,
      {
        status,
        project,
        provider: provider?.displayName ?? provider?.driver ?? null,
        remaining,
        waking,
      },
      lastLine.current,
      Math.random,
    );
    lastLine.current = text;
    window.clearTimeout(timer.current);
    window.clearTimeout(speechExitTimer.current);
    setSpeech({ thread: threadKey, text, leaving: false });
    timer.current = window.setTimeout(dismissSpeech, CAPYBARA_SPEECH_MS);
  };

  const release = (event: PointerEvent<HTMLButtonElement>) => {
    const start = pointer.current;
    if (start?.id !== event.pointerId) return;
    window.clearTimeout(holdTimer.current);
    pointer.current = null;
    if (start.moved) control.current?.drop(event.timeStamp, event.type !== "pointerup");
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-clip select-none">
      <div className="absolute inset-x-2 bottom-0" data-chat-capybara ref={stage}>
        <div className="absolute left-0" data-capybara-actor data-action={action} ref={actor}>
          <button
            aria-label={gt`Say hello to Capybara`}
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
            className="pointer-events-auto absolute inset-x-[8%] bottom-0 flex h-[73%] min-h-11 cursor-grab touch-none items-end justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing"
            type="button"
            onClick={(event) => {
              if ((event.detail === 0 || !dragged.current) && !control.current?.burstCloud())
                speak();
              dragged.current = false;
            }}
            onPointerDown={(event) => {
              if (event.button !== 0 || pointer.current !== null) return;
              event.preventDefault();
              dragged.current = false;
              pointer.current = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                time: event.timeStamp,
                moved: false,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
              holdTimer.current = window.setTimeout(() => {
                if (!pointer.current || pointer.current.moved) return;
                dragged.current = true;
                dismissSpeech();
                control.current?.trick("butterfly");
              }, 520);
            }}
            onPointerMove={(event) => {
              const start = pointer.current;
              if (start?.id !== event.pointerId) return;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (!start.moved) {
                if (Math.hypot(dx, dy) < 6) return;
                window.clearTimeout(holdTimer.current);
                start.moved = true;
                dragged.current = true;
                dismissSpeech();
                control.current?.grab(start.time);
              }
              control.current?.drag(dx, dy, event.timeStamp);
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") control.current?.setInteraction("hover", true);
            }}
            onPointerLeave={() => control.current?.setInteraction("hover", false)}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible")) {
                control.current?.setInteraction("focus", true);
              }
            }}
            onBlur={() => control.current?.setInteraction("focus", false)}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                event.stopPropagation();
                if (!event.repeat)
                  control.current?.trick(event.key === "ArrowUp" ? "hop" : "orange");
              }
              if (event.key === "Escape") dismissSpeech();
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                control.current?.nudge(event.key === "ArrowLeft" ? -32 : 32);
              }
            }}
          >
            <span className="pointer-events-none relative min-w-0" data-capybara-sprite>
              <canvas aria-hidden="true" width={96} height={96} />
              {action === "held" || action === "glide" || action === "throw" ? (
                <svg data-capybara-cloud aria-hidden="true" viewBox="0 0 80 22">
                  <g>
                    <path
                      fill="var(--cloud-shadow)"
                      d="M7 12h3V9h5V6h5V4h8v2h4v2h5V5h5V3h9v2h4v3h6V6h6v2h4v4h3v5h-3v2H60v2H26v-2H13v-2H7Z"
                    />
                    <path
                      fill="var(--cloud-mid)"
                      d="M7 11h4V8h5V5h5V3h7v2h4v2h6V4h4V2h9v2h4v3h6V5h6v2h4v4h3v4h-5v2H55v2H30v-2H16v-2H7Z"
                    />
                    <path
                      fill="var(--cloud-light)"
                      d="M9 11h3V8h5V5h5V3h6v2h4v2h6V4h5V2h7v2h4v3h7V6h6v2h3v4h-7v2h-9v-2h-6v2H38v2h-7v-2h-5v-2h-7v2h-6v-2H9Z"
                    />
                  </g>
                  <path fill="var(--cloud-mid)" d="M0 5h2V3h4v2h2v3H0Z" />
                  <path fill="var(--cloud-light)" d="M74 5h2V3h3v2h1v2h-6Z" />
                </svg>
              ) : null}
            </span>
          </button>
          {action === "sleep" ? (
            <span aria-hidden="true" data-capybara-zzz>
              {["small", "medium", "large"].map((size) => (
                <svg key={size} viewBox="0 0 7 7" fill="currentColor">
                  <path d="M0 0h7v2H6v1H5v1H4v1h3v2H0V5h1V4h1V3h1V2H0Z" />
                </svg>
              ))}
            </span>
          ) : null}
          {action === "party" ? (
            <span aria-hidden="true" data-capybara-confetti>
              {PARTY_CONFETTI.map(({ style, key }) => (
                <i key={key} style={style} />
              ))}
            </span>
          ) : null}
          {speech?.thread === threadKey ? (
            <span
              className="rounded-lg border border-border bg-popover text-xs leading-snug text-popover-foreground"
              data-capybara-speech
              data-leaving={speech.leaving ? "true" : undefined}
              role="status"
            >
              {speech.text}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ChatCapybaraSwitch() {
  const id = useId();
  const gt = useGT();
  const [enabled, setEnabled] = useCapybaraPreference();

  return (
    <ThreadDetailsSection
      headingId="thread-details-capybara-heading"
      title={gt`Capybara`}
      showHeading={false}
      separated={false}
      data-thread-details-compact-rows
    >
      <label
        htmlFor={id}
        className="flex h-6 cursor-pointer items-center justify-between gap-2 px-2.5 text-xs text-muted-foreground pointer-coarse:min-h-11"
      >
        <T>Capybara</T>
        <Switch id={id} checked={enabled} onCheckedChange={setEnabled} size="sm" />
      </label>
    </ThreadDetailsSection>
  );
}
