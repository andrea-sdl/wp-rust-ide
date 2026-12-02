const { Button, Modal, SelectControl, TextControl, Notice } = wp.components;
const { useEffect, useState } = wp.element;
export async function requestFolder(config, folder, data) {
  const url = new URL(config.folders);
  if (folder) url.searchParams.set("folder", folder);
  const response = await fetch(url, {
    method: data ? "POST" : "GET",
    headers: { "X-WP-Nonce": config.nonce, "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.message || "Server folder request failed.");
  return result;
}
export function ServerFolders({ config, project, close, opened, saved }) {
  const [folders, setFolders] = useState([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState(project.server?.name || project.name);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);
  useEffect(() => {
    let active = true;
    requestFolder(config).then(({folders}) => {
      if (!active) return;
      setFolders(folders);
      setSelected(folders[0] || "");
    }).catch(e => active && setError(e.message)).finally(() => active && setPending(false));
    return () => { active = false; };
  }, []);
  async function submit(event, open) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      if (open) {
        const result = await requestFolder(config, selected);
        opened(selected, result);
      } else {
        const folder = name.trim();
        const revision = project.server?.name === folder ? project.server.revision : "";
        const result = await requestFolder(config, folder, { files: project.files, revision });
        saved(folder, result.revision);
      }
      close();
    } catch (e) { setError(e.message); }
    finally { setPending(false); }
  }
  return <Modal title="Server folders" onRequestClose={pending ? () => {} : close}>
    {error && <Notice status="error" isDismissible={false}>{error}</Notice>}
    <form onSubmit={e => submit(e, true)}>
      <SelectControl label="Existing server folder" value={selected} onChange={setSelected}
        options={folders.length ? folders.map(value => ({value, label:value})) : [{value:"",label:"No folders available"}]}
        __next40pxDefaultSize __nextHasNoMarginBottom />
      <p><Button type="submit" variant="secondary" disabled={pending || !selected}>Open server folder</Button></p>
    </form>
    <form onSubmit={e => submit(e, false)}>
      <TextControl label="Save current project to server folder" value={name} onChange={setName}
        __next40pxDefaultSize __nextHasNoMarginBottom />
      <p><Button type="submit" variant="primary" disabled={pending || !name.trim()}>Save to server folder</Button></p>
    </form>
  </Modal>;
}
