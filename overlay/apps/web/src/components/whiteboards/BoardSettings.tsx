import { useGT } from "gt-react";
import { SettingsRow, SettingsSection } from "../settings/settingsLayout";
import { Switch } from "../ui/switch";
import { useBoardPreferences } from "./preferences";
export function BoardSettings() {
  const gt = useGT();
  const labels = {
    grid: gt`Dot grid`,
    snap: gt`Snap to grid`,
    guides: gt`Smart alignment guides`,
    map: gt`Minimap`,
    previews: gt`Fetch page titles for new HTTPS links`,
  };
  const [prefs, set] = useBoardPreferences();
  return (
    <SettingsSection title={gt`Whiteboards`} id="whiteboards">
      {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
        <SettingsRow
          key={key}
          title={labels[key]}
          control={
            <Switch
              aria-label={labels[key]}
              checked={prefs[key]}
              onCheckedChange={(value) => set({ ...prefs, [key]: value })}
            />
          }
        />
      ))}
    </SettingsSection>
  );
}
