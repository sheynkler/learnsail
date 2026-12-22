import {
  languages as langs,
  tabs,
  language,
  type Lang,
  type Tab,
  type Entry,
} from "./model.ts";
import { Progress, limit, decode, result } from "./progress.ts";
import { words } from "./words.ts";
import { icon, logo } from "./icons.ts";
import status from "./status.json" with { type: "json" };
declare const BASE: string, CATALOG: Entry[], TOKENS: Record<string, string>;
const store = new Progress(),
  lessons = CATALOG.filter((e) => e.type === "lesson"),
  legal = ["imprint", "privacy", "notice"] as const;
const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const esc = (x: string) =>
  x
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const num = (n: number) => String(n).padStart(2, "0");
const visibleTabs = tabs.filter((tab) => tab !== "practice");
const href = (l: Lang, id = "", tab: Tab = "theory") =>
  BASE +
  l +
  "/" +
  (id ? id + "/" : "") +
  (tab === "theory" ? "" : "?tab=" + tab);
const browser = () => store.data.language || language(navigator.languages);
let dispose = () => {};
function render() {
  dispose();
  dispose = () => {};
  const route = location.pathname.slice(BASE.length).split("/");
  const dictionaryIndex = { ru: 0, en: 1, de: 2 } as const;
  const l = langs.find((x) => x === route[0]) || browser(),
    i = dictionaryIndex[l];
  const id =
    route[0] !== l
      ? "404"
      : route.length === 3 && route[2] === ""
        ? route[1]
        : route.length === 2 && !route[1]
          ? ""
          : "404";
  const item = CATALOG.find((e) => e.id === id),
    idx = lessons.findIndex((e) => e === item);
  const tab =
    visibleTabs.find(
      (t) => t === new URLSearchParams(location.search).get("tab"),
    ) || "theory";
  const doc = legal.find((k) => k === id);
  const t = (key: Exclude<keyof typeof words, "names">) => words[key][i];
  const data = store.data;
  function save() {
    store.save();
    if (store.warning && $("#warning")) $("#warning").hidden = false;
  }
  if (idx >= 0) {
    data.last = { id, tab };
    if (!data.visited.includes(id)) data.visited.push(id);
    save();
  }
  const last = lessons.find((e) => e.id === data.last?.id);
  const resume = href(
    l,
    last?.id || lessons[0].id,
    last ? data.last?.tab : undefined,
  );
  const title = item?.titles[l] || t(doc || (id ? "missing" : "title"));
  document.title = title + " · LearnSail";
  const meta =
    document.querySelector("meta[name=description]") ||
    document.head.appendChild(document.createElement("meta"));
  meta.setAttribute("name", "description");
  meta.setAttribute("content", title + " · " + t("desc"));
  document.documentElement.lang = l;
  const home = href(l);
  const count = lessons.filter((e) => data.completed.includes(e.id)).length,
    pct = Math.round((100 * count) / lessons.length);
  const meter = `<div class="meter">${t("done")} <b>${count} / ${lessons.length} · ${pct}%</b><progress value="${count}" max="${lessons.length}"></progress></div>`;
  const list = () =>
    lessons
      .map((e, j) => {
        const state = data.completed.includes(e.id)
          ? "done"
          : data.visited.includes(e.id)
            ? "visited"
            : null;
        return `<a class="row" href="${href(l, e.id)}" ${e === item ? 'aria-current="page"' : ""}><b>${num(j + 1)}</b><span>${esc(e.titles[l])}<small>${e.hours} ${t("unit")} · ${t(Object.keys(e.materials).length ? "available" : "pending")}${state ? " · " + (state === "done" ? "✓ " : "") + t(state) : ""}</small></span></a>`;
      })
      .join("");
  const link = (n: number, label: "prev" | "next") =>
    lessons[n]
      ? `<a href="${href(l, lessons[n].id)}">${label === "prev" ? "← " : ""}${t(label)}${label === "next" ? " →" : ""}</a>`
      : "<span></span>";
  function landing() {
    const stats = [
      [lessons.length, "lessons", "theory"],
      [lessons.reduce((s, e) => s + e.hours!, 0), "hours", "hours"],
      [langs.length, "langs", "langs"],
    ] as const;
    return `<main><section class="hero"><div class="wrap"><div class="eyebrow">${t("intro")}</div><h1>${t("title")}</h1><p>${t("desc")}</p><div class="actions"><a class="primary" href="${resume}">${t(last ? "resume" : "start")}${icon("arrow")}</a><a href="#plan">${t("plan")}${icon("down")}</a></div></div></section>
<div class="stats wrap">${stats.map(([value, key, s]) => `<div>${icon(s)}<strong>${value}</strong>${t(key)}</div>`).join("")}</div>
<section class="wrap section"><h2>${t("formats")}</h2><div class="formats">${visibleTabs.map((x, j) => `<article>${icon(x)}<div><h3>${t(x)}</h3>${t((["f1", "f2", "f4"] as const)[j])}</div></article>`).join("")}</div></section>
<section class="wrap section" id="plan"><h2>${t("plan")}</h2><div class="grid">${list()}</div></section></main>`;
  }
  function study(e: Entry) {
    return `<main class="study"><button id="open" aria-expanded="false" aria-controls="side">${icon("menu")}${t("plan")}</button><aside id="side"><h2>${t("plan")}</h2>${meter}${list()}</aside><section class="workspace">
${idx >= 0 ? `<div class="eyebrow">${t("lesson")} ${num(idx + 1)} · ${e.hours} ${t("unit")}</div>` : ""}
<h1>${esc(title)}</h1><nav class="tabs">${visibleTabs.map((x) => `<a ${x === tab ? 'aria-current="page"' : ""} href="${href(l, id, x)}">${icon(x)}${t(x)}</a>`).join("")}</nav>
<div id="material"></div><div id="mark"></div>
<nav class="pager">${idx >= 0 ? link(idx - 1, "prev") + link(idx + 1, "next") : ""}</nav></section></main>`;
  }
  const attempts = data.attempts
    .slice()
    .reverse()
    .map((a) => {
      const m = lessons.find((e) => e.id === a.id)?.materials[a.score.language]
        ?.test;
      return `<p>${esc(a.id)} · ${a.score.language.toUpperCase()} · ${esc(a.score.testId)} v${esc(a.score.testVersion)} (${t(m?.testId === a.score.testId && m?.testVersion === a.score.testVersion ? "current" : "old")})<br>${a.score.correct}/${a.score.total} · ${a.percent}% · ${new Date(a.date).toLocaleString(l)}</p>`;
    })
    .join("");
  document.body.innerHTML = `<header><div class="wrap"><a class="brand" href="${home}">${logo}LearnSail</a><nav><a href="${home}" ${!id ? 'aria-current="page"' : ""}>${t("home")}</a><a href="${resume}" ${idx >= 0 ? 'aria-current="page"' : ""}>${t("course")}</a>${CATALOG.filter(
    (e) => e.type !== "lesson",
  )
    .map((e) => `<a href="${href(l, e.id)}">${esc(e.titles[l])}</a>`)
    .join(
      "",
    )}<button id="progress">${icon("progress")}${t("progress")}</button></nav>
<div class="languages">${langs.map((v) => `<a data-lang="${v}" href="${href(v, id, tab)}" ${l === v ? 'aria-current="true"' : ""}>${v.toUpperCase()}</a>`).join("")}</div></div></header>
<div id="warning" role="alert" ${store.warning ? "" : "hidden"}>${t("warning")}</div>
${!id ? landing() : item ? study(item) : `<main class="wrap section"><h1>${esc(title)}</h1><p>${doc === "privacy" ? t("local") : ""} ${doc ? t(doc === "notice" ? "disclaimer" : "legal") : ""}</p><a href="${home}">← ${t("home")}</a></main>`}
<footer class="wrap">${legal.map((k) => `<a href="${href(l, k)}">${t(k)}</a>`).join("")}</footer>
<dialog aria-labelledby="modal"><form method="dialog"><button aria-label="${t("close")}">×</button></form><h2 id="modal">${t("progress")}</h2>${meter}<p>${t("local")}</p><div class="actions"><button id="export">${t("save")}</button><button id="import">${t("load")}</button><input hidden type="file" accept=".json" id="file"><button id="clear">${t("clear")}</button></div><div id="attempts">${attempts ? "<h3>" + t("history") + "</h3>" + attempts : ""}</div></dialog>`;
  $("#progress").onclick = () => $<HTMLDialogElement>("dialog").showModal();
  $("#export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([store.export()], { type: "application/json" }),
    );
    a.download = "learnsail.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $("#clear").onclick = () => {
    if (confirm(t("reset"))) {
      store.clear();
      history.pushState(null, "", home);
      render();
    }
  };
  const input = $<HTMLInputElement>("#file");
  $("#import").onclick = () => input.click();
  input.onchange = async () => {
    try {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > limit) throw Error();
      const raw = await file.text();
      decode(raw);
      if (confirm(t("replace"))) {
        store.import(raw);
        history.pushState(null, "", home);
        render();
      }
    } catch {
      alert(t("invalid"));
    } finally {
      input.value = "";
    }
  };
  if (!item) return;
  $("#open").onclick = () =>
    $("#open").setAttribute(
      "aria-expanded",
      String($("#side").classList.toggle("show")),
    );
  const active = $("#side [aria-current]");
  if (active) $("#side").scrollTop = Math.max(0, active.offsetTop - 180);
  const materials = item.materials;
  function show(v: Lang, failed = false) {
    dispose();
    dispose = () => {};
    const m = materials[v]?.[tab],
      options = langs.filter((x) => x !== v && materials[x]?.[tab]);
    const box = $("#material");
    const alt = options.length
      ? `<p>${status[5][i]}</p>${options.map((x) => `<button data-alt="${x}">${words.names[i][dictionaryIndex[x]]}</button>`).join(" ")}`
      : "";
    box.innerHTML =
      (v === l
        ? ""
        : `<div class="actions">${t("language")} · ${v.toUpperCase()} <button data-alt="${l}">${t("back")} (${l.toUpperCase()})</button></div>`) +
      (!m || failed
        ? `<div class="empty" role="status">${icon(tab)}<h3>${status[failed ? 6 : options.length ? tabs.indexOf(tab) : 4][i]}</h3>${failed ? '<button id="retry">' + t("retry") + "</button>" : ""}${alt}</div>`
        : "");
    box
      .querySelectorAll<HTMLButtonElement>("[data-alt]")
      .forEach((b) => (b.onclick = () => show(b.dataset.alt as Lang)));
    $("#mark").innerHTML = "";
    if (failed) {
      $("#retry").onclick = () => show(v);
      return;
    }
    if (!m) return;
    const source = (p: string) => (p.startsWith("https://") ? p : BASE + p);
    const src = source(m.src);
    if (tab === "video") {
      const player = document.createElement("video");
      player.controls = true;
      player.preload = "none";
      player.lang = v;
      if (m.poster) player.poster = source(m.poster);
      if (m.captions?.length) player.crossOrigin = "anonymous";
      m.captions?.forEach((c) => {
        const el = document.createElement("track");
        el.kind = "captions";
        el.srclang = c.language;
        el.label = c.label;
        el.src = source(c.src);
        player.append(el);
      });
      const key = id + ":" + v;
      player.onloadedmetadata = () => {
        if (player.videoWidth && player.videoHeight)
          player.style.setProperty(
            "--video-ratio",
            String(player.videoWidth / player.videoHeight),
          );
        if (data.positions[key] < player.duration)
          player.currentTime = data.positions[key];
      };
      player.ontimeupdate = () => {
        const n = Math.floor(player.currentTime);
        if (n !== data.positions[key]) {
          data.positions[key] = n;
          save();
        }
      };
      player.onerror = () => show(v, true);
      player.src = src;
      box.append(player);
      dispose = () => {
        player.onerror = null;
        player.ontimeupdate = null;
        player.pause();
        player.removeAttribute("src");
        player.load();
      };
      return;
    }
    const frame = document.createElement("iframe"),
      instanceId = crypto.randomUUID();
    frame.sandbox.add("allow-scripts");
    frame.allowFullscreen = true;
    frame.title = title + " · " + t(tab);
    let ready = false,
      dead = false,
      previous = 0;
    const seen = new Set<string>();
    function init() {
      frame.contentWindow?.postMessage(
        {
          protocol: 1,
          type: "init",
          moduleId: id,
          instanceId,
          payload: { language: v, tokens: TOKENS },
        },
        "*",
      );
    }
    function message(e: MessageEvent) {
      const a = e.data;
      if (
        dead ||
        !e.source ||
        e.source !== frame.contentWindow ||
        a?.protocol !== 1 ||
        a.moduleId !== id ||
        !a.payload ||
        typeof a.payload !== "object"
      )
        return;
      if (a.type === "hello" && !ready) return init();
      if (a.instanceId !== instanceId) return;
      if (a.type === "ready") {
        ready = true;
        return;
      }
      if (!ready) return;
      const h = a.payload.height;
      if (
        a.type === "resize" &&
        Number.isFinite(h) &&
        h > 0 &&
        performance.now() - previous > 40
      ) {
        previous = performance.now();
        frame.style.height = Math.max(100, Math.min(12000, h)) + "px";
      }
      if (a.type !== "test-result" || tab !== "test" || idx < 0) return;
      const score = result.safeParse(a.payload).data;
      if (
        !score ||
        score.testId !== m?.testId ||
        score.testVersion !== m?.testVersion ||
        score.language !== v
      )
        return;
      const key = score.attemptId || "single";
      if (seen.has(key)) return;
      seen.add(key);
      const percent = Math.round((100 * score.correct) / score.total);
      data.attempts.push({
        id,
        score,
        percent,
        date: new Date().toISOString(),
      });
      save();
      const p = document.createElement("p");
      p.textContent =
        title +
        " · " +
        v.toUpperCase() +
        " · " +
        score.testId +
        " v" +
        score.testVersion +
        " · " +
        percent +
        "% · " +
        new Date().toLocaleString(l);
      $("#attempts").prepend(p);
    }
    addEventListener("message", message);
    const abort = new AbortController();
    dispose = () => {
      dead = true;
      abort.abort();
      removeEventListener("message", message);
      frame.remove();
    };
    fetch(src, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok || !(await r.text()).includes("bridge.js")) throw Error();
        if (dead) return;
        frame.onload = init;
        frame.src = src;
        box.append(frame);
        if (item?.type === "simulator" && document.fullscreenEnabled) {
          const b = document.createElement("button");
          b.textContent = t("full");
          b.onclick = () =>
            frame.requestFullscreen().catch(() => alert(status[6][i]));
          box.prepend(b);
        }
        if (idx >= 0 && tab === "theory") {
          const button = document.createElement("button"),
            done = data.completed.includes(id);
          button.textContent = t(done ? "undo" : "mark");
          button.onclick = () => {
            data.completed = done
              ? data.completed.filter((k) => k !== id)
              : [...data.completed, id];
            save();
            render();
          };
          $("#mark").append(button);
        }
      })
      .catch(() => {
        if (!dead) show(v, true);
      });
  }
  show(l);
}
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest("a");
  if (
    !a ||
    e.ctrlKey ||
    e.shiftKey ||
    e.metaKey ||
    e.altKey ||
    a.origin !== location.origin ||
    a.hash
  )
    return;
  e.preventDefault();
  if (a.dataset.lang) {
    store.data.language = a.dataset.lang as Lang;
    store.save();
  }
  history.pushState(null, "", a.href);
  render();
  scrollTo(0, 0);
  const h = $("h1");
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
});
window.onpopstate = render;
if (location.pathname === BASE) history.replaceState(null, "", href(browser()));
render();
