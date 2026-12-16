import { describe, it, expect } from "vite-plus/test";
import { validPage, allowed, dates, eventRow } from "../../../vite/github";
import { normalizeNavigation } from "../../hooks/useHiddenNavigationEntries";
import { activity } from "./data";
describe("GitHub workspace", () => {
  it("passes GitHub history cursors with offsets through as GraphQL values", () => {
    expect(validPage("feature/one", "a".repeat(40) + " 49")).toBe(true);
    expect(validPage("feature/one", "")).toBe(true);
    expect(validPage("feature one", "")).toBe(false);
    expect(validPage("main", "bad\ninput")).toBe(false);
  });
  it("uses repository-scoped destinations for timeline entries", () => {
    const base = { id: "123", repo: { name: "a/b" }, created_at: "2026-01-21T10:01:00Z" };
    expect(
      eventRow({
        ...base,
        type: "PullRequestEvent",
        payload: { number: 4, pull_request: { merged: true } },
      }),
    ).toMatchObject({ action: "merged", url: "https://github.com/a/b/pull/4" });
    expect(
      eventRow({ ...base, type: "PushEvent", payload: { ref: "refs/heads/main", head: "abcd" } }),
    ).toMatchObject({ title: "main", url: "https://github.com/a/b/commit/abcd" });
  });
  it("keeps other sidebar choices when upgrading the two old entries", () => {
    expect(normalizeNavigation(["pullRequests", "issues", "usage"])).toEqual(["github", "usage"]);
    expect(normalizeNavigation(["issues", "whiteboards"])).toEqual(["whiteboards"]);
    expect(normalizeNavigation(["github", "pullRequests"])).toEqual(["github"]);
  });
  it("accepts only valid days and complete years", () => {
    expect(dates("rolling")).toEqual({});
    expect(dates("2024-02-29")).toEqual({
      from: "2024-02-29T00:00:00Z",
      to: "2024-02-29T23:59:59Z",
    });
    expect(dates("2025")).toEqual({ from: "2025-01-01T00:00:00Z", to: "2025-12-31T23:59:59Z" });
    for (const d of ["2025-02-29", "2025-04-31", "2025-01", "2100", "../", ""])
      expect(dates(d)).toBeNull();
  });
  it("requires a trusted local connection and owner for the shared host", () => {
    const host = "frontend.example.invalid:5733";
    expect(allowed(host, "127.0.0.1", "t3code://app", "me", "me")).toBe(true);
    expect(allowed(host, "127.0.0.1", undefined, "other", "me")).toBe(false);
    expect(allowed(host, "127.0.0.1", undefined, undefined, "")).toBe(false);
    expect(allowed(host, "127.0.0.1", "https://example.com", "me", "me")).toBe(false);
    expect(allowed(host, "10.0.0.2", undefined, "me", "me")).toBe(false);
    expect(allowed("localhost:1234", "::1", "http://localhost:1234", undefined, "")).toBe(true);
  });
  it("combines counts for the same repository without grouping names across owners", () => {
    const entry = (nameWithOwner: string, totalCount: number) => ({
      repository: { nameWithOwner },
      contributions: { totalCount },
    });
    expect(
      activity({
        restrictedContributionsCount: 0,
        repositoryContributions: { nodes: [] },
        commitContributionsByRepository: [entry("x/a", 3), entry("y/a", 5)],
        pullRequestContributionsByRepository: [entry("x/a", 1)],
        issueContributionsByRepository: [],
        pullRequestReviewContributionsByRepository: [entry("x/a", 2)],
        totalCommitContributions: 8,
        totalIssueContributions: 0,
        totalPullRequestContributions: 1,
        totalPullRequestReviewContributions: 2,
        contributionCalendar: { totalContributions: 11, weeks: [] },
      }),
    ).toEqual([
      ["x/a", 6],
      ["y/a", 5],
    ]);
  });
});
