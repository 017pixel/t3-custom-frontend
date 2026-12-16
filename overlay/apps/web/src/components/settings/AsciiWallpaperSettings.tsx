import { themes, sampleTheme, type AsciiTheme } from "../../lib/asciiThemes";
import { useGT } from "gt-react";
import { useRef, useState, type ChangeEvent, type CSSProperties } from "react";

import {
  makeAsciiArtwork,
  removeAsciiArtwork,
  MAX_ASCII_WALLPAPER_FILE_BYTES,
  MAX_ASCII_WALLPAPER_INTENSITY,
  MIN_ASCII_WALLPAPER_INTENSITY,
  useAsciiWallpaper,
  type AsciiWallpaperSettings as WallpaperSettings,
} from "../../lib/asciiWallpaper";
import { AsciiWallpaperLayer } from "../AsciiWallpaper";
import { Switch } from "../ui/switch";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingsRow, SettingsSection } from "./settingsLayout";

function thumbnail(theme: AsciiTheme) {
  let mask: string | undefined;
  return (node: HTMLSpanElement | null) => {
    if (!node) return;
    if (mask) {
      node.style.mask = mask;
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 108;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    for (let y = 0; y < canvas.height; y += 3) {
      for (let x = 0; x < canvas.width; x += 2) {
        const { tone, alpha } = sampleTheme(theme, x / canvas.width, y / canvas.height);
        ctx.globalAlpha = alpha * (0.3 + 0.7 * tone);
        ctx.fillRect(x, y, 1.5, 2);
      }
    }
    mask = `url("${canvas.toDataURL()}") center / 100% 100% no-repeat`;
    node.style.mask = mask;
  };
}
const thumbnails = new Map(themes.map((theme) => [theme, thumbnail(theme)]));

export function AsciiWallpaperSettings() {
  const gt = useGT();
  const { settings, activeArtwork, setSettings, enabled, setEnabled } = useAsciiWallpaper();
  const names = {
    waves: gt`Waves`,
    aurora: gt`Aurora`,
    contours: gt`Contours`,
    orbit: gt`Orbit`,
    rain: gt`Code rain`,
    spiral: gt`Spiral`,
    peaks: gt`Peaks`,
    fabric: gt`Weave`,
    stars: gt`Stardust`,
    echo: gt`Echo`,
  };
  const shapes = [
    { value: "none", label: gt`None` },
    { value: "wave", label: gt`Waves` },
    { value: "circle", label: gt`Circles` },
    { value: "diamond", label: gt`Diamonds` },
    { value: "square", label: gt`Squares` },
  ] as const;
  const inputRef = useRef<HTMLInputElement>(null);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<"decode" | "size" | null>(null);
  const scopeOptions = [
    { value: "chat", label: gt`Chat only` },
    { value: "sidebars", label: gt`Chat and sidebars` },
  ] satisfies Array<{ value: WallpaperSettings["scope"]; label: string }>;

  async function importImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > MAX_ASCII_WALLPAPER_FILE_BYTES) {
      setError("size");
      return;
    }

    setError(null);
    setConverting(true);
    const artwork = await makeAsciiArtwork(file).catch(() => null);
    setConverting(false);
    if (!artwork) {
      setError("decode");
      return;
    }
    setSettings((current) => ({ ...current, artwork, theme: undefined }));
  }

  return (
    <SettingsSection id="ascii-wallpaper" title={gt`Animated ASCII wallpaper`}>
      <SettingsRow
        title={gt`Interactive waves`}
        devicePreference
        control={
          <Switch
            aria-label={gt`Interactive waves`}
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        }
      />
      {enabled ? (
        <>
          <div
            className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-5"
            role="group"
            aria-label={gt`Wallpaper designs`}
          >
            {themes.map((theme) => (
              <button
                type="button"
                key={theme}
                aria-pressed={activeArtwork === theme}
                className="min-w-0 overflow-hidden rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-primary aria-pressed:text-foreground"
                onClick={() => setSettings((current) => ({ ...current, theme }))}
              >
                <span
                  ref={thumbnails.get(theme)}
                  aria-hidden
                  className="block h-14 w-full bg-foreground"
                />
                <span className="block truncate px-1 py-1 text-xs">{names[theme]}</span>
              </button>
            ))}
          </div>
          <SettingsRow
            title={gt`Custom image`}
            devicePreference
            control={
              <div className="flex flex-wrap gap-2">
                <input ref={inputRef} type="file" accept="image/*" hidden onChange={importImage} />
                {settings.artwork && settings.theme ? (
                  <Button
                    size="sm-touch"
                    variant="outline"
                    onClick={() => setSettings((current) => ({ ...current, theme: undefined }))}
                  >{gt`Use image`}</Button>
                ) : null}
                {settings.artwork ? (
                  <Button
                    size="sm-touch"
                    variant="ghost"
                    disabled={converting}
                    onClick={async () => {
                      setError(null);
                      setConverting(true);
                      await removeAsciiArtwork().then(
                        () => setSettings((current) => ({ ...current, artwork: null })),
                        () => setError("decode"),
                      );
                      setConverting(false);
                    }}
                  >
                    {gt`Remove image`}
                  </Button>
                ) : null}
                <Button
                  size="sm-touch"
                  variant="outline"
                  disabled={converting}
                  onClick={() => inputRef.current?.click()}
                >
                  {converting
                    ? gt`Converting image…`
                    : settings.artwork
                      ? gt`Replace image`
                      : gt`Upload image`}
                </Button>
              </div>
            }
          >
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error === "size"
                  ? gt`Choose an image under 25 MB.`
                  : gt`This image could not be converted.`}
              </p>
            ) : null}
          </SettingsRow>
          <SettingsRow
            title={gt`Show wallpaper in`}
            devicePreference
            control={
              <Select
                items={scopeOptions}
                value={settings.scope}
                onValueChange={(scope) => {
                  if (scope !== null) setSettings((current) => ({ ...current, scope }));
                }}
              >
                <SelectTrigger aria-label={gt`Show wallpaper in`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {scopeOptions.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            }
          />
          <SettingsRow
            title={gt`Wave shape`}
            devicePreference
            control={
              <Select
                items={shapes}
                value={settings.shape ?? "wave"}
                onValueChange={(shape) => {
                  if (shape) setSettings((current) => ({ ...current, shape }));
                }}
              >
                <SelectTrigger aria-label={gt`Wave shape`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {shapes.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            }
          />
          {(
            [
              [
                "intensity",
                gt`Wallpaper intensity`,
                MIN_ASCII_WALLPAPER_INTENSITY,
                MAX_ASCII_WALLPAPER_INTENSITY,
                settings.intensity,
              ],
              ["strength", gt`Wave intensity`, 0, 100, settings.strength ?? 60],
              ["speed", gt`Wave speed`, 50, 200, settings.speed ?? 100],
            ] as const
          ).map(([key, label, min, max, value]) => {
            if (settings.shape === "none" && key !== "intensity") return null;
            const ratio = (value - min) / (max - min);
            return (
              <SettingsRow
                key={key}
                title={label}
                devicePreference
                control={
                  <div className="flex w-full items-center gap-3 sm:w-52">
                    <output
                      className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                      htmlFor={`ascii-wallpaper-${key}`}
                    >
                      {value}%
                    </output>
                    <input
                      aria-label={label}
                      className="settings-slider min-w-0 flex-1"
                      style={
                        {
                          "--settings-slider-progress": `${ratio * 100}%`,
                          "--settings-slider-fill-offset": `${0.5 - ratio}rem`,
                        } as CSSProperties
                      }
                      id={`ascii-wallpaper-${key}`}
                      step={key === "intensity" ? 1 : 5}
                      type="range"
                      min={min}
                      max={max}
                      value={value}
                      onChange={(event) => {
                        const next = event.currentTarget.valueAsNumber;
                        setSettings((current) => ({ ...current, [key]: next }));
                      }}
                    />
                  </div>
                }
              />
            );
          })}
          <div
            role="img"
            aria-label={gt`ASCII wallpaper preview`}
            className="relative m-3 h-40 cursor-crosshair overflow-hidden rounded-lg border border-border bg-background sm:h-48"
          >
            <AsciiWallpaperLayer artwork={activeArtwork} settings={settings} preview />
          </div>
        </>
      ) : null}
    </SettingsSection>
  );
}
