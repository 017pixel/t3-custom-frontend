// @effect-diagnostics nodeBuiltinImport:off -- Native APIs in Vite middleware.
import * as NodeChildProcess from "node:child_process";
import * as NodeUtil from "node:util";
import type { Connect, Plugin } from "vite-plus";

import {
  projectsIndex,
  boardDetails,
  changeProject,
  command,
  repoBoard,
  linkedReader,
} from "./githubProjects.ts";
import { projectStore } from "./projectStore.ts";
const run = NodeUtil.promisify(NodeChildProcess.execFile);
const login = "example-github-user";
const options = { timeout: 18000, maxBuffer: 8 * 1024 * 1024 };
async function api(...args: string[]) {
  const { stdout } = await run("gh", ["api", "--hostname", "github.com", ...args], options);
  return JSON.parse(stdout);
}

async function graphql(query: string, variables: Record<string, string> = {}) {
  const result = await api(
    "graphql",
    "-f",
    "query=" + query,
    ...Object.entries(variables).flatMap(([key, value]) => ["-f", key + "=" + value]),
  );
  if (result.errors || result.data.viewer.login !== login) throw new Error("Account unavailable");
  return result.data;
}

const counts = "issues(states:OPEN){totalCount} pullRequests(states:OPEN){totalCount}";
export async function overview() {
  const repositories = [];
  let cursor: string | null = null;
  do {
    const { viewer } = await graphql(
      `query($after:String){viewer{login name followers{totalCount} following{totalCount}
      contributionsCollection{contributionYears}
      repositories(first:100, after:$after, ownerAffiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER],orderBy:{field:PUSHED_AT,direction:DESC}){
        pageInfo{hasNextPage endCursor}
        nodes{id nameWithOwner description visibility pushedAt isArchived isFork viewerHasStarred primaryLanguage{name color}
          stargazerCount forkCount defaultBranchRef{name} ${counts}}
      }}}`,
      cursor ? { after: cursor } : {},
    );
    repositories.push(...viewer.repositories.nodes);
    cursor = viewer.repositories.pageInfo.hasNextPage
      ? viewer.repositories.pageInfo.endCursor
      : null;
    if (!cursor)
      return {
        login,
        name: viewer.name,
        followers: viewer.followers.totalCount,
        following: viewer.following.totalCount,
        years: viewer.contributionsCollection.contributionYears,
        repositories,
      };
  } while (cursor);
}

export function dates(period: string) {
  if (period === "rolling") return {};
  if (!/^\d{4}(-\d\d-\d\d)?$/.test(period)) return null;
  const from = (period.length === 4 ? period + "-01-01" : period) + "T00:00:00Z";
  if (
    !Number.isFinite(Date.parse(from)) ||
    !new Date(from).toISOString().startsWith(period) ||
    +period.slice(0, 4) < 2008 ||
    Date.parse(from) > Date.now()
  )
    return null;
  return { from, to: (period.length === 4 ? period + "-12-31" : period) + "T23:59:59Z" };
}

export async function contributions(period: string) {
  const range = dates(period);
  if (!range) throw new Error("Invalid date");
  const { viewer } = await graphql(
    `
      query ($from: DateTime, $to: DateTime) {
        viewer {
          login
          contributionsCollection(from: $from, to: $to) {
            restrictedContributionsCount
            repositoryContributions(first: 100) {
              nodes {
                repository {
                  nameWithOwner
                }
              }
            }
            totalCommitContributions
            totalIssueContributions
            totalPullRequestContributions
            totalPullRequestReviewContributions
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  date
                  contributionCount
                  contributionLevel
                  weekday
                }
              }
            }
            commitContributionsByRepository(maxRepositories: 100) {
              repository {
                nameWithOwner
              }
              contributions {
                totalCount
              }
            }
            issueContributionsByRepository(maxRepositories: 100) {
              repository {
                nameWithOwner
              }
              contributions {
                totalCount
              }
            }
            pullRequestContributionsByRepository(maxRepositories: 100) {
              repository {
                nameWithOwner
              }
              contributions {
                totalCount
              }
            }
            pullRequestReviewContributionsByRepository(maxRepositories: 100) {
              repository {
                nameWithOwner
              }
              contributions {
                totalCount
              }
            }
          }
        }
      }
    `,
    range,
  );
  return viewer.contributionsCollection;
}
const fields = "number title url state updatedAt author{login} comments{totalCount}";
const commitFields =
  "totalCount pageInfo{hasNextPage endCursor} nodes{abbreviatedOid messageHeadline committedDate url author{name} additions deletions}";
