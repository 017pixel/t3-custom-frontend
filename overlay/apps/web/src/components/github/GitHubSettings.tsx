import { Link } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { SettingsRow, SettingsSection } from "../settings/settingsLayout";
import { Switch } from "../ui/switch";
const schema = Schema.Struct({
  archived: Schema.Boolean,
  refresh: Schema.Boolean,
  calendarYear: Schema.Boolean,
});
export function useGitHubSettings() {
  return useLocalStorage(
    "t3code.github",
    { archived: false, refresh: true, calendarYear: false },
    schema,
  );
}
export function GitHubSettings() {
  const gt = useGT();
  const [prefs, set] = useGitHubSettings();
  const labels = {
    calendarYear: gt`Use current calendar year by default`,
    archived: gt`Include archived repositories`,
    refresh: gt`Refresh GitHub every five minutes while visible`,
  };
  return (
    <SettingsSection title={gt`GitHub`} id="github-overview">
      <SettingsRow
        title={gt`Projects`}
        control={
          <Link
            className="text-sm hover:underline"
            to="/github"
            search={{ ghView: "boards" }}
          >{gt`Open projects`}</Link>
        }
      />
      {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
        <SettingsRow
          devicePreference
          key={key}
          title={labels[key]}
          control={
            <Switch
              aria-label={labels[key]}
              checked={prefs[key]}
              onCheckedChange={(v) => set({ ...prefs, [key]: v })}
            />
          }
        />
      ))}
    </SettingsSection>
  );
}
