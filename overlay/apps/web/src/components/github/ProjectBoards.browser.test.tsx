import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import { render } from "../../../test/render";
import { ProjectView } from "./ProjectView";
import { ProjectDialog } from "./ProjectDialog";
import type { Board } from "./projectsModel";
const board: Board = {
  info: {
    id: "local-demo",
    number: 0,
    title: "Workspace",
    owner: { login: "T3", id: "local" },
    url: "",
    shortDescription: null,
    closed: false,
    public: false,
    updatedAt: "",
    viewerCanUpdate: true,
    viewerCanClose: true,
    viewerCanReopen: true,
    items: { totalCount: 1 },
    repositories: { nodes: [] },
  },
  readme: null,
  views: [],
  fields: [
    {
      id: "status",
      name: "Status",
      dataType: "SINGLE_SELECT",
      options: [
        { id: "todo", name: "todo" },
        { id: "active", name: "active" },
      ],
    },
  ],
  items: [
    {
      id: "a",
      updatedAt: "now",
      isArchived: false,
      type: "DRAFT_ISSUE",
      values: { status: "todo" },
      content: { id: "a", title: "Test item", assignees: { nodes: [] } },
    },
  ],
};
describe("GitHub project board", () => {
  it("moves items without a mouse and supports table mode", async () => {
    const save = vi.fn();
    await using screen = await render(
      <ProjectView board={board} disabled={false} editable save={save} show={vi.fn()} />,
    );
    await expect.element(screen.getByText("Test item")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Status", exact: true }));
    await userEvent.click(page.getByRole("menuitem", { name: "In progress" }));
    expect(save).toHaveBeenCalledWith({
      kind: "value",
      itemId: "a",
      fieldId: "status",
      value: "active",
    });
    await userEvent.click(screen.getByRole("button", { name: "Table", exact: true }));
    await expect
      .element(screen.getByRole("button", { name: "Table", exact: true }))
      .toHaveAttribute("aria-pressed", "true");
  });
  it("keeps destructive actions out of read-only boards", async () => {
    await using screen = await render(
      <ProjectView board={board} disabled={false} editable={false} save={vi.fn()} show={vi.fn()} />,
    );
    await expect.element(screen.getByText("Test item")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Project actions" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Item actions" }))
      .not.toBeInTheDocument();
  });
  it("requires the project title for permanent deletion", async () => {
    await page.viewport(390, 640);
    const save = vi.fn();
    await using screen = await render(
      <ProjectDialog
        board={board}
        source={undefined}
        busy={false}
        initial={{ kind: "delete", title: "" }}
        error=""
        close={vi.fn()}
        save={save}
      />,
    );
    expect(screen.container).toBeDefined();
    const button = page.getByRole("button", { name: "Delete project" });
    await expect.element(button).toBeDisabled();
    await userEvent.fill(page.getByRole("textbox", { name: "Title" }), "Workspace");
    await userEvent.click(button);
    expect(save).toHaveBeenCalledWith({ kind: "delete", title: "Workspace" });
  });
});
