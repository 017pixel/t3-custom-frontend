import { ClientSettingsSchema, DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import * as Schema from "effect/Schema";
import { get, keys, set, del, createStore } from "idb-keyval";
import {
  ensureClientSettingsHydrated,
  getClientSettings,
  subscribeClientSettings,
  updateClientSettings,
} from "../hooks/useSettings";
import { subscribeLocalStorageKey } from "../hooks/useLocalStorage";
import { useUiStateStore, parsePersistedState } from "../uiStateStore";
import { useRightPanelStore } from "../rightPanelStore";
import { uploadStore, atelierSchema } from "../components/atelier/collection";
import { AsciiWallpaperSettings } from "./asciiWallpaper";
import { packMedia, receiveMedia } from "./preferenceMedia";
import {
  desktopHost,
  route,
  uiFields,
  slots,
  reconcile,
  isMedia,
  type Preferences,
  type Snapshot,
} from "./preferenceProtocol";
import { reportSync, syncKey } from "./syncControl";

const decodeSettings = Schema.decodeSync(ClientSettingsSchema);
const decodeClosed = Schema.decodeUnknownSync(Schema.Array(Schema.String));
const decodeAscii = Schema.decodeUnknownSync(AsciiWallpaperSettings);
const decodeAtelier = Schema.decodeUnknownSync(atelierSchema);
const endpoint = (/^t3code(-dev)?:$/.test(location.protocol) ? desktopHost : "") + route;
const historyStore = createStore("t3code:preferences", "checkpoints");
const ascii = "t3code:ascii-wallpaper:v2";
const atelier = "t3code:atelier:v1";
const deviceOnly = new Set([
  "voiceMicrophone",
  "voiceMicrophones",
  "browserProfiles",
  "browserDefaultProfileId",
  "onboardingCompletedAt",
  "githubStarPromptDismissed",
]);
const fields = Object.keys(DEFAULT_CLIENT_SETTINGS).filter(
  (k) => !deviceOnly.has(k),
) as (keyof typeof DEFAULT_CLIENT_SETTINGS)[];
const active = () => localStorage.getItem(syncKey) !== "false";

async function capture(): Promise<Preferences> {
  const values: Preferences = {};
  for (const key of await keys(uploadStore))
    if (typeof key === "string" && isMedia(key)) values[key] = key;
  for (const key of slots) values[key] = localStorage.getItem(key);
  values.mask = JSON.parse(values[ascii] ?? "null")?.artwork ?? null;
  const ui = useUiStateStore.getState();
  for (const key of uiFields) values["ui:" + key] = JSON.stringify(ui[key]);
  const settings = getClientSettings();
  for (const field of fields) values["client:" + field] = JSON.stringify(settings[field]);
  const closed = Object.entries(useRightPanelStore.getState().threadPanelVisibilityByThreadKey)
    .filter(([, v]) => !v.inlineOpen)
    .map(([key]) => key)
    .sort();
  values.details = JSON.stringify(closed);
  return values;
}

async function apply(pull: Preferences, local: Preferences, signal: AbortSignal) {
  const media = Object.entries(pull).filter(([k]) => isMedia(k));
  for (const [key, id] of media) {
    let blob: Blob | undefined;
    if (id) {
      const response = await request("?media=" + encodeURIComponent(key), signal);
      blob = await response.blob();
    }
    signal.throwIfAborted();
    if (key === "mask" && localStorage.getItem(ascii) !== local[ascii])
      throw new Error("Background changed");
    await receiveMedia(key, id, blob);
  }
  signal.throwIfAborted();
  if (media.length) window.dispatchEvent(new Event("t3:media-received"));
  const changed: string[] = [];
  for (const key of slots) {
    const value = pull[key];
    if (value === undefined || localStorage.getItem(key) !== local[key]) continue;
    if (value === null) localStorage.removeItem(key);
    else {
      if (key === ascii) decodeAscii(JSON.parse(value));
      if (key === atelier) decodeAtelier(JSON.parse(value));
      localStorage.setItem(key, value);
    }
    changed.push(key);
  }
  for (const key of changed)
    window.dispatchEvent(
      new StorageEvent("storage", {
        key,
        storageArea: localStorage,
        oldValue: local[key] ?? null,
        newValue: pull[key] ?? null,
      }),
    );
  const current = useUiStateStore.getState();
  const uiPatch = Object.fromEntries(
    uiFields.flatMap((key) => {
      const value = pull["ui:" + key];
      return value && JSON.stringify(current[key]) === local["ui:" + key]
        ? [[key, JSON.parse(value)]]
        : [];
    }),
  );
  if (Object.keys(uiPatch).length) {
    const normalized = parsePersistedState(uiPatch);
    useUiStateStore.setState(
      Object.fromEntries(
        uiFields.filter((key) => Object.hasOwn(uiPatch, key)).map((key) => [key, normalized[key]]),
      ),
    );
  }
  if (pull.details) {
    const closed = decodeClosed(JSON.parse(pull.details));
    const map = { ...useRightPanelStore.getState().threadPanelVisibilityByThreadKey };
    for (const [key, item] of Object.entries(map)) if (!item.inlineOpen) delete map[key];
    for (const key of closed) map[key] = { inlineOpen: false, popoverOpen: false };
    useRightPanelStore.setState({ threadPanelVisibilityByThreadKey: map });
  }
  const settings = getClientSettings();
  const patch = Object.fromEntries(
    fields.flatMap((field) => {
      const key = "client:" + field;
      const value = pull[key];
      return value != null && JSON.stringify(settings[field]) === local[key]
        ? [[field, JSON.parse(value)]]
        : [];
    }),
  );
  if (Object.keys(patch).length) {
    decodeSettings({ ...settings, ...patch });
    await updateClientSettings(patch);
  }
}

const revisionConflict = new Error("Preference revision changed");

async function request(query: string, signal: AbortSignal, body?: FormData) {
  const result = await fetch(endpoint + query, {
    method: body ? "POST" : "GET",
    body: body ?? null,
    headers: { "X-T3-Preferences": "1" },
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(body || query.startsWith("?media") ? 120000 : 12000),
    ]),
    cache: "no-store",
    credentials: "omit",
  });
  if (result.status === 409) throw revisionConflict;
  if (!result.ok) throw new Error("Preference sync " + result.status);
  return result;
}

