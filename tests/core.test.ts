import test from "node:test";
import assert from "node:assert/strict";
import { collect } from "../scripts/content.ts";
import { Progress, result, decode, limit } from "../src/progress.ts";
import { language } from "../src/model.ts";
test("catalog", () => {
  const { entries, files } = collect();
  assert.equal(entries.length, 20);
  assert.equal(
    entries.reduce((s, e) => s + e.hours!, 0),
    56,
  );
  assert.equal(files.size, 127);
  for (const { id } of entries)
    for (const lang of ["ru", "en", "de"])
      for (const folder of ["", "tests/"])
        assert.ok(files.has(`media/lessons/${id}/${folder}${lang}.html`));
  for (const id of ["lesson-001", "lesson-002"])
    assert.ok(files.has(`media/lessons/${id}/videos/ru.mp4`));
  assert.match(entries[5].titles.ru, /метеорология/);
  assert.match(entries[7].titles.ru, /навигация/);
});
test("language", () => {
  for (const l of ["ru", "en", "de"])
    assert.equal(language(["it", l + "-XX"]), l);
  assert.equal(language(["fr"]), "en");
});
test("storage", () => {
  let s = "";
  const adapter = {
    getItem: () => s || null,
    setItem: (k: string, v: string) => {
      s = v;
    },
    removeItem: () => {
      s = "";
    },
  };
  const p = new Progress(adapter);
  p.data.completed.push("lesson-001");
  p.save();
  const raw = p.export();
  assert.deepEqual(new Progress(adapter).data.completed, p.data.completed);
  p.clear();
  assert.equal(s, "");
  p.import(raw);
  assert.equal(p.data.completed.length, 1);
  for (const v of [
    "{",
    " ".repeat(limit + 1),
    JSON.stringify({ ...p.data, evil: true }),
    JSON.stringify({ ...p.data, schemaVersion: 2 }),
  ])
    assert.throws(() => decode(v));
  s = "{}";
  assert.ok(new Progress(adapter).warning);
  assert.ok(
    new Progress({
      ...adapter,
      getItem() {
        throw Error();
      },
    }).warning,
  );
});
test("scores", () => {
  const value = {
    testId: "a",
    testVersion: "1",
    language: "en",
    correct: 1,
    total: 1,
  };
  assert.ok(result.safeParse(value).success);
  for (const correct of [-1, 0.5, 2, Infinity])
    assert.ok(!result.safeParse({ ...value, correct }).success);
});
