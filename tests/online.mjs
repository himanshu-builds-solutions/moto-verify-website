// Moto Verify: does the website on the internet show exactly these files?
//
//   node tests/online.mjs https://stage.motoverify.in
//
// After a push, Hostinger needs a moment. So this looks again and again, for up to six minutes.
// It never stops anything; it only says what it sees.
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const address = (process.argv[2] || '').replace(/\/+$/, ''), site = fileURLToPath(new URL('../website', import.meta.url));
if (!/^https?:\/\//.test(address)) { console.log('Write the address behind the command, for example https://motoverify.in'); process.exit(1); }
const say = (kind, words) => console.log(process.env.GITHUB_ACTIONS ? `::${kind}::${words}` : words);
const wait = (seconds) => new Promise((go) => { setTimeout(go, seconds * 1000); });
const ROUNDS = Number(process.env.ROUNDS) || 24, PAUSE = Number(process.env.PAUSE) || 15;

/* pages, styles, scripts and lists: these are the files that change */
const files = fs.readdirSync(site, { recursive: true }).map((f) => f.split(path.sep).join('/')).filter((f) => /\.(html|css|js|txt|xml|webmanifest)$/.test(f));
const old = async () => {
  const wrong = await Promise.all(files.map(async (f) => {
    try {
      const r = await fetch(`${address}/${f === 'index.html' ? '' : f}`, { signal: AbortSignal.timeout(15000) });
      return r.ok && Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(path.join(site, f))) ? '' : `${f} (${r.status})`;
    } catch (e) { return `${f} (${e.cause?.code || e.name})`; }
  }));
  return wrong.filter(Boolean);
};

const host = new URL(address).hostname;
if (!await dns.lookup(host).catch(() => null)) {
  say('warning', `${address} doesn't exist yet. That's normal until Hostinger is connected.`);
  process.exit(0);
}
let left = [];
for (let i = 1; i <= ROUNDS; i += 1) {
  left = await old();
  if (!left.length) { say('notice', `Online: ${address} shows this version.`); process.exit(0); }
  if (i < ROUNDS) await wait(PAUSE);
}
say('warning', `${address} doesn't show this version yet. Different: ${left.slice(0, 6).join(', ')}${left.length > 6 ? ` and ${left.length - 6} more` : ''}. Look again in a few minutes, or press Redeploy in Hostinger.`);
