(() => {
  if (parent === window) return;
  const moduleId = document.currentScript.dataset.id;
  let instanceId, origin, timer, last, queued;
  function send(type, payload) {
    parent.postMessage(
      { protocol: 1, moduleId, instanceId, type, payload },
      origin || "*",
    );
  }
  addEventListener("message", (e) => {
    const a = e.data;
    if (
      e.source !== parent ||
      a?.protocol !== 1 ||
      a.moduleId !== moduleId ||
      !a.instanceId ||
      !a.payload
    )
      return;
    if (!instanceId && a.type === "init") {
      instanceId = a.instanceId;
      origin = e.origin;
    } else if (
      instanceId !== a.instanceId ||
      origin !== e.origin ||
      a.type !== "theme"
    )
      return;
    for (const [k, v] of Object.entries(a.payload.tokens || {}))
      if (/^--[a-z-]+$/.test(k) && /^#[a-f0-9]{6}$/i.test(v))
        document.documentElement.style.setProperty(k, v);
    if (a.type === "init") {
      send("ready", {});
      if (queued) send("test-result", queued);
      new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          const height =
            Math.ceil(document.body.getBoundingClientRect().height) + 2;
          if (height !== last) {
            last = height;
            send("resize", { height });
          }
        }, 80);
      }).observe(document.body);
    }
  });
  window.LearnSail = {
    result(payload) {
      if (instanceId) send("test-result", payload);
      else queued = payload;
    },
  };
  send("hello", {});
})();
