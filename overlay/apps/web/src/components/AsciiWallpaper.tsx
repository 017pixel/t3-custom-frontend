import { watchSidebarBlur } from "./asciiSidebar";
import { watchRipples } from "./asciiRipples";
import { type CSSProperties } from "react";
import { useMaskUrls, useAsciiWallpaper, type AsciiWallpaperSettings } from "../lib/asciiWallpaper";
import { observeVisibleAnimation } from "../lib/visibleAnimation";
import "./asciiWallpaper.css";

const SHIMMER_MS = 6400;
function watchPulses(layer: HTMLDivElement | null) {
  if (!layer) return;
  const stop = observeVisibleAnimation(layer);
  layer.style.setProperty("--ascii-shimmer-delay", `${-(performance.now() % SHIMMER_MS)}ms`);
  const stopBlur = layer.dataset.asciiWallpaper === "sidebar" ? watchSidebarBlur(layer) : undefined;
  const stopRipples = watchRipples(layer);
  return () => {
    stopBlur?.();
    stopRipples?.();
    stop?.();
  };
}

export function AsciiWallpaperLayer({
  artwork,
  settings,
  preview = false,
  sidebar = false,
}: {
  artwork: AsciiWallpaperSettings["artwork"];
  settings: AsciiWallpaperSettings;
  preview?: boolean;
  sidebar?: boolean;
}) {
  const mask = useMaskUrls(artwork);
  if (!mask) return null;
  return (
    <div
      ref={watchPulses}
      data-wave-shape={settings.shape}
      data-wave-strength={settings.strength}
      data-wave-speed={settings.speed}
      aria-hidden
      data-ascii-wallpaper={preview ? "preview" : sidebar ? "sidebar" : "chat"}
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={
        {
          "--ascii-ink": `url("${mask.image}")`,
          "--ascii-accents": `url("${mask.accents}")`,
          "--ascii-intensity": settings.intensity / 100,
          "--ascii-shimmer-duration": `${SHIMMER_MS}ms`,
        } as CSSProperties
      }
    >
      <div data-ascii-field="">
        <span />
      </div>
    </div>
  );
}

export function AsciiWallpaper({ sidebar = false }: { sidebar?: boolean }) {
  const { settings, activeArtwork, enabled } = useAsciiWallpaper();
  if (!enabled || (sidebar && settings.scope !== "sidebars")) return null;
  return <AsciiWallpaperLayer artwork={activeArtwork} settings={settings} sidebar={sidebar} />;
}
