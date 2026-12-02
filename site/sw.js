// Each tab owns its own in-memory WordPress installation.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim())
);
self.addEventListener("message", (event) => {
  if (event.data === "client-id") event.ports[0].postMessage(event.source.id);
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith("/site/"))
    return;
  if (/^\/site\/[a-f0-9-]+\/wp-content\/plugins\/wp-rust\//.test(url.pathname))
    return;
  event.respondWith(forward(event));
});
async function forward(event) {
  const owner = new URL(event.request.url).pathname.split("/")[2];
  const parent = await self.clients.get(owner);
  if (!parent)
    return new Response("Open the local Playground launcher.", { status: 503 });
  const { port1, port2 } = new MessageChannel();
  const request = event.request;
  const url = new URL(request.url);
  const body = ["GET", "HEAD"].includes(request.method)
    ? undefined
    : new Uint8Array(await request.arrayBuffer());
  const result = new Promise((resolve) => {
    port1.onmessage = ({ data }) => resolve(data);
  });
  parent.postMessage(
    {
      url: url.pathname + url.search,
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body,
    },
    [port2]
  );
  const data = await result;
  port1.close();
  if (data.error) return new Response(data.error, { status: 500 });
  const headers = new Headers();
  for (const [name, values] of Object.entries(data.headers)) {
    if (
      ["set-cookie", "content-length", "content-encoding"].includes(
        name.toLowerCase()
      )
    )
      continue;
    for (const value of [].concat(values)) headers.append(name, value);
  }
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(
    [204, 205, 304].includes(data.status) ? null : data.bytes,
    { status: data.status, headers }
  );
}
