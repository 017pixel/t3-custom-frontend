import * as Schema from "effect/Schema";
import { useLocalStorage } from "../../hooks/useLocalStorage";
const schema = Schema.Struct({
  grid: Schema.Boolean,
  snap: Schema.Boolean,
  map: Schema.Boolean,
  previews: Schema.Boolean,
  guides: Schema.optional(Schema.Boolean),
});
type StoredPreferences = {
  grid: boolean;
  snap: boolean;
  map: boolean;
  previews: boolean;
  guides?: boolean | undefined;
};
const defaults: StoredPreferences = {
  grid: true,
  snap: false,
  map: false,
  previews: false,
  guides: true,
};
export function useBoardPreferences() {
  const [stored, set] = useLocalStorage("t3code.whiteboards", defaults, schema);
  const preferences = {
    grid: stored.grid,
    snap: stored.snap,
    map: stored.map,
    previews: stored.previews,
    guides: stored.guides ?? true,
  };
  return [
    preferences,
    (next: typeof preferences) => {
      set(next);
    },
  ] as const;
}
