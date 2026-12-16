import { describe, expect, it } from "vite-plus/test";
import { accepts, startupFiles } from "../vite/desktopFrontend";

describe("desktop startup assets", () => {
  it("only warms hashed static dependencies and skips unrelated dynamic chunks", () => {
    const files = startupFiles({
      "src/main.tsx": {
        file: "assets/main-12345678.js",
        imports: ["common", "unsafe", "plain"],
        css: ["assets/main-A_3-yz87.css"],
        dynamicImports: ["settings"],
      },
      "src/routes/_chat.tsx?tsr-split=component": {
        file: "assets/chat-11223344.js",
        imports: ["common"],
      },
      common: { file: "assets/common-abcd5678.js", imports: ["src/main.tsx"] },
      settings: { file: "assets/settings-abcdefgh.js" },
      unsafe: { file: "assets/../file-abcdefgh.js" },
      plain: { file: "assets/app.js" },
    });
    expect(files).toEqual([
      "assets/main-12345678.js",
      "assets/main-A_3-yz87.css",
      "assets/common-abcd5678.js",
      "assets/chat-11223344.js",
    ]);
  });

  it("respects disabled encodings even if a compressed copy is available", () => {
    expect(accepts("gzip;q=0, br;q=0.000", "br")).toBe(false);
    expect(accepts("gzip; q=0, deflate", "gzip")).toBe(false);
    expect(accepts("gzip, BR; q=0.75", "br")).toBe(true);
    expect(accepts("identity", "gzip")).toBe(false);
  });
});
