import { expect, it } from "vite-plus/test";
import "~/index.css";
import { act, render } from "../../../test/render";
import { ChatCapybara } from "./ChatCapybara";
import type { CapybaraStatus } from "./capybaraLines";

function pet(status: CapybaraStatus, paused = false) {
  return (
    <ChatCapybara
      threadKey="example"
      paused={paused}
      status={status}
      completedRun={status === "finished" ? "run-1" : null}
      pendingRequest={status === "waiting" ? "request-1" : null}
      project="Example"
      provider={null}
    />
  );
}

it("reacts to a run, a request, completion, disconnect and return", async () => {
  await using screen = await render(pet("idle"));
  const actor = screen.container.querySelector<HTMLElement>("[data-capybara-actor]")!;
  for (const [status, action] of [
    ["working", "typing"],
    ["waiting", "hop"],
    ["finished", "party"],
    ["offline", "alert"],
    ["idle", "wave"],
  ] as const) {
    await screen.rerender(pet(status));
    expect(actor.dataset.action).toBe(action);
  }
  await screen.rerender(pet("working", true));
  expect(actor.dataset.action).toBe("idle");
});
it("plays a heart on a double tap and supports keyboard tricks", async () => {
  await using screen = await render(pet("idle"));
  const button = screen.container.querySelector("button")!;
  await act(() => {
    button.click();
    button.click();
  });
  expect(button.parentElement?.dataset.action).toBe("heart");
  expect(screen.container.querySelector("[role=status]")).not.toBeNull();
  for (const [key, action] of [
    ["ArrowUp", "hop"],
    ["ArrowDown", "orange"],
  ] as const) {
    await act(() => {
      button.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });
    expect(button.parentElement?.dataset.action).toBe(action);
  }
});
