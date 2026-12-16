import { useState, type ReactNode } from "react";
import { useGT, useLocale } from "gt-react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ArrowLeft, ArrowUpRight, GitBranch, Star, GitFork } from "lucide-react";
import { useProjects } from "../../state/entities";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { Picker } from "../Picker";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Status } from "./Status";
import { type History, type Repo, type Details, type Run, dateText, useData } from "./data";

type Row = { url: string; title: string; meta: string; badge?: ReactNode };
export function ItemLink({ repo, url, title, meta, badge }: Row & { repo: string }) {
  const match = url.match(/^https:\/\/github\.com\/[^/]+\/[^/]+\/(pull|issues)\/(\d+)$/);
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{title}</div>
        <div className="mt-1 truncate text-xs text-muted-foreground">{meta}</div>
      </div>
      {badge}
    </>
  );
  const cls = "flex items-center gap-2 rounded-md p-2.5 hover:bg-accent";
  if (!match)
    return (
      <a className={cls} href={url} target="_blank" rel="noreferrer">
        {content}
        <ArrowUpRight size={14} className="text-muted-foreground" />
      </a>
    );
  return <TrackedItem repo={repo} url={url} cls={cls} content={content} match={match} />;
}
function TrackedItem({
  repo,
  url,
  cls,
  content,
  match,
}: {
  repo: string;
  url: string;
  cls: string;
  content: ReactNode;
  match: RegExpMatchArray;
}) {
  const projects = useProjects();
  const project = projects.find((p) => {
    const r = p.repositoryIdentity;
    return (
      r?.provider === "github" && (r.owner + "/" + r.name).toLowerCase() === repo.toLowerCase()
    );
  });
  if (project) {
    const target = {
      selectedProjectId: project.id,
      selectedEnvironmentId: project.environmentId,
      selectedHost: "github.com",
    };
    return match[1] === "pull" ? (
      <Link
        className={cls}
        to="/pull-requests"
        search={{
          ...target,
          repository: repo,
          number: Number(match[2]),
          ...readPullRequestListPreferences(),
        }}
      >
        {content}
      </Link>
    ) : (
      <Link
        className={cls}
        to="/issues"
        search={{
          ...target,
          tracker: "github",
          scope: repo,
          key: match[2],
          ...readIssueListPreferences(),
        }}
      >
        {content}
      </Link>
    );
  }
  return (
    <a className={cls} href={url} target="_blank" rel="noreferrer">
      {content}
      <ArrowUpRight size={14} className="text-muted-foreground" />
    </a>
  );
}
type Files = {
  message: string;
  files: { name: string; status: string; url: string; additions: number; deletions: number }[];
};
function CommitRow({ row, repo, refresh }: { row: Row; repo: string; refresh: number }) {
  const gt = useGT();
  const [expanded, toggle] = useState(false);
  const sha = row.url.split("/").at(-1);
  const result = useData<Files>(
    expanded ? "commit?repo=" + encodeURIComponent(repo) + "&sha=" + sha : null,
    refresh,
  );
  return (
    <div>
      <button
        type="button"
        className="flex w-full cursor-pointer items-center gap-2 rounded-md p-2.5 text-left hover:bg-accent"
        aria-expanded={expanded}
        onClick={() => toggle(!expanded)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{row.title}</span>
          <span className="mt-1 block truncate text-xs text-muted-foreground">{row.meta}</span>
        </span>
        {row.badge}
        <ChevronDown
          size={14}
          className={expanded ? "rotate-180 transition-transform" : "transition-transform"}
        />
      </button>
      {expanded && (
        <div className="mx-2 mb-3 rounded-lg bg-muted/50 p-3 text-xs">
          <Status resource={result} />
          {result.data && (
            <>
              <p className="mb-3 whitespace-pre-wrap [overflow-wrap:anywhere]">
                {result.data.message}
              </p>
              <div className="max-h-64 overflow-auto [scrollbar-width:none]">
                {result.data.files.map((file) => (
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    key={file.name}
                    className="flex items-center gap-2 rounded-sm p-1.5 hover:bg-accent"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono">{file.name}</span>
                    <span className="text-success-foreground">+{file.additions}</span>
                    <span className="text-destructive">−{file.deletions}</span>
                  </a>
                ))}
              </div>
            </>
          )}
          <a
            href={row.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1 font-medium hover:underline"
          >
            {gt`View diff on GitHub`}
            <ArrowUpRight size={13} />
          </a>
        </div>
      )}
    </div>
  );
}
export function Project({
  repo,
  refresh,
  back,
}: {
  repo: Repo;
  refresh: number;
  back: () => void;
}) {
  const gt = useGT(),
    locale = useLocale();
  const tabs = [
    gt`Commits`,
    gt`Pull requests`,
    gt`Issues`,
    gt`Actions`,
    gt`Branches`,
    gt`Releases`,
  ];
  const [tab, choose] = useState(0);
  const [query, search] = useState("");
  const name = repo.nameWithOwner,
    base = "https://github.com/" + name;
  const resource = useData<Details>("project?repo=" + encodeURIComponent(name), refresh);
  const runs = useData<Run[]>(
    tab === 3 ? "actions?repo=" + encodeURIComponent(name) : null,
    refresh,
  );
  const info = resource.data;
  const defaultBranch = repo.defaultBranchRef?.name ?? "";
  const [branch, setBranch] = useState(defaultBranch);
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1) ?? "";
  const useDefault = !cursor && branch === defaultBranch;
  const page = useData<History>(
    tab === 0 && !useDefault
      ? "commits?" + new URLSearchParams({ repo: name, branch, after: cursor })
      : null,
    refresh,
  );
  const history = useDefault ? info?.defaultBranchRef?.target.history : page.data;
  const next = history?.pageInfo.hasNextPage ? history.pageInfo.endCursor : null;
  function switchBranch(value: string) {
    setBranch(value);
    setPages([]);
    search("");
    choose(0);
  }
  const format = (d: string | null) => dateText(d, locale);
  const rows: Row[] =
    tab === 0
      ? (history?.nodes ?? []).map((c) => ({
          url: c.url,
          title: c.messageHeadline,
          meta: [c.abbreviatedOid, c.author?.name, format(c.committedDate)].join(" · "),
          badge: (
            <span className="font-mono text-xs">
              <span className="text-success-foreground">+{c.additions}</span>{" "}
              <span className="text-destructive">−{c.deletions}</span>
            </span>
          ),
        }))
      : tab === 1 || tab === 2
        ? (info?.[tab === 1 ? "pullRequests" : "issues"].nodes ?? []).map((c) => ({
            url: c.url,
            title: c.title,
            meta: [
              "#" + c.number,
              c.author?.login,
              c.isDraft ? gt`Draft` : c.state.toLowerCase(),
              c.reviewDecision?.toLowerCase().replaceAll("_", " "),
              format(c.updatedAt),
              c.headRefName,
            ]
              .filter(Boolean)
              .join(" · "),
          }))
        : tab === 3
          ? (runs.data ?? []).map((r) => ({
              url: r.url,
              title: r.title,
              meta: [r.name, r.branch, format(r.date), r.status].join(" · "),
              badge: (
                <span
                  className={
                    r.status === "success"
                      ? "text-success-foreground"
                      : r.status === "failure"
                        ? "text-destructive"
                        : "text-muted-foreground"
                  }
                >
                  {r.status}
                </span>
              ),
            }))
          : tab === 4
            ? (info?.refs?.nodes ?? []).map((r) => ({
                url: base + "/tree/" + encodeURIComponent(r.name),
                title: r.name,
                meta: [
                  r.target.abbreviatedOid,
                  format(r.target.committedDate),
                  r.target.messageHeadline,
                ].join(" · "),
              }))
            : (info?.releases.nodes ?? []).map((r) => ({
                url: r.url,
                title: r.name || r.tagName,
                meta: [r.tagName, format(r.publishedAt)].join(" · "),
              }));
  const filtered = rows.filter((r) =>
    (r.title + " " + r.meta).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const links = [
    ["", gt`Code`],
    ["/issues/new/choose", gt`New issue`],
    ["/compare", gt`New pull request`],

    ["/pulse", gt`Insights`],
    ["/settings", gt`Settings`],
  ] as const;
  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon-sm" aria-label={gt`Back`} onClick={back}>
            <ArrowLeft />
          </Button>
          <h2 className="min-w-0 flex-1 truncate text-base font-medium">{name}</h2>
          <Star size={14} />
          {repo.stargazerCount}
          <GitFork size={14} />
          {repo.forkCount}
        </div>
        {repo.description && <p className="text-muted-foreground">{repo.description}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {repo.defaultBranchRef && (
            <span className="flex items-center gap-1">
              <GitBranch size={13} />
              {repo.defaultBranchRef.name}
            </span>
          )}
          {info?.licenseInfo?.spdxId}
          {info?.languages.edges.map((e) => (
            <span className="flex items-center gap-1" key={e.node.name}>
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: e.node.color ?? "currentColor" }}
              />
              {e.node.name} {Math.round((e.size / info.languages.totalSize) * 100)}%
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            className="text-xs hover:underline"
            to="/github"
            search={{ ghView: "boards", ghBoard: "repo:" + name }}
          >{gt`Projects`}</Link>
          {links.map(([path, label]) => (
            <a
              key={path}
              className="flex items-center gap-1 text-xs hover:underline"
              href={base + path}
              target="_blank"
              rel="noreferrer"
            >
              {label}
              <ArrowUpRight size={12} />
            </a>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1 border-t border-border pt-4">
        {tabs.map((label, i) => (
          <Button
            key={label}
            variant={i === tab ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={i === tab}
            onClick={() => {
              choose(i);
              search("");
            }}
          >
            {label}
            {i === 0 && history ? " " + history.totalCount : ""}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {tab === 0 && branch && (
          <Picker
            label={gt`Branches`}
            value={branch}
            icon={<GitBranch />}
            trigger={<Button className="max-w-52" size="sm" variant="outline" />}
            choices={[
              ...new Set([defaultBranch, ...(info?.refs?.nodes ?? []).map((b) => b.name)]),
            ].map((b) => [b, b])}
            select={switchBranch}
          />
        )}
        <Input
          className="min-w-36 flex-1"
          placeholder={gt`Filter recent entries`}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <Status resource={tab === 3 ? runs : tab === 0 && !useDefault ? page : resource} />
      <div className="divide-y divide-border">
        {filtered.map((row) =>
          tab === 0 ? (
            <CommitRow key={row.url} row={row} repo={name} refresh={refresh} />
          ) : tab === 4 ? (
            <button
              key={row.url}
              type="button"
              className="flex w-full cursor-pointer flex-col gap-1 rounded-md p-2.5 text-left hover:bg-accent"
              onClick={() => switchBranch(row.title)}
            >
              <span className="max-w-full truncate font-medium">{row.title}</span>
              <span className="max-w-full truncate text-xs text-muted-foreground">{row.meta}</span>
            </button>
          ) : (
            <ItemLink repo={name} key={row.url} {...row} />
          ),
        )}
        {(tab === 3 ? runs.data : tab === 0 && !useDefault ? page.data : info) &&
          !filtered.length && <p className="text-muted-foreground">{gt`No matching entries`}</p>}
      </div>
      {tab === 0 && (pages.length > 0 || next) && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={!pages.length}
            onClick={() => {
              setPages(pages.slice(0, -1));
              search("");
            }}
          >{gt`Previous`}</Button>
          <span>{pages.length + 1}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={!next}
            onClick={() => {
              if (next) setPages([...pages, next]);
              search("");
            }}
          >{gt`Next`}</Button>
        </div>
      )}
      <a
        href={
          base +
          [
            "/commits/" + encodeURIComponent(branch),
            "/pulls?q=is%3Apr",
            "/issues?q=is%3Aissue",
            "/actions",
            "/branches",
            "/releases",
          ][tab]
        }
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 self-center text-muted-foreground hover:text-foreground"
      >
        {gt`Full history on GitHub`}
        <ArrowUpRight size={14} />
      </a>
    </>
  );
}
