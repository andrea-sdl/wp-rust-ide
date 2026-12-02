import { WASIFarmAnimal } from "@oligami/browser_wasi_shim-threads";
self.onmessage = async ({ data }) => {
  try {
    const { farm, compiler, args, env } = data;
    const runtime = new WASIFarmAnimal(
      [farm],
      args,
      ["RUST_MIN_STACK=16777216", "TMPDIR=/tmp", ...env],
      {
        can_thread_spawn: true,
        worker_background_worker_url: new URL("background.js", location.href)
          .href,
        thread_spawn_worker_url: new URL("thread.js", location.href).href,
        thread_spawn_wasm: compiler,
        share_memory: {
          memory: new WebAssembly.Memory({
            initial: 399,
            maximum: 16384,
            shared: true,
          }),
        },
      }
    );
    await runtime.wait_worker_background_worker();
    postMessage({ code: runtime.block_start_on_thread() });
  } catch (error) {
    postMessage({ error: String(error) });
  }
};