// GitHub's history cursor can contain a space between the object ID and offset.
export function validPage(branch: string, after: string) {
  return (
    branch.length > 0 &&
    branch.length <= 255 &&
    after.length <= 256 &&
    !/[\x00-\x20]/.test(branch) &&
    !/[\x00-\x1f]/.test(after)
  );
}
export async function commits(repo: string, after: string, branch: string) {
  const [owner, name] = repo.split("/");
  const { repository } = await graphql(
    `query($owner:String!,$name:String!,$branch:String!,$after:String){
 viewer{login} repository(owner:$owner,name:$name){ref(qualifiedName:$branch){target{... on Commit{history(first:50,after:$after){${commitFields}}}}}}}`,
    { owner: owner!, name: name!, branch: "refs/heads/" + branch, ...(after ? { after } : {}) },
  );
  return (
    repository.ref?.target.history ?? { totalCount: 0, nodes: [], pageInfo: { hasNextPage: false } }
  );
}
export async function detail(repo: string) {
  const [owner, name] = repo.split("/");
  const { repository } = await graphql(
    `query($owner:String!,$name:String!){viewer{login} repository(owner:$owner,name:$name){
    nameWithOwner diskUsage licenseInfo{spdxId} homepageUrl
    languages(first:8,orderBy:{field:SIZE,direction:DESC}){totalSize edges{size node{name color}}}
    issues(first:40,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{${fields}}}
    pullRequests(first:40,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{${fields} isDraft headRefName baseRefName reviewDecision}}
    releases(first:20,orderBy:{field:CREATED_AT,direction:DESC}){nodes{tagName name url publishedAt isPrerelease}}
    refs(first:50,refPrefix:"refs/heads/",orderBy:{field:TAG_COMMIT_DATE,direction:DESC}){nodes{name target{... on Commit{abbreviatedOid committedDate messageHeadline}}}}
    defaultBranchRef{target{... on Commit{history(first:50){${commitFields}}}}}
  }}`,
    { owner: owner!, name: name! },
  );
  return repository;
}
async function commitDetails(repo: string, sha: string) {
  const commit = await api("repos/" + repo + "/commits/" + sha);
  return {
    message: commit.commit.message,
    files: (commit.files ?? []).map(
      (file: {
        filename: string;
        additions: number;
        deletions: number;
        status: string;
        blob_url: string;
      }) => ({
        name: file.filename,
        additions: file.additions,
        deletions: file.deletions,
        status: file.status,
        url: file.blob_url,
      }),
    ),
  };
}
export async function workflows(repo: string) {
  const data = await api("repos/" + repo + "/actions/runs?per_page=50");
  return data.workflow_runs.map((item: Record<string, string>) => ({
    id: item.id,
    url: item.html_url,
    name: item.name,
    title: item.display_title,
    branch: item.head_branch,
    date: item.created_at,
    status: item.conclusion ?? item.status,
  }));
}

