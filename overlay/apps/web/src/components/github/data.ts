import { useEffect, useState, useRef } from "react";
type Count = { totalCount: number };
type Language = { name: string; color: string | null };
export type Repo = {
  id: string;
  nameWithOwner: string;
  description: string | null;
  visibility: string;
  pushedAt: string | null;
  isArchived: boolean;
  isFork: boolean;
  viewerHasStarred: boolean;
  primaryLanguage: Language | null;
  stargazerCount: number;
  forkCount: number;
  defaultBranchRef: { name: string } | null;
  issues: Count;
  pullRequests: Count;
};
export type Profile = {
  login: string;
  name: string | null;
  followers: number;
  following: number;
  years: number[];
  repositories: Repo[];
};
export type Day = {
  date: string;
  contributionCount: number;
  contributionLevel: string;
  weekday: number;
};
type Breakdown = { repository: { nameWithOwner: string }; contributions: Count }[];
export type Calendar = {
  restrictedContributionsCount: number;
  repositoryContributions: { nodes: { repository: { nameWithOwner: string } }[] };
  totalCommitContributions: number;
  totalIssueContributions: number;
  totalPullRequestContributions: number;
  totalPullRequestReviewContributions: number;
  contributionCalendar: { totalContributions: number; weeks: { contributionDays: Day[] }[] };
  commitContributionsByRepository: Breakdown;
  issueContributionsByRepository: Breakdown;
  pullRequestContributionsByRepository: Breakdown;
  pullRequestReviewContributionsByRepository: Breakdown;
};
export type Notification = {
  id: string;
  repo: string;
  title: string;
  type: string;
  reason: string;
  date: string;
  url: string;
};
type Change = {
  number: number;
  title: string;
  url: string;
  state: string;
  updatedAt: string;
  author: { login: string } | null;
  comments: Count;
  isDraft?: boolean;
  headRefName?: string;
  baseRefName?: string;
  reviewDecision?: string;
};
type Commit = {
  abbreviatedOid: string;
  messageHeadline: string;
  committedDate: string;
  url: string;
  author: { name: string } | null;
  additions: number;
  deletions: number;
};
export type History = Count & {
  nodes: Commit[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
};
export type Details = {
  languages: { totalSize: number; edges: { size: number; node: Language }[] };
  licenseInfo: { spdxId: string } | null;
  diskUsage: number | null;
  issues: { nodes: Change[] };
  pullRequests: { nodes: Change[] };
  releases: {
    nodes: {
      tagName: string;
      name: string | null;
      url: string;
      publishedAt: string | null;
      isPrerelease: boolean;
    }[];
  };
  refs: { nodes: { name: string; target: Commit }[] } | null;
  defaultBranchRef: { target: { history: History } } | null;
};
export type Run = {
  id: number;
  url: string;
  name: string;
  title: string;
  branch: string;
  date: string;
  status: string;
};
export const endpoint =
  (typeof location !== "undefined" && /^t3code(-dev)?:$/.test(location.protocol)
    ? "https://frontend.example.invalid:5733"
    : "") + "/github-data/";
const cache = new Map<string, unknown>();
export function clearBoardCache() {
  for (const key of cache.keys())
    if (key === "boards" || key.startsWith("board?")) cache.delete(key);
}
let lastIntent = 0;
export async function preloadGitHub() {
  if (Date.now() - lastIntent < 60000) return;
  lastIntent = Date.now();
  const response = await fetch(endpoint + "overview", {
    headers: { "X-GitHub-View": "1" },
    signal: AbortSignal.timeout(20000),
  });
  if (response.ok) cache.set("overview", await response.json());
}
export function useData<T>(path: string | null, refresh: number) {
  const [result, finish] = useState<{
    path: string;
    refresh: number;
    value: T | undefined;
    error: boolean;
  }>();
  const last = useRef(refresh);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Fetch a new resource on route changes or explicit refresh and cancel obsolete requests.
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const force = refresh > last.current;
    last.current = refresh;

    void fetch(endpoint + path + (force ? (path.includes("?") ? "&" : "?") + "refresh=1" : ""), {
      signal: AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(path.startsWith("board?") ? 120000 : 42000),
      ]),
      headers: { "X-GitHub-View": "1" },
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((value) => {
        if (controller.signal.aborted) return;
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(path, value);
        finish({ path, refresh, value, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          finish({ path, refresh, value: cache.get(path) as T | undefined, error: true });
      });
    return () => controller.abort();
  }, [path, refresh]);
  return {
    data:
      result?.path === path ? result.value : path ? (cache.get(path) as T | undefined) : undefined,
    error: result?.path === path && result.error,
    pending: !!path && (result?.path !== path || result.refresh !== refresh),
  };
}
export function activity(data: Calendar) {
  const totals = new Map<string, number>();
  for (const { repository } of data.repositoryContributions.nodes)
    totals.set(repository.nameWithOwner, 1);
  for (const groups of [
    data.commitContributionsByRepository,
    data.issueContributionsByRepository,
    data.pullRequestContributionsByRepository,
    data.pullRequestReviewContributionsByRepository,
  ]) {
    for (const {
      repository: { nameWithOwner },
      contributions,
    } of groups)
      totals.set(nameWithOwner, (totals.get(nameWithOwner) ?? 0) + contributions.totalCount);
  }
  return [...totals].toSorted((a, b) => b[1] - a[1]);
}
export function dateText(date: string | null, locale: string) {
  return date
    ? new Date(date).toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";
}
