import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { Kanban, History, LayoutDashboard, BookMarked, CircleDot, Inbox } from "lucide-react";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { readIssueListPreferences } from "../issue/issueListPreferences";
export type View = "boards" | "events" | "overview" | "projects" | "inbox";
export function GitHubNav({ current }: { current: View | "pulls" | "issues" }) {
  const gt = useGT();
  const tabs = [
    ["overview", gt`Overview`, LayoutDashboard],
    ["projects", gt`Repositories`, BookMarked],
    ["boards", gt`Projects`, Kanban],
    ["pulls", gt`Pull requests`, PullRequestGlyph.pullRequest],
    ["issues", gt`Issues`, CircleDot],
    ["events", gt`History`, History],
    ["inbox", gt`Inbox`, Inbox],
  ] as const;
  return (
    <nav
      aria-label={gt`GitHub`}
      className="@container/github flex shrink-0 border-b border-border px-2"
    >
      <div className="mx-auto flex w-full max-w-6xl gap-1 px-1 sm:px-4">
        {tabs.map(([key, label, Icon]) => {
          const props = {
            className:
              "relative flex h-10 min-w-0 flex-1 items-center justify-center gap-2 text-sm transition-colors @3xl/github:flex-none @3xl/github:px-2 " +
              (current === key
                ? "font-medium text-foreground after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-foreground"
                : "text-muted-foreground hover:text-foreground"),
            "aria-label": label,
            "aria-current": current === key ? ("page" as const) : (false as const),
            children: (
              <>
                <Icon size={16} />
                <span className="hidden @3xl/github:inline">{label}</span>
              </>
            ),
          };
          if (key === "pulls")
            return (
              <Link
                key={key}
                {...props}
                to="/pull-requests"
                search={readPullRequestListPreferences()}
              />
            );
          if (key === "issues")
            return <Link key={key} {...props} to="/issues" search={readIssueListPreferences()} />;
          return <Link key={key} {...props} to="/github" search={{ ghView: key }} />;
        })}
      </div>
    </nav>
  );
}
