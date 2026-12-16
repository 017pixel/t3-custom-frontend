import { OPTIONAL_NAVIGATION_ENTRIES } from "@t3tools/client-runtime/navigation-entries";
import * as Schema from "effect/Schema";
import { useLocalStorage } from "./useLocalStorage";

const HiddenNavigationEntries = Schema.Array(
  Schema.Literals([...OPTIONAL_NAVIGATION_ENTRIES, "pullRequests", "issues"] as const),
);
const DEFAULT_HIDDEN_ENTRIES: typeof HiddenNavigationEntries.Type = [];

export function useHiddenNavigationEntries() {
  const [stored, write] = useLocalStorage(
    "t3code.hiddenNavigationEntries",
    DEFAULT_HIDDEN_ENTRIES,
    HiddenNavigationEntries,
  );
  return [
    normalizeNavigation(stored),
    (next: Entries | ((value: Entries) => Entries)) =>
      write((current) => (typeof next === "function" ? next(normalizeNavigation(current)) : next)),
  ] as const;
}
type Entries = readonly (typeof OPTIONAL_NAVIGATION_ENTRIES)[number][];
export function normalizeNavigation(stored: typeof HiddenNavigationEntries.Type): Entries {
  return OPTIONAL_NAVIGATION_ENTRIES.filter(
    (key) =>
      stored.includes(key) ||
      (key === "github" && stored.includes("issues") && stored.includes("pullRequests")),
  );
}
