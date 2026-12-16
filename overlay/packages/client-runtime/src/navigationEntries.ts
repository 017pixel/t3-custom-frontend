import { msg } from "gt-i18n";

export const OPTIONAL_NAVIGATION_ENTRIES = ["github", "whiteboards", "usage"] as const;

export const NAVIGATION_ENTRY_LABELS = {
  github: msg("GitHub"),
  whiteboards: msg("Whiteboards"),
  usage: msg("Usage"),
};
