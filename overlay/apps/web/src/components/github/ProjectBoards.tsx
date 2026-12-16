import { useNavigate, Link } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { useState } from "react";
import { ArrowUpRight, BookMarked, Kanban, Plus, Lock } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Picker } from "../Picker";
import { clearBoardCache, dateText, endpoint, type Profile, useData } from "./data";
import type { Board, BoardAction, ProjectsIndex } from "./projectsModel";
import { Status } from "./Status";
import { ProjectView } from "./ProjectView";
import { ProjectDialog } from "./ProjectDialog";

async function submit(action: BoardAction, board: Board | undefined, revision: string | undefined) {
  const res = await fetch(endpoint + "boards", {
    method: "POST",
    headers: { "X-GitHub-View": "1", "Content-Type": "application/json" },
    body: JSON.stringify({
      action,
      project: action.kind === "create" ? undefined : board?.info.id,
      revision,
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()) as { id: string | null }).id;
}
export function ProjectBoards({
  id,
  profile,
  refresh,
  reload,
}: {
  id: string | undefined;
  profile: Profile | undefined;
  refresh: number;
  reload: () => void;
}) {
  const gt = useGT(),
    locale = useLocale(),
    navigate = useNavigate();
  const index = useData<ProjectsIndex>("boards", refresh);
  const detail = useData<Board>(id ? "board?id=" + encodeURIComponent(id) : null, refresh);
  const [query, search] = useState("");
  const [filter, choose] = useState("open");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [dialog, edit] = useState<{ action: BoardAction; revision: string | undefined } | null>(
    null,
  );
  const board = detail.data;
  const source = index.data;
  const editable =
    !!board?.info.viewerCanUpdate &&
    (board.info.id.startsWith("local-") || source?.access === "write");
  function revision(action: BoardAction) {
    return "itemId" in action
      ? board?.items.find((i) => i.id === action.itemId)?.updatedAt
      : board?.info.updatedAt;
  }
  function show(action: BoardAction) {
    fail("");
    edit({ action, revision: revision(action) });
  }
  async function save(action: BoardAction) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const next = await submit(action, board, dialog?.revision ?? revision(action));
      clearBoardCache();
      edit(null);
      reload();
      if (next !== id)
        await navigate({ to: "/github", search: { ghView: "boards", ghBoard: next ?? undefined } });
    } catch (cause) {
      fail(
        cause instanceof Error && cause.message === "409"
          ? gt`The project changed or this item already exists. Refresh and retry.`
          : gt`Could not save the change. Refresh to check the current state.`,
      );
    }
    wait(false);
  }
  const match = (...words: (string | null | undefined)[]) =>
    words.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const projects =
    source?.boards.filter(
      (b) =>
        (filter === "all" || b.closed === (filter === "closed")) &&
        match(
          b.title,
          b.owner.login,
          b.shortDescription,
          ...b.repositories.nodes.map((r) => r.nameWithOwner),
        ),
    ) ?? [];
  const repos =
    filter === "closed"
      ? []
      : (profile?.repositories.filter(
          (r) => (filter === "all" || !r.isArchived) && match(r.nameWithOwner, r.description),
        ) ?? []);
  const newProject = () =>
    show({
      kind: "create",
      title: "",
      ownerId: source?.access === "write" ? (source.owners[0]?.id ?? "local") : "local",
    });
  return (
    <>
      {error && !dialog && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!id ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Input
              className="min-w-40 flex-1"
              placeholder={gt`Search projects`}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <Picker
              label={gt`Project state`}
              choices={[
                ["open", gt`Open`],
                ["closed", gt`Closed`],
                ["all", gt`All`],
              ]}
              value={filter}
              select={choose}
            />
            <Button size="sm" onClick={newProject}>
              <Plus />
              {gt`New project`}
            </Button>
          </div>
          <Status resource={index} />
          {source?.partial && (
            <p
              role="alert"
              className="text-muted-foreground"
            >{gt`Some projects could not be loaded.`}</p>
          )}
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-medium">{gt`Projects`}</h2>
              <a
                href="https://github.com/users/example-github-user/projects"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {gt`GitHub Projects`}
                <ArrowUpRight size={13} />
              </a>
            </div>
            {source && !projects.length && (
              <button
                type="button"
                onClick={newProject}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border py-6 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Plus size={16} />
                {source.access === "write" ? gt`New project` : gt`Create T3 project`}
              </button>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {projects.map((b) => (
                <Link
                  className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-4 transition-colors hover:bg-accent"
                  key={b.id}
                  to="/github"
                  search={{ ghView: "boards", ghBoard: b.id }}
                >
                  <div className="flex items-center gap-2">
                    <Kanban size={16} />
                    <span className="min-w-0 truncate font-medium">{b.title}</span>
                    {!b.public && <Lock size={12} />}
                  </div>
                  {b.shortDescription && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {b.shortDescription}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span>{b.owner.login}</span>·
                    <span>
                      {b.items.totalCount} {gt`Items`}
                    </span>
                    {b.closed && gt`Closed`}
                    <span className="ml-auto">{dateText(b.updatedAt, locale)}</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
          {repos.length > 0 && (
            <section>
              <h2 className="mb-3 font-medium">{gt`Repository boards`}</h2>
              <div className="grid gap-2 md:grid-cols-2">
                {repos.map((r) => (
                  <Link
                    key={r.id}
                    to="/github"
                    search={{ ghView: "boards", ghBoard: "repo:" + r.nameWithOwner }}
                    className="flex min-w-0 items-center gap-2 rounded-lg border border-border p-3 transition-colors hover:bg-accent"
                  >
                    <BookMarked size={15} className="shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{r.nameWithOwner}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {r.issues.totalCount + r.pullRequests.totalCount} {gt`Open`}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <Status resource={detail} />
          {board ? (
            <ProjectView
              key={id}
              board={board}
              editable={editable}
              disabled={busy || detail.pending}
              show={show}
              save={save}
            />
          ) : (
            <Link to="/github" search={{ ghView: "boards" }}>{gt`Back to projects`}</Link>
          )}
        </>
      )}
      {dialog && (
        <ProjectDialog
          board={board}
          source={source}
          initial={dialog.action}
          busy={busy}
          error={error}
          save={save}
          close={() => {
            edit(null);
            fail("");
          }}
        />
      )}
    </>
  );
}
