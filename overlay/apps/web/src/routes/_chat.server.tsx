import { createFileRoute } from "@tanstack/react-router";

import { preloadServerDashboard } from "../components/server/useServerDashboard";
import { ServerDashboardPage } from "../components/server/ServerDashboardPage";

export const Route = createFileRoute("/_chat/server")({
  validateSearch: (search: Record<string, unknown>): { host?: string } =>
    typeof search.host === "string" && search.host.trim() ? { host: search.host.trim() } : {},
  loader: preloadServerDashboard,
  component: ServerRoute,
});

function ServerRoute() {
  const { host } = Route.useSearch();
  return <ServerDashboardPage key={host} host={host} />;
}
