// @effect-diagnostics nodeBuiltinImport:off -- Isolated on-disk database regression tests.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeOS from "node:os";
import { describe, expect, it } from "vite-plus/test";
import { command, scopes, fieldValue, flattenItem, ticketCard } from "../../../vite/githubProjects";
import { projectStore } from "../../../vite/projectStore";
import { groupChoices, matchesCard } from "./projectsModel";
describe("GitHub Projects", () => {
  it("distinguishes scope names and rejects arbitrary mutations and non-GitHub links", () => {
    expect(scopes("X-Oauth-Scopes: repo, read:project\r\n")).toBe("read");
    expect(scopes("X-Oauth-Scopes: repo, project\r\n")).toBe("write");
    expect(scopes("X-Oauth-Scopes: repo, read:org")).toBe("none");
    expect(command.safeParse({ action: { kind: "graphql", query: "{}" } }).success).toBe(false);
    expect(
      command.safeParse({ action: { kind: "add", url: "https://other.invalid/a/b/issues/1" } })
        .success,
    ).toBe(false);
    expect(
      command.safeParse({ action: { kind: "add", url: "https://github.com/a/b/issues/1" } })
        .success,
    ).toBe(true);
  });
  it("keeps a zero, multiple choices and an iteration in separate fields", () => {
    const card = flattenItem({
      id: "a",
      isArchived: false,
      updatedAt: "",
      content: null,
      type: "ISSUE",
      fieldValues: {
        nodes: [
          { field: { id: "n" }, number: 0 },
          { field: { id: "week" }, iterationId: "abc" },
          { field: { id: "m" }, options: [{ id: "blue" }, { id: "green" }] },
        ],
      },
    });
    expect(card.values).toEqual({ n: "0", week: "abc", m: "blue,green" });
    const field = {
      id: "m",
      dataType: "MULTI_SELECT",
      name: "Team",
      options: [
        { id: "blue", name: "a" },
        { id: "green", name: "b" },
      ],
    };
    expect(fieldValue(field, "blue,green")).toEqual({ multiSelectOptionIds: ["blue", "green"] });
    expect(() => fieldValue(field, "other")).toThrow();
    expect(() => fieldValue({ ...field, dataType: "DATE" }, "2025-02-29")).toThrow();
  });
  it("derives repository lanes without changing issue state", () => {
    const ticket = {
      id: "x",
      title: "A ticket",
      state: "OPEN",
      number: 3,
      updatedAt: "now",
      repository: { nameWithOwner: "a/b" },
      assignees: { nodes: [{ login: "u" }] },
    };
    const card = ticketCard(ticket, false);
    expect(matchesCard(card, "#3", "a/b", "u")).toBe(true);
    expect(matchesCard(card, "", "a/c", "u")).toBe(false);
    expect(card.values.status).toBe("active");
    expect(ticketCard({ ...ticket, state: "CLOSED" }, false).values.status).toBe("done");
    expect(ticketCard({ ...ticket, reviewDecision: "APPROVED" }, true).values.status).toBe(
      "approved",
    );
    expect(groupChoices(undefined, [card]).get("")).toEqual([card]);
  });
  it("persists local boards, rejects stale moves and requires the exact project title to delete", async () => {
    const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "projects-test-"));
    const store = projectStore(root);
    try {
      const project = (await store.apply({ kind: "create", ownerId: "local", title: "Demo" }))!;
      await store.apply(
        { kind: "draft", title: "Alpha", body: "My text" },
        project,
        store.get(project).info.updatedAt,
      );
      const item = store.get(project).items[0]!;
      const move = { kind: "value", itemId: item.id, fieldId: "status", value: "review" } as const;
      await store.apply(move, project, item.updatedAt);
      await expect(store.apply(move, project, item.updatedAt)).rejects.toThrow("revision");
      const second = projectStore(root);
      try {
        expect(second.get(project).items[0]?.values.status).toBe("review");
      } finally {
        second.close();
      }
      const next = store.get(project);
      await store.apply({ kind: "archive", itemId: item.id }, project, next.items[0]?.updatedAt);
      expect(store.list()[0]?.items.totalCount).toBe(0);
      const revision = store.get(project).info.updatedAt;
      await expect(
        store.apply({ kind: "delete", title: "wrong" }, project, revision),
      ).rejects.toThrow();
      await store.apply({ kind: "delete", title: "Demo" }, project, revision);
      expect(store.list()).toEqual([]);
    } finally {
      store.close();
      NodeFS.rmSync(root, { recursive: true, force: true });
    }
  });
});
