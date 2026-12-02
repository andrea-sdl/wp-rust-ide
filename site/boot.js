const status = document.querySelector("p");
const frame = document.querySelector("iframe");
try {
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller)
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener("controllerchange", resolve, {
        once: true,
      })
    );
  const identity = new MessageChannel();
  const id = new Promise((resolve) => {
    identity.port1.onmessage = (event) => resolve(event.data);
  });
  navigator.serviceWorker.controller.postMessage("client-id", [identity.port2]);
  const scope = "/site/" + (await id) + "/";
  identity.port1.close();
  const php = new Worker("/wordpress.js?scope=" + encodeURIComponent(scope), {
    type: "module",
  });
  navigator.serviceWorker.onmessage = (event) =>
    php.postMessage(event.data, event.ports);
  php.onerror = (event) => {
    status.textContent = event.message;
  };
  php.onmessage = ({ data }) => {
    if (data.ready) {
      status.hidden = true;
      frame.hidden = false;
      frame.src = scope + "wp-admin/tools.php?page=wp-rust";
    } else {
      status.textContent = data.error || data.status;
    }
  };
} catch (error) {
  status.textContent = error.message;
}
