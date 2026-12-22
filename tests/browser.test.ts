import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { generate } from "../scripts/build.ts";
import { collect } from "../scripts/content.ts";
// @ts-expect-error local JS preview server
import { server } from "../scripts/serve.mjs";
import { languages } from "../src/model.ts";
const read = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p: string, v: unknown) => fs.writeFileSync(p, JSON.stringify(v));
test("Edge integration", async (t) => {
  const b = await chromium.launch({ channel: "msedge" });
  const root = fs.mkdtempSync(".trial"),
    out = root + "out";
  const srv = server(out);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await b.close();
    srv.close();
    for (const d of [out, root]) fs.rmSync(d, { recursive: true, force: true });
  });
  const host = "http://127.0.0.1:" + srv.address().port;
  await generate("content", out);
  const errors: string[] = [];
  for (const locale of ["ru-RU", "en-GB", "de-DE", "es-ES"]) {
    const p = await b.newPage({ locale });
    p.setDefaultTimeout(4000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.goto(host + "/");
    const l = locale === "es-ES" ? "en" : locale.slice(0, 2);
    assert.equal(p.url(), host + "/" + l + "/");
    for (const width of [1440, 1024, 768, 390]) {
      await p.setViewportSize({ width, height: 820 });
      await p.goto(host + "/" + l + "/");
      assert.equal(await p.locator(".row").count(), 20);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.equal(await p.locator(".formats article").count(), 3);
      await p.locator(".primary").click();
      await p.goto(host + "/" + l + "/lesson-010/?tab=practice");
      await p.reload();
      assert.equal(await p.locator(".tabs a").count(), 3);
      assert.equal(await p.locator('.tabs a[href*="practice"]').count(), 0);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (width <= 768) {
        await p.click("#open");
        assert.ok(await p.locator("#side").isVisible());
        await p.click("#open");
        assert.ok(!(await p.locator("#side").isVisible()));
      }
    }
    await p.click("[data-lang=de]");
    assert.ok(p.url().endsWith("/de/lesson-010/"));
    await p.goto(host + "/");
    assert.ok(p.url().endsWith("/de/"));
    await p.goto(host + "/ru/");
    assert.equal(await p.locator("html").getAttribute("lang"), "ru");
    await p.close();
  }
  assert.equal(errors.length, 0, errors.join());
  console.log("root, widths, language OK");
  const dir = root + "/lessons/lesson-021",
    path = dir + "/metadata.json",
    cat = root + "/catalog.json";
  fs.cpSync("tests/fixtures", dir, { recursive: true });
  const list = read("content/catalog.json"),
    row = {
      id: "lesson-021",
      type: "lesson",
      hours: 1,
      order: 21,
      titles: { ru: "Проверка", en: "Check", de: "Prüfung" },
    };
  write(cat, [...list, row, row]);
  assert.throws(() => collect(root));
  write(cat, [...list, row]);
  const m = read(path),
    a = m.materials.ru.theory;
  for (const x of ["../ru.html", "file.exe", "missing.html"]) {
    a.path = x;
    write(path, m);
    assert.throws(() => collect(root));
  }
  a.path = "ru.html";
  a.status = "wrong";
  write(path, m);
  assert.throws(() => collect(root));
  a.status = "published";
  write(path, m);
  const page = root + "/pages/tool";
  fs.mkdirSync(page, { recursive: true });
  fs.copyFileSync(dir + "/ru.html", page + "/ru.html");
  write(page + "/metadata.json", {
    ...m,
    id: "tool",
    type: "simulator",
    materials: { ru: { theory: a } },
  });
  write(cat, [
    ...list,
    row,
    { ...row, id: "tool", type: "simulator", order: 22 },
  ]);
  const base = "/learnsail/",
    url = host + base;
  const p = await b.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("ERR_FAILED"))
      console.log(m.text().slice(0, 120));
  });
  p.on("pageerror", console.error);
  await p.route("https://example.invalid/**", (r) => r.abort());
  for (const theme of Object.keys(read("themes/colors.json"))) {
    await generate(root, out, base, theme);
    assert.ok(
      !fs.existsSync(out + base + "media/lessons/lesson-021/draft.html"),
    );
    await p.goto(url + "ru/");
    assert.equal(await p.locator(".row").count(), 21);
    assert.equal(await p.locator(".stats strong").nth(1).textContent(), "57");
    await p.click('header a[href$="/tool/"]');
    await p.frameLocator("iframe").locator("table").waitFor();
    await p.goto(url + "de/lesson-021/");
    await p.reload();
    assert.equal(await p.locator("[data-alt]").count(), 1);
    await p.click("[data-alt=ru]");
    const frame = p.frameLocator("iframe");
    await frame.locator("button").click();
    assert.equal(await frame.locator("button").textContent(), "Готово");
    assert.equal(
      await frame
        .locator("body")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      await p
        .locator(".row[aria-current]")
        .evaluate((el) =>
          getComputedStyle(el).getPropertyValue("--surface").trim(),
        )
        .then(
          (s) =>
            "rgb(" +
            s
              .slice(1)
              .match(/../g)!
              .map((x) => parseInt(x, 16))
              .join(", ") +
            ")",
        ),
    );
    await p.click(".tabs a:nth-child(2)");
    await p.click("[data-alt=ru]");
    assert.equal(await p.locator("html").getAttribute("lang"), "de");
    await p.locator("video").evaluate((v: HTMLVideoElement) => v.load());
    await p.waitForSelector("#retry");
  }
  await p.goto(url + "ru/lesson-021/");
  await p.click("#mark button");
  await p.reload();
  assert.match(await p.locator("aside .meter").innerText(), /1 \/ 21/);
  await p.click("#mark button");
  assert.match(await p.locator("aside .meter").innerText(), /0 \/ 21/);
  await p.goto(url + "en/lesson-021/?tab=test");
  const f = p.frameLocator("iframe");
  await f.locator("input").fill("2");
  await f.locator("input").evaluate(() => {
    const api = (window as any).LearnSail;
    if (!api)
      throw Error(
        "Missing bridge " + document.documentElement.outerHTML.slice(-400),
      );
    for (const correct of [2, -1])
      api.result({
        testId: "fixture",
        testVersion: "1",
        language: "en",
        correct,
        total: 1,
      });
  });
  await f.locator("button").first().click();
  await p.waitForFunction(
    () => JSON.parse(localStorage["learnsail.v1"]).attempts.length === 1,
  );
  await f.locator("button").last().click();
  await f.locator("input").fill("3");
  await f.locator("button").first().click();
  await p.waitForFunction(
    () => JSON.parse(localStorage["learnsail.v1"]).attempts.length === 2,
  );
  assert.deepEqual(
    await p.evaluate(() =>
      JSON.parse(localStorage["learnsail.v1"]).attempts.map(
        (a: { percent: number }) => a.percent,
      ),
    ),
    [100, 0],
  );
  m.materials.en.theory = a;
  write(path, m);
  assert.equal(Object.keys(collect(root).entries[20].materials.en!).length, 2);
  m.materials.de = { theory: a };
  write(path, m);
  await generate(root, out, base);
  await p.goto(url + "de/lesson-021/");
  await p.waitForSelector("iframe");
  await p.click(".tabs a:nth-child(2)");
  assert.equal(await p.locator("[data-alt]").count(), 1);
  assert.equal(errors.length, 0, errors.join());
});
