import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { useEffect, useState } from "react";
import { useGT, useLocale } from "gt-react";
import {
  ArrowUpRight,
  BookMarked,
  CircleDot,
  GithubIcon,
  Lock,
  RefreshCw,
  Star,
  Settings,
  Users,
  Plus,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Picker } from "../Picker";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { isElectron } from "../../env";
import { GitHubNav, type View } from "./GitHubNav";
import { useGitHubSettings } from "./GitHubSettings";
import { Events } from "./Events";
import { ProjectBoards } from "./ProjectBoards";
import { Activity } from "./Activity";
import { Project, ItemLink } from "./Project";
import { Status } from "./Status";
import { type Notification, type Profile, type Repo, dateText, useData } from "./data";
export { preloadGitHub } from "./data";
type ListState = { query: string; filter: number; sort: number };
function Projects({
  repos,
  open,
  state,
  set,
}: {
  repos: Repo[];
  open: (name: string) => void;
  state: ListState;
  set: (value: ListState) => void;
}) {
  const gt = useGT(),
    locale = useLocale();
  const [settings] = useGitHubSettings();
  const { query, filter, sort } = state;
  const search = (query: string) => set({ ...state, query });
  const filters = [
    gt`All repositories`,
    gt`Private`,
    gt`Public`,
    gt`Starred`,
    gt`Forks`,
    gt`Archived`,
    gt`Open issues`,
    gt`Open pull requests`,
  ];
  const sorts = [gt`Last push`, gt`Name`, gt`Stars`, gt`Issues`];
  const choose = (filter: number) => set({ ...state, filter });
  const order = (sort: number) => set({ ...state, sort });
  const matches = repos.filter(
    (r) =>
      (settings.archived || filter === 5 || !r.isArchived) &&
      [
        true,
        r.visibility === "PRIVATE",
        r.visibility === "PUBLIC",
        r.viewerHasStarred,
        r.isFork,
        r.isArchived,
        r.issues.totalCount > 0,
        r.pullRequests.totalCount > 0,
      ][filter] &&
      [r.nameWithOwner, r.description, r.primaryLanguage?.name]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === 1) matches.sort((a, b) => a.nameWithOwner.localeCompare(b.nameWithOwner));
  if (sort === 2) matches.sort((a, b) => b.stargazerCount - a.stargazerCount);
  if (sort === 3) matches.sort((a, b) => b.issues.totalCount - a.issues.totalCount);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="min-w-40 flex-1"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={gt`Search repositories or languages`}
        />
        {[
          { labels: filters, index: filter, set: choose },
          { labels: sorts, index: sort, set: order },
        ].map(({ labels, index, set }) => (
          <Picker
            key={labels[0]}
            label={labels[index] ?? ""}
            choices={labels.map((text, i) => [String(i), text])}
            value={String(index)}
            select={(id) => set(Number(id))}
          />
        ))}
        <a
          href="https://github.com/new"
          rel="noreferrer"
          target="_blank"
          className="flex items-center gap-1 p-1 text-muted-foreground hover:text-foreground"
        >
          <Plus size={16} />
          {gt`New`}
        </a>
      </div>
      <div className="divide-y divide-border">
        {!matches.length && <p className="text-muted-foreground">{gt`No matching repositories`}</p>}
        {matches.map((r) => (
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-accent"
            key={r.id}
            onClick={() => open(r.nameWithOwner)}
          >
            {r.visibility === "PRIVATE" ? (
              <Lock size={15} className="shrink-0 text-muted-foreground" />
            ) : (
              <BookMarked size={15} className="shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">
                {r.nameWithOwner}
                {r.isArchived && " · " + gt`Archived`}
              </div>
              {r.description && (
                <div className="mt-1 truncate text-xs text-muted-foreground">{r.description}</div>
              )}
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                {r.primaryLanguage && (
                  <>
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: r.primaryLanguage.color ?? "currentColor" }}
                    />
                    {r.primaryLanguage.name} ·{" "}
                  </>
                )}
                {dateText(r.pushedAt, locale)}
              </div>
            </div>
            <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
              <Star size={14} />
              {r.stargazerCount}
              <CircleDot size={14} className="ml-2" />
              {r.issues.totalCount}
              <PullRequestGlyph.pullRequest size={14} className="ml-2" />
              {r.pullRequests.totalCount}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
function Inbox({ refresh }: { refresh: number }) {
  const gt = useGT(),
    locale = useLocale();
  const resource = useData<Notification[]>("inbox", refresh);
  const [query, search] = useState("");
  const items = resource.data?.filter((n) =>
    [n.title, n.reason, n.repo, n.type]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{gt`Unread notifications`}</h2>
        <a
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
          href="https://github.com/notifications"
          target="_blank"
          rel="noreferrer"
        >
          {gt`Manage inbox`}
          <ArrowUpRight size={14} />
        </a>
      </div>
      <Input
        placeholder={gt`Filter notifications`}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <Status resource={resource} />
      <div className="divide-y divide-border">
        {items?.length === 0 && <p>{gt`No notifications`}</p>}
        {items?.map((n) => (
          <ItemLink
            key={n.id}
            repo={n.repo}
            url={n.url}
            title={n.title}
            meta={[n.repo, n.reason.replaceAll("_", " "), dateText(n.date, locale)].join(" · ")}
          />
        ))}
      </div>
    </>
  );
}
export default function GitHub({
  boardId,
  view,
  repo,
  open,
}: {
  view: View;
  boardId: string | undefined;
  repo: string | undefined;
  open: (name?: string) => void;
}) {
  const gt = useGT();
  const [refresh, update] = useState(0);
  const [list, setList] = useState({ query: "", sort: 0, filter: 0 });
  const [prefs] = useGitHubSettings();
  const resource = useData<Profile>(
    view === "inbox" || view === "events" ? null : "overview",
    refresh,
  );
  const profile = resource.data;
  const selected = profile?.repositories.find((r) => r.nameWithOwner === repo);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Refresh only when the GitHub workspace is visible.
  useEffect(() => {
    if (!prefs.refresh) return;
    const timer = setInterval(() => {
      if (!document.hidden) update((n) => n + 1);
    }, 300000);
    return () => clearInterval(timer);
  }, [prefs.refresh]);
  return (
    <>
      <WorkspacePageHeader electron={isElectron}>
        <GithubIcon size={17} />
        <h1 className="text-sm font-medium">{gt`GitHub`}</h1>
        <div className="flex-1" />
        <div className="flex items-center gap-1 [-webkit-app-region:no-drag]">
          <SharedTooltipTrigger
            label={gt`Refresh`}
            render={
              <Button
                aria-label={gt`Refresh`}
                size="icon-sm"
                variant="ghost"
                disabled={resource.pending}
                onClick={() => update((n) => n + 1)}
              />
            }
          >
            <RefreshCw className={resource.pending ? "motion-safe:animate-spin" : ""} />
          </SharedTooltipTrigger>
          <Link
            className="rounded-md p-1.5 hover:bg-accent"
            aria-label={gt`GitHub settings`}
            to="/settings/general"
            hash="github-overview"
          >
            <Settings size={16} />
          </Link>
        </div>
      </WorkspacePageHeader>
      <GitHubNav current={view} />
      <div
        key={view + repo + boardId}
        className="min-h-0 flex-1 overflow-y-auto motion-safe:animate-step-in [scrollbar-width:none]"
      >
        <WorkspacePageContainer
          width="expanded"
          className={boardId ? "@container/proj max-w-none gap-3 text-sm" : "gap-5 text-sm"}
        >
          {view === "overview" && !profile && !resource.error ? (
            <div className="flex h-6 items-center gap-2" role="status" aria-label={gt`Loading`}>
              <div className="h-4 w-44 rounded-md bg-muted motion-safe:animate-pulse" />
              <div className="ml-auto h-4 w-32 rounded-md bg-muted motion-safe:animate-pulse" />
            </div>
          ) : (
            view !== "inbox" && view !== "events" && <Status resource={resource} />
          )}
          {profile && view === "overview" && (
            <>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <a
                  className="flex items-center gap-2 text-base font-medium hover:underline"
                  href={"https://github.com/" + profile.login}
                  target="_blank"
                  rel="noreferrer"
                >
                  {profile.name ?? profile.login}
                  <span className="text-sm font-normal text-muted-foreground">
                    {"@" + profile.login}
                  </span>
                  <ArrowUpRight size={14} />
                </a>
                <Link
                  className="flex items-center gap-1 text-muted-foreground hover:text-foreground sm:ml-auto"
                  to="/github"
                  search={{ ghView: "boards" }}
                >{gt`Projects`}</Link>
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground"
                  onClick={() => open()}
                >
                  <BookMarked size={14} />
                  {profile.repositories.length} {gt`Repositories`}
                </button>
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Users size={14} />
                  {profile.followers} {gt`Followers`}
                </span>
              </div>
            </>
          )}
          {view === "overview" && <Activity profile={profile} refresh={refresh} open={open} />}
          {view === "projects" &&
            profile &&
            (selected ? (
              <Project repo={selected} back={() => open()} refresh={refresh} />
            ) : (
              <Projects repos={profile.repositories} open={open} state={list} set={setList} />
            ))}
          {view === "boards" && (
            <ProjectBoards
              id={boardId}
              profile={profile}
              refresh={refresh}
              reload={() => update((n) => n + 1)}
            />
          )}
          {view === "events" && <Events refresh={refresh} />}
          {view === "inbox" && <Inbox refresh={refresh} />}
        </WorkspacePageContainer>
      </div>
    </>
  );
}
