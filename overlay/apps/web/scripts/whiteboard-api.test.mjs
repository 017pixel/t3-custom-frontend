import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeHttp from "node:http";
import * as NodeTest from "node:test";
import { boardHandler } from "../vite/whiteboards.ts";
import { openBoards } from "../vite/boardStore.ts";
import { previewTitle } from "../vite/boardPreview.ts";

NodeTest.test("whiteboards over HTTP, streaming and independent store connections", async () => {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "board-api-"));
  process.env.T3_WHITEBOARD_DIR = root;
  const handler = boardHandler();
  const server = NodeHttp.createServer((req, res) =>
    handler(req, res, () => res.writeHead(404).end()),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/whiteboard-data/";
  const api = (path = "", method = "GET", body = null, headers = {}) =>
    fetch(url + path, {
      method,
      headers: { "X-Whiteboard": "1", ...headers },
      body: body === null || Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
  const other = openBoards(root);
  try {
    NodeAssert.equal((await fetch(url)).status, 403);
    NodeAssert.equal(
      (
        await api("", "GET", null, {
          "Sec-Fetch-Site": "cross-site",
          Origin: "https://example.org",
        })
      ).status,
      403,
    );
    const cors = await api("", "OPTIONS", null, { Origin: "t3code://app" });
    NodeAssert.equal(cors.headers.get("access-control-allow-origin"), "t3code://app");
    const board = await (await api("", "POST", { title: "Ideen" })).json();
    NodeAssert.equal(board.revision, 1);
    NodeAssert.equal(other.read(board.id).title, "Ideen");
    NodeAssert.equal((await api(board.id, "GET", null, { "if-none-match": "1" })).status, 304);
    NodeAssert.equal((await api(board.id, "PUT", board)).status, 400);
    const put = (data) => api(board.id, "PUT", data, { "if-match": "1" });
    NodeAssert.equal(
      (await put({ ...board, edges: [{ id: "edge", source: "a", target: "b" }] })).status,
      400,
    );
    NodeAssert.equal(
      (await api("assets", "POST", Buffer.from("x"), { "content-type": "text/html" })).status,
      415,
    );
    const { asset } = await (
      await api("assets", "POST", Buffer.from("123456"), { "content-type": "video/mp4" })
    ).json();
    const range = await api("assets/" + asset, "GET", null, { Range: "bytes=1-3" });
    NodeAssert.equal(range.status, 206);
    NodeAssert.equal(await range.text(), "234");
    const node = {
      id: "a",
      position: { x: -2, y: 4 },
      data: { kind: "video", asset, text: "Clip" },
    };
    NodeAssert.equal((await put({ ...board, nodes: [node] })).status, 200);
    NodeAssert.equal((await put(board)).status, 409);
    NodeAssert.equal((await (await api("?q=clip")).json())[0].id, board.id);
    NodeAssert.equal(other.read(board.id).nodes[0].data.asset, asset);
    other.remove(board.id, 2);
    NodeAssert.equal((await api(board.id)).status, 404);
    for (const link of [
      "http://localhost",
      "https://127.0.0.1",
      "https://[::1]",
      "https://192.168.10.1",
      "https://100.64.0.1",
    ])
      NodeAssert.equal(await previewTitle(link), "");
  } finally {
    server.close();
    other.close();
    NodeFS.rmSync(root, { recursive: true, force: true });
    delete process.env.T3_WHITEBOARD_DIR;
  }
});
