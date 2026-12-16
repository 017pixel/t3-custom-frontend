import { expect, it } from "vite-plus/test";
import { reconcile } from "./preferenceProtocol";

it("keeps local credentials and session state out of the transport", () => {
  expect(
    reconcile(
      {
        "t3code:client-settings:v1": "raw",
        "t3code:right-panel-state:v2": "tabs",
        "t3code:terminal-state:v1": "term",
        "t3code:theme": "dark",
      },
      {},
      undefined,
    ).push,
  ).toEqual({ "t3code:theme": "dark" });
});
it("pulls shared preferences on first join and merges independent offline changes", () => {
  const base = { "client:glassOpacity": "60", "client:threadDetailsItems": "{}" };
  const a = { ...base, "client:glassOpacity": "70" };
  const b = { ...base, "client:threadDetailsItems": '{"context":true}' };
  expect(reconcile(a, b, undefined).push).toEqual({});
  expect(reconcile(a, b, base)).toEqual({
    push: { "client:glassOpacity": "70" },
    pull: { "client:threadDetailsItems": '{"context":true}' },
  });
});
it("does not resurrect a deleted gallery upload on a stale client", () => {
  const key = "user-7a304552-4c12-4ca6-985a-f91f5321340c";
  expect(reconcile({ [key]: key }, { [key]: null }, { [key]: key })).toEqual({
    push: {},
    pull: { [key]: null },
  });
});
it("keeps the active wallpaper and its binary mask together when joining", () => {
  const key = "t3code:ascii-wallpaper:v2";
  expect(
    reconcile({ [key]: '{"artwork":"a"}', mask: "a" }, { [key]: '{"artwork":null}' }, undefined),
  ).toEqual({ push: {}, pull: { [key]: '{"artwork":null}', mask: null } });
});
it("does not replace the first accepted write on a conflicting client", () => {
  const key = "client:language";
  expect(reconcile({ [key]: '"es"' }, { [key]: '"de"' }, { [key]: '"en"' })).toEqual({
    push: {},
    pull: { [key]: '"de"' },
  });
});
it("imports additional custom designs without replacing same-named server copies", () => {
  const key = "t3code:themes:v1";
  const first = JSON.stringify([{ id: "blue" }]),
    second = JSON.stringify([{ id: "red" }]);
  const merged = JSON.stringify([{ id: "red" }, { id: "blue" }]);
  expect(reconcile({ [key]: first }, { [key]: second }, undefined)).toEqual({
    push: { [key]: merged },
    pull: { [key]: merged },
  });
});
