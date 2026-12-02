import { sourcePath } from "./project.js";
export async function readFolder(folder) {
  const files = {};
  async function visit(dir, prefix) {
    for await (const entry of dir.values()) {
      if (
        entry.name.startsWith(".") ||
        ["target", "node_modules"].includes(entry.name)
      )
        continue;
      const path = prefix + entry.name;
      if (entry.kind === "directory") await visit(entry, path + "/");
      else if (sourcePath(path))
        files[path] = await (await entry.getFile()).text();
    }
  }
  await visit(folder, "");
  if (!Object.keys(files).length)
    throw Error("This folder contains no Rust source files or Cargo.toml.");
  return files;
}
async function locate(folder, path, create) {
  const parts = path.split("/");
  let dir = folder;
  for (const name of parts.slice(0, -1))
    dir = await dir.getDirectoryHandle(name, { create });
  return dir.getFileHandle(parts.at(-1), { create });
}
export async function saveFolder(folder, before, files) {
  const changes = Object.keys(files).filter(
    (path) => files[path] !== before[path]
  );
  for (const path of changes) {
    let current;
    try {
      current = await (
        await (await locate(folder, path, false)).getFile()
      ).text();
    } catch (error) {
      if (error.name !== "NotFoundError") throw error;
    }
    if (current !== before[path])
      throw Error(
        path + " changed on disk. Export your work and reopen the folder."
      );
  }
  for (const path of changes) {
    const file = await locate(folder, path, true);
    const stream = await file.createWritable();
    await stream.write(files[path]);
    await stream.close();
    before[path] = files[path];
  }
  return changes.length;
}

const db = new Promise((resolve, reject) => {
  const request = indexedDB.open("wp-rust-folders", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("folders");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
export async function folderLink(key, value) {
  const database = await db;
  return new Promise((resolve, reject) => {
    const tx = database.transaction(
      "folders",
      value ? "readwrite" : "readonly"
    );
    const store = tx.objectStore("folders");
    const request = value ? store.put(value, key) : store.get(key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}
