import { build } from "esbuild";
import { readFile } from "node:fs/promises";

// The pinned WASI shim sleeps after updating its descriptor map. The map is
// already updated synchronously; the atomic acknowledgment below it orders the caller.
const removeRegistrationDelay = {
  name: "remove-wasi-registration-delay",
  setup(builder) {
    builder.onLoad(
      { filter: /browser-wasi-shim-threads\.es\.js$/ },
      async ({ path }) => {
        const source = await readFile(path, "utf8");
        const registration = "this.fds_map[fd].push(wasi_farm_ref_id);}";
        const delay = "await new Promise(resolve=>setTimeout(resolve,1e3));";
        if (source.split(registration + delay).length !== 2)
          throw new Error(
            "WASI descriptor registration changed. Recheck the upstream fix."
          );
        // Renaming two paths under the same preopened directory still needs
        // a real rename. The underlying lock already handles equal dirfds.
        const rename =
          "path_rename(old_fd,old_path_ptr,old_path_len,new_fd,new_path_ptr,new_path_len){";
        const skip = "if(old_fd===new_fd){return ERRNO_SUCCESS}";
        if (source.split(rename + skip).length !== 2)
          throw Error("Recheck WASI rename implementation.");
        return {
          contents: source
            .replace(registration + delay, registration)
            .replace(rename + skip, rename),
          loader: "js",
        };
      }
    );
  },
};
await build({
  plugins: [removeRegistrationDelay],
  entryPoints: [
    "src/background.js",
    "src/thread.js",
    "src/rustc.js",
    "src/build-worker.js",
  ],
  outdir: "plugin/runtime",
  bundle: true,
  format: "iife",
  platform: "browser",
  legalComments: "eof",
});
await build({
  entryPoints: ["src/wordpress.js"],
  outfile: "site/wordpress.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  external: [
    "/assets/*",
    "node:*",
    "fs",
    "path",
    "util",
    "crypto",
    "worker_threads",
    "url",
    "assert",
    "ws",
    "child_process",
    "module",
    "stream",
    "zlib",
    "http",
    "https",
    "net",
    "tls",
  ],
  minify: true,
});

await build({
  entryPoints: ["src/ide.jsx"],
  outfile: "plugin/admin.js",
  bundle: true,
  format: "iife",
  jsxFactory: "wp.element.createElement",
  jsxFragment: "wp.element.Fragment",
  minify: true,
  legalComments: "eof",
});
