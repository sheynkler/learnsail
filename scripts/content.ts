import fs from "node:fs";
import { join, dirname, extname } from "node:path";
import { z } from "zod";
import { languages, tabs, type Entry } from "../src/model.ts";
const lang = z.enum(languages),
  name = z.string().trim().min(1).max(240),
  id = z.string().regex(/^[a-z][a-z0-9-]*$/),
  type = z.enum(["lesson", "page", "simulator"]),
  status = z.enum(["planned", "draft", "published"]);
const local = z.string().regex(/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.[a-z0-9]+$/);
const url = z
  .url({ protocol: /^https$/ })
  .refine(
    (v) =>
      /^https:\/\/[a-z0-9.-]+\/[^?#\\\s]+$/i.test(v) &&
      !/(chatgpt|openai)\.com/i.test(v),
  );
const track = z.strictObject({
  language: lang,
  label: name,
  path: local.optional(),
  url: url.optional(),
});
const material = z.strictObject({
  status,
  path: local.optional(),
  url: url.optional(),
  version: name,
  testId: id.optional(),
  testVersion: name.optional(),
  poster: local.optional(),
  captions: z.array(track).optional(),
});
const passport = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  type,
  version: name,
  status,
  updatedAt: z.iso.date(),
  materials: z.partialRecord(lang, z.partialRecord(z.enum(tabs), material)),
});
const catalog = z.array(
  z.strictObject({
    id,
    type,
    order: z.int().positive(),
    hours: z.number().nonnegative().optional(),
    titles: z.record(lang, name),
    group: name.optional(),
  }),
);
const read = (p: string) =>
  JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
function check(value: unknown, msg: string): asserts value {
  if (!value) throw Error(msg);
}
export function collect(root = "content") {
  const files = new Map<string, string>(),
    entries: Entry[] = catalog
      .parse(read(join(root, "catalog.json")))
      .sort((a, b) => a.order - b.order)
      .map((e) => ({ ...e, materials: {} }));
  const ids = new Set(["privacy", "imprint", "notice"]);
  function safe(p: string) {
    check(!fs.lstatSync(p).isSymbolicLink(), p);
  }
  safe(root);
  for (const e of entries) {
    check(!ids.has(e.id), e.id);
    ids.add(e.id);
    const lesson = e.type === "lesson";
    check(!lesson || e.hours !== undefined, e.id);
    const dir = (lesson ? "lessons/" : "pages/") + e.id,
      base = join(root, dir);
    if (!fs.existsSync(base)) continue;
    safe(base);
    safe(join(base, "metadata.json"));
    const m = passport.parse(read(join(base, "metadata.json")));
    check(m.id === e.id && m.type === e.type, e.id);
    const published = new Set<string>(),
      drafts = new Set<string>();
    function file(p: string, allowed: string, copy: boolean) {
      local.parse(p);
      check(allowed.split(" ").includes(extname(p).slice(1)), p);
      let path = base;
      for (const bit of p.split("/")) {
        path = join(path, bit);
        safe(path);
      }
      check(fs.statSync(path).size > 0, p);
      const key = "media/" + dir + "/" + p;
      if (copy) {
        published.add(p);
        files.set(key, path);
      }
      return key;
    }
    for (const l of languages)
      for (const t of tabs) {
        const a = m.materials[l]?.[t];
        if (!a) continue;
        const video = t === "video",
          live = a.status === "published",
          copy = live && m.status === "published";
        check(video || !(a.poster || a.captions || a.url), e.id);
        check(
          t === "test"
            ? !live || (a.testId && a.testVersion)
            : !(a.testId || a.testVersion),
          e.id,
        );
        check(!a.url || live, e.id);
        const allowed = video ? "mp4 webm" : "html";
        if (a.path)
          check(allowed.split(" ").includes(extname(a.path).slice(1)), a.path);
        if (!live) {
          if (a.path) drafts.add(a.path);
          continue;
        }
        check(!!a.path !== !!a.url, e.id);
        const src = a.url || file(a.path!, allowed, copy);
        const poster = a.poster && file(a.poster, "jpg jpeg png webp", copy);
        const captions = a.captions?.map((c) => {
          check(!!c.path !== !!c.url, e.id);
          return {
            language: c.language,
            label: c.label,
            src: c.url || file(c.path!, "vtt", copy),
          };
        });
        if (copy)
          (e.materials[l] ??= {})[t] = {
            src,
            version: a.version,
            testId: a.testId,
            testVersion: a.testVersion,
            poster,
            captions,
          };
      }
    // Only referenced dependencies of published documents, never entire directories.
    for (const p of published) {
      if (!/\.(html|css)$/.test(p)) continue;
      const body = fs.readFileSync(join(base, p), "utf8");
      check(!/chatgpt\.com|<base\b/i.test(body), p);
      for (const hit of body.matchAll(
        /(?:\b(?:src|href)\s*=\s*["']|url\(\s*["']?)([^"')\s]+)/gi,
      )) {
        const ref = hit[1];
        if (/^(#|data:image\/)/i.test(ref)) continue;
        file(
          (dirname(p) === "." ? "" : dirname(p).replaceAll("\\", "/") + "/") +
            ref,
          "css js svg jpg jpeg png webp gif avif woff2",
          true,
        );
      }
    }
    for (const p of drafts) check(!published.has(p), p);
  }
  for (const group of ["lessons", "pages"]) {
    const path = join(root, group);
    if (!fs.existsSync(path)) continue;
    safe(path);
    for (const d of fs.readdirSync(path))
      check(
        entries.some(
          (e) => e.id === d && (e.type === "lesson") === (group === "lessons"),
        ),
        d,
      );
  }
  check(
    entries.some((e) => e.type === "lesson"),
    "Empty course",
  );
  return { entries, files };
}
if (import.meta.main) console.log(collect().entries.length, "modules OK");
