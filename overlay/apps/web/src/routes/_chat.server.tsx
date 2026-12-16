import { createFileRoute } from "@tanstack/react-router";

import { ServerDashboardPage } from "../components/server/ServerDashboardPage";

export const Route = createFileRoute("/_chat/server")({
  validateSearch: (search: Record<string, unknown>): { host?: string } =>
    typeof search.host === "string" && search.host.trim() ? { host: search.host.trim() } : {},
  component: ServerRoute,
});

function ServerRoute() {
  const { host } = Route.useSearch();
  return <ServerDashboardPage key={host} host={host} />;
}
