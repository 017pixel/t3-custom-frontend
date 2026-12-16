import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { SidebarInset } from "../components/ui/sidebar";
import { workspaceAreaProps } from "../lib/workspaceFocus";
import type { View } from "../components/github/GitHubNav";
const GitHub = lazy(() => import("../components/github/GitHub"));
export const Route = createFileRoute("/_chat/github")({
  validateSearch: (
    raw: Record<string, unknown>,
  ): { ghView?: View; ghBoard?: string | undefined; ghRepo?: string | undefined } => ({
    ghView:
      raw.ghView === "boards" ||
      raw.ghView === "events" ||
      raw.ghView === "projects" ||
      raw.ghView === "inbox"
        ? raw.ghView
        : "overview",
    ghBoard:
      raw.ghView === "boards" &&
      typeof raw.ghBoard === "string" &&
      /^[a-zA-Z0-9_:.=/-]{1,220}$/.test(raw.ghBoard)
        ? raw.ghBoard
        : undefined,
    ghRepo:
      raw.ghView === "projects" &&
      typeof raw.ghRepo === "string" &&
      /^[\w.-]+\/[\w.-]+$/.test(raw.ghRepo)
        ? raw.ghRepo
        : undefined,
  }),
  component: Page,
});
function Page() {
  const { ghView, ghRepo, ghBoard } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SidebarInset {...workspaceAreaProps("github", 1)} className="h-dvh min-h-0 overflow-hidden">
      <Suspense fallback={null}>
        <GitHub
          view={ghView ?? "overview"}
          boardId={ghBoard}
          repo={ghRepo}
          open={(ghRepo) => void navigate({ search: { ghView: "projects", ghRepo } })}
        />
      </Suspense>
    </SidebarInset>
  );
}
