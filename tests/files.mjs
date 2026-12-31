// Moto Verify: looks through the files before anything goes online.
//
//   node tests/files.mjs
//
// It finds: a missing picture, style or script; a mistake in config.js; a price or a city that differs between
// the website and the booking server; and an email address or a key that must never be on a website.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const top = fileURLToPath(new URL('..', import.meta.url)), site = path.join(top, 'website');
const read = (f) => fs.readFileSync(path.join(site, f), 'utf8');
const all = fs.readdirSync(site, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== '.DS_Store').map((f) => path.relative(site, path.join(f.parentPath, f.name)).split(path.sep).join('/'));
const wrong = [];
const check = (ok, message) => { if (!ok) wrong.push(message); };

/* ---------- is every file there? */
const need = (from, f) => check(all.includes(path.posix.normalize(f)), `${from} needs "${f}", but this file isn't there.`);
['index.html', 'privacy.html', '404.html', '.htaccess', 'config.js', 'robots.txt', 'sitemap.xml', 'img/share.jpg'].forEach((f) => need('The website', f));
const pages = all.filter((f) => f.endsWith('.html'));
pages.forEach((page) => {
  const html = read(page), ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  [...html.matchAll(/(?:src|href)="([^"]*)"/g)].map((m) => m[1]).forEach((u) => {
    if (/^(https?:|data:)/.test(u) || u === '/') return;
    const [file, id] = u.split('#');
    if (file) need(page, file);
    else check(ids.includes(id), `${page} has a link to "#${id}", but there is no such place on the page.`);
  });
  ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => check(false, `${page} uses the id "${id}" twice.`));
  [...html.matchAll(/<img\b[^>]*>/g)].filter((m) => !/\salt=/.test(m[0])).forEach((m) => check(false, `${page}: this picture has no description (alt): ${m[0].slice(0, 90)}`));
});
all.filter((f) => f.endsWith('.css')).forEach((css) => [...read(css).matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]).filter((u) => !/^(data:|#|https?:)/.test(u)).forEach((u) => need(css, path.posix.join(path.posix.dirname(css), u))));
all.filter((f) => f.endsWith('.js')).forEach((js) => {
  [...read(js).matchAll(/["'](img\/[^"']+\.\w+)["']/g)].forEach((m) => need(js, m[1]));
  try { execFileSync(process.execPath, ['--check', path.join(site, js)], { stdio: 'pipe' }); } catch (e) { check(false, `${js} has a mistake in it: ${String(e.stderr).split('\n').slice(0, 5).join(' ')}`); }
});

/* ---------- the settings, and are they the same as on the booking server? */
const window = {};
try { vm.runInNewContext(read('config.js'), { window }); } catch (e) { check(false, `config.js can't be read: ${e.message}`); }
const c = window.MV_CONFIG || {}, whole = (n) => Number.isInteger(n) && n > 0;
check(/^91[6-9]\d{9}$/.test(c.whatsapp || ''), 'config.js: "whatsapp" has to be 91 and ten digits, nothing else.');
check(whole(c.standardPrice) && whole(c.premiumPrice), 'config.js: the prices have to be whole numbers, without a comma.');
check(Array.isArray(c.premiumBrands) && c.premiumBrands.length > 0, 'config.js: "premiumBrands" is empty.');
check(!c.server || /^https:\/\//.test(c.server), 'config.js: "server" has to start with https://');
if (c.server) check(read('.htaccess').includes(new URL(c.server).origin), 'The booking server in config.js is not allowed in website/.htaccess (connect-src).');
pages.forEach((p) => [...read(p).matchAll(/wa\.me\/(\d+)/g)].forEach((m) => check(m[1] === c.whatsapp, `${p} has another WhatsApp number (${m[1]}) than config.js.`)));
const server = path.join(top, 'server/functions/website-request/index.ts');
if (fs.existsSync(server)) {
  const code = fs.readFileSync(server, 'utf8'), value = (name) => { const m = code.match(new RegExp(`const ${name}[^=]*= (\\[[^\\]]*\\]|\\d+);`)); return m && vm.runInNewContext(m[1]); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check(value('STANDARD_PRICE') === c.standardPrice && value('PREMIUM_PRICE') === c.premiumPrice, 'The prices in config.js and on the booking server (server/functions/website-request/index.ts) are different.');
  check(same(value('PREMIUM_BRANDS'), c.premiumBrands), 'The premium brands in config.js and on the booking server are different.');
  check(same(value('CITIES'), [...read('index.html').matchAll(/data-to="city:([^"]+)"/g)].map((m) => m[1])), 'The cities on the website and on the booking server are different.');
}

/* ---------- what must never be on a website */
all.filter((f) => /\.(html|css|js|txt|xml|svg|webmanifest)$|^\.htaccess$/.test(f)).forEach((f) => {
  const s = read(f), mail = s.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i), key = s.match(/\b(re_[A-Za-z0-9_]{16,}|sbp_[a-f0-9]{20,}|sb_secret_\w{10,}|eyJ[\w-]{20,}\.[\w-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,})/);
  check(!mail, `${f} shows an email address.`);
  check(!key, `${f} contains a secret key. Take it out and make a new one: ${key && key[0].slice(0, 6)}…`);
});

if (wrong.length) {
  console.log(`\n${wrong.length} thing${wrong.length > 1 ? 's' : ''} to put right:\n`);
  wrong.forEach((w) => console.log(process.env.GITHUB_ACTIONS ? `::error::${w}` : `  - ${w}`));
  process.exit(1);
}
console.log(`Files: ${all.length} looked through, nothing wrong.`);
