import { useState } from "react";
import { useGT, useLocale } from "gt-react";
import { ChevronDown } from "lucide-react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Menu, MenuTrigger, MenuPopup, MenuItem } from "../ui/menu";
import { dateText, useData } from "./data";
import { Status } from "./Status";
import { ItemLink } from "./Project";
type Entry = {
  id: string;
  type: string;
  repo: string;
  date: string;
  action: string;
  title: string;
  url: string;
};
export function Events({ refresh }: { refresh: number }) {
  const gt = useGT(),
    locale = useLocale();
  const [page, setPage] = useState(1);
  const [query, search] = useState("");
  const [type, filter] = useState("");
  const result = useData<Entry[]>("events?page=" + page, refresh);
  const types: Record<string, string> = {
    PushEvent: gt`Push`,
    PullRequestEvent: gt`Pull request`,
    IssuesEvent: gt`Issue`,
    IssueCommentEvent: gt`Comment`,
    CreateEvent: gt`Created`,
    DeleteEvent: gt`Deleted`,
    ReleaseEvent: gt`Release`,
    PullRequestReviewEvent: gt`Review`,
    WatchEvent: gt`Starred`,
    ForkEvent: gt`Fork`,
  };
  const label = (key: string) => types[key] ?? key.replace(/Event$/, "");
  const actions: Record<string, string> = {
    opened: gt`Opened`,
    closed: gt`Closed`,
    merged: gt`Merged`,
    created: gt`Created`,
    published: gt`Published`,
    reopened: gt`Reopened`,
    started: "",
  };
  const rows = result.data?.filter(
    (e) =>
      (!type || e.type === type) &&
      [e.repo, e.action, e.title, label(e.type)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const groups = new Map<string, Entry[]>();
  for (const entry of rows ?? []) {
    const key = entry.date.slice(0, 10);
    const items = groups.get(key);
    if (items) items.push(entry);
    else groups.set(key, [entry]);
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-36 flex-1"
          placeholder={gt`Filter recent entries`}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Menu>
          <MenuTrigger render={<Button size="sm" variant="outline" />}>
            {type ? label(type) : gt`All activity`}
            <ChevronDown />
          </MenuTrigger>
          <MenuPopup>
            {["", ...new Set(result.data?.map((e) => e.type))].map((key) => (
              <MenuItem key={key} onClick={() => filter(key)}>
                {key ? label(key) : gt`All activity`}
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
      </div>
      <Status resource={result} />
      {rows?.length === 0 && <p className="text-muted-foreground">{gt`No matching entries`}</p>}
      {Array.from(groups, ([date, items]) => (
        <section key={date}>
          <h2 className="border-b border-border px-2 pb-2 font-medium">{dateText(date, locale)}</h2>
          {items.map((e) => (
            <ItemLink
              key={e.id}
              title={e.title}
              repo={e.repo}
              url={e.url}
              meta={[e.repo, label(e.type), actions[e.action] ?? e.action]
                .filter(Boolean)
                .join(" · ")}
              badge={
                <span className="text-xs tabular-nums text-muted-foreground">
                  {new Date(e.date).toLocaleTimeString(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "UTC",
                  }) + " UTC"}
                </span>
              }
            />
          ))}
        </section>
      ))}
      <div className="flex items-center justify-center gap-3">
        <Button
          size="sm"
          variant="outline"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >{gt`Previous`}</Button>
        {page}
        <Button
          size="sm"
          variant="outline"
          disabled={page >= 3 || result.data?.length !== 100}
          onClick={() => setPage(page + 1)}
        >{gt`Next`}</Button>
      </div>
    </>
  );
}
