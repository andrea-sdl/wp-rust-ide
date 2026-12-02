import { folderRequest } from "./playground-folders.js";
import { loadPHPRuntime } from "@php-wasm/universal";
import { bootWordPressAndRequestHandler } from "@wp-playground/wordpress";

async function file(name) {
  const response = await fetch("/assets/" + name);
  if (!response.ok) throw new Error("Could not load " + name);
  return new File([await response.blob()], name);
}
async function boot() {
  const phpModule = await import("/assets/php_8_3.js");
  const handler = await bootWordPressAndRequestHandler({
    phpVersion: "8.3",
    siteUrl: location.origin + new URL(location.href).searchParams.get("scope"),
    maxPhpInstances: 1,
    createPhpRuntime: () =>
      loadPHPRuntime(phpModule, {
        websocket: {
          decorator() {
            throw new Error("Offline Playground");
          },
        },
      }),
    constants: {
      WP_RUST_PROJECTS_DIR: "/rust-projects",
      PLAYGROUND_AUTO_LOGIN_AS_USER: "admin",
      WP_HTTP_BLOCK_EXTERNAL: true,
      DISABLE_WP_CRON: true,
    },
    wordPressZip: file("wordpress.zip"),
    sqliteIntegrationPluginZip: file("sqlite.zip"),
    onProgress: (status) => {
      console.log(status);
      postMessage({ status });
    },
  });
  const php = await handler.getPrimaryPhp();
  const plugin = "/wordpress/wp-content/plugins/wp-rust";
  php.mkdir(plugin);
  php.writeFile(
    plugin + "/wp-rust.php",
    await (await fetch("/assets/wp-rust.txt")).text()
  );
  const activation = await php.run({
    code: `<?php require '/wordpress/wp-load.php'; update_option('show_avatars', 0); require_once ABSPATH . 'wp-admin/includes/plugin.php'; $result=activate_plugin('wp-rust/wp-rust.php'); if(is_wp_error($result)) throw new Exception($result->get_error_message());`,
  });
  if (activation.exitCode)
    throw new Error(activation.errors || "Plugin activation failed");
  self.onmessage = async ({ data, ports: [reply] }) => {
    try {
      const url = new URL(data.url, location.origin);
      const route = url.searchParams.get("rest_route") || url.pathname;
      const response = route.endsWith("/wp-rust/v1/folders")
        ? await folderRequest(php, handler, data)
        : await handler.request(data);
      reply.postMessage({
        bytes: response.bytes,
        headers: response.headers,
        status: response.httpStatusCode,
      });
    } catch (error) {
      reply.postMessage({ error: error.message });
    }
  };
  postMessage({ ready: true });
}
boot().catch((error) => postMessage({ error: error.stack || error.message }));
