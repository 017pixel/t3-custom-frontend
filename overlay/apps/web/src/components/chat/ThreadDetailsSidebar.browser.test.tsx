import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { act, render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import { ThreadDetailsSidebar } from "./ThreadDetailsSidebar";

const threadRef: ScopedThreadRef = {
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
};

it("reopens the drawer after closing it", async () => {
  useRightPanelStore.setState({ threadPanelVisibilityByThreadKey: {} });
  await using _screen = await render(
    <ThreadDetailsSidebar threadRef={threadRef} presentation="popover">
      Details for thread
    </ThreadDetailsSidebar>,
  );
  const open = () =>
    act(() => useRightPanelStore.getState().setThreadPanelOpen(threadRef, "popover", true));
  await open();
  await expect.element(page.getByText("Details for thread")).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.element(page.getByText("Details for thread")).not.toBeInTheDocument();
  await open();
  await expect.element(page.getByText("Details for thread")).toBeVisible();
});