type EventRecord = {
  id: string;
  type: string;
  repo: { name: string };
  created_at: string;
  payload: {
    action?: string;
    ref?: string;
    ref_type?: string;
    head?: string;
    number?: number;
    issue?: { title: string; number: number };
    pull_request?: { title?: string; number?: number; merged?: boolean };
    release?: { tag_name: string };
  };
};
export function eventRow(event: EventRecord) {
  const {
    payload: p,
    type,
    repo: { name: repo },
  } = event;
  const ref = p.ref?.replace(/^refs\/(heads|tags)\//, "") ?? "";
  const pr = p.pull_request?.number ?? p.number;
  const issue = p.issue?.number;
  const tag = p.release?.tag_name;
  const suffix = pr
    ? "/pull/" + pr
    : issue
      ? "/issues/" + issue
      : tag
        ? "/releases/tag/" + encodeURIComponent(tag)
        : type === "PushEvent" && p.head
          ? "/commit/" + encodeURIComponent(p.head)
          : type === "CreateEvent" && ref
            ? "/tree/" + encodeURIComponent(ref)
            : "";
  return {
    id: event.id,
    type,
    repo,
    date: event.created_at,
    action: p.pull_request?.merged ? "merged" : (p.action ?? p.ref_type ?? ""),
    title: p.pull_request?.title ?? p.issue?.title ?? tag ?? (pr ? "#" + pr : ref || repo),
    url: "https://github.com/" + repo + suffix,
  };
}
async function events(page: number) {
  const rows: EventRecord[] = await api("users/" + login + "/events?per_page=100&page=" + page);
  return rows.map(eventRow);
}
export async function inbox() {
  const data = await api("notifications?per_page=100");
  return data.map(
    (item: {
      id: string;
      repository: { full_name: string };
      subject: { title: string; type: string; url: string | null };
      reason: string;
      updated_at: string;
    }) => {
      const repo = item.repository.full_name;
      const link = item.subject.url?.match(/\/(issues|pulls|commits)\/([a-f0-9]+)$/);
      return {
        id: item.id,
        repo,
        title: item.subject.title,
        type: item.subject.type,
        reason: item.reason,
        date: item.updated_at,
        url:
          "https://github.com/" +
          repo +
          (link
            ? "/" +
              { issues: "issues", pulls: "pull", commits: "commit" }[link[1]!]! +
              "/" +
              link[2]
            : ""),
      };
    },
  );
}

// Only the local developer process or the machine owner's Tailscale Serve session.
export function allowed(
  host: string,
  peer: string,
  origin: string | undefined,
  identity: string | undefined,
  owner: string,
) {
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(peer)) return false;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return !origin || origin === "http://" + host;
  return (
    host === "frontend.example.invalid:5733" &&
    !!owner &&
    identity === owner &&
    (!origin || origin === "https://" + host || /^t3code(-dev)?:\/\/app$/.test(origin))
  );
}
async function ownerLogin() {
  const status = JSON.parse((await run("tailscale", ["status", "--json"], options)).stdout);
  return status.User[status.Self.UserID]?.LoginName ?? "";
}
export function githubHandler(): Connect.NextHandleFunction {
  let owner: string | undefined;
  let store: ReturnType<typeof projectStore> | undefined;
  const local = () => (store ??= projectStore());
  const writing = new Set<string>();
  const refreshLinked = linkedReader();
  const cache = new Map<string, { expires: number; data: Promise<unknown> }>();
  function read(key: string, load: () => Promise<unknown>, refresh: boolean) {
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now() + (refresh ? 55000 : 0)) return hit.data;
    const data = load().catch((error) => {
      if (cache.get(key)?.data === data) cache.delete(key);
      throw error;
    });
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + 60000, data });
    return data;
  }
  return async (req, res, next) => {
    const url = URL.parse(req.url ?? "/", "http://localhost");
    if (!url || !url.pathname.startsWith("/github-data/")) return next();
    const { origin, host } = req.headers;
    res.setHeader("Vary", "Origin");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "application/json");
    const fail = (status: number) => {
      res.statusCode = status;
      res.end("{}");
    };
    try {
      if (
        !allowed(
          host ?? "",
          req.socket.remoteAddress ?? "",
          origin,
          String(req.headers["tailscale-user-login"] ?? ""),
          host?.endsWith(".ts.net:5733") ? (owner ??= await ownerLogin()) : "",
        )
      )
        return fail(403);
      // Desktop may strip the synthetic scheme before the request reaches Serve.
      if (!origin || origin.startsWith("t3code"))
        res.setHeader("Access-Control-Allow-Origin", origin ?? "t3code://app");
      const isChange = url.pathname === "/github-data/boards" && req.method === "POST";
      res.setHeader("Access-Control-Allow-Headers", "x-github-view,content-type");
      res.setHeader(
        "Access-Control-Allow-Methods",
        url.pathname === "/github-data/boards" ? "GET, POST, OPTIONS" : "GET, OPTIONS",
      );
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (
        (req.method !== "GET" && !isChange) ||
        req.headers["x-github-view"] !== "1" ||
        (!origin &&
          req.headers["sec-fetch-site"] === "cross-site" &&
          !req.headers["tailscale-user-login"])
      )
        return fail(403);
      const refresh = url.searchParams.has("refresh");
      const route = url.pathname.slice("/github-data/".length);
      const overviewData = () => read("overview", overview, refresh) as ReturnType<typeof overview>;
      let data;
      if (route === "boards" || route === "board") {
        const index = () =>
          read("boards", projectsIndex, refresh) as ReturnType<typeof projectsIndex>;
        if (isChange) {
          const remote =
            host === "frontend.example.invalid:5733" &&
            !!owner &&
            req.headers["tailscale-user-login"] === owner;
          const isolated = !!process.env.T3_PROJECTS_DIR && origin === "http://" + host;
          if ((!remote && !isolated) || req.headers["content-type"] !== "application/json")
            return fail(403);
          let raw = "";
          req.setEncoding("utf8");
          for await (const part of req) {
            raw += part;
            if (raw.length > 100000) return fail(413);
          }
          const parsed = command.safeParse(JSON.parse(raw));
          if (!parsed.success) return fail(400);
          const input = parsed.data;
          const a = input.action;
          const key = input.project ?? "create";
          if (writing.has(key)) return fail(409);
          writing.add(key);
          try {
            const isLocal = a.kind === "create" ? a.ownerId === "local" : key.startsWith("local-");
            if (isLocal) {
              let seed;
              if (a.kind === "create" && a.seedRepo) {
                const repo = a.seedRepo;
                if (!(await overviewData())?.repositories.some((r) => r.nameWithOwner === repo))
                  return fail(404);
                seed = (await read("board:repo:" + repo, () => repoBoard(repo), false)) as Awaited<
                  ReturnType<typeof repoBoard>
                >;
              }
              const id = await local().apply(a, input.project, input.revision, seed);
              data = { id };
            } else {
              if (!remote) return fail(403);
              const access = await index();
              if (
                access.access !== "write" ||
                (a.kind !== "create" &&
                  !access.boards.some((b) => b.id === key && b.viewerCanUpdate))
              )
                return fail(403);
              const board = a.kind === "create" ? undefined : await boardDetails(key);
              const result = await changeProject(input, access, board);
              data = {
                id: a.kind === "delete" ? null : (result.result.projectV2?.id ?? input.project),
              };
            }
          } finally {
            writing.delete(key);
            cache.delete("boards");
            cache.delete("board:" + key);
          }
        } else if (route === "boards") {
          const access = await index().catch(() => ({
            access: "none" as const,
            owners: [],
            boards: [],
            partial: true,
          }));
          data = { ...access, boards: [...local().list(), ...access.boards] };
        } else {
          const key = url.searchParams.get("id") ?? "";
          if (key.startsWith("local-")) {
            data = await read("board:" + key, () => refreshLinked(local().get(key)), refresh);
          } else if (key.startsWith("repo:")) {
            const repo = key.slice(5);
            const profile = await overviewData();
            if (!profile?.repositories.some((r) => r.nameWithOwner === repo)) return fail(404);
            data = await read("board:" + key, () => repoBoard(repo), refresh);
          } else {
            if (!(await index()).boards.some((b) => b.id === key)) return fail(404);
            data = await read("board:" + key, () => boardDetails(key), refresh);
          }
        }
      } else if (route === "overview") data = await overviewData();
      else if (route === "events") {
        const page = Number(url.searchParams.get("page") ?? 1);
        if (!Number.isInteger(page) || page < 1 || page > 3) return fail(400);
        data = await read(
          route + page,
          async () => {
            await graphql("{viewer{login}}");
            return events(page);
          },
          refresh,
        );
      } else if (route === "inbox")
        data = await read(
          route,
          async () => {
            await graphql("{viewer{login}}");
            return inbox();
          },
          refresh,
        );
      else if (route === "calendar") {
        const period = url.searchParams.get("period") ?? "rolling";
        if (!dates(period)) return fail(400);
        data = await read(route + period, () => contributions(period), refresh);
      } else if (
        route === "project" ||
        route === "actions" ||
        route === "commits" ||
        route === "commit"
      ) {
        const repo = url.searchParams.get("repo") ?? "";
        const profile = (await read("overview", overview, false)) as Awaited<
          ReturnType<typeof overview>
        >;
        if (!profile?.repositories.some((r) => r.nameWithOwner === repo)) return fail(404);
        if (route === "commit") {
          const sha = url.searchParams.get("sha") ?? "";
          if (!/^[a-f0-9]{40}$/.test(sha)) return fail(400);
          data = await read(route + repo + sha, () => commitDetails(repo, sha), refresh);
        } else if (route === "commits") {
          const after = url.searchParams.get("after") ?? "";
          const branch = url.searchParams.get("branch") ?? "";
          if (!validPage(branch, after)) return fail(400);
          data = await read(
            JSON.stringify([route, repo, after, branch]),
            () => commits(repo, after, branch),
            refresh,
          );
        } else
          data = await read(
            route + repo,
            () => (route === "project" ? detail(repo) : workflows(repo)),
            refresh,
          );
      } else return fail(404);
      res.end(JSON.stringify(data));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      fail(
        reason === "revision" || reason === "duplicate"
          ? 409
          : reason === "missing"
            ? 404
            : error instanceof SyntaxError
              ? 400
              : 502,
      );
    }
  };
}
export function githubPlugin(): Plugin {
  const configure = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use(githubHandler());
  };
  return { name: "t3:github", configureServer: configure, configurePreviewServer: configure };
}
