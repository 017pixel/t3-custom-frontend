import { useState } from "react";
import { useGT } from "gt-react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Ellipsis,
  Kanban,
  Table2,
  Plus,
  ChevronDown,
  GripVertical,
  CalendarDays,
} from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Menu, MenuTrigger, MenuPopup, MenuItem } from "../ui/menu";
import { Picker } from "../Picker";
import { ItemLink } from "./Project";
import {
  groupChoices,
  matchesCard,
  type Board,
  type BoardAction,
  type Field,
  type Card,
} from "./projectsModel";

type Actions = {
  show: (a: BoardAction) => void;
  save: (a: BoardAction) => void;
  editable: boolean;
  disabled: boolean;
};
function fieldLabel(f: Field, value: string) {
  return f.options.length
    ? value
        .split(",")
        .map((key) => f.options.find((o) => o.id === key)?.name ?? key)
        .join(", ")
    : value;
}
function Tile({
  item,
  group,
  fields,
  table,
  local,
  show,
  save,
  editable,
  disabled,
}: Actions & {
  item: Card;
  group: Field | undefined;
  fields: Field[];
  table: boolean;
  local: boolean;
}) {
  const gt = useGT();
  const c = item.content;
  const state = c?.state ?? c?.pullState;
  const stateLabel =
    state === "OPEN"
      ? gt`Open`
      : state === "MERGED"
        ? gt`Merged`
        : state === "CLOSED"
          ? gt`Closed`
          : "";
  const repo = c?.repository?.nameWithOwner ?? "";
  const itemId = item.id;
  const draft = item.type === "DRAFT_ISSUE";
  const writable = editable && !disabled;
  const values = fields.filter((f) => f.id !== group?.id);
  return (
    <article
      draggable={writable && !!group && !item.isArchived}
      onDragStart={(event) => {
        event.dataTransfer.setData("application/x-t3-project-item", itemId);
        event.dataTransfer.effectAllowed = "move";
      }}
      className={
        "min-w-0 shrink-0 rounded-lg border border-border bg-background p-3 transition-colors hover:border-foreground/30 " +
        (table
          ? "grid items-center gap-2 lg:grid-cols-[minmax(0,1fr)_auto]"
          : "flex flex-col gap-2")
      }
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          {writable && group && <GripVertical className="shrink-0 cursor-grab" size={13} />}
          <span className="min-w-0 flex-1 truncate">
            {draft
              ? gt`Draft`
              : (repo.split("/").at(-1) ?? repo) + (c?.number ? " #" + c.number : "")}
          </span>
          {editable && (
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    disabled={disabled}
                    size="icon-sm"
                    variant="ghost"
                    aria-label={gt`Item actions`}
                  />
                }
              >
                <Ellipsis />
              </MenuTrigger>
              <MenuPopup align="end">
                {draft && c && (
                  <MenuItem
                    onClick={() =>
                      show({ kind: "edit", itemId, title: c.title, body: c.body ?? "" })
                    }
                  >{gt`Edit draft`}</MenuItem>
                )}
                {draft && !local && (
                  <MenuItem
                    onClick={() => show({ kind: "convert", itemId, repo: "" })}
                  >{gt`Convert to issue`}</MenuItem>
                )}
                {values.map((f) => (
                  <MenuItem
                    key={f.id}
                    onClick={() =>
                      show({ kind: "value", itemId, fieldId: f.id, value: item.values[f.id] ?? "" })
                    }
                  >
                    {f.name}
                  </MenuItem>
                ))}
                <MenuItem
                  onClick={() => save({ kind: item.isArchived ? "restore" : "archive", itemId })}
                >
                  {item.isArchived ? gt`Restore item` : gt`Archive item`}
                </MenuItem>
                <MenuItem
                  onClick={() => show({ kind: "remove", itemId })}
                >{gt`Remove from project`}</MenuItem>
              </MenuPopup>
            </Menu>
          )}
        </div>
        {c?.url ? (
          <div className="-mx-2.5 [&_div]:whitespace-normal [&_div]:text-clip [&_div]:break-words">
            <ItemLink
              repo={repo}
              url={c.url}
              title={c.title}
              meta={[stateLabel, ...c.assignees.nodes.map((a) => "@" + a.login)]
                .filter(Boolean)
                .join(" · ")}
            />
          </div>
        ) : (
          <div className="mt-1 break-words">
            <div className="font-medium">{c?.title ?? gt`Restricted item`}</div>
            {c?.body && (
              <p className="mt-1 line-clamp-3 text-xs whitespace-pre-wrap text-muted-foreground">
                {c.body}
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-1">
          {c?.labels?.nodes.map((l) => (
            <span
              className="max-w-full truncate rounded-md bg-muted px-1.5 py-0.5 text-xs"
              key={l.name}
            >
              {l.name}
            </span>
          ))}
          {values.map((f) =>
            item.values[f.id] ? (
              <span
                className="max-w-full truncate rounded-md bg-muted px-1.5 py-0.5 text-xs"
                key={f.id}
              >
                {f.name} · {fieldLabel(f, item.values[f.id]!)}
              </span>
            ) : null,
          )}
        </div>
      </div>
      {group &&
        !item.isArchived &&
        (editable ? (
          <div className="mt-auto flex">
            <Picker
              label={group.name}
              choices={[
                ["", gt`No value`],
                ...group.options.map((o) => [o.id, o.name] as [string, string]),
              ]}
              value={item.values[group.id] ?? ""}
              select={(value) => {
                if (writable && value !== item.values[group.id])
                  save({ kind: "value", itemId, fieldId: group.id, value });
              }}
            />
          </div>
        ) : (
          table && (
            <span className="text-xs text-muted-foreground">
              {fieldLabel(group, item.values[group.id] ?? "")}
            </span>
          )
        ))}
    </article>
  );
}
export function ProjectView({ board, ...actions }: Actions & { board: Board }) {
  const gt = useGT();
  const { info, items } = board;
  const { show, save, disabled, editable } = actions;
  const local = info.id.startsWith("local-"),
    repoBoard = info.id.startsWith("repo:");
  const status: Record<string, string> = {
    todo: gt`To do`,
    active: gt`In progress`,
    review: gt`In review`,
    approved: gt`Approved`,
    done: gt`Done`,
  };
  const fields = board.fields.map((f) =>
    f.id === "status"
      ? { ...f, options: f.options.map((o) => ({ ...o, name: status[o.id] ?? o.name })) }
      : f.id === "due"
        ? { ...f, name: gt`Due date` }
        : f,
  );
  const groupable = fields.filter((f) => ["SINGLE_SELECT", "ITERATION"].includes(f.dataType));
  const [groupId, groupBy] = useState(
    groupable.find((f) => f.name === "Status")?.id ?? groupable[0]?.id,
  );
  const group = groupable.find((f) => f.id === groupId);
  const [mode, setMode] = useState(group ? "board" : "table");
  const [query, search] = useState("");
  const [repo, chooseRepo] = useState("");
  const [assignee, assign] = useState("");
  const [filter, choose] = useState("current");
  const [drop, highlight] = useState<string | null>(null);
  const [expanded, expand] = useState(false);
  const dates = fields.filter((f) => f.dataType === "DATE");
  const visible = items.filter(
    (i) =>
      i.isArchived === (filter === "archive") &&
      (filter !== "draft" || i.type === "DRAFT_ISSUE") &&
      (filter !== "issue" || i.type === "ISSUE") &&
      (filter !== "pull" || i.type === "PULL_REQUEST") &&
      matchesCard(i, query, repo, assignee),
  );
  const groups = groupChoices(group, visible);
  const repositories = [
    ...new Set(items.flatMap((i) => i.content?.repository?.nameWithOwner ?? [])),
  ].sort();
  const people = [
    ...new Set(items.flatMap((i) => i.content?.assignees.nodes.map((a) => a.login) ?? [])),
  ].sort();
  const choices = (values: string[]) => values.map((v) => [v, v] as [string, string]);
  const date = dates[0];
  const sorted =
    mode === "dates" && date
      ? visible.toSorted((a, b) =>
          (a.values[date.id] || "z").localeCompare(b.values[date.id] || "z"),
        )
      : visible;
  const tile = (item: Card) => (
    <Tile
      key={item.id}
      item={item}
      fields={fields}
      local={local}
      group={group}
      table={mode !== "board"}
      {...actions}
    />
  );
  const lanes = [...(group?.options ?? []), { id: "", name: gt`Unassigned` }].filter((o) =>
    repoBoard ? !!groups.get(o.id)?.length : o.id || groups.get("")?.length || !group,
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/github"
          search={{ ghView: "boards" }}
          className="rounded-md p-1.5 hover:bg-accent"
          aria-label={gt`Back to projects`}
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-medium">{info.title}</h2>
          <p className="text-xs text-muted-foreground">
            {local
              ? gt`T3 · Server`
              : repoBoard
                ? gt`Repository board`
                : info.owner.login + " #" + info.number}{" "}
            · {visible.length} {gt`Items`}
            {info.closed && " · " + gt`Closed`}
          </p>
        </div>
        {repoBoard && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              show({ kind: "create", ownerId: "local", title: info.title, seedRepo: info.title })
            }
          >
            <Plus />
            {gt`Plan in T3`}
          </Button>
        )}
        {info.url && (
          <a
            href={info.url}
            target="_blank"
            rel="noreferrer"
            aria-label={gt`Open GitHub`}
            className="rounded-md p-1.5 hover:bg-accent"
          >
            <ArrowUpRight size={16} />
          </a>
        )}
        {editable && (
          <>
            <Menu>
              <MenuTrigger render={<Button size="sm" aria-label={gt`Add`} disabled={disabled} />}>
                <Plus />
                <span className="hidden sm:inline">{gt`Add`}</span>
                <ChevronDown className="hidden sm:block" />
              </MenuTrigger>
              <MenuPopup align="end">
                <MenuItem
                  onClick={() => show({ kind: "draft", title: "", body: "" })}
                >{gt`New draft`}</MenuItem>
                <MenuItem
                  onClick={() => show({ kind: "add", url: "" })}
                >{gt`Add issue or pull request`}</MenuItem>
                <MenuItem
                  onClick={() =>
                    show({ kind: "field", title: "", type: "SINGLE_SELECT", options: [] })
                  }
                >{gt`New field`}</MenuItem>
                <MenuItem
                  onClick={() => show({ kind: "link", repo: "" })}
                >{gt`Link repository`}</MenuItem>
              </MenuPopup>
            </Menu>
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={disabled}
                    aria-label={gt`Project actions`}
                  />
                }
              >
                <Ellipsis />
              </MenuTrigger>
              <MenuPopup align="end">
                <MenuItem
                  onClick={() =>
                    show({
                      kind: "rename",
                      title: info.title,
                      description: info.shortDescription ?? "",
                      readme: board.readme ?? "",
                    })
                  }
                >{gt`Edit project`}</MenuItem>
                <MenuItem
                  onClick={() => show({ kind: "copy", title: info.title + " (2)" })}
                >{gt`Duplicate project`}</MenuItem>
                {(info.closed ? info.viewerCanReopen : info.viewerCanClose) && (
                  <MenuItem
                    onClick={() =>
                      show({ kind: info.closed ? "reopen" : "close", title: info.title })
                    }
                  >
                    {info.closed ? gt`Reopen project` : gt`Close project`}
                  </MenuItem>
                )}
                <MenuItem
                  onClick={() => show({ kind: "delete", title: "" })}
                >{gt`Delete project`}</MenuItem>
              </MenuPopup>
            </Menu>
          </>
        )}
      </div>
      {info.shortDescription && (
        <p className="break-words text-muted-foreground">{info.shortDescription}</p>
      )}
      {(board.readme || board.views.length > 0 || info.repositories.nodes.length > 0) &&
        !repoBoard && (
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => expand(!expanded)}
              aria-expanded={expanded}
            >
              {gt`Project details`}
              <ChevronDown />
            </Button>
            {expanded && (
              <div className="flex flex-col gap-2 p-2 text-sm">
                <p className="break-words whitespace-pre-wrap">{board.readme}</p>
                {board.views.map((v) => (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                    key={v.number}
                    href={info.url + "/views/" + v.number}
                  >
                    {v.name} ↗
                  </a>
                ))}
                {info.repositories.nodes.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-2">
                    <Link
                      className="hover:underline"
                      to="/github"
                      search={{ ghView: "projects", ghRepo: r.nameWithOwner }}
                    >
                      {r.nameWithOwner}
                    </Link>
                    {editable && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => show({ kind: "unlink", repo: r.nameWithOwner })}
                      >{gt`Unlink repository`}</Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="min-w-36 flex-1 max-sm:basis-full"
          placeholder={gt`Filter items`}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Picker
          label={gt`Items`}
          value={filter}
          choices={[
            ["current", gt`All items`],
            ["issue", gt`Issues`],
            ["pull", gt`Pull requests`],
            ...(!repoBoard
              ? ([
                  ["draft", gt`Drafts`],
                  ["archive", gt`Archived`],
                ] as [string, string][])
              : []),
          ]}
          select={choose}
        />
        {repositories.length > 1 && (
          <Picker
            label={gt`Repository`}
            choices={[["", gt`All repositories`], ...choices(repositories)]}
            value={repo}
            select={chooseRepo}
          />
        )}
        {people.length > 0 && (
          <Picker
            label={gt`Assignee`}
            choices={[["", gt`All assignees`], ...choices(people)]}
            value={assignee}
            select={assign}
          />
        )}
        {groupable.length > 1 && (
          <Picker
            label={gt`Group by`}
            value={groupId ?? ""}
            choices={groupable.map((f) => [f.id, f.name])}
            select={groupBy}
          />
        )}
        <div className="ml-auto flex items-center gap-1">
          {group && (
            <Button
              variant={mode === "board" ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label={gt`Board`}
              aria-pressed={mode === "board"}
              onClick={() => setMode("board")}
            >
              <Kanban />
            </Button>
          )}
          <Button
            variant={mode === "table" ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label={gt`Table`}
            aria-pressed={mode === "table"}
            onClick={() => setMode("table")}
          >
            <Table2 />
          </Button>
          {date && (
            <Button
              variant={mode === "dates" ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label={gt`By date`}
              aria-pressed={mode === "dates"}
              onClick={() => setMode("dates")}
            >
              <CalendarDays />
            </Button>
          )}
        </div>
      </div>
      {mode === "board" && !lanes.length && (
        <p className="text-muted-foreground">{gt`No matching entries`}</p>
      )}
      {mode === "board" ? (
        <div className="flex min-h-60 snap-x gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
          {lanes.map((lane, index) => {
            const cards = groups.get(lane.id) ?? [];
            return (
              <div
                key={lane.id}
                className={
                  "min-h-44 w-72 max-w-[86%] shrink-0 grow snap-start @3xl/proj:min-w-44 @3xl/proj:flex-1 rounded-xl bg-muted/50 p-2 transition-colors " +
                  (drop === lane.id ? "ring-2 ring-ring ring-inset" : "")
                }
                onDragOver={(e) => {
                  if (
                    editable &&
                    group &&
                    !disabled &&
                    e.dataTransfer.types.includes("application/x-t3-project-item")
                  ) {
                    e.preventDefault();
                    highlight(lane.id);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) highlight(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  highlight(null);
                  const itemId = e.dataTransfer.getData("application/x-t3-project-item");
                  const item = visible.find((i) => i.id === itemId);
                  if (group && editable && !disabled && item && item.values[group.id] !== lane.id)
                    save({ kind: "value", itemId, fieldId: group.id, value: lane.id });
                }}
              >
                <h3 className="flex items-center gap-2 p-2 text-sm font-medium">
                  <span
                    className={
                      "size-2 shrink-0 rounded-full " +
                      (lane.id === "done"
                        ? "bg-success"
                        : lane.id === "approved"
                          ? "bg-success-foreground"
                          : ["bg-muted-foreground", "bg-primary", "bg-warning", "bg-success"][
                              index % 4
                            ])
                    }
                  />
                  <span className="truncate">{lane.name}</span>
                  <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                    {cards.length}
                  </span>
                </h3>
                <div className="flex max-h-[60dvh] flex-col gap-2 overflow-auto [scrollbar-width:none]">
                  {cards.map(tile)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {!sorted.length && <p className="text-muted-foreground">{gt`No matching entries`}</p>}
          {sorted.map(tile)}
        </div>
      )}
    </>
  );
}
