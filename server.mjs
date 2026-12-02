import http from "node:http";
import fs from "node:fs";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { once } from "node:events";

const root = fileURLToPath(new URL(".", import.meta.url));
const files = new Map([
  ["/", "site/index.html"],
  ["/sw.js", "site/sw.js"],
  ["/boot.js", "site/boot.js"],
  ["/wordpress.js", "site/wordpress.js"],
  ["/assets/wp-rust.txt", "plugin/wp-rust.php"],
  ["/assets/wordpress.zip", "assets/wordpress.zip"],
  ["/assets/sqlite.zip", "assets/sqlite.zip"],
  ["/assets/php_8_3.js", "assets/php_8_3.js"],
  ["/assets/8_3_36/php_8_3.wasm", "assets/8_3_36/php_8_3.wasm"],
]);
const types = {
  js: "application/javascript",
  css: "text/css",
  html: "text/html",
  wasm: "application/wasm",
  txt: "text/plain",
};
export async function serve(port = 0) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let file = files.get(url.pathname);
    const plugin = url.pathname.match(
      /^\/site\/(?:[a-f0-9-]+\/)?wp-content\/plugins\/wp-rust\/(admin\.(?:js|css)|runtime\/(?:(?:rustc_opt|llvm_opt)\.wasm|(?:x86_64-unknown-linux-musl|aarch64-apple-darwin|wasm32-wasip1)\.tar|libSystem\.tbd|(?:rustc|background|thread|build-worker)\.js))$/
    );
    if (plugin) file = "plugin/" + plugin[1];
    if (!file || req.method !== "GET") {
      res.writeHead(404).end();
      return;
    }
    try {
      const path = join(root, file);
      const info = await stat(path);
      res.writeHead(200, {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
        "Content-Type":
          types[url.pathname.split(".").pop()] ||
          (file.endsWith(".html") ? "text/html" : "application/octet-stream"),
        "Content-Length": info.size,
      });
      fs.createReadStream(path)
        .on("error", () => res.destroy())
        .pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return { server, url: "http://127.0.0.1:" + server.address().port + "/" };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve(Number(process.argv[2] || 62467));
  console.log("Open " + url + " in Chromium. Press Ctrl-C to stop.");
}
