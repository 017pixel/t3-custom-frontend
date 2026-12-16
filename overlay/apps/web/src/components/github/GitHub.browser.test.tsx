import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import "~/index.css";
import { render } from "../../../test/render";
import { Activity } from "./Activity";
import { GitHubNav } from "./GitHubNav";
import type { Calendar } from "./data";
describe("GitHub", () => {
  it("keeps all destinations visible on the issue page", async () => {
    await using screen = await render(<GitHubNav current="issues" />);
    await expect
      .element(screen.getByRole("link", { name: "Issues" }))
      .toHaveAttribute("aria-current", "page");
    await expect
      .element(screen.getByRole("link", { name: "Pull requests" }))
      .toHaveAttribute("href", "/pull-requests?involvement=all&state=open");
    await expect
      .element(screen.getByRole("link", { name: "Overview" }))
      .toHaveAttribute("href", "/github?ghView=overview");
  });
  it("shows individual days and distinguishes restricted contributions from empty days", async () => {
    const calendar: Calendar = {
      restrictedContributionsCount: 0,
      repositoryContributions: { nodes: [] },
      contributionCalendar: {
        totalContributions: 3,
        weeks: [
          {
            contributionDays: [
              {
                date: "2025-02-02",
                weekday: 0,
                contributionCount: 1,
                contributionLevel: "FIRST_QUARTILE",
              },
              {
                date: "2025-02-03",
                weekday: 1,
                contributionCount: 2,
                contributionLevel: "SECOND_QUARTILE",
              },
            ],
          },
        ],
      },
      totalCommitContributions: 3,
      totalIssueContributions: 0,
      totalPullRequestContributions: 0,
      totalPullRequestReviewContributions: 0,
      issueContributionsByRepository: [],
      commitContributionsByRepository: [
        { repository: { nameWithOwner: "a/b" }, contributions: { totalCount: 3 } },
      ],
      pullRequestContributionsByRepository: [],
      pullRequestReviewContributionsByRepository: [],
    };
    using fetchData = vi.spyOn(window, "fetch").mockImplementation(async (path) =>
      Response.json(
        String(path).includes("2025-02-02")
          ? {
              ...calendar,
              restrictedContributionsCount: 1,
              commitContributionsByRepository: [],
              totalCommitContributions: 0,
            }
          : calendar,
      ),
    );
    await using screen = await render(<Activity profile={undefined} refresh={0} open={() => {}} />);
    await expect.element(screen.getByText("a/b")).toBeVisible();
    const day = screen.getByRole("button", { name: /2025 · 1/ });
    await userEvent.click(day);
    await expect.element(screen.getByText("Private contributions without details")).toBeVisible();
    await expect.element(day).toHaveAttribute("aria-pressed", "true");
    expect(fetchData.mock.calls.some(([path]) => String(path).endsWith("period=2025-02-02"))).toBe(
      true,
    );
    await userEvent.click(day);
    await expect.element(screen.getByText("a/b")).toBeVisible();
  });
});
