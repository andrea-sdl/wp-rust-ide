import { ServerFolders } from "./server-folders.jsx";
import { Editor } from "./editor.jsx";
import { starter, sourcePath } from "./project.js";
import { readFolder, saveFolder, folderLink } from "./local-files.js";
import { zipSync, strToU8 } from "fflate";
const { createRoot, useState, useRef, useEffect } = wp.element;
const {
  Button,
  Card,
  CardBody,
  CardHeader,
  SelectControl,
  TextControl,
  Modal,
  Notice,
  Spinner,
} = wp.components;
const root = document.querySelector("#wp-rust");
const storage = "wp-rust-ide-v1:" + root.dataset.owner;
const linux = "x86_64-unknown-linux-musl",
  mac = "aarch64-apple-darwin";
function initial() {
  const saved = localStorage.getItem(storage);
  if (saved) return JSON.parse(saved);
  return {
    active: "welcome",
    projects: { welcome: { name: "hello-rust", files: starter } },
  };
}
function Icon({ name }) {
  return <span aria-hidden="true" className={"dashicons dashicons-" + name} />;
}
function Ide() {
  const [workspace, setWorkspace] = useState(initial),
    [path, setPath] = useState("src/main.rs");
  const [target, setTarget] = useState(linux),
    [dialog, setDialog] = useState(""),
    [name, setName] = useState("");
  const [error, setError] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(null),
    [jump, setJump] = useState(null),
    [copyStatus, setCopyStatus] = useState("");
  const local = useRef(new Map()),
    activeWorker = useRef(null),
    importer = useRef(null),
    fileInput = useRef(null),
    sequence = useRef(0);
  const project = workspace.projects[workspace.active],
    files = project.files;
  const file = Object.hasOwn(files, path) ? path : Object.keys(files)[0];
  const [, refresh] = useState(0);
  const connection = local.current.get(workspace.active);
  useEffect(() => {
    let mounted = true;
    if (!local.current.has(workspace.active))
      folderLink(storage + workspace.active)
        .then((link) => {
          if (mounted && link) {
            local.current.set(workspace.active, link);
            refresh((n) => n + 1);
          }
        })
        .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [workspace.active]);
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(workspace));
    } catch (e) {
      setError(
        "Browser storage is full or unavailable. Export your project to keep your changes."
      );
    }
  }, [workspace]);
  useEffect(
    () => () => {
      if (result?.url) URL.revokeObjectURL(result.url);
      if (result?.archive) URL.revokeObjectURL(result.archive);
    },
    [result]
  );
  function stop() {
    clearTimeout(activeWorker.current?.buildTimeout);
    sequence.current++;
    activeWorker.current?.terminate();
    activeWorker.current = null;
    setBusy(false);
  }
  function invalidate() {
    stop();
    setResult(null);
    setCopyStatus("");
    setNote("");
    setJump(null);
  }
  function updateFiles(next) {
    invalidate();
    setWorkspace((w) => ({
      ...w,
      projects: {
        ...w.projects,
        [w.active]: { ...w.projects[w.active], files: next },
      },
    }));
  }
  function addProject(title, contents, handle, server) {
    if (!Object.keys(contents).length)
      throw Error("No Rust source or Cargo manifest found.");
    invalidate();
    const key = crypto.randomUUID();
    if (handle) {
      const link = { handle, before: { ...contents } };
      local.current.set(key, link);
      folderLink(storage + key, link).catch(() =>
        setError("Folder access will need to be granted again after reload.")
      );
    }
    setWorkspace((w) => ({
      active: key,
      projects: { ...w.projects, [key]: { name: title, files: contents, server } },
    }));
    setPath(
      Object.hasOwn(contents, "src/main.rs")
        ? "src/main.rs"
        : Object.keys(contents)[0]
    );
    setError("");
  }
  async function dropFolder(event) {
    event.preventDefault();
    try {
      const item = Array.from(event.dataTransfer.items).find(
        (item) => item.kind === "file"
      );
      const handle = await item?.getAsFileSystemHandle?.();
      if (handle?.kind !== "directory")
        throw Error("Drop a project folder or use Open folder.");
      addProject(handle.name, await readFolder(handle), handle);
    } catch (e) {
      setError(e.message);
    }
  }
  async function openFolder() {
    try {
      if (!window.showDirectoryPicker) {
        importer.current.click();
        return;
      }
      const handle = await window.showDirectoryPicker({ mode: "read" });
      addProject(handle.name, await readFolder(handle), handle);
    } catch (e) {
      if (e.name === "AbortError") return;
      if (e.name === "SecurityError") {
        importer.current.click();
        return;
      }
      setError(e.message);
    }
  }
  async function importFiles(event) {
    try {
      const contents = {};
      for (const entry of event.target.files) {
        if (!sourcePath(entry.name))
          throw Error("Select Rust source files or Cargo.toml.");
        contents[entry.name] = await entry.text();
      }
      addProject(event.target.files[0].name.replace(/\.rs$/, ""), contents);
      setNote("Imported source files.");
    } catch (e) {
      setError(e.message);
    } finally {
      event.target.value = "";
    }
  }
  async function importFolder(event) {
    try {
      const contents = {};
      let projectName = "";
      for (const entry of event.target.files) {
        const [base, ...parts] = entry.webkitRelativePath.split("/");
        const path = parts.join("/");
        if (
          parts.includes("target") ||
          parts.includes("node_modules") ||
          !sourcePath(path)
        )
          continue;
        projectName = base;
        contents[path] = await entry.text();
      }
      addProject(projectName, contents);
      setNote(
        "Imported a browser copy. Export ZIP to save changes outside the IDE."
      );
    } catch (e) {
      setError(e.message);
    } finally {
      event.target.value = "";
    }
  }
  async function save() {
    try {
      if (
        (await connection.handle.requestPermission({ mode: "readwrite" })) !==
        "granted"
      )
        throw Error("Folder write permission was not granted.");
      const count = await saveFolder(
        connection.handle,
        connection.before,
        files
      );
      await folderLink(storage + workspace.active, connection);
      setNote("Saved " + count + " changed file(s) to disk.");
    } catch (e) {
      setError(e.message);
    }
  }
  function exportProject() {
    const zip = zipSync(
      Object.fromEntries(Object.entries(files).map(([p, s]) => [p, strToU8(s)]))
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([zip]));
    a.download = project.name + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function create(event) {
    event.preventDefault();
    const value = name.trim();
    if (dialog === "file") {
      if (!sourcePath(value) || Object.hasOwn(files, value)) {
        setError("Enter an unused Rust file path or Cargo.toml.");
        return;
      }
      updateFiles({ ...files, [value]: "" });
      setPath(value);
    } else {
      if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value)) {
        setError(
          "Use letters, numbers, underscores or hyphens for the crate name."
        );
        return;
      }
      addProject(value, {
        ...starter,
        "Cargo.toml": starter["Cargo.toml"].replace("hello-rust", value),
      });
    }
    setDialog("");
    setError("");
  }
  function build(mode) {
    invalidate();
    setError("");
    if (!crossOriginIsolated) {
      setError(
        "The compiler needs shared memory. Open the public Playground link in a current desktop Chrome or Edge tab, then click Run again."
      );
      return;
    }
    const token = sequence.current,
      start = performance.now();
    setBusy(true);
    setNote("Loading toolchain…");
    const worker = new Worker(root.dataset.worker);
    activeWorker.current = worker;
    const timer = setTimeout(
      () => finish({ error: "Build timed out." }),
      300000
    );
    worker.buildTimeout = timer;
    function finish(data) {
      clearTimeout(timer);
      worker.terminate();
      if (token !== sequence.current) return;
      activeWorker.current = null;
      setBusy(false);
      setNote("");
      const url = data.bytes
        ? URL.createObjectURL(
            new Blob([data.bytes], { type: "application/octet-stream" })
          )
        : null;
      let archive;
      const filename = project.name.replace(/[^A-Za-z0-9_-]+/g, "-") || "program";
      if (url && target === mac && mode === "build") {
        const zip = zipSync({
          [filename]: [new Uint8Array(data.bytes), { os: 3, attrs: 0o100755 << 16, level: 0 }],
        });
        archive = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
      }
      setResult({
        archive,
        filename,
        ...data,
        url,
        seconds: ((performance.now() - start) / 1000).toFixed(2),
        mode,
      });
    }
    worker.onerror = (e) =>
      finish({ error: e.message || "Compiler worker failed." });
    worker.onmessage = ({ data }) => {
      if (token !== sequence.current) return;
      if (data.status) setNote(data.status);
      else finish(data);
    };
    worker.postMessage({
      mode,
      files,
      target: mode === "build" ? target : "wasm32-wasip1",
    });
  }
  function prompt(kind) {
    setError("");
    setName(kind === "file" ? "src/" : "");
    setDialog(kind);
  }
  const status = busy
    ? note
    : result?.error
    ? "Build failed."
    : result
    ? { build: "Build complete.", run: "Run complete.", test: "Tests passed." }[
        result.mode
      ]
    : "";
  const diagnostics = result?.error || result?.warnings || "";
  const locations = Array.from(
    diagnostics.matchAll(/--> \/project\/(.+?):(\d+):(\d+)/g)
  );
  return (
    <main
      className="rust-ide"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={dropFolder}
    >
      <header className="rust-title">
        <div className="rust-mark">
          <Icon name="editor-code" />
        </div>
        <div>
          <h1>Rust IDE</h1>
          <p>Develop, run and build Rust applications in WordPress.</p>
        </div>
      </header>
      {error && !dialog && (
        <Notice status="error" onRemove={() => setError("")}>
          {error}
        </Notice>
      )}
      <Card className="rust-workbench">
        <CardHeader>
          <div className="rust-project">
            <Icon name="portfolio" />
            <SelectControl
              label="Project"
              hideLabelFromVision
              value={workspace.active}
              options={Object.entries(workspace.projects).map(([value, p]) => ({
                value,
                label: p.name,
              }))}
              onChange={(active) => {
                invalidate();
                setWorkspace({ ...workspace, active });
                setPath("src/main.rs");
                setError("");
              }}
              __next40pxDefaultSize
              __nextHasNoMarginBottom
            />
          </div>
          <div className="rust-actions">
            <Button variant="tertiary" onClick={() => prompt("project")}>
              New project
            </Button>
            <Button
              variant="tertiary"
              onClick={() => fileInput.current.click()}
            >
              Open files
            </Button>
            <input
              hidden
              ref={fileInput}
              multiple
              type="file"
              id="rust-files"
              accept=".rs,.toml"
              onChange={importFiles}
            />
            <Button variant="secondary" onClick={openFolder}>
              Open local folder
            </Button>
            <Button variant="secondary" onClick={() => setDialog("server")}>Server folders</Button>
            <input
              hidden
              ref={importer}
              type="file"
              id="rust-import"
              multiple
              webkitdirectory=""
              onChange={importFolder}
            />
          </div>
        </CardHeader>
        <div className="rust-layout">
          <aside aria-label="Project files">
            <div className="rust-sideheading">
              <h2>Files</h2>
              <Button
                label="Add file"
                icon="plus-alt2"
                onClick={() => prompt("file")}
              />
            </div>
            {Object.keys(files)
              .sort()
              .map((p) => (
                <button
                  type="button"
                  className="rust-file"
                  key={p}
                  aria-current={p === file ? "true" : undefined}
                  onClick={() => {
                    setPath(p);
                    setJump(null);
                  }}
                >
                  <Icon
                    name={p.endsWith(".toml") ? "admin-settings" : "media-code"}
                  />
                  {p}
                </button>
              ))}
            <div className="rust-storage">
              <Icon name={connection ? "desktop" : "database"} />
              {[connection && "Local folder", project.server && "Server folder"].filter(Boolean).join(" · ") || "Browser storage"}
            </div>
          </aside>
          <section className="rust-code">
            <div className="rust-filename">
              <strong>{file}</strong>
              <span>{file.endsWith(".rs") ? "Rust" : "TOML"}</span>
            </div>
            <Editor
              key={workspace.active + ":" + file}
              path={file}
              text={files[file]}
              change={(s) => updateFiles({ ...files, [file]: s })}
              jump={jump}
            />
          </section>
        </div>
        <CardBody>
          <form
            className="rust-buildbar"
            onSubmit={(e) => {
              e.preventDefault();
              build("build");
            }}
          >
            <SelectControl
              label="Native target"
              id="rust-target"
              value={target}
              options={[
                { value: linux, label: "Linux · x86-64" },
                { value: mac, label: "macOS · Apple Silicon (experimental)" },
              ]}
              onChange={(v) => {
                invalidate();
                setTarget(v);
              }}
              __next40pxDefaultSize
              __nextHasNoMarginBottom
            />
            <div className="rust-actions">
              <Button
                disabled={busy}
                variant="primary"
                type="submit"
                __next40pxDefaultSize
              >
                Build executable
              </Button>
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => build("run")}
                __next40pxDefaultSize
              >
                Run
              </Button>
              <Button
                disabled={busy}
                variant="tertiary"
                onClick={() => build("test")}
              >
                Test
              </Button>
              {busy && (
                <Button
                  onClick={() => {
                    stop();
                    setNote("Stopped.");
                  }}
                >
                  Stop
                </Button>
              )}
            </div>
          </form>
        </CardBody>
      </Card>
      <Card className="rust-output">
        <CardHeader>
          <h2>Output</h2>
          <div className="rust-actions">
            {busy && <Spinner />}
            {result && <span>{result.seconds} s</span>}
            {result?.archive && (
              <Button href={result.archive} download={result.filename + "-macOS-arm64.zip"} variant="primary">
                Download macOS ZIP
              </Button>
            )}
            {result?.archive && (
              <Button variant="secondary" onClick={async () => {
                const file = "'./" + result.filename + "'";
                const commands = ["xattr -d com.apple.quarantine " + file, "chmod u+x " + file, file].join("\n");
                try {
                  await navigator.clipboard.writeText(commands);
                  setCopyStatus("Commands copied. Run them in the folder containing " + result.filename + ".");
                } catch {
                  setCopyStatus(commands);
                }
              }}>Copy run commands</Button>
            )}
            {result?.url && (
              <Button
                id="rust-download"
                href={result.url}
                download={result.filename}
                variant={result.archive ? "secondary" : "primary"}
              >
                Download executable
              </Button>
            )}
          </div>
        </CardHeader>
        <CardBody>
          <div id="rust-status" role="status">
            {status || note || "Ready."}
          </div>
          {copyStatus && <pre role="status">{copyStatus}</pre>}
          <pre id="rust-diagnostics" aria-live="polite">
            {diagnostics}
          </pre>
          {locations.map((m, i) => (
            <Button
              key={i}
              variant="link"
              onClick={() => {
                setPath(m[1]);
                setJump({ line: Number(m[2]), column: Number(m[3]) });
              }}
            >
              {m[1]}:{m[2]}:{m[3]}
            </Button>
          ))}
          {result?.stdout !== undefined && (
            <pre className="rust-stdout">{result.stdout || "(no output)"}</pre>
          )}
        </CardBody>
      </Card>
      <footer>
        <span>Changes are saved in this browser.</span>
        <div className="rust-actions">
          {connection && (
            <Button variant="secondary" onClick={save}>
              Save to folder
            </Button>
          )}
          <Button variant="tertiary" onClick={exportProject}>
            Export project ZIP
          </Button>
        </div>
      </footer>
      {dialog === "server" && <ServerFolders config={root.dataset} project={project}
        close={() => setDialog("")}
        opened={(name, data) => {
          const contents = Object.keys(data.files).length ? data.files : { ...starter };
          addProject(name, contents, null, { name, revision: data.revision });
          setNote("Opened server folder.");
        }}
        saved={(name, revision) => {
          const key = workspace.active;
          setWorkspace(w => ({ ...w, projects: { ...w.projects, [key]: {
            ...w.projects[key], server: {name, revision}
          } } }));
          setNote("Saved to server folder.");
        }} />}
      {dialog && dialog !== "server" && (
        <Modal
          title={dialog === "file" ? "Add file" : "New project"}
          onRequestClose={() => {
            setDialog("");
            setError("");
          }}
        >
          <form onSubmit={create}>
            <TextControl
              label={dialog === "file" ? "File path" : "Project name"}
              value={name}
              onChange={setName}
              autoFocus
              __next40pxDefaultSize
              __nextHasNoMarginBottom
            />
            {error && (
              <Notice status="error" isDismissible={false}>
                {error}
              </Notice>
            )}
            <p>
              <Button variant="primary" type="submit">
                Create
              </Button>
            </p>
          </form>
        </Modal>
      )}
    </main>
  );
}
createRoot(root).render(<Ide />);
