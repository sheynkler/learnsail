import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const mime = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  vtt: "text/vtt",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  woff2: "font/woff2",
};
export function server(folder = "dist") {
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let p = path.join(folder, url.pathname);
    if (fs.statSync(p, { throwIfNoEntry: false })?.isDirectory()) {
      if (!url.pathname.endsWith("/")) {
        res.writeHead(301, { Location: url.pathname + "/" + url.search });
        return res.end();
      }
      p = path.join(p, "index.html");
    }
    if (!fs.statSync(p, { throwIfNoEntry: false })?.isFile()) {
      res.statusCode = 404;
      p = path.join(folder, "404.html");
    }
    if (!fs.existsSync(p)) {
      res.writeHead(503);
      return res.end();
    }
    const size = fs.statSync(p).size;
    res.setHeader(
      "Content-Type",
      mime[path.extname(p).slice(1)] || "application/octet-stream",
    );
    res.setHeader("Accept-Ranges", "bytes");
    const match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = Number(match?.[1] || 0),
      end = Math.min(size - 1, Number(match?.[2] || size - 1));
    if (start > end) {
      res.writeHead(416);
      return res.end();
    }
    if (match) {
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    }
    res.setHeader("Content-Length", end - start + 1);
    fs.createReadStream(p, { start, end }).pipe(res);
  });
}
if (import.meta.main)
  server().listen(4321, "127.0.0.1", () =>
    console.log("http://127.0.0.1:4321/"),
  );
