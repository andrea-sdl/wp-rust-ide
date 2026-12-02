// The bundled Playground boots a fresh PHP filesystem per tab. Keep the private
// project tree across boots and serialize reads/updates from different tabs.
const root = "/rust-projects";
async function snapshots() {
  const request = indexedDB.open("wp-rust-server-folders", 1);
  return new Promise((resolve, reject) => {
    request.onupgradeneeded = () => request.result.createObjectStore("tree");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function snapshot(db, tree) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("tree", tree ? "readwrite" : "readonly");
    const store = tx.objectStore("tree");
    const op = tree ? store.put(tree, "projects") : store.get("projects");
    tx.oncomplete = () => resolve(op.result);
    tx.onabort = () => reject(tx.error);
  });
}
function collect(php, dir, files) {
  for (const name of php.listFiles(dir)) {
    if (name.startsWith(".")) continue;
    const path = dir + "/" + name;
    if (php.isDir(path)) collect(php, path, files);
    else files[path.slice(root.length + 1)] = php.readFileAsText(path);
  }
}
export async function folderRequest(php, handler, data) {
  return navigator.locks.request("wordpress-rust-folder-store", async () => {
    const db = await snapshots();
    try {
      const files = await snapshot(db);
      if (php.fileExists(root)) php.rmdir(root, { recursive: true });
      php.mkdir(root);
      for (const [path, text] of Object.entries(files || {})) {
        const full = root + "/" + path;
        php.mkdir(full.slice(0, full.lastIndexOf("/")));
        php.writeFile(full, text);
      }
      const response = await handler.request(data);
      if (data.method === "POST" && response.httpStatusCode < 300) {
        const saved = {};
        collect(php, root, saved);
        await snapshot(db, saved);
      }
      return response;
    } finally { db.close(); }
  });
}
