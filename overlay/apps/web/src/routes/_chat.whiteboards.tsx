import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { useProjects } from "../state/entities";
import { usePrimaryEnvironmentId } from "../state/environments";
import { useRemoteCapableEditors } from "../remoteOpen";
import { useOpenInPreferredEditor } from "../editorPreferences";
import { SidebarInset } from "../components/ui/sidebar";
import { workspaceAreaProps } from "../lib/workspaceFocus";
const Whiteboards = lazy(() => import("../components/whiteboards/Whiteboards"));
export const Route = createFileRoute("/_chat/whiteboards")({
  validateSearch: (search: Record<string, unknown>): { board?: string } =>
    typeof search.board === "string" && /^[a-f0-9-]{36}$/.test(search.board)
      ? { board: search.board }
      : {},
  component: Page,
});
function Page() {
  const { board } = Route.useSearch();
  const projects = useProjects();
  const primary = usePrimaryEnvironmentId();
  const open = useOpenInPreferredEditor(primary, useRemoteCapableEditors());
  const navigate = Route.useNavigate();
  return (
    <SidebarInset
      {...workspaceAreaProps("whiteboards", 1)}
      className="h-dvh min-h-0 overflow-hidden"
    >
      <Suspense fallback={null}>
        <Whiteboards
          key={board ?? "list"}
          id={board}
          projects={Array.from(new Map(projects.map((p) => [p.workspaceRoot, p.title])))}
          go={(id) => void navigate({ search: id ? { board: id } : {} })}
          openFile={async (path) => (await open(path))._tag === "Success"}
        />
      </Suspense>
    </SidebarInset>
  );
}
