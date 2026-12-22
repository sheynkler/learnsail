import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { server } from "../scripts/serve.mjs";
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : "chrome",
});
const srv = server();
try {
  const base = process.argv[2] || "/";
  if (!base.startsWith("https://"))
    await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const root = srv.listening
    ? `http://127.0.0.1:${srv.address().port}${base}`
    : base;
  const p = await browser.newPage();
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  let attempts = 0;
  const videos = new Set(["ru1", "en1", "de1", "ru2", "ru3", "ru4", "ru5"]);
  for (let n = 1; n <= 20; n++) {
    for (const lang of ["ru", "en", "de"]) {
      const code = lang + n;
      const url = root + lang + "/lesson-" + String(n).padStart(3, "0") + "/";
      await p.goto(url);
      const f = p.frameLocator("iframe");
      await f.locator(".drawing svg").first().waitFor();
      const diagrams = await f.locator(".interactive").evaluateAll((figs) =>
        figs.map((fig) => {
          const input = fig.querySelector("[data-key]");
          const before = fig.innerHTML;
          // Several scenarios can legitimately produce the same result.
          if (input.tagName === "SELECT") {
            for (let i = 0; i < input.options.length; i++) {
              input.selectedIndex = i;
              input.dispatchEvent(new Event("change"));
              if (before !== fig.innerHTML) break;
            }
          } else {
            input.value = input.value === input.max ? input.min : input.max;
            input.dispatchEvent(new Event("input"));
          }
          return [fig.id, !!fig.querySelector("svg"), before !== fig.innerHTML];
        }),
      );
      console.log(code, JSON.stringify(diagrams));
      assert.ok(diagrams.length && diagrams.every((x) => x[1] && x[2]));
      if (videos.has(code)) {
        await p.click(".tabs a:nth-child(2)");
        const video = p.locator("video");
        await video.evaluate(async (el) => {
          el.muted = true;
          await el.play();
        });
        await p.waitForFunction(
          () => document.querySelector("video").currentTime > 0.1,
        );
        for (const [width, height] of [
          [1440, 900],
          [390, 844],
          [844, 390],
        ]) {
          await p.setViewportSize({ width, height });
          await video.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const area = el.parentElement.getBoundingClientRect();
            const ratio = el.videoWidth / el.videoHeight;
            const expected = Math.min(area.width, innerHeight * 0.8 * ratio);
            if (
              Math.abs(box.width - expected) > 1 ||
              Math.abs(box.height * ratio - box.width) > 1 ||
              Math.abs(box.left + box.right - area.left - area.right) > 2
            )
              throw Error(`Unexpected video layout: ${JSON.stringify(box)}`);
          });
        }
        await p.setViewportSize({ width: 1280, height: 720 });
        console.log(
          code,
          await video.evaluate(async (el) => {
            el.pause();
            await new Promise((resolve) => {
              el.onseeked = resolve;
              el.currentTime = el.duration / 2;
            });
            return [el.videoWidth, el.duration, el.currentTime];
          }),
        );
      }
      await p.click('.tabs a[href*="tab=test"]');
      await f.locator("fieldset").first().waitFor();
      // Wait for the iframe's initial resize before clicking inside the quiz.
      await p.waitForFunction(
        () => !!document.querySelector("iframe")?.style.height,
      );
      await f
        .locator("fieldset")
        .evaluateAll((items) =>
          items.forEach((q) =>
            q.querySelectorAll("input")[+q.dataset.correct].click(),
          ),
        );
      await f.locator("button[type=button]").click();
      await p.waitForFunction(
        (n) => JSON.parse(localStorage["learnsail.v1"]).attempts.length === n,
        ++attempts,
      );
      assert.equal(
        await p.evaluate(
          () =>
            JSON.parse(localStorage["learnsail.v1"]).attempts.at(-1).percent,
        ),
        100,
      );
      console.log(code, "quiz OK");
    }
  }
  assert.deepEqual(errors, []);
} finally {
  if (srv.listening) srv.close();
  await browser.close();
}
