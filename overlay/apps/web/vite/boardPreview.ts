// @effect-diagnostics nodeBuiltinImport:off -- Native Node APIs in the Vite middleware and CLI.
import * as NodeDnsPromises from "node:dns/promises";
import * as NodeHttps from "node:https";
import ipaddr from "ipaddr.js";
import { Parser } from "htmlparser2";
import { webUrl } from "../src/components/whiteboards/model.ts";

// Pin the public address for the request. Never follow redirects or fetch remote images.
export async function previewTitle(value: string) {
  const url = webUrl(value);
  if (!url || url.protocol !== "https:" || url.port || url.hostname.startsWith("[")) return "";
  const result = await NodeDnsPromises.lookup(url.hostname, { family: 4 });
  if (ipaddr.parse(result.address).range() !== "unicast") return "";
  return new Promise<string>((resolve) => {
    let title = "",
      og = "",
      inside = false;
    const parser = new Parser({
      onopentag(name, attrs) {
        if (name === "title") inside = true;
        if (name === "meta" && attrs.property === "og:title") og = attrs.content ?? "";
      },
      ontext(text) {
        if (inside) title += text;
      },
      onclosetag(name) {
        if (name === "title") inside = false;
      },
    });
    const req = NodeHttps.get(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_host, _options, cb) => cb(null, result.address, 4),
        signal: AbortSignal.timeout(3500),
      },
      (res) => {
        if (res.statusCode !== 200 || !res.headers["content-type"]?.startsWith("text/html")) {
          res.destroy();
          resolve("");
          return;
        }
        let size = 0;
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          size += chunk.length;
          parser.write(chunk);
          if (og || size > 128000 || (title && !inside)) res.destroy();
        });
        res.on("error", () => resolve(""));
        res.on("close", () => resolve((og || title).trim().replace(/\s+/g, " ").slice(0, 240)));
      },
    );
    req.on("error", () => resolve(""));
  });
}
