import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeOS from "node:os";
import * as NodeAssert from "node:assert/strict";
import * as NodeTest from "node:test";

NodeTest.test("MCP CRUD, preserve cards on rename, reject stale writes", async () => {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "boards-"));
  const client = new Client({ name: "test", version: "1" });
  const path = NodePath.join(import.meta.dirname, "whiteboard-mcp.ts");
  const remote = process.env.BOARD_TEST_WORKER === "1";
  const args = remote
    ? [
        "-T",
        "-o",
        "BatchMode=yes",
        "worker",
        "ssh",
        "-T",
        "-o",
        "BatchMode=yes",
        "primary",
        "env",
        "T3_WHITEBOARD_DIR=" + root,
        process.execPath,
        path,
      ]
    : [path];
  try {
    await client.connect(
      new StdioClientTransport({
        command: remote ? "/usr/bin/ssh" : process.execPath,
        args,
        env: { T3_WHITEBOARD_DIR: root, HOME: process.env.HOME, PATH: process.env.PATH },
      }),
    );
    const call = async (name, args) => {
      const response = await client.callTool({ name: "whiteboard_" + name, arguments: args });
      NodeAssert.ok(!response.isError, response.content[0].text);
      return JSON.parse(response.content[0].text);
    };
    NodeAssert.equal((await client.listTools()).tools.length, 6);
    const { id, revision } = await call("create", {
      title: "Entwurf",
      project: "/test",
      nodes: [{ id: "a", position: { x: -90, y: 10 }, data: { kind: "note", text: "Konzept" } }],
    });
    NodeAssert.equal((await call("search", { query: "konzept" }))[0].id, id);
    const board = await call("update", { id, revision, title: "Plan" });
    NodeAssert.equal(board.project, "/test");
    NodeAssert.equal(board.nodes[0].data.text, "Konzept");
    await NodeAssert.rejects(call("update", { id, revision, title: "Veraltet" }));
    await NodeAssert.rejects(call("delete", { id, revision }));
    NodeAssert.equal((await call("read", { id })).title, "Plan");
    await call("delete", { id, revision: board.revision });
    NodeAssert.deepEqual(await call("search", {}), []);
  } finally {
    await client.close();
    NodeFS.rmSync(root, { recursive: true, force: true });
  }
});
