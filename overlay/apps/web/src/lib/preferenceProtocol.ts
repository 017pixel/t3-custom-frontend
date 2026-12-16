export const route = "/preferences-sync";
export const desktopHost = "https://frontend.example.invalid:5733";
export const uiFields = [
  "projectOrder",
  "projectExpandedById",
  "sidebarProjectScopeKeys",
  "pullRequestMergeMethod",
] as const;
export const slots = [
  "t3code.github",
  "t3code.whiteboards",
  "t3code.hiddenNavigationEntries",
  "t3code.renderMermaid",
  "t3code.fileExplorerWidth",
  "t3code.fileTreeExpandedDirectories",
  "t3code:themes:v1",
  "t3code:theme",
  "t3code:theme-appearance-mode",
  "t3code:theme-follow-system",
  "t3code:theme-halves:v1",
  "t3code:ascii-wallpaper:v2",
  "t3code:atelier:v1",
  "t3code:chat-capybara-enabled",
  "t3code:chat-capybara-position:v1",
  "t3code:typography-advanced",
  "chat_thread_sidebar_open",
  "chat_thread_sidebar_width",
  "t3code:thread-details-sidebar-width",
  "t3code:diff-file-tree-width",
  "t3code:preview-panel-width",
  "t3code:issue-panel-width",
  "t3code:pull-request-panel-width",
  "t3code:sidebar:settled-expanded",
  "t3code:sidebar:snoozed-expanded",
  "t3code:sidebar:working-expanded",
  "t3code:last-enabled-project-grouping-mode",
  "t3code:usage-page-preferences:v1",
  "t3code.diffHideTestFiles",
  "t3code.diffFileTreeOpen",
  "t3code.fileExplorerOpen",
  "t3code.renderMarkdown",
  "t3code.renderBrowserFile",
  "t3code.renderTable",
  "t3code.pullRequestFileTreeOpen",
  "t3code:pull-request-comment-filter:v1",
  "t3.pullRequests.preferences",
  "t3.issues.preferences",
  "t3.pullRequests.savedViews",
  "t3.issues.savedViews",
];
export type Preferences = Record<string, string | null>;
export type Snapshot = { revision: number; values: Preferences };
export const isMedia = (key: string) => key === "mask" || /^user-[a-f0-9-]{36}$/.test(key);
export function allowedKey(key: string) {
  return (
    uiFields.some((field) => key === "ui:" + field) ||
    slots.includes(key) ||
    isMedia(key) ||
    key === "details" ||
    /^client:[a-zA-Z0-9]+$/.test(key)
  );
}

// A newly joined device takes the shared copy. Afterwards only edits relative
// to the last acknowledged state can be sent, even after an offline restart.
export function reconcile(local: Preferences, remote: Preferences, base: Preferences | undefined) {
  const push: Preferences = {},
    pull: Preferences = {};
  for (const key of new Set([
    ...Object.keys(remote),
    ...Object.keys(local),
    ...Object.keys(base ?? {}),
  ])) {
    if (!allowedKey(key)) continue;
    const here = local[key] ?? null,
      there = remote[key] ?? null;
    if (here === there) continue;
    if (
      !Object.hasOwn(remote, key) ||
      (base && (base[key] ?? null) !== here && (base[key] ?? null) === there)
    )
      push[key] = here;
    else pull[key] = there;
  }
  // Import distinct saved designs on first join without reviving later deletions.
  const library = "t3code:themes:v1";
  if (!base && local[library] && remote[library]) {
    const incoming = JSON.parse(remote[library]);
    const existing = JSON.parse(local[library]);
    if (Array.isArray(incoming) && Array.isArray(existing)) {
      const additions = existing.filter(
        (t) => typeof t?.id === "string" && !incoming.some((r) => r?.id === t.id),
      );
      if (additions.length)
        pull[library] = push[library] = JSON.stringify([...incoming, ...additions]);
    }
  }
  // An image and its settings must move together, including on first join
  // when this device already has a different personal wallpaper.
  const wallpaper = "t3code:ascii-wallpaper:v2";
  if (Object.hasOwn(pull, wallpaper)) {
    delete push.mask;
    if (local.mask !== remote.mask) pull.mask = remote.mask ?? null;
  }
  return { push, pull };
}
