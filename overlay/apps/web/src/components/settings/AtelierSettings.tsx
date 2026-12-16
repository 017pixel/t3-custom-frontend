import { useGT } from "gt-react";
import { CheckIcon, PlayIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { requestConfirmDialog } from "../../confirmDialog";
import { AtelierPreview, ArtworkMedia } from "../atelier/StartArt";
import {
  acceptedMedia,
  gallery,
  initialSelection,
  listUploads,
  maxBytes,
  removeUpload,
  saveUpload,
  useAtelier,
  type Upload,
} from "../atelier/collection";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import { Toggle } from "../ui/toggle";
import { SettingsRow, SettingsSection } from "./settingsLayout";

function Collection() {
  const gt = useGT();
  const [{ selected, positions }, setSettings] = useAtelier();
  const [filter, setFilter] = useState("all");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cutout, setCutout] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const storageError = gt`Could not access local media on this device.`;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the user's gallery when opening the collection.
  useEffect(() => {
    let active = true;
    const reload = () =>
      void listUploads().then(
        (items) => {
          if (active) setUploads(items);
        },
        () => {
          if (active) setError(storageError);
        },
      );
    reload();
    window.addEventListener("t3:media-received", reload);
    return () => {
      window.removeEventListener("t3:media-received", reload);
      active = false;
    };
  }, [storageError]);

  async function importFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    setError("");
    setBusy(true);
    const added: Upload[] = [];
    for (const file of files) {
      if (file.size > maxBytes) {
        setError(gt`Choose files up to 25 MB each.`);
        continue;
      }
      const item = await saveUpload(file, cutout).catch((cause: unknown) => {
        setError(
          cause instanceof DOMException && cause.name === "QuotaExceededError"
            ? storageError
            : gt`Could not import ${{ name: file.name }}. Check the format or try keeping the background.`,
        );
        return null;
      });
      if (item) added.push(item);
    }
    if (added.length) {
      setUploads((current) => [...added, ...current]);
      setSettings((current) => ({
        ...current,
        selected: [...added.map((item) => item.id), ...current.selected],
      }));
      setFilter("uploads");
    }
    setBusy(false);
  }

  async function erase(item: Upload) {
    const message = gt`Delete ${{ name: item.name }} from the gallery?`;
    if (!(
      (await requestConfirmDialog(message, { variant: "destructive" })) ?? window.confirm(message)
    ))
      return;
    await removeUpload(item.id).then(
      () => {
        setUploads((current) => current.filter((entry) => entry.id !== item.id));
        setSettings((current) => {
          const positions = { ...current.positions };
          delete positions[item.id];
          return {
            ...current,
            positions,
            selected: current.selected.filter((id) => id !== item.id),
          };
        });
      },
      () => setError(storageError),
    );
  }

  const filters = [
    ["all", gt`All`],
    ["object", gt`Objects`],
    ["photo", gt`Photos`],
    ["motion", gt`Animations`],
    ["uploads", gt`My media`],
    ["selected", gt`Selected`],
  ] as const;
  const items = [...uploads, ...gallery].filter((item) => {
    if (filter === "uploads") return "image" in item;
    if (filter === "selected") return selected.includes(item.id);
    if (filter === "motion") return ["video", "animated", "motion"].includes(item.kind);
    return filter === "all" || filter === item.kind;
  });

  return (
    <>
      <SettingsRow
        title={gt`Images, GIFs and videos`}
        devicePreference
        control={
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              {gt`Remove background from still images`}
              <Switch checked={cutout} disabled={busy} onCheckedChange={setCutout} />
            </label>
            <input
              type="file"
              ref={input}
              hidden
              multiple
              accept={acceptedMedia}
              onChange={importFiles}
            />
            <Button
              variant="outline"
              size="sm-touch"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <UploadIcon />
              {busy ? gt`Importing…` : gt`Upload`}
            </Button>
          </div>
        }
      >
        {error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </SettingsRow>
      <div className="@container p-3 sm:p-4">
        <div className="grid gap-5 @3xl:grid-cols-[minmax(0,0.93fr)_minmax(0,1.07fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{gt`Drag to arrange`}</span>
              <Button
                variant="ghost-muted"
                size="sm-touch"
                disabled={!positions || Object.keys(positions).length === 0}
                onClick={() => setSettings(({ enabled, selected }) => ({ enabled, selected }))}
              >{gt`Reset positions`}</Button>
            </div>
            <AtelierPreview />
            <div className="flex flex-wrap items-center justify-between gap-1">
              <Button
                size="sm-touch"
                variant="ghost-muted"
                disabled={!items.some((item) => !selected.includes(item.id))}
                onClick={() =>
                  setSettings((current) => ({
                    ...current,
                    selected: [...new Set([...current.selected, ...items.map((item) => item.id)])],
                  }))
                }
              >{gt`Select all`}</Button>
              {selected.length > 0 ? (
                <Button
                  variant="ghost-muted"
                  size="sm-touch"
                  onClick={() => setSettings((current) => ({ ...current, selected: [] }))}
                >{gt`Clear selection`}</Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm-touch"
                  onClick={() =>
                    setSettings((current) => ({ ...current, selected: initialSelection }))
                  }
                >{gt`Restore selection`}</Button>
              )}
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {filters.map(([id, label]) => (
                  <Toggle
                    key={id}
                    size="sm"
                    pressed={filter === id}
                    onPressedChange={() => setFilter(id)}
                  >
                    {label}
                    {id === "selected" ? " · " + selected.length : ""}
                  </Toggle>
                ))}
              </div>
            </div>
            <div
              data-atelier-grid=""
              className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(min(3.75rem,100%),1fr))] gap-2 overflow-y-auto overscroll-contain @3xl:max-h-96"
            >
              {items.map((item) => {
                const checked = selected.includes(item.id);
                return (
                  <div key={item.id} className="group/art relative aspect-square">
                    <button
                      type="button"
                      aria-label={item.name}
                      aria-pressed={checked}
                      className="size-full cursor-pointer overflow-hidden rounded-xl border border-border/50 bg-muted/40 p-2 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-foreground/70 aria-pressed:bg-accent data-photo:p-0 motion-safe:[&>span]:transition-transform motion-safe:hover:[&>span]:scale-105"
                      data-photo={item.kind === "photo" ? "" : undefined}
                      onClick={() =>
                        setSettings((current) => ({
                          ...current,
                          selected: current.selected.includes(item.id)
                            ? current.selected.filter((id) => id !== item.id)
                            : [item.id, ...current.selected],
                        }))
                      }
                    >
                      <ArtworkMedia item={item} thumbnail />
                      {checked ? (
                        <span className="absolute end-1 top-1 grid size-4 place-items-center rounded-md bg-foreground text-background">
                          <CheckIcon className="size-3" strokeWidth={3} />
                        </span>
                      ) : null}
                      {["video", "animated", "motion"].includes(item.kind) ? (
                        <PlayIcon
                          aria-hidden
                          className="absolute bottom-1 start-1 size-3.5 rounded-sm bg-background/85 p-0.5"
                          fill="currentColor"
                        />
                      ) : null}
                    </button>
                    {"image" in item ? (
                      <div className="absolute end-1 bottom-1 opacity-0 group-hover/art:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
                        <Button
                          size="icon-sm"
                          variant="media-close"
                          aria-label={gt`Delete ${{ name: item.name }}`}
                          onClick={() => void erase(item)}
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {items.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                {filter === "uploads"
                  ? gt`Upload your first image, GIF or video.`
                  : gt`No artwork selected.`}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

export function AtelierSettings() {
  const gt = useGT();
  const [{ enabled }, setSettings] = useAtelier();
  return (
    <SettingsSection id="start-art" title={gt`Start screen studio`}>
      <SettingsRow
        title={gt`Floating artwork in new threads`}
        devicePreference
        control={
          <Switch
            aria-label={gt`Floating artwork in new threads`}
            checked={enabled}
            onCheckedChange={(value) => setSettings((current) => ({ ...current, enabled: value }))}
          />
        }
      />
      {enabled ? <Collection /> : null}
    </SettingsSection>
  );
}