export function startPreferenceSync() {
  let controller = new AbortController();
  let timer: number | undefined;
  let running = false,
    queued = false;
  let last: Snapshot | undefined;
  let edits = 0;
  let capturedEdits = -1;
  const emptyUi = parsePersistedState({});
  async function sync(signal: AbortSignal) {
    await ensureClientSettingsHydrated();
    const response = await request(last ? "?since=" + last.revision : "", signal);
    signal.throwIfAborted();
    // Themes can be written directly to localStorage. For unchanged polls check
    // those raw values, avoiding two IndexedDB reads and a full settings encode.
    if (
      response.status === 204 &&
      last &&
      edits === capturedEdits &&
      slots.every((key) => localStorage.getItem(key) === (last?.values[key] ?? null))
    )
      return;
    const generation = edits;
    const base = await get<Preferences>("base", historyStore);
    const remote: Snapshot = response.status === 204 && last ? last : await response.json();
    const local = await capture();
    const { push, pull } = reconcile(local, remote.values, base);
    // Never seed an empty account with a new installation's untouched defaults.
    for (const field of fields) {
      const k = "client:" + field;
      if (
        !Object.hasOwn(remote.values, k) &&
        push[k] === JSON.stringify(DEFAULT_CLIENT_SETTINGS[field])
      )
        delete push[k];
    }
    for (const field of uiFields) {
      const k = "ui:" + field;
      if (!Object.hasOwn(remote.values, k) && push[k] === JSON.stringify(emptyUi[field]))
        delete push[k];
    }
    if (!Object.hasOwn(remote.values, "details") && push.details === "[]") delete push.details;
    if (Object.keys(pull).length) await apply(pull, local, signal);
    const uploads = Object.keys(push).filter((k) => isMedia(k) && push[k]);
    // Send at most one full-sized upload per request. Publish selection last.
    const patches: Preferences[] = uploads
      .filter((k) => k !== "mask")
      .map((k) => {
        const value = push[k]!;
        delete push[k];
        return { [k]: value };
      });
    if (Object.keys(push).length) patches.push(push);
    let revision = remote.revision;
    const values = { ...remote.values };
    for (const patch of patches) {
      const form = new FormData();
      form.set("revision", String(revision));
      form.set("patch", JSON.stringify(patch));
      for (const [key, value] of Object.entries(patch)) {
        if (value && isMedia(key)) form.set(key, await packMedia(key, value));
      }
      const result = await request("", signal, form);
      revision = (await result.json()).revision;
      Object.assign(values, patch);
    }
    signal.throwIfAborted();
    if (!last || last.revision !== revision || !base) await set("base", values, historyStore);
    last = { revision, values };
    capturedEdits = generation;
    reportSync("ready");
  }
  const tick = async () => {
    if (!active() || controller.signal.aborted) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    const signal = controller.signal;
    try {
      try {
        await sync(signal);
      } catch (error) {
        // Another device committed first. Resolve against its new revision before
        // reporting a connection problem or overwriting independent edits.
        if (error !== revisionConflict || signal.aborted) throw error;
        await sync(signal);
      }
    } catch {
      if (!signal.aborted) {
        last = undefined;
        reportSync("offline");
      }
    } finally {
      running = false;
      schedule(queued ? 200 : document.hidden ? 30000 : 4000);
      queued = false;
    }
  };
  function schedule(ms = 350) {
    window.clearTimeout(timer);
    if (active() && !controller.signal.aborted) timer = window.setTimeout(() => void tick(), ms);
  }
  const wake = () => {
    edits++;
    schedule();
  };
  const localChange = (event: Event) => {
    const key = (event as CustomEvent<{ key?: string }>).detail?.key;
    if (key && slots.includes(key)) wake();
  };
  const toggle = () => {
    controller.abort();
    controller = new AbortController();
    last = undefined;
    reportSync("waiting");
    if (!active()) void del("base", historyStore);
    schedule(0);
  };
  const unsubscribe = subscribeLocalStorageKey(syncKey, toggle);
  const stop = subscribeClientSettings(wake);
  const stopUi = useUiStateStore.subscribe((s, p) => {
    if (uiFields.some((k) => s[k] !== p[k])) wake();
  });
  const stopPanel = useRightPanelStore.subscribe((s, p) => {
    if (s.threadPanelVisibilityByThreadKey !== p.threadPanelVisibilityByThreadKey) wake();
  });
  window.addEventListener("t3code:local_storage_change", localChange);
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  schedule(0);
  return () => {
    controller.abort();
    window.clearTimeout(timer);
    unsubscribe();
    stop();
    stopPanel();
    stopUi();
    window.removeEventListener("t3code:local_storage_change", localChange);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
  };
}
