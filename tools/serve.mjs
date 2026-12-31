// Moto Verify: a small web server for your own computer, with the same safety rules as online.
//
//   npm start            then open http://localhost:8080
//
// The tests use it too.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIND = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon', woff2: 'font/woff2', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', xml: 'application/xml' };

/** Starts the server for one folder and returns its address */
export const serve = (folder, port = 0) => {
  const root = path.resolve(folder);
  const rules = [...fs.readFileSync(path.join(root, '.htaccess'), 'utf8').matchAll(/^\s*Header always set (\S+) "(.*)"$/gm)].map((m) => [m[1], m[2]]).filter(([name]) => name !== 'Strict-Transport-Security');
  const server = http.createServer((q, a) => {
    let file = path.normalize(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const there = file.startsWith(root) && !path.basename(file).startsWith('.') && fs.existsSync(file);
    if (!there) file = path.join(root, '404.html');
    rules.forEach(([name, value]) => a.setHeader(name, value));
    a.writeHead(there ? 200 : 404, { 'Content-Type': KIND[path.extname(file).slice(1)] || 'application/octet-stream', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(a);
  });
  return new Promise((go) => { server.listen(port, '127.0.0.1', () => go({ url: `http://localhost:${server.address().port}/`, stop: () => { server.closeAllConnections(); server.close(); } })); });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve(process.argv[2] || fileURLToPath(new URL('../website', import.meta.url)), Number(process.env.PORT) || 8080);
  console.log(`The website is at ${url}\nPress Ctrl and C to stop.`);
}
