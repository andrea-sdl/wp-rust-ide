import { thread_spawn_on_worker } from "@oligami/browser_wasi_shim-threads";
self.onmessage = ({ data }) => {
  thread_spawn_on_worker(data).catch((error) =>
    postMessage({ msg: "error", error })
  );
};
