import fs from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { collect } from "./content.ts";
import { languages } from "../src/model.ts";
const json = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
export async function generate(
  root = "content",
  out = "dist",
  base = "/",
  theme: string = json("config.json").theme,
) {
  if (
    !/^\/(?:[a-z0-9-]+\/)*$/.test(base) ||
    !/^(dist|\.trial[\w-]+)$/.test(out)
  )
    throw Error("Invalid destination");
  const { entries, files } = collect(root);
  const colors: string[] = json("themes/colors.json")[theme];
  const dark = theme === "deep-ocean";
  const [header, background, surface, sidebar, text, muted, accent, gold] =
    colors;
  const tokens = {
    "--header": header,
    "--background": background,
    "--surface": surface,
    "--sidebar": sidebar,
    "--text": text,
    "--muted": dark ? muted : "#50636b",
    "--accent":
      (
        {
          mediterranean: "#076e87",
          "classic-yacht": "#765531",
          nordic: "#45657d",
          atlantic: "#216a54",
        } as Record<string, string>
      )[theme] || accent,
    "--gold": gold,
    "--accent-contrast": dark ? header : "#ffffff",
    "--border": dark ? "#466175" : "#ccd9dc",
    "--diagram-background": sidebar,
    "--danger": dark ? "#ffaca4" : "#a32a22",
    "--success": dark ? "#89dfae" : "#176640",
    "--warning": dark ? gold : "#835000",
  };
  const css =
    ":root{" +
    Object.entries(tokens)
      .map(([k, v]) => k + ":" + v)
      .join(";") +
    "}";
  fs.rmSync(out, { force: true, recursive: true });
  const dest = join(out, base);
  function write(p: string, s: string) {
    fs.mkdirSync(join(dest, p, ".."), { recursive: true });
    fs.writeFileSync(join(dest, p), s);
  }
  write("style.css", css + fs.readFileSync("src/style.css", "utf8"));
  write("sea.svg", fs.readFileSync("src/sea.svg", "utf8"));
  const bridge = fs.readFileSync("src/bridge.js", "utf8");
  for (const [p, f] of files) {
    if (!p.endsWith(".html")) {
      fs.mkdirSync(join(dest, p, ".."), { recursive: true });
      fs.copyFileSync(f, join(dest, p));
      continue;
    }
    const html = fs.readFileSync(f, "utf8");
    if (!/<head[\s>]/i.test(html) || !/<\/body>/i.test(html)) throw Error(f);
    write(
      p,
      html
        .replace(
          /<head[^>]*>/i,
          (x) =>
            x +
            `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'self'; style-src 'unsafe-inline' 'self'; img-src 'self' data:; font-src 'self'; form-action 'none'; base-uri 'none'">`,
        )
        .replace(
          /<\/body>/i,
          () =>
            `<style>${css}body{display:flow-root;margin:0;padding:1rem;background:var(--surface)!important;color:var(--text)!important;font:18px/1.65 system-ui;overflow-wrap:anywhere}img,svg{max-width:100%}table{display:block;overflow:auto}button{background:var(--accent);color:var(--accent-contrast)}[data-learnsail-hide]{display:none!important}</style><script data-bridge="bridge.js" data-id="${p.split("/")[2]}">${bridge}</script></body>`,
        ),
    );
  }
  await build({
    entryPoints: ["src/app.ts"],
    outfile: join(dest, "app.js"),
    bundle: true,
    minify: true,
    define: {
      CATALOG: JSON.stringify(entries),
      BASE: JSON.stringify(base),
      TOKENS: JSON.stringify(tokens),
    },
  });
  function page(lang: string, id: string) {
    return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LearnSail</title><link rel="icon" href="data:,"><link rel="stylesheet" href="${base}style.css"><script defer src="${base}app.js"></script></head><body data-id="${id}"></body></html>`;
  }
  write("index.html", page("en", "root"));
  write("404.html", page("en", "404"));
  if (base !== "/")
    fs.copyFileSync(join(dest, "404.html"), join(out, "404.html"));
  for (const l of languages)
    for (const id of [
      "",
      ...entries.map((e) => e.id),
      "privacy",
      "notice",
      "imprint",
    ])
      write(join(l, id, "index.html"), page(l, id));
  console.log(theme, base, entries.length, "modules", files.size, "files");
}
if (import.meta.main) await generate("content", "dist", process.argv[2] || "/");
