import * as Schema from "effect/Schema";
import { useLocalStorage } from "../../hooks/useLocalStorage";
const schema = Schema.Struct({
  grid: Schema.Boolean,
  snap: Schema.Boolean,
  map: Schema.Boolean,
  previews: Schema.Boolean,
});
export function useBoardPreferences() {
  return useLocalStorage(
    "t3code.whiteboards",
    { grid: true, snap: false, map: false, previews: false },
    schema,
  );
}
